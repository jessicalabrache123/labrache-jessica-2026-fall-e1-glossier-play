import { useSyncExternalStore } from "react"
import { rememberTryOnProduct } from "./StoreProgress.tsx"
import { readRequestedSlug as readRequestedProductSlug } from "../Overrides/TryOnRoute.tsx"

/**
 * Makeup Try-On mini-game: page-local state shared by the overrides,
 * the Intensity Slider and the Makeup Overlay. Nothing here is persisted.
 *
 * Product data always comes from the Products CMS (read from the selected
 * product card); this file only holds rules for interpreting that data.
 */

export type Area = "cheeks" | "lips" | "brows" | "lashes" | "glow"
export type LipStyle = "tint" | "liner" | "balm"

export interface GameProduct {
    slug: string
    name: string
    category: string
    shade: string
    finish: string
    tags: string
}

export type Target =
    | { kind: "apply"; area: Area; color: string; lipStyle: LipStyle; glossy: boolean; simplified: boolean }
    | { kind: "info"; reason: string }

export interface Layer {
    id: number
    productName: string
    area: Area
    color: string
    lipStyle: LipStyle
    glossy: boolean
    intensity: number
}

export interface Feedback {
    id: number
    tone: "success" | "neutral"
    message: string
}

export interface GameState {
    product: GameProduct | null
    intensity: number
    initialIntensity: number
    layers: Layer[]
    finished: boolean
    feedback: Feedback | null
}

// ---------- Intensity ----------

export const DEFAULT_INTENSITY = 50

export function clampIntensity(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_INTENSITY
    return Math.min(100, Math.max(0, Math.round(value)))
}

export type Tier = "Light" | "Medium" | "Bold"

/** Light 0–33, Medium 34–66, Bold 67–100 */
export function tierFor(value: number): Tier {
    if (value <= 33) return "Light"
    if (value <= 66) return "Medium"
    return "Bold"
}

// ---------- Interpreting CMS product data ----------

export const AREA_LABEL: Record<Area, string> = {
    cheeks: "cheeks",
    lips: "lips",
    brows: "brows",
    lashes: "lashes",
    glow: "skin (prep glow)",
}

const AREA_FALLBACK_COLOR: Record<Area, string> = {
    cheeks: "#E8738A",
    lips: "#C9566A",
    brows: "#5A3A2C",
    lashes: "#1B1718",
    glow: "#FFF4EA",
}

// Shade words -> pigment. Order matters ("Black Cherry" is berry, "Rose nude" is nude).
const SHADE_COLORS: Array<[RegExp, string]> = [
    [/cherry|berry|plum|wine/, "#7A1F3D"],
    [/black/, "#1B1718"],
    [/brown|brunette|auburn|taupe/, "#5A3A2C"],
    [/nude/, "#B9736A"],
    [/peach|apricot/, "#F08A6C"],
    [/coral/, "#F2715A"],
    [/rose/, "#C9566A"],
    [/pink/, "#E8738A"],
    [/red/, "#C2263A"],
    [/sheer|tint|clear/, "#D9707C"],
]

function shadeColor(shade: string, area: Area): string {
    const s = shade.toLowerCase()
    for (const [pattern, color] of SHADE_COLORS) if (pattern.test(s)) return color
    return AREA_FALLBACK_COLOR[area]
}

/** Decide where (and whether) a product can be applied, from its Category and Keyword tags. */
export function targetFor(product: GameProduct | null): Target | null {
    if (!product) return null
    const category = product.category.trim().toLowerCase()
    const words = `${product.tags} ${product.name}`.toLowerCase()
    const finish = product.finish.toLowerCase()
    const simplified = category === "set"

    let area: Area | null = null
    if (category === "skincare") area = "glow"
    else if (/mascara|lash/.test(words)) area = "lashes"
    else if (/brow/.test(words)) area = "brows"
    else if (/blush|cheek/.test(words)) area = "cheeks"
    else if (/\blip/.test(words)) area = "lips"

    if (!area) {
        return {
            kind: "info",
            reason: simplified
                ? `${product.name} bundles several products, so it can't be applied as one step yet. Try its pieces individually.`
                : `${product.name} doesn't map to a face area yet, so it can't be applied in this preview.`,
        }
    }

    const lipStyle: LipStyle = /liner|lip line/.test(words) ? "liner" : /balm/.test(words) ? "balm" : "tint"
    return {
        kind: "apply",
        area,
        color: shadeColor(product.shade, area),
        lipStyle,
        glossy: /gloss/.test(finish),
        simplified,
    }
}

