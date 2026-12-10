import { useEffect, useSyncExternalStore } from "react"
import { RenderTarget } from "framer"
import { callAuthed, connect, currentUserId } from "./ConvexConnection.tsx"
import { onProgressSyncChange, progressLink, USE_CONVEX } from "./ProgressSync.tsx"

/**
 * Phase 3: saves Customer Outcome recommendations to Convex and reads the
 * player's saved earnings (Convex development deployment).
 *
 * The page sends only what was submitted (scenario, product, layer intensities,
 * submission time). Convex decides success from its trusted catalog and pays a
 * request's Reward once, only for the accepted request. The same submission
 * always has the same key, so retries, refreshes and revisits can't pay twice.
 *
 * Submissions wait until this tab's tutorial progress (including the accepted
 * request) has been saved. Tabs with older, unlinked local progress don't send
 * anything (no migration). Unsent submissions survive a reload (sessionStorage).
 *
 * Supplies Shop spending and the tab's preview balance stay local (StoreLedger).
 */

const MARKER_KEY = "glossier-play:convex-rewards:v1"
const MAX_PENDING = 50
const MAX_RESULTS = 50
const RETRY_MS = [2000, 5000, 10000, 30000]
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface RecommendationSubmission {
    scenario: string
    product: string
    /** Intensity (0–100) of each applied layer. */
    intensities: number[]
    submittedAt: number
}

export type SavedRewardStatus = "rewarded" | "already-rewarded" | "not-accepted" | "failed"

export interface SavedAttempt {
    attemptKey: string
    scenario: string
    customer: string
    product: string
    peakIntensity: number
    result: "success" | "failure"
    rewardStatus: SavedRewardStatus
    rewardAmount: number
    submittedAt: number
    attemptedAt: number
}

export interface SavedLedger {
    /** Coins earned from validated rewards (Convex). */
    earned: number
    transactions: Array<{ scenario: string; scenarioName: string; amount: number; product: string; createdAt: number }>
    /** Newest first (up to 50). */
    attempts: Array<SavedAttempt & { scenarioName: string }>
    completedRequests: Array<{ scenario: string; completedAt: number }>
}

export type RewardPhase = "off" | "idle" | "waiting" | "saving" | "offline" | "local-only" | "error"

export interface RewardSyncState {
    phase: RewardPhase
    pending: number
    message: string | null
    ledger: SavedLedger | null
    ledgerLoaded: boolean
    /** Saved results of this tab's submissions, by attempt key. */
    results: Record<string, SavedAttempt>
    /** Attempt keys waiting to be sent. */
    pendingKeys: string[]
}

/** Same as the Store Ledger recommendation id and the server's attemptKey. */
export function attemptKeyOf(s: { submittedAt: number; scenario: string; product: string }): string {
    return Math.round(s.submittedAt) + ":" + s.scenario + ":" + s.product
}

// ---------- store ----------

let state: RewardSyncState = { phase: "off", pending: 0, message: null, ledger: null, ledgerLoaded: false, results: {}, pendingKeys: [] }
const listeners = new Set<() => void>()
function emit(patch: Partial<RewardSyncState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
}

export function useRewardSync(): RewardSyncState {
    const s = useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => state,
        () => state
    )
    useEffect(() => {
        startRewardSync()
    }, [])
    return s
}

export function getRewardSyncState(): RewardSyncState {
    return state
}

// ---------- helpers ----------

function isPreviewOrLive(): boolean {
    if (typeof window === "undefined") return false
    const target = RenderTarget.current()
    if (target === RenderTarget.canvas || target === RenderTarget.thumbnail || target === RenderTarget.export) return false
    return !window.location.hostname.endsWith(".invalid")
}

function parseSubmission(raw: any): RecommendationSubmission | null {
    if (!raw || typeof raw !== "object") return null
    if (typeof raw.scenario !== "string" || !SLUG.test(raw.scenario) || raw.scenario.length > 120) return null
    if (typeof raw.product !== "string" || !SLUG.test(raw.product) || raw.product.length > 120) return null
    if (!Array.isArray(raw.intensities) || raw.intensities.length === 0 || raw.intensities.length > 50) return null
    if (!raw.intensities.every((i: unknown) => typeof i === "number" && Number.isFinite(i) && i >= 0 && i <= 100)) return null
    if (typeof raw.submittedAt !== "number" || !Number.isFinite(raw.submittedAt) || raw.submittedAt <= 0) return null
    return { scenario: raw.scenario, product: raw.product, intensities: raw.intensities.map((i: number) => Math.round(i)), submittedAt: Math.round(raw.submittedAt) }
}

// ---------- per-tab marker ----------

let markerUserId: string | null = null
let pending: RecommendationSubmission[] = []
let results: Record<string, SavedAttempt> = {}

function readMarker() {
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(MARKER_KEY) ?? "null")
        if (!raw || typeof raw.userId !== "string") return
        markerUserId = raw.userId
        pending = (Array.isArray(raw.pending) ? raw.pending : []).map(parseSubmission).filter(Boolean).slice(0, MAX_PENDING) as RecommendationSubmission[]
        if (raw.results && typeof raw.results === "object") results = raw.results
    } catch {}
}

