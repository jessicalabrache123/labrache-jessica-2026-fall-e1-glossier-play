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
 * Phase 4: Supplies Shop purchases (purchaseSupplyOnServer) and the saved
 * balance and inventory also live here, so the Store Ledger and the Supplies
 * Shop read one source. Old tab-local coins and purchases are no longer used.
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

export type RejectionReason = "wrong_product" | "too_intense" | "too_subtle"

const REASONS: readonly RejectionReason[] = ["wrong_product", "too_intense", "too_subtle"]

/** Servers deployed before rejection reasons return no reason: treat it as unknown (null). */
function withReason(attempt: SavedAttempt): SavedAttempt {
    const reason = (attempt as { reason?: unknown }).reason
    return { ...attempt, reason: attempt.result === "failure" && REASONS.includes(reason as RejectionReason) ? (reason as RejectionReason) : null }
}

export type SavedRewardStatus = "rewarded" | "already-rewarded" | "not-accepted" | "failed"

export interface SavedAttempt {
    attemptKey: string
    scenario: string
    customer: string
    product: string
    peakIntensity: number
    result: "success" | "failure"
    /** Why the customer declined, decided by the server (checked in this order). null when accepted. */
    reason: RejectionReason | null
    rewardStatus: SavedRewardStatus
    rewardAmount: number
    submittedAt: number
    attemptedAt: number
}

export type SavedSupplyStatus = "available" | "locked" | "coming-soon"

/** The player's saved economy (Convex). The Store Ledger and the Supplies Shop both read this one object. */
export interface SavedLedger {
    /** Coins earned from validated rewards. */
    earned: number
    /** Coins spent on Supplies Shop purchases. */
    spent: number
    /** The authoritative balance: earned − spent. */
    balance: number
    transactions: Array<{ scenario: string; scenarioName: string; amount: number; product: string; createdAt: number }>
    /** Newest first (up to 50). */
    purchases: Array<{ supply: string; supplyName: string; price: number; balanceAfter: number; createdAt: number }>
    inventory: Array<{ supply: string; supplyName: string; quantity: number }>
    /** Newest first (up to 50). */
    attempts: Array<SavedAttempt & { scenarioName: string }>
    completedRequests: Array<{ scenario: string; completedAt: number }>
    /** Whether the server will sell anything (Supplies Shop room requirement met). */
    shopOpen: boolean
    /** Price and status of every catalog supply for this player, decided by the server. */
    supplies: Array<{ slug: string; price: number; status: SavedSupplyStatus }>
    /** Phase 5: every room's unlock state (server-decided from completed requests). */
    rooms: Array<{ slug: string; name: string; unlockRequirement: string; open: boolean }>
    /** Phase 5: the Garden Studio pot. */
    garden: { open: boolean; planting: SavedPlanting | null }
    /** Development test coins included in earned and balance (dev deployment testing tools). */
    testCoins: number
    /** Development test coin grants, newest first (up to 50). */
    testCoinGrants: Array<{ amount: number; balanceAfter: number; createdAt: number }>
    /** Phase 6: harvested ingredients on hand (separate from supplies; never sold). */
    ingredients: Array<{ ingredient: string; name: string; quantity: number }>
    /** Phase 6: harvested plants, newest first (up to 50). */
    harvests: Array<{ seed: string; seedName: string; ingredient: string; ingredientName: string; quantity: number; harvestedAt: number }>
    /** Phase 7: Pigment Bench formulas (the server's trusted catalog). */
    formulas: SavedFormula[]
    /** Phase 7: the player's saved creations, newest first (all of them, up to creationLimit). */
    creations: SavedCreation[]
    /** Phase 7: most creations a player can keep. */
    creationLimit: number
}

export type ProductTypeId = "cheek-tint" | "lip-tint"

/** Phase 7: one Pigment Bench formula (product type + shade), from the trusted catalog. */
export interface SavedFormula {
    slug: string
    name: string
    productType: ProductTypeId
    /** Products CMS identifier of the base product (Cloud Paint, Ultralip). */
    baseProduct: string
    shadeName: string
    color: string
    ingredient: string
    ingredientQuantity: number
}