// ---------- Selected-product detection (mirrors Overrides/TryOnOverrides.tsx) ----------

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    if (value.length === 0 || value.length > 120) return null
    return SLUG_PATTERN.test(value) ? value : null
}

/** Same source of truth as the product-selection overrides (?product= or a Select for Try-On hand-off). */
export function readRequestedSlug(): string | null {
    return readRequestedProductSlug()
}

// ---------- Store ----------

let state: GameState = {
    product: null,
    intensity: DEFAULT_INTENSITY,
    initialIntensity: DEFAULT_INTENSITY,
    layers: [],
    finished: false,
    feedback: null,
}
const SERVER_STATE = state
const listeners = new Set<() => void>()
let nextId = 1

function set(patch: Partial<GameState>) {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function useGame(): GameState {
    return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE)
}

let freshAttemptRequested = false

/** Retry / Choose Another Product / Continue: the next product selection starts a clean look. */
export function requestFreshAttempt() {
    freshAttemptRequested = true
}

export function selectProduct(product: GameProduct) {
    rememberTryOnProduct(product.slug) // lets the Flagship Store's Makeup Station reopen this product (local only)
    if (state.product?.slug === product.slug && !freshAttemptRequested) return
    const fresh = freshAttemptRequested
    freshAttemptRequested = false
    set({ product, layers: [], finished: false, feedback: null, ...(fresh ? { intensity: state.initialIntensity } : {}) })
}

/** Customer Outcome page: shows the submitted look on the portrait (also after a refresh). */
export function restoreLook(product: GameProduct, layers: Layer[]) {
    if (state.product?.slug === product.slug && state.layers === layers) return
    set({ product, layers, finished: true, feedback: null })
}

export function registerInitialIntensity(value: number) {
    const initial = clampIntensity(value)
    if (state.initialIntensity === initial && state.layers.length > 0) return
    set({ initialIntensity: initial, intensity: state.layers.length === 0 ? initial : state.intensity })
}

export function setIntensity(value: number) {
    set({ intensity: clampIntensity(value) })
}

export function canApply(s: GameState) {
    return targetFor(s.product)?.kind === "apply"
}
export function canUndo(s: GameState) {
    return s.layers.length > 0
}
export function canReset(s: GameState) {
    return s.layers.length > 0 || s.intensity !== s.initialIntensity || s.finished
}
export function canFinish(s: GameState) {
    return s.layers.length > 0 && !s.finished
}

export function applyMakeup() {
    const target = targetFor(state.product)
    if (!state.product || !target || target.kind !== "apply") return
    const layer: Layer = {
        id: nextId++,
        productName: state.product.name,
        area: target.area,
        color: target.color,
        lipStyle: target.lipStyle,
        glossy: target.glossy,
        intensity: state.intensity,
    }
    set({
        layers: [...state.layers, layer],
        finished: false,
        feedback: {
            id: nextId++,
            tone: "success",
            message: `Applied ${layer.productName} to the ${AREA_LABEL[layer.area]} · ${tierFor(layer.intensity)} (${layer.intensity})`,
        },
    })
}

export function undo() {
    if (state.layers.length === 0) return
    const removed = state.layers[state.layers.length - 1]
    set({
        layers: state.layers.slice(0, -1),
        finished: false,
        feedback: { id: nextId++, tone: "neutral", message: `Undid ${removed.productName} on the ${AREA_LABEL[removed.area]}` },
    })
}

export function reset() {
    set({
        layers: [],
        finished: false,
        intensity: state.initialIntensity,
        feedback: { id: nextId++, tone: "neutral", message: "Look reset. All makeup removed." },
    })
}

export function finish() {
    if (!canFinish(state)) return
    set({ finished: true, feedback: null })
}

export function keepEditing() {
    set({ finished: false })
}
