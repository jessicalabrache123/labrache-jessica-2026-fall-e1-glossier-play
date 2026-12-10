import { useSyncExternalStore } from "react"

/**
 * TEMPORARY local progress for the prototype (this browser tab only, sessionStorage).
 * Nothing here is saved to an account, awards currency, or permanently unlocks a room.
 * Supplies Shop purchases only spend PREVIEW coins and fill a temporary inventory.
 * Garden Studio planting uses up inventory (never coins) and keeps one temporary plot.
 * Replace with Convex-backed player progress later.
 */

const KEY = "glossier-play:local-progress"
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** A customer request accepted on /customer-request (existing CMS identifiers, never copied data). */
export interface AcceptedRequest {
    /** Customer Scenarios "Scenario Identifier". */
    scenario: string
    /** Customers "Customer Identifier" of the scenario's Customer reference. */
    customer: string
    /** Customer Scenarios "Scenario name", for display only. */
    scenarioName: string
}

export interface LocalProgress {
    /** Tutorial Steps CMS identifiers the player has completed on this tab. */
    tutorialDone: string[]
    tutorialSkipped: boolean
    /** Names of Customer Scenarios completed successfully (preview only, from Customer Outcome). */
    completedScenarios: string[]
    /** Prototype switch: show every room as unlocked. */
    previewUnlockAll: boolean
    /** Product Identifier last selected for Makeup Try-On. */
    tryOnProduct: string | null
    /** The customer request the player has accepted (the current customer task). */
    acceptedRequest: AcceptedRequest | null
    /** Recommendations evaluated on /customer-outcome in this tab (identifiers only; names and rewards stay in the CMS). */
    recommendations: RecommendationRecord[]
    /** Supplies Shop purchases in this tab (temporary inventory; each entry is one unit). */
    purchases: PurchaseRecord[]
    /** Supplies used up in this tab (one entry per unit). Inventory = purchases − used. */
    used: UsedSupplyRecord[]
    /** The Garden Studio planting pot (temporary). */
    garden: GardenPlot
}

export type RecommendationResult = "success" | "failure"

/** One evaluated Try-On submission. The id is derived from the submission, so re-reading it never adds a second entry. */
export interface RecommendationRecord {
    id: string
    /** Customer Scenarios "Scenario Identifier". */
    scenario: string
    /** Products "Product Identifier". */
    product: string
    result: RecommendationResult
    /** Strongest applied layer (0–100). */
    peakIntensity: number
    /** When the look was submitted (ms since epoch). */
    at: number
}

const MAX_RECOMMENDATIONS = 50

/** One Supplies Shop purchase (one unit). The price is copied from the Supplies CMS when bought. */
export interface PurchaseRecord {
    id: string
    /** Supplies "Supply identifier". */
    supply: string
    /** Coins spent on this unit. */
    price: number
    /** When it was bought (ms since epoch). */
    at: number
}

/** One unit of a supply used up (e.g. a Seed Packet planted in the Garden Studio). */
export interface UsedSupplyRecord {
    id: string
    supply: string
    /** What used it, e.g. "garden". */
    by: string
    at: number
}

/**
 * Garden Studio pot. Deterministic stages, no timers:
 * empty → prepared (seed chosen) → planted (seed used) → sprout → bud → bloom (one watering each).
 */
export type GardenStage = "empty" | "prepared" | "planted" | "sprout" | "bud" | "bloom"
export const GARDEN_STAGES: GardenStage[] = ["empty", "prepared", "planted", "sprout", "bud", "bloom"]

export interface GardenPlot {
    stage: GardenStage
    /** Supply identifier of the chosen or planted seed. */
    seed: string | null
    /** The used-supply record of the planted seed (links the plant to exactly one Seed Packet). */
    plantedWith: string | null
    /** Plants grown to bloom in this tab. */
    bloomed: number
}

export const EMPTY_GARDEN: GardenPlot = { stage: "empty", seed: null, plantedWith: null, bloomed: 0 }

/** Prototype cap; further purchases are refused (never trimmed, so spent coins can't silently come back). */
export const MAX_PURCHASES = 200