function writeMarker() {
    const userId = markerUserId ?? currentUserId()
    if (!userId) return
    markerUserId = userId
    const keys = Object.keys(results).slice(-MAX_RESULTS)
    results = Object.fromEntries(keys.map((k) => [k, results[k]]))
    try {
        window.sessionStorage.setItem(MARKER_KEY, JSON.stringify({ userId, pending, results }))
    } catch {}
}

function emitQueue(patch: Partial<RewardSyncState> = {}) {
    emit({ pending: pending.length, pendingKeys: pending.map(attemptKeyOf), results: { ...results }, ...patch })
}

// ---------- engine ----------

let started = false
let flushing = false
let flushAgain = false
let retry = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let ledgerTimer: ReturnType<typeof setTimeout> | null = null

export function startRewardSync() {
    if (started || !USE_CONVEX || !isPreviewOrLive()) return
    started = true
    readMarker()
    emitQueue({ phase: pending.length ? "waiting" : "idle" })
    onProgressSyncChange(() => {
        if (pending.length > 0) void flush()
    })
    void (async () => {
        await connect()
        // Unsent submissions from another identity (after "Forget this identity") are not sent.
        const userId = currentUserId()
        if (markerUserId && userId && markerUserId !== userId) {
            pending = []
            results = {}
            markerUserId = userId
            writeMarker()
            emitQueue()
        }
        await refreshSavedLedger()
        void flush()
    })()
}

/** Called by Customer Outcome once per evaluated look. Safe to call repeatedly. */
export function submitRecommendationToConvex(input: RecommendationSubmission) {
    startRewardSync()
    if (!started) return
    const submission = parseSubmission(input)
    if (!submission) return
    const key = attemptKeyOf(submission)
    if (results[key] || pending.some((p) => attemptKeyOf(p) === key)) return
    if (progressLink().localOnly) {
        emitQueue({ phase: "local-only", message: "This tab has older local progress that isn't linked to your saved game, so this recommendation stays in this tab only." })
        return
    }
    if (pending.length >= MAX_PENDING) {
        emitQueue({ phase: "error", message: "Too many unsaved recommendations; reload when you're back online." })
        return
    }
    pending.push(submission)
    writeMarker()
    emitQueue({ phase: "saving", message: null })
    void flush()
}

async function flush(): Promise<void> {
    if (flushing) {
        // A look submitted while a save (or the ledger refresh after it) is running: send it right after.
        flushAgain = true
        return
    }
    if (pending.length === 0) return
    const link = progressLink()
    if (link.localOnly) {
        pending = []
        writeMarker()
        emitQueue({ phase: "local-only", message: "This tab has older local progress that isn't linked to your saved game, so recommendations stay in this tab only." })
        return
    }
    if (!link.linked || link.pending > 0) {
        // The accepted request must be saved first, or the reward check would miss it.
        emitQueue({ phase: "waiting", message: "Waiting for your progress to save first…" })
        return
    }
    flushing = true
    try {
        let changed = false
        while (pending.length > 0) {
            const submission = pending[0]
            const r = await callAuthed<{ attempt: SavedAttempt; duplicate: boolean }>("mutation", "recommendations:submitRecommendation", { ...submission })
            if (!r.ok) {
                if (r.network || r.unauthenticated) {
                    emitQueue({ phase: "offline", message: (r.message ?? "Offline") + ". Your recommendation is kept in this tab and will be saved when you're back online." })
                    flushAgain = false
                    scheduleRetry()
                    break
                }
                // Refused by the server (e.g. a request that isn't in the catalog): drop it rather than retry forever.
                pending = pending.slice(1)
                writeMarker()
                emitQueue({ phase: "error", message: "This recommendation couldn't be saved: " + (r.message ?? "rejected") })
                continue
            }
            retry = 0
            results[attemptKeyOf(submission)] = r.value!.attempt
            pending = pending.slice(1)
            changed = true
            writeMarker()
            emitQueue({ phase: pending.length ? "saving" : "idle", message: null })
        }
        if (changed) await refreshSavedLedger()
    } finally {
        flushing = false
    }
    if (flushAgain) {
        flushAgain = false
        void flush()
    }
}

function scheduleRetry() {
    if (retryTimer) return
    const wait = RETRY_MS[Math.min(retry, RETRY_MS.length - 1)]
    retry++
    retryTimer = setTimeout(() => {
        retryTimer = null
        void flush()
    }, wait)
}

/** Re-reads the saved earnings and history from Convex. */
export async function refreshSavedLedger(): Promise<void> {
    if (!started) return
    const r = await callAuthed<SavedLedger | null>("query", "recommendations:getMyLedger")
    if (r.ok) emit({ ledger: r.value ?? { earned: 0, transactions: [], attempts: [], completedRequests: [] }, ledgerLoaded: true })
    else if ((r.network || r.unauthenticated) && !ledgerTimer) {
        // Offline when the page opened: keep trying so the saved balance appears once back online.
        ledgerTimer = setTimeout(() => {
            ledgerTimer = null
            void refreshSavedLedger()
        }, 5000)
    }
}
