import { useSyncExternalStore } from "react"
import { normalizeSlug } from "../Overrides/TryOnRoute.tsx"
import type { Area, GameProduct, Layer, LipStyle } from "./TryOnGameStore.tsx"

/**
 * Customer Outcome: hand-off of a finished look from /makeup-try-on to
 * /customer-outcome, and the deterministic evaluation against the Customer
 * Scenarios CMS. Local game state only. Nothing here is saved to an account.
 */

// ---------- Session hand-off (Try-On -> Outcome) ----------

export const SESSION_KEY = "glossier-play:outcome-session"
const SESSION_VERSION = 1
const AREAS: Area[] = ["cheeks", "lips", "brows", "lashes", "glow"]
const LIP_STYLES: LipStyle[] = ["tint", "liner", "balm"]

export interface OutcomeSession {
    version: 1
    scenarioSlug: string
    productSlug: string
    layers: Layer[]
    submittedAt: number
}

export type SessionProblem = "missing" | "malformed"

let memorySession: OutcomeSession | null = null

function isIntensity(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
}

function parseLayer(raw: any, index: number): Layer | null {
    if (!raw || typeof raw !== "object") return null
    if (!AREAS.includes(raw.area) || !LIP_STYLES.includes(raw.lipStyle)) return null
    if (!isIntensity(raw.intensity) || typeof raw.color !== "string" || !/^#[0-9a-f]{6}$/i.test(raw.color)) return null
    if (typeof raw.productName !== "string" || typeof raw.glossy !== "boolean") return null
    return {
        id: index + 1,
        productName: raw.productName.slice(0, 120),
        area: raw.area,
        color: raw.color,
        lipStyle: raw.lipStyle,
        glossy: raw.glossy,
        intensity: Math.round(raw.intensity),
    }
}

/** Strict parser: anything unexpected yields null (treated as "no valid session"). */
export function parseSession(raw: unknown): OutcomeSession | null {
    if (!raw || typeof raw !== "object") return null
    const data = raw as any
    if (data.version !== SESSION_VERSION) return null
    const scenarioSlug = normalizeSlug(data.scenarioSlug)
    const productSlug = normalizeSlug(data.productSlug)
    if (!scenarioSlug || !productSlug || !Array.isArray(data.layers) || data.layers.length === 0 || data.layers.length > 50) return null
    const layers = data.layers.map(parseLayer)
    if (layers.some((layer: Layer | null) => layer === null)) return null
    if (typeof data.submittedAt !== "number" || !Number.isFinite(data.submittedAt)) return null
    return { version: 1, scenarioSlug, productSlug, layers, submittedAt: data.submittedAt }
}

/** Built by "Submit Look to Customer" from the live game state. */
export function buildSession(scenarioSlug: string | null | undefined, product: GameProduct | null, layers: Layer[]): OutcomeSession | null {
    return parseSession({
        version: SESSION_VERSION,
        scenarioSlug,
        productSlug: product?.slug,
        layers,
        submittedAt: Date.now(),
    })
}

export function saveSession(session: OutcomeSession) {
    memorySession = session
    try {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    } catch {
        // storage unavailable: the in-memory copy still covers client-side navigation
    }
}

export function loadSession(): { session: OutcomeSession | null; problem: SessionProblem | null } {
    let raw: unknown = memorySession
    let found = memorySession !== null
    if (!found) {
        try {
            const text = window.sessionStorage.getItem(SESSION_KEY)
            if (text !== null) {
                found = true
                raw = JSON.parse(text)
            }
        } catch {
            raw = null
        }
    }
    if (!found) return { session: null, problem: "missing" }
    const session = parseSession(raw)
    return session ? { session, problem: null } : { session: null, problem: "malformed" }
}

/** Forget the hand-off. The current view stays until the next visit re-reads it (no flash before navigating). */
export function clearSession() {
    memorySession = null
    try {
        window.sessionStorage.removeItem(SESSION_KEY)
    } catch {
        // ignore
    }
}

// ---------- Rules from the Customer Scenarios CMS ----------

/** Why a CMS value couldn't be used (reported to the player, never replaced by a guess). */
export type DataIssue = "missing" | "invalid"

export interface ScenarioRules {
    slug: string
    name: string
    /** Product Identifiers from the scenario's "product match" field. */
    matchSlugs: string[]
    /** "Matching keywords", comma separated. */
    keywords: string[]
    /** "Desired finish", comma separated. */
    desiredFinish: string[]
    /** "Maximum Intensity" (0–100). null when missing or invalid; see maxIntensityIssue. */
    maxIntensity: number | null
    maxIntensityIssue: DataIssue | null
    /** "Minimum Intensity" (0–100). null when not set: no lower limit. */
    minIntensity?: number | null
}

/** Reads the bound "Minimum Intensity" text. Blank or not a whole number 0–100 means no lower limit. */
export function parseMinIntensity(text: string | null | undefined): number | null {
    const raw = (text ?? "").trim()
    if (raw === "") return null
    const value = Number(raw)
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : null
}

export function splitList(text: string | null | undefined): string[] {
    if (!text) return []
    const seen = new Set<string>()
    for (const part of text.split(",")) {
        const value = part.trim().toLowerCase().replace(/\s+/g, " ")
        if (value) seen.add(value)
    }
    return [...seen]
}

/**
 * Reads the bound "Maximum Intensity" text. Framer shows a blank Number field
 * as its default 0, so 0 counts as "not set" (a limit of 0 would reject every look).
 * Values outside 1–100 or non-numbers are "invalid". Neither is replaced by an assumed limit.
 */
export function parseMaxIntensity(text: string | null | undefined): { value: number | null; issue: DataIssue | null } {
    const raw = (text ?? "").trim()
    if (raw === "") return { value: null, issue: "missing" }
    const value = Number(raw)
    if (!Number.isFinite(value)) return { value: null, issue: "invalid" }
    if (value === 0) return { value: null, issue: "missing" }
    if (value < 0 || value > 100) return { value: null, issue: "invalid" }
    return { value, issue: null }
}

function escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** Scenario phrases that appear as whole words in the product's CMS text. */
export function matchingPhrases(phrases: string[], productText: string): string[] {
    const text = productText.toLowerCase()
    return phrases.filter((phrase) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(phrase)}($|[^a-z0-9])`).test(text))
}

// ---------- Evaluation ----------

export type CheckStatus = "pass" | "fail" | "not-evaluated" | "info"

export interface Check {
    id: "product" | "intensity" | "finish" | "keywords"
    status: CheckStatus
    title: string
    detail: string
}

/** Specific, game-side explanation of a declined look (the CMS Failure Message stays general dialogue). */
export interface FailureReason {
    kind: "product-mismatch" | "excessive-intensity" | "too-subtle" | "finish-mismatch" | "missing-product-match"
    message: string
}

export interface Evaluation {
    result: "success" | "failure"
    peakIntensity: number
    checks: Check[]
    /** Empty on success. Ordered: deciding reasons first, then contributing notes. */
    reasons: FailureReason[]
}

export function peakIntensity(layers: Layer[]): number {
    return layers.reduce((max, layer) => Math.max(max, layer.intensity), 0)
}

/**
 * Deterministic and CMS-driven. A recommendation succeeds only when:
 *  1. the product is linked in the scenario's "product match" field, and
 *  2. the strongest applied layer is at or below the scenario's "Maximum Intensity".
 *     When Maximum Intensity is missing/invalid the check is "not evaluated": no limit is assumed.
 * "Desired finish" and "Matching keywords" are reported, not scored: the curated product match
 * already includes products with other finishes (e.g. Cloud Paint is "Dewy"). A finish
 * mismatch is named only as a contributing reason when the product itself doesn't match.
 */
export function evaluate(session: OutcomeSession, rules: ScenarioRules, product: GameProduct): Evaluation {
    // Rounded like the server (submitRecommendation), so both always agree at the boundaries.
    const peak = Math.round(peakIntensity(session.layers))
    const productText = [product.tags, product.finish, product.name].join(", ")
    const reasons: FailureReason[] = []

    // 1. Product match
    let productCheck: Check
    if (rules.matchSlugs.length === 0) {
        productCheck = {
            id: "product",
            status: "not-evaluated",
            title: "Product match",
            detail: "Not evaluated: this request has no products linked in its product match field.",
        }
        reasons.push({
            kind: "missing-product-match",
            message: `This request has no products linked in the CMS yet, so no recommendation can be accepted.`,
        })
    } else if (rules.matchSlugs.includes(product.slug)) {
        productCheck = { id: "product", status: "pass", title: "Product match", detail: `${product.name} is one of the products this request is looking for.` }
    } else {
        productCheck = { id: "product", status: "fail", title: "Product match", detail: `${product.name} isn't one of the products this request is looking for.` }
        reasons.push({ kind: "product-mismatch", message: `Wrong product: ${product.name} isn't one of the products ${rules.name || "this request"} is looking for.` })
    }

    // 2. Intensity
    let intensityCheck: Check
    if (rules.maxIntensity === null) {
        intensityCheck = {
            id: "intensity",
            status: "not-evaluated",
            title: "Intensity",
            detail:
                rules.maxIntensityIssue === "invalid"
                    ? `Intensity not evaluated: this request's Maximum Intensity in the CMS isn't a number from 1 to 100. Applied up to ${peak}.`
                    : `Intensity not evaluated: this request has no Maximum Intensity in the CMS. Applied up to ${peak}.`,
        }
    } else if (peak > rules.maxIntensity) {
        intensityCheck = { id: "intensity", status: "fail", title: "Intensity", detail: `Applied up to ${peak}; this request allows up to ${rules.maxIntensity}.` }
        reasons.push({ kind: "excessive-intensity", message: `Too intense: applied at ${peak}, above this request's maximum of ${rules.maxIntensity}.` })
    } else if (productCheck.status === "pass" && rules.minIntensity != null && peak < rules.minIntensity) {
        // Same order as the server: wrong product, then too intense, then too subtle (first one wins).
        intensityCheck = { id: "intensity", status: "fail", title: "Intensity", detail: `Applied up to ${peak}; this request needs at least ${rules.minIntensity}.` }
        reasons.push({ kind: "too-subtle", message: `Too subtle: applied at ${peak}, below this request's minimum of ${rules.minIntensity}.` })
    } else {
        intensityCheck = { id: "intensity", status: "pass", title: "Intensity", detail: rules.minIntensity != null ? `Applied up to ${peak}, within this request's range of ${rules.minIntensity}–${rules.maxIntensity}.` : `Applied up to ${peak}, within this request's maximum of ${rules.maxIntensity}.` }
    }

    // 3. Desired finish (reported, not scored)
    const finishes = matchingPhrases(rules.desiredFinish, productText)
    let finishCheck: Check
    if (rules.desiredFinish.length === 0 || !product.finish.trim()) {
        finishCheck = {
            id: "finish",
            status: "not-evaluated",
            title: "Desired finish",
            detail: rules.desiredFinish.length === 0 ? "Not compared: this request has no Desired finish in the CMS." : `Not compared: ${product.name} has no Finish in the CMS.`,
        }
    } else if (finishes.length > 0) {
        finishCheck = { id: "finish", status: "info", title: "Desired finish", detail: `Asked for ${rules.desiredFinish.join(", ")}; ${product.name} offers ${finishes.join(", ")}.` }
    } else {
        finishCheck = { id: "finish", status: "info", title: "Desired finish", detail: `Asked for ${rules.desiredFinish.join(", ")}; ${product.name} is ${product.finish}.` }
        if (productCheck.status === "fail") {
            reasons.push({ kind: "finish-mismatch", message: `Different finish: ${product.name} is ${product.finish}, but the request asked for ${rules.desiredFinish.join(", ")}.` })
        }
    }

    // 4. Matching keywords (reported, not scored)
    const keywords = matchingPhrases(rules.keywords, productText)
    const keywordCheck: Check =
        rules.keywords.length === 0
            ? { id: "keywords", status: "not-evaluated", title: "Matching keywords", detail: "Not compared: this request has no Matching keywords in the CMS." }
            : {
                  id: "keywords",
                  status: "info",
                  title: "Matching keywords",
                  detail: keywords.length > 0 ? `Shared with the request: ${keywords.join(", ")}.` : "No keywords shared with the request.",
              }

    const success = productCheck.status === "pass" && intensityCheck.status !== "fail"
    return { result: success ? "success" : "failure", peakIntensity: peak, checks: [productCheck, intensityCheck, finishCheck, keywordCheck], reasons: success ? [] : reasons }
}