const EMPTY: LocalProgress = {
    tutorialDone: [],
    tutorialSkipped: false,
    completedScenarios: [],
    previewUnlockAll: false,
    tryOnProduct: null,
    acceptedRequest: null,
    recommendations: [],
    purchases: [],
    used: [],
    garden: EMPTY_GARDEN,
}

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

export function recommendationId(submittedAt: number, scenario: string, product: string): string {
    return Math.round(submittedAt) + ":" + scenario + ":" + product
}

export function parseRecommendation(raw: unknown): RecommendationRecord | null {
    if (!raw || typeof raw !== "object") return null
    const data = raw as any
    const scenario = slug(data.scenario)
    const product = slug(data.product)
    if (!scenario || !product) return null
    if (data.result !== "success" && data.result !== "failure") return null
    const peak = data.peakIntensity
    if (typeof peak !== "number" || !Number.isFinite(peak) || peak < 0 || peak > 100) return null
    const at = data.at
    if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null
    const id = recommendationId(at, scenario, product)
    if (data.id !== id) return null
    return { id, scenario, product, result: data.result, peakIntensity: Math.round(peak), at: Math.round(at) }
}

function parseRecommendations(value: unknown): { records: RecommendationRecord[]; ignored: number } {
    if (!Array.isArray(value)) return { records: [], ignored: value === undefined ? 0 : 1 }
    const seen = new Set<string>()
    const records: RecommendationRecord[] = []
    let ignored = 0
    for (const raw of value.slice(-MAX_RECOMMENDATIONS)) {
        const record = parseRecommendation(raw)
        if (!record) ignored++
        else if (!seen.has(record.id)) {
            seen.add(record.id)
            records.push(record)
        }
    }
    return { records, ignored }
}

export function parsePurchase(raw: unknown): PurchaseRecord | null {
    if (!raw || typeof raw !== "object") return null
    const data = raw as any
    const supply = slug(data.supply)
    if (!supply) return null
    const price = data.price
    if (typeof price !== "number" || !Number.isInteger(price) || price <= 0 || price > 100000) return null
    const at = data.at
    if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null
    if (typeof data.id !== "string" || data.id.length === 0 || data.id.length > 200) return null
    return { id: data.id, supply, price, at: Math.round(at) }
}

function parsePurchases(value: unknown): PurchaseRecord[] {
    if (!Array.isArray(value)) return []
    const seen = new Set<string>()
    const records: PurchaseRecord[] = []
    for (const raw of value.slice(0, MAX_PURCHASES)) {
        const record = parsePurchase(raw)
        if (record && !seen.has(record.id)) {
            seen.add(record.id)
            records.push(record)
        }
    }
    return records
}

function parseUsed(value: unknown): UsedSupplyRecord[] {
    if (!Array.isArray(value)) return []
    const seen = new Set<string>()
    const records: UsedSupplyRecord[] = []
    for (const raw of value.slice(0, MAX_PURCHASES)) {
        if (!raw || typeof raw !== "object") continue
        const data = raw as any
        const supply = slug(data.supply)
        const by = slug(data.by)
        if (!supply || !by || typeof data.id !== "string" || data.id.length === 0 || data.id.length > 200 || seen.has(data.id)) continue
        if (typeof data.at !== "number" || !Number.isFinite(data.at) || data.at <= 0) continue
        seen.add(data.id)
        records.push({ id: data.id, supply, by, at: Math.round(data.at) })
    }
    return records
}

export function parseGarden(raw: unknown, used: UsedSupplyRecord[]): GardenPlot {
    if (!raw || typeof raw !== "object") return EMPTY_GARDEN
    const data = raw as any
    const bloomed = Number.isInteger(data.bloomed) && data.bloomed >= 0 && data.bloomed < 10000 ? data.bloomed : 0
    const stage: GardenStage = GARDEN_STAGES.includes(data.stage) ? data.stage : "empty"
    const seed = slug(data.seed)
    if (stage === "empty" || !seed) return { ...EMPTY_GARDEN, bloomed }
    if (stage === "prepared") return { stage, seed, plantedWith: null, bloomed }
    // Planted stages must point at the Seed Packet they used up; otherwise the save is inconsistent.
    const plantedWith = typeof data.plantedWith === "string" && used.some((u) => u.id === data.plantedWith) ? data.plantedWith : null
    if (!plantedWith) return { ...EMPTY_GARDEN, bloomed }
    return { stage, seed, plantedWith, bloomed }
}

