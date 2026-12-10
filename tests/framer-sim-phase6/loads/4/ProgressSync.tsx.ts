const useSyncExternalStore = (s: any, g: any, _h?: any) => g()
const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }
import { callAuthed, connect, currentUserId } from "./ConvexConnection.tsx.ts"

/**
 * Phase 2: keeps tutorial progress (completed steps, skip, current step, the
 * accepted customer request) in the player's Convex save (development
 * deployment), so it survives refreshes and new tabs.
 *
 * Game/StoreProgress.tsx stays the in-tab state that pages render from. It
 * reports each tutorial action here as an event; this module sends the events
 * to Convex and, on load, fills the tab from the saved progress.
 *
 * Existing local progress is never overwritten or uploaded automatically:
 * if this tab already has tutorial progress that differs from the saved
 * progress (e.g. played before Phase 2), the tab stays "local only" and
 * nothing is sent (no migration: it stays in that tab only).
 *
 * Currency, inventory, purchases, recommendations and unlocks are not synced.
 */

/** Off switch for the whole integration (the game falls back to tab-only progress). */
export const USE_CONVEX = true

const MARKER_KEY = "glossier-play:convex-sync:v1"
const MAX_PENDING = 200
const BATCH = 25
const RETRY_MS = [2_000, 5_000, 10_000, 30_000]

// ---------- shapes (kept here so this file doesn't import StoreProgress) ----------

export interface SyncedRequest {
    scenario: string
    customer: string
    scenarioName: string
}

export interface TutorialSnapshot {
    tutorialDone: string[]
    tutorialSkipped: boolean
    acceptedRequest: SyncedRequest | null
}

export type ProgressEvent =
    | { type: "completeStep"; step: string }
    | { type: "setCurrentStep"; step: string | null }
    | { type: "skip" }
    | { type: "restart" }
    | { type: "acceptRequest"; scenario: string; customer: string; scenarioName: string }
    | { type: "clearRequest" }

export interface ServerProgress {
    completedSteps: string[]
    skipped: boolean
    currentStep: string | null
    acceptedRequest: SyncedRequest | null
    firstRequestAccepted: boolean
    firstRequestScenario: string | null
    firstRequestAcceptedAt: number | null
    lastSavedAt: number
}

export interface ProgressAdapter {
    snapshot(): TutorialSnapshot
    adopt(snapshot: TutorialSnapshot): void
}

export type SyncPhase = "off" | "loading" | "synced" | "saving" | "offline" | "local-only" | "error"

export interface ProgressSyncState {
    phase: SyncPhase
    pending: number
    message: string | null
    /** Progress this tab had before it connected that differs from the saved progress. */
    unmigrated: TutorialSnapshot | null
    server: ServerProgress | null
    lastSyncedAt: number | null
}

// ---------- store ----------

let state: ProgressSyncState = { phase: "off", pending: 0, message: null, unmigrated: null, server: null, lastSyncedAt: null }
const listeners = new Set<() => void>()
function emit(patch: Partial<ProgressSyncState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
}
export function useProgressSync(): ProgressSyncState {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => state,
        () => state
    )
}

// ---------- helpers ----------

function emptySnapshot(s: TutorialSnapshot): boolean {
    return s.tutorialDone.length === 0 && !s.tutorialSkipped && s.acceptedRequest === null
}

function sameRequest(a: SyncedRequest | null, b: SyncedRequest | null): boolean {
    return a === b || (a !== null && b !== null && a.scenario === b.scenario && a.customer === b.customer)
}

function sameSnapshot(a: TutorialSnapshot, b: TutorialSnapshot): boolean {
    return (
        a.tutorialSkipped === b.tutorialSkipped &&
        sameRequest(a.acceptedRequest, b.acceptedRequest) &&
        a.tutorialDone.length === b.tutorialDone.length &&
        a.tutorialDone.every((s) => b.tutorialDone.includes(s))
    )
}

function snapshotOf(server: ServerProgress): TutorialSnapshot {
    return { tutorialDone: [...server.completedSteps], tutorialSkipped: server.skipped, acceptedRequest: server.acceptedRequest }
}

/** Same rules as the server's applyEvents, for the fields the tab keeps. */
function applyLocally(s: TutorialSnapshot, events: ProgressEvent[]): TutorialSnapshot {
    let next = { ...s, tutorialDone: [...s.tutorialDone] }
    for (const e of events) {
        if (e.type === "completeStep" && !next.tutorialDone.includes(e.step)) next.tutorialDone.push(e.step)
        else if (e.type === "skip") next.tutorialSkipped = true
        else if (e.type === "restart") next = { tutorialDone: [], tutorialSkipped: false, acceptedRequest: null }
        else if (e.type === "acceptRequest") next.acceptedRequest = { scenario: e.scenario, customer: e.customer, scenarioName: e.scenarioName }
        else if (e.type === "clearRequest") next.acceptedRequest = null
    }
    return next
}

function isPreviewOrLive(): boolean {
    if (typeof window === "undefined") return false
    const target = RenderTarget.current()
    if (target === RenderTarget.canvas || target === RenderTarget.thumbnail || target === RenderTarget.export) return false
    return !window.location.hostname.endsWith(".invalid")
}

// ---------- per-tab marker (sessionStorage: which player this tab is linked to + unsent events) ----------

interface Marker {
    userId: string
    pending: ProgressEvent[]
}

function readMarker(): Marker | null {
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(MARKER_KEY) ?? "null")
        if (raw && typeof raw.userId === "string" && Array.isArray(raw.pending)) return { userId: raw.userId, pending: raw.pending.slice(0, MAX_PENDING) }
    } catch {}
    return null
}