/** Phase 7: a saved formulation (player data, never in the CMS). */
export interface SavedCreation {
    id: string
    formula: string
    name: string
    productType: ProductTypeId
    baseProduct: string
    shadeName: string
    color: string
    ingredientsUsed: Array<{ ingredient: string; quantity: number }>
    createdAt: number
}

export type SavedGrowthStage = "planted" | "sprout" | "bud" | "bloom"

export interface SavedPlanting {
    id: string
    plot: string
    seed: string
    stage: SavedGrowthStage
    status: "growing" | "complete" | "cleared" | "harvested"
    plantedAt: number
    updatedAt: number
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

/** Notifies on every change (StoreProgress uses it for the saved inventory and shop state). */
export function onRewardSyncChange(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

/**
 * True in Preview / the live site: coins, purchases and inventory come from Convex.
 * False on the canvas, thumbnails and exports, where pages show their design-time samples.
 */
export function savedMode(): boolean {
    return USE_CONVEX && isPreviewOrLive()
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
        if (raw.results && typeof raw.results === "object") results = Object.fromEntries(Object.entries(raw.results as Record<string, SavedAttempt>).map(([k, a]) => [k, withReason(a)]))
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
            results[attemptKeyOf(submission)] = withReason(r.value!.attempt)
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

/**
 * "Try saving again" on the Outcome Card. A submission still waiting in this tab is sent now;
 * one the server refused is sent again with the SAME attempt key. The server records each key
 * once and returns the original result for repeats, so a retry can never pay a reward twice.
 */
export function retryRecommendation(input: RecommendationSubmission) {
    if (!started) return
    const submission = parseSubmission(input)
    if (!submission) return
    const key = attemptKeyOf(submission)
    if (results[key]) return
    if (retryTimer) {
        clearTimeout(retryTimer)
        retryTimer = null
    }
    if (pending.some((p) => attemptKeyOf(p) === key)) {
        emitQueue({ phase: "saving", message: null })
        void flush()
    } else submitRecommendationToConvex(submission)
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
/** When the newest successfully loaded ledger was requested. A stored request ID is reused only if no ledger loaded after its failure. */
let ledgerFreshAt = 0

export async function refreshSavedLedger(): Promise<void> {
    if (!started) return
    const startedAt = Date.now()
    const r = await callAuthed<SavedLedger | null>("query", "recommendations:getMyLedger")
    if (r.ok) {
        ledgerFreshAt = Math.max(ledgerFreshAt, startedAt)
        emit({ ledger: r.value ?? EMPTY_LEDGER, ledgerLoaded: true })
    }
    else if ((r.network || r.unauthenticated) && !ledgerTimer) {
        // Offline when the page opened: keep trying so the saved balance appears once back online.
        ledgerTimer = setTimeout(() => {
            ledgerTimer = null
            void refreshSavedLedger()
        }, 5000)
    }
}

/** A player with no save yet (nothing earned, shop closed until the server says otherwise). */
const EMPTY_LEDGER: SavedLedger = {
    earned: 0,
    spent: 0,
    balance: 0,
    transactions: [],
    purchases: [],
    inventory: [],
    attempts: [],
    completedRequests: [],
    shopOpen: false,
    supplies: [],
    rooms: [],
    garden: { open: false, planting: null },
    testCoins: 0,
    testCoinGrants: [],
    ingredients: [],
    harvests: [],
    formulas: [],
    creations: [],
    creationLimit: 100,
}

// ---------- Supplies Shop purchases (Phase 4) ----------

export type PurchaseStatus =
    | "purchased"
    | "already-processed"
    | "insufficient-funds"
    | "locked"
    | "coming-soon"
    | "shop-closed"
    | "busy"
    | "network"
    | "auth"
    | "error"

export interface PurchaseOutcome {
    status: PurchaseStatus
    supply: string
    /** Server price (null when the server wasn't reached). */
    price: number | null
    /** Units of this supply owned after the request. */
    quantity: number | null
    balance: number | null
    message: string | null
}

/** A purchase whose result never arrived. Retrying it reuses the same request ID, so it can't be charged twice. */
const UNRESOLVED_KEY = "glossier-play:convex-purchase:v1"
let purchaseInFlight = false

function readUnresolved(): { supply: string; requestId: string; failedAt?: number } | null {
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(UNRESOLVED_KEY) ?? "null")
        if (raw && typeof raw.supply === "string" && typeof raw.requestId === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(raw.requestId)) return raw
    } catch {}
    return null
}

function writeUnresolved(value: { supply: string; requestId: string; failedAt?: number } | null) {
    try {
        if (value) window.sessionStorage.setItem(UNRESOLVED_KEY, JSON.stringify(value))
        else window.sessionStorage.removeItem(UNRESOLVED_KEY)
    } catch {}
}

function newRequestId(): string {
    const c: any = typeof crypto !== "undefined" ? crypto : null
    if (c && typeof c.randomUUID === "function") return c.randomUUID()
    return "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12)
}

/**
 * Buys one unit of a supply. Sends only the Supply identifier and a request ID;
 * the server checks the price, availability, unlocks and balance. Resolves with
 * the server's answer (or a network/auth problem). Never throws.
 */
export async function purchaseSupplyOnServer(slug: string): Promise<PurchaseOutcome> {
    const none = { supply: slug, price: null, quantity: null, balance: null }
    startRewardSync()
    if (!started) return { status: "error", ...none, message: "Purchases are available in Preview." }
    if (purchaseInFlight) return { status: "busy", ...none, message: null }
    if (!SLUG.test(slug)) return { status: "error", ...none, message: "Unknown supply." }
    purchaseInFlight = true
    try {
        const unresolved = readUnresolved()
        // Reuse only for a retry: once a newer ledger has loaded, its result is already on screen.
        const requestId = unresolved && unresolved.supply === slug && ledgerFreshAt <= (typeof unresolved.failedAt === "number" ? unresolved.failedAt : 0) ? unresolved.requestId : newRequestId()
        writeUnresolved({ supply: slug, requestId })
        const r = await callAuthed<{ status: PurchaseStatus; supply: string; price: number; quantity: number; balance: number }>("mutation", "shop:purchaseSupply", {
            supply: slug,
            purchaseRequestId: requestId,
        })
        if (!r.ok) {
            // Unknown outcome: keep the request ID so a retry can't charge twice.
            if (r.network) {
                writeUnresolved({ supply: slug, requestId, failedAt: Date.now() })
                return { status: "network", ...none, message: r.message ?? "Network error" }
            }
            if (r.unauthenticated) return { status: "auth", ...none, message: r.message ?? "Not signed in" }
            writeUnresolved(null)
            return { status: "error", ...none, message: r.message ?? "Rejected" }
        }
        writeUnresolved(null)
        await refreshSavedLedger()
        const v = r.value!
        return { status: v.status, supply: v.supply, price: v.price, quantity: v.quantity, balance: v.balance, message: null }
    } finally {
        purchaseInFlight = false
    }
}

// ---------- Shared balance view (Store Ledger + Supplies Shop) ----------

export interface BalanceView {
    /** False on the canvas (design-time sample: zeros). */
    saved: boolean
    /** False until the saved ledger has loaded. */
    ready: boolean
    earned: number
    spent: number
    balance: number
    /** Supply units bought (saved inventory total). */
    bought: number
}

/** The one balance both coin purses show: always the saved Convex balance in Preview. */
export function balanceView(s: RewardSyncState): BalanceView {
    if (!savedMode()) return { saved: false, ready: true, earned: 0, spent: 0, balance: 0, bought: 0 }
    const l = s.ledger
    if (!l) return { saved: true, ready: false, earned: 0, spent: 0, balance: 0, bought: 0 }
    return { saved: true, ready: true, earned: l.earned, spent: l.spent, balance: l.balance, bought: l.inventory.reduce((n, i) => n + i.quantity, 0) }
}

// ---------- Garden Studio (Phase 5) ----------

export const GARDEN_PLOT = "starter-pot"

export type GardenActionStatus =
    | "planted"
    | "watered"
    | "harvested"
    | "already-processed"
    | "already-harvested"
    | "not-grown"
    | "no-ingredient"
    | "garden-closed"
    | "not-a-seed"
    | "no-seeds"
    | "pot-in-use"
    | "stale"
    | "grown"
    | "not-planted"
    | "busy"
    | "network"
    | "auth"
    | "error"

export interface GardenOutcome {
    status: GardenActionStatus
    /** The pot after the request (null when empty or the server wasn't reached). */
    planting: SavedPlanting | null
    /** Harvests only: what this plant gave (quantity) and how many the player now has (onHand). */
    ingredient?: GardenIngredient | null
    message: string | null
}

export interface GardenIngredient {
    slug: string
    name: string
    quantity: number
    onHand: number
}

/** A planting whose result never arrived: a retry reuses its request ID, so it can't use a second seed. */
const UNRESOLVED_PLANT_KEY = "glossier-play:convex-plant:v1"
let gardenInFlight = false

async function gardenCall<T extends { status: GardenActionStatus; planting?: SavedPlanting | null; ingredient?: GardenIngredient | null }>(path: string, args: Record<string, unknown>, onDefinite?: () => void): Promise<GardenOutcome> {
    startRewardSync()
    if (!started) return { status: "error", planting: null, message: "The garden saves in Preview." }
    if (gardenInFlight) return { status: "busy", planting: null, message: null }
    gardenInFlight = true
    try {
        const r = await callAuthed<T>("mutation", path, args)
        if (!r.ok) {
            if (r.network) return { status: "network", planting: null, message: r.message ?? "Network error" }
            if (r.unauthenticated) return { status: "auth", planting: null, message: r.message ?? "Not signed in" }
            onDefinite?.()
            await refreshSavedLedger()
            return { status: "error", planting: null, message: r.message ?? "Rejected" }
        }
        onDefinite?.()
        await refreshSavedLedger()
        return { status: r.value!.status, planting: r.value!.planting ?? null, ingredient: r.value!.ingredient ?? null, message: null }
    } finally {
        gardenInFlight = false
    }
}

/** Plants one Seed Packet in the pot. The server checks the unlock, the seed, your packets and the pot. */
export async function plantSeedOnServer(seed: string): Promise<GardenOutcome> {
    if (!SLUG.test(seed)) return { status: "not-a-seed", planting: null, message: null }
    let requestId = newRequestId()
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(UNRESOLVED_PLANT_KEY) ?? "null")
        if (raw && raw.seed === seed && typeof raw.requestId === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(raw.requestId) && ledgerFreshAt <= (typeof raw.failedAt === "number" ? raw.failedAt : 0)) requestId = raw.requestId
        window.sessionStorage.setItem(UNRESOLVED_PLANT_KEY, JSON.stringify({ seed, requestId }))
    } catch {}
    const outcome = await gardenCall("garden:plantSeed", { seed, plot: GARDEN_PLOT, plantRequestId: requestId }, () => {
        try {
            window.sessionStorage.removeItem(UNRESOLVED_PLANT_KEY)
        } catch {}
    })
    if (outcome.status === "network") {
        try {
            window.sessionStorage.setItem(UNRESOLVED_PLANT_KEY, JSON.stringify({ seed, requestId, failedAt: Date.now() }))
        } catch {}
    }
    return outcome
}

/** Waters once from the stage the page shows; the server moves the plant one stage at most. */
export function waterPlantOnServer(planting: string, fromStage: SavedGrowthStage): Promise<GardenOutcome> {
    return gardenCall("garden:waterPlant", { planting, fromStage })
}

/**
 * Harvests a bloomed plant (Phase 6). The server picks the ingredient and the
 * quantity from its trusted catalog, keeps the plant in history and frees the
 * pot. A plant is harvested once: a retry or another tab gets "already-harvested".
 */
export function harvestPlantOnServer(planting: string): Promise<GardenOutcome> {
    return gardenCall("garden:harvestPlant", { planting })
}