/** Entries dropped while loading because they were malformed or tampered with (shown by the Store Ledger). */
let ignoredOnLoad = 0
export function ignoredRecommendationCount(): number {
    return ignoredOnLoad
}

export function parseProgress(raw: unknown): LocalProgress {
    if (!raw || typeof raw !== "object") return { ...EMPTY }
    const data = raw as any
    const { records, ignored } = parseRecommendations(data.recommendations)
    ignoredOnLoad = ignored
    return {
        tutorialDone: strings(data.tutorialDone).filter((s) => SLUG.test(s)),
        tutorialSkipped: data.tutorialSkipped === true,
        completedScenarios: strings(data.completedScenarios),
        previewUnlockAll: data.previewUnlockAll === true,
        tryOnProduct: slug(data.tryOnProduct),
        acceptedRequest: parseAcceptedRequest(data.acceptedRequest),
        recommendations: records,
        purchases: parsePurchases(data.purchases),
        used: parseUsed(data.used),
        garden: parseGarden(data.garden, parseUsed(data.used)),
    }
}

function load(): LocalProgress {
    if (typeof window === "undefined") return { ...EMPTY }
    try {
        return parseProgress(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null"))
    } catch {
        ignoredOnLoad = window.sessionStorage.getItem(KEY) !== null ? 1 : 0
        return { ...EMPTY }
    }
}

let progress: LocalProgress | null = null
const listeners = new Set<() => void>()

function current(): LocalProgress {
    if (progress === null) progress = load()
    return progress
}

function update(patch: Partial<LocalProgress>) {
    progress = { ...current(), ...patch }
    try {
        window.sessionStorage.setItem(KEY, JSON.stringify(progress))
    } catch {
        // storage unavailable: progress still lasts for client-side navigation
    }
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function useProgress(): LocalProgress {
    return useSyncExternalStore(subscribe, current, () => EMPTY)
}

export function getProgress(): LocalProgress {
    return current()
}

// ---------- Try-on product ----------

export function rememberTryOnProduct(slug: string) {
    if (!SLUG.test(slug) || current().tryOnProduct === slug) return
    update({ tryOnProduct: slug })
}

export function forgetTryOnProduct() {
    if (current().tryOnProduct !== null) update({ tryOnProduct: null })
}

// ---------- Customer request ----------

/** Accepts a customer request; returns false (and changes nothing) for malformed identifiers. */
export function acceptCustomerRequest(request: AcceptedRequest): boolean {
    const parsed = parseAcceptedRequest(request)
    if (!parsed) return false
    update({ acceptedRequest: parsed })
    return true
}

export function clearCustomerRequest() {
    if (current().acceptedRequest !== null) update({ acceptedRequest: null })
}

export function isRequestAccepted(p: LocalProgress, scenarioSlug: string | null | undefined): boolean {
    return Boolean(scenarioSlug) && p.acceptedRequest?.scenario === scenarioSlug
}

// ---------- Recommendations (Customer Outcome) ----------

/**
 * Logs an evaluated recommendation once. Refreshing or revisiting /customer-outcome
 * re-reads the same submission, which maps to the same id, so nothing is added twice.
 * Returns true only when a new entry was added.
 */
export function recordRecommendation(input: { scenario: string; product: string; result: RecommendationResult; peakIntensity: number; submittedAt: number }): boolean {
    const record = parseRecommendation({
        id: recommendationId(input.submittedAt, input.scenario, input.product),
        scenario: input.scenario,
        product: input.product,
        result: input.result,
        peakIntensity: input.peakIntensity,
        at: input.submittedAt,
    })
    if (!record || current().recommendations.some((r) => r.id === record.id)) return false
    update({ recommendations: [...current().recommendations, record].slice(-MAX_RECOMMENDATIONS) })
    return true
}

// ---------- Supplies Shop (purchases & inventory) ----------

let purchaseSeq = 0

/**
 * Adds one purchased unit. Only Game/SuppliesShop.tsx calls this, after it has
 * checked the unlocks and the shared Store Ledger balance. Returns null when refused.
 */
export function addPurchase(supply: string, price: number): PurchaseRecord | null {
    const at = Date.now()
    purchaseSeq++
    const record = parsePurchase({ id: at + ":" + supply + ":" + purchaseSeq, supply, price, at })
    const purchases = current().purchases
    if (!record || purchases.length >= MAX_PURCHASES || purchases.some((p) => p.id === record.id)) return null
    update({ purchases: [...purchases, record] })
    return record
}

/** Coins spent in the Supplies Shop in this tab. */
export function spentCoins(p: LocalProgress): number {
    return p.purchases.reduce((sum, purchase) => sum + purchase.price, 0)
}

/** Units bought per Supply identifier. */
export function purchasedCounts(p: LocalProgress): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const purchase of p.purchases) counts[purchase.supply] = (counts[purchase.supply] ?? 0) + 1
    return counts
}