function writeMarker() {
    if (!linkedUserId) return
    try {
        window.sessionStorage.setItem(MARKER_KEY, JSON.stringify({ userId: linkedUserId, pending }))
    } catch {}
}

// ---------- sync engine ----------

let adapter: ProgressAdapter | null = null
let started = false
let linkedUserId: string | null = null
/** Events not yet confirmed by the server, in order. */
let pending: ProgressEvent[] = []
/** Events that happened before the first load finished. */
let early: ProgressEvent[] = []
let localOnly = false
let flushing = false
let retry = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let initialSnapshot: TutorialSnapshot | null = null
let lastCurrentStep: string | null | undefined = undefined

/** Called once by StoreProgress when the tab's progress first loads. */
export function startProgressSync(a: ProgressAdapter) {
    if (started || !USE_CONVEX || !isPreviewOrLive()) return
    started = true
    adapter = a
    initialSnapshot = a.snapshot()
    emit({ phase: "loading", message: null })
    void initialize()
}

async function initialize(): Promise<void> {
    if (!adapter || !initialSnapshot) return
    await connect()
    const userId = currentUserId()
    const r = await callAuthed<ServerProgress | null>("query", "progress:getMyProgress")
    if (!r.ok || !userId || !r.value) {
        // Offline or not ready: the tab keeps working locally; try again shortly.
        emit({ phase: "offline", message: r.message ?? "Couldn't load saved progress", pending: early.length })
        scheduleRetry(initialize)
        return
    }
    retry = 0
    const server = r.value
    const marker = readMarker()
    const linked = marker !== null && marker.userId === userId
    const local = initialSnapshot

    if (linked || emptySnapshot(local) || sameSnapshot(local, snapshotOf(server))) {
        // Server is authoritative. Unsent events (from before a reload, and from
        // this load) are replayed on top of it, then sent.
        linkedUserId = userId
        pending = [...(linked ? marker!.pending : []), ...early].slice(0, MAX_PENDING)
        early = []
        adapter.adopt(applyLocally(snapshotOf(server), pending))
        lastCurrentStep = server.currentStep
        writeMarker()
        emit({ phase: pending.length ? "saving" : "synced", server, unmigrated: null, pending: pending.length, lastSyncedAt: Date.now(), message: null })
        void flush()
    } else {
        // This tab already had different progress. Leave it exactly as it is and don't send anything.
        localOnly = true
        early = []
        emit({
            phase: "local-only",
            server,
            unmigrated: local,
            pending: 0,
            message: "This tab already had tutorial progress that isn't in your saved game. It's kept as is in this tab only and isn't uploaded. A new tab uses your saved progress.",
        })
    }
}

/** Called by StoreProgress after each tutorial action it applied locally. */
export function recordProgressEvent(event: ProgressEvent) {
    if (!started || localOnly) return
    if (event.type === "setCurrentStep") {
        if (event.step === lastCurrentStep) return
        lastCurrentStep = event.step
    }
    if (!linkedUserId) {
        if (early.length < MAX_PENDING) early.push(event)
        return
    }
    if (pending.length >= MAX_PENDING) {
        emit({ phase: "error", message: "Too many unsaved changes; reload when you're back online." })
        return
    }
    pending.push(event)
    writeMarker()
    emit({ pending: pending.length, phase: state.phase === "offline" ? "offline" : "saving" })
    void flush()
}

async function flush(): Promise<void> {
    if (flushing || !adapter || pending.length === 0) return
    flushing = true
    try {
        while (pending.length > 0) {
            const batch = pending.slice(0, BATCH)
            const r = await callAuthed<ServerProgress>("mutation", "progress:applyTutorialEvents", { events: batch })
            if (!r.ok) {
                if (r.network || r.unauthenticated) {
                    emit({ phase: "offline", message: (r.message ?? "Offline") + ". Changes are kept in this tab and will be retried.", pending: pending.length })
                    scheduleRetry(flush)
                } else {
                    // The server refused the batch (malformed data). Drop it rather than retry forever.
                    pending = pending.slice(batch.length)
                    writeMarker()
                    emit({ phase: "error", message: "Some progress couldn't be saved: " + (r.message ?? "rejected"), pending: pending.length })
                }
                return
            }
            retry = 0
            pending = pending.slice(batch.length)
            writeMarker()
            const server = r.value!
            // Another tab may have saved progress too: show the merged result, plus anything still unsent.
            const merged = applyLocally(snapshotOf(server), pending)
            if (!sameSnapshot(merged, adapter.snapshot())) adapter.adopt(merged)
            emit({ phase: pending.length ? "saving" : "synced", server, pending: pending.length, lastSyncedAt: Date.now(), message: null })
        }
    } finally {
        flushing = false
    }
}

function scheduleRetry(fn: () => Promise<void>) {
    if (retryTimer) return
    const wait = RETRY_MS[Math.min(retry, RETRY_MS.length - 1)]
    retry++
    retryTimer = setTimeout(() => {
        retryTimer = null
        void fn()
    }, wait)
}

/** Reloads the saved progress (used by the /convex-check status card). */
export async function refreshServerProgress(): Promise<void> {
    const r = await callAuthed<ServerProgress | null>("query", "progress:getMyProgress")
    if (r.ok && r.value) emit({ server: r.value })
}

/** For Game/RewardSync: is this tab linked to the saved game, and how many tutorial changes are unsent. */
export function progressLink(): { linked: boolean; localOnly: boolean; pending: number } {
    return { linked: linkedUserId !== null && !localOnly, localOnly, pending: pending.length }
}

/** Notifies on every sync state change (used by Game/RewardSync to wait for the accepted request to save). */
export function onProgressSyncChange(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}
