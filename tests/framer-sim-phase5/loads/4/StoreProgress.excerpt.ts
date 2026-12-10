// Verbatim excerpt of Framer Game/StoreProgress.tsx (tutorial, request, Phase 4 saved inventory and Phase 5 garden/room parts),
// with the other LocalProgress fields reduced to one opaque field and imports adapted for Node.
import { recordProgressEvent, startProgressSync, type TutorialSnapshot } from "./ProgressSync.tsx.ts"
import { getRewardSyncState, onRewardSyncChange, savedMode, startRewardSync } from "./RewardSync.tsx.ts"

const KEY = "glossier-play:local-progress"
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface AcceptedRequest {
    scenario: string
    customer: string
    scenarioName: string
}
interface LocalProgress {
    tutorialDone: string[]
    tutorialSkipped: boolean
    acceptedRequest: AcceptedRequest | null
    purchases: Array<{ supply: string }>
    used: Array<{ supply: string }>
    other?: string
}
const EMPTY: LocalProgress = { tutorialDone: [], tutorialSkipped: false, acceptedRequest: null, purchases: [], used: [] }

function strings(value: unknown, max = 50): string[] {
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 200).slice(0, max) : []
}
function slug(value: unknown): string | null {
    return typeof value === "string" && value.length <= 120 && SLUG.test(value) ? value : null
}
export function parseAcceptedRequest(raw: unknown): AcceptedRequest | null {
    if (!raw || typeof raw !== "object") return null
    const data = raw as any
    const scenario = slug(data.scenario)
    const customer = slug(data.customer)
    if (!scenario || !customer) return null
    const scenarioName = typeof data.scenarioName === "string" ? data.scenarioName.trim().slice(0, 200) : ""
    return { scenario, customer, scenarioName }
}
function load(): LocalProgress {
    try {
        const d = JSON.parse((globalThis as any).window.sessionStorage.getItem(KEY) ?? "null") ?? {}
        return { ...d, tutorialDone: strings(d.tutorialDone).filter((s) => SLUG.test(s)), tutorialSkipped: d.tutorialSkipped === true, acceptedRequest: parseAcceptedRequest(d.acceptedRequest), purchases: Array.isArray(d.purchases) ? d.purchases : [], used: Array.isArray(d.used) ? d.used : [] }
    } catch {
        return { ...EMPTY }
    }
}

let progress: LocalProgress | null = null

function current(): LocalProgress {
    if (progress === null) {
        progress = load()
        // Start after this render; the sync never runs on the canvas.
        if (typeof window !== "undefined")
            queueMicrotask(() => {
                startProgressSync({ snapshot: tutorialSnapshot, adopt: adoptTutorialSnapshot })
                startRewardSync()
                onRewardSyncChange(onSavedLedgerChange)
                onSavedLedgerChange()
            })
    }
    return progress
}

function tutorialSnapshot(): TutorialSnapshot {
    const p = current()
    return { tutorialDone: [...p.tutorialDone], tutorialSkipped: p.tutorialSkipped, acceptedRequest: p.acceptedRequest }
}

function adoptTutorialSnapshot(snapshot: TutorialSnapshot) {
    update({
        tutorialDone: strings(snapshot.tutorialDone).filter((s) => SLUG.test(s)),
        tutorialSkipped: snapshot.tutorialSkipped === true,
        acceptedRequest: parseAcceptedRequest(snapshot.acceptedRequest),
    })
}

function update(patch: Partial<LocalProgress>) {
    progress = { ...current(), ...patch }
    try {
        ;(globalThis as any).window.sessionStorage.setItem(KEY, JSON.stringify(progress))
    } catch {}
}

export function getProgress(): LocalProgress {
    return current()
}

export function acceptCustomerRequest(request: AcceptedRequest): boolean {
    const parsed = parseAcceptedRequest(request)
    if (!parsed) return false
    update({ acceptedRequest: parsed })
    recordProgressEvent({ type: "acceptRequest", ...parsed })
    return true
}

export function completeTutorialStep(id: string) {
    if (current().tutorialDone.includes(id)) return
    update({ tutorialDone: [...current().tutorialDone, id] })
    recordProgressEvent({ type: "completeStep", step: id })
}

export function skipTutorial() {
    update({ tutorialSkipped: true })
    recordProgressEvent({ type: "skip" })
}

export function restartTutorial() {
    update({ tutorialDone: [], tutorialSkipped: false, acceptedRequest: null })
    recordProgressEvent({ type: "restart" })
}

export function noteCurrentTutorialStep(id: string | null) {
    if (id === null || SLUG.test(id)) recordProgressEvent({ type: "setCurrentStep", step: id })
}

const listeners = new Set<() => void>()

// ---------- Saved inventory (Phase 4) ----------

/** Supply units bought and saved in Convex, by Supply identifier. */
let savedInventory: Record<string, number> = {}
let seenLedger: unknown = null
/** Phase 5: the Seed Packet chosen for planting (a selection in this tab only; nothing is used up). */
let preparedSeed: string | null = null

function onSavedLedgerChange() {
    const ledger = getRewardSyncState().ledger
    if (ledger === seenLedger) return
    seenLedger = ledger
    savedInventory = ledger ? Object.fromEntries(ledger.inventory.map((i) => [i.supply, i.quantity])) : {}
    // A new object so pages re-render: shop availability and inventory read the saved ledger.
    progress = { ...current() }
    listeners.forEach((listener) => listener())
}

export function purchasedCounts(p: LocalProgress): Record<string, number> {
    if (savedMode()) return { ...savedInventory }
    const counts: Record<string, number> = {}
    for (const purchase of p.purchases) counts[purchase.supply] = (counts[purchase.supply] ?? 0) + 1
    return counts
}

export function inventoryCounts(p: LocalProgress): Record<string, number> {
    if (savedMode()) return { ...savedInventory }
    const counts = purchasedCounts(p)
    for (const use of p.used) if (counts[use.supply] !== undefined) counts[use.supply]--
    for (const key of Object.keys(counts)) if (counts[key] <= 0) delete counts[key]
    return counts
}

// ---------- Phase 5 + 6 (verbatim) ----------
const EMPTY_GARDEN = { stage: "empty", seed: null, plantedWith: null, bloomed: 0 } as any

export function gardenOf(p: any): any {
    if (!savedMode()) return p.garden
    const planting = getRewardSyncState().ledger?.garden.planting ?? null
    if (planting && (planting.status === "growing" || planting.status === "complete")) return { stage: planting.stage, seed: planting.seed, plantedWith: planting.id, bloomed: 0 }
    if (preparedSeed) return { stage: "prepared", seed: preparedSeed, plantedWith: null, bloomed: 0 }
    return EMPTY_GARDEN
}

export function setPreparedSeed(seed: string | null) {
    if (seed !== null && !SLUG.test(seed)) return
    preparedSeed = seed
    progress = { ...current() }
    listeners.forEach((listener) => listener())
}

export function isRoomUnlocked(p: any, unlockRequirement: string): boolean {
    if (savedMode()) {
        const text = unlockRequirement.trim()
        return getRewardSyncState().ledger?.rooms.some((room) => room.open && room.unlockRequirement.trim() === text) ?? false
    }
    return p.previewUnlockAll === true
}

export function setPreviewUnlockAll(value: boolean) {
    update({ previewUnlockAll: value } as any)
}