/** Units on hand per Supply identifier (temporary inventory): bought minus used. Zero counts are omitted. */
export function inventoryCounts(p: LocalProgress): Record<string, number> {
    const counts = purchasedCounts(p)
    for (const use of p.used) if (counts[use.supply] !== undefined) counts[use.supply]--
    for (const key of Object.keys(counts)) if (counts[key] <= 0) delete counts[key]
    return counts
}

// ---------- Garden Studio ----------

let useSeq = 0

/** Writes the garden plot. Only Game/GardenStudio.tsx calls this, after its own checks. */
export function setGardenPlot(garden: GardenPlot) {
    update({ garden })
}

/**
 * Uses up one unit of `supply` and moves the plot to "planted" in ONE write,
 * so a seed is never used without a plant (or planted twice). Returns false when refused.
 */
export function plantFromInventory(supply: string): boolean {
    const p = current()
    if (p.garden.stage !== "prepared" || p.garden.seed !== supply) return false
    if ((inventoryCounts(p)[supply] ?? 0) < 1 || p.used.length >= MAX_PURCHASES) return false
    const at = Date.now()
    useSeq++
    const record: UsedSupplyRecord = { id: at + ":" + supply + ":garden:" + useSeq, supply, by: "garden", at }
    update({
        used: [...p.used, record],
        garden: { stage: "planted", seed: supply, plantedWith: record.id, bloomed: p.garden.bloomed },
    })
    return true
}

// ---------- Rooms ----------

export function recordScenarioSuccess(scenarioName: string) {
    const name = scenarioName.trim()
    if (!name || current().completedScenarios.includes(name)) return
    update({ completedScenarios: [...current().completedScenarios, name] })
}

export function setPreviewUnlockAll(value: boolean) {
    update({ previewUnlockAll: value })
}

/** A room is (preview-)unlocked when its CMS Unlock requirement names a scenario completed on this tab. */
export function isRoomUnlocked(p: LocalProgress, unlockRequirement: string): boolean {
    if (p.previewUnlockAll) return true
    const requirement = unlockRequirement.toLowerCase()
    return requirement.length > 0 && p.completedScenarios.some((name) => requirement.includes(name.toLowerCase()))
}

export function resetLocalProgress() {
    update({ ...EMPTY })
}

// ---------- Tutorial ----------

export interface TutorialStepInfo {
    id: string
    number: number
    target: string
}

/** Objects on this page that a tutorial step can point at ("service bell", "product shelf", ...). */
export function tutorialSequence(steps: TutorialStepInfo[], objects: string[]): Array<TutorialStepInfo & { object: string }> {
    return steps
        .map((step) => ({ ...step, object: objects.find((o) => step.target.toLowerCase().includes(o.toLowerCase())) ?? "" }))
        .filter((step) => step.object !== "")
        .sort((a, b) => a.number - b.number)
}

export function currentTutorialStep(p: LocalProgress, steps: TutorialStepInfo[], objects: string[]) {
    if (p.tutorialSkipped) return null
    return tutorialSequence(steps, objects).find((step) => !p.tutorialDone.includes(step.id)) ?? null
}

export function completeTutorialStep(id: string) {
    if (current().tutorialDone.includes(id)) return
    update({ tutorialDone: [...current().tutorialDone, id] })
}

export function skipTutorial() {
    update({ tutorialSkipped: true })
}

/** Starts the tutorial over, including its customer task (the accepted request). */
export function restartTutorial() {
    update({ tutorialDone: [], tutorialSkipped: false, acceptedRequest: null })
}