// ---------- Outcome page store ----------

export type OutcomeStatus = "checking" | "no-session" | "invalid-session" | "invalid-product" | "invalid-scenario" | "ready"

export interface OutcomeState {
    visited: boolean
    resolved: boolean
    session: OutcomeSession | null
    problem: SessionProblem | null
    scenarios: Record<string, ScenarioRules>
    products: Record<string, GameProduct>
}

let state: OutcomeState = { visited: false, resolved: false, session: null, problem: null, scenarios: {}, products: {} }
const SERVER_STATE = state
const listeners = new Set<() => void>()

function setOutcome(patch: Partial<OutcomeState>) {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function useOutcome(): OutcomeState {
    return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE)
}

export function getOutcomeState(): OutcomeState {
    return state
}

/** Called once per visit to /customer-outcome: re-reads the hand-off. */
export function beginOutcomeVisit() {
    const { session, problem } = loadSession()
    setOutcome({ visited: true, resolved: false, session, problem })
}

/** After CMS lists have had a chance to register, missing data counts as invalid. */
export function resolveOutcomeVisit() {
    setOutcome({ resolved: true })
}

export function registerScenario(rules: ScenarioRules) {
    const current = state.scenarios[rules.slug]
    if (current && JSON.stringify(current) === JSON.stringify(rules)) return
    setOutcome({ scenarios: { ...state.scenarios, [rules.slug]: rules } })
}

export function registerProduct(product: GameProduct) {
    const current = state.products[product.slug]
    if (current && JSON.stringify(current) === JSON.stringify(product)) return
    setOutcome({ products: { ...state.products, [product.slug]: product } })
}

export function outcomeStatus(s: OutcomeState): OutcomeStatus {
    if (!s.visited) return "checking"
    if (!s.session) return s.problem === "malformed" ? "invalid-session" : "no-session"
    const hasProduct = Boolean(s.products[s.session.productSlug])
    const hasScenario = Boolean(s.scenarios[s.session.scenarioSlug])
    if (hasProduct && hasScenario) return "ready"
    if (!s.resolved) return "checking"
    return hasProduct ? "invalid-scenario" : "invalid-product"
}

export function currentEvaluation(s: OutcomeState): Evaluation | null {
    if (outcomeStatus(s) !== "ready" || !s.session) return null
    return evaluate(s.session, s.scenarios[s.session.scenarioSlug], s.products[s.session.productSlug])
}
