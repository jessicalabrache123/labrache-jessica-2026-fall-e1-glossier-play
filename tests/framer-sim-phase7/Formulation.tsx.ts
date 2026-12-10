const useSyncExternalStore = (s: any, g: any, _h?: any) => g()
import { callAuthed } from "./ConvexConnection.tsx.ts"
import { refreshSavedLedger, savedMode, startRewardSync, type ProductTypeId, type SavedCreation, type SavedFormula } from "./RewardSync.tsx.ts"

/**
 * Phase 7: the Pigment Bench (Garden Studio).
 *
 * The page sends only the chosen formula (Formulas CMS identifier), an optional
 * name and a request ID. Convex takes the ingredient, its cost, the product type,
 * shade and colour from its trusted catalog, uses up the ingredient and saves
 * the creation in one transaction. A request whose reply was lost keeps its ID,
 * so trying again can't make a second creation or use a second pigment.
 *
 * The Formulas CMS records (registered by a hidden list on the Garden Studio page)
 * add artwork and the base product's name; they never decide what's allowed.
 */

export const PRODUCT_TYPES: Array<{ id: ProductTypeId; label: string }> = [
    { id: "cheek-tint", label: "Cheek Tint" },
    { id: "lip-tint", label: "Lip Tint" },
]
export const NAME_MAX_LENGTH = 40
export const CREATION_LIMIT = 100

const NAME_CHARS = /^[\p{L}\p{N} '’\-&.,!?()]+$/u
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/
const UNRESOLVED_KEY = "glossier-play:convex-formulation:v1"

export function productTypeFromLabel(label: string): ProductTypeId | null {
    const value = label.trim().toLowerCase()
    return PRODUCT_TYPES.find((t) => t.label.toLowerCase() === value || t.id === value)?.id ?? null
}

export function productTypeLabel(id: string): string {
    return PRODUCT_TYPES.find((t) => t.id === id)?.label ?? id
}

// ---------- Formulas CMS registry (artwork and labels only) ----------

export interface FormulaRecord {
    slug: string
    name: string
    productType: ProductTypeId | null
    shadeName: string
    /** CSS colour read from the bound Color field (canvas samples only; Preview uses the server's colour). */
    color?: string
    baseProductName: string
    artwork?: string
    artworkAlt?: string
}

let records: Record<string, FormulaRecord> = {}
const SERVER_RECORDS = records
const listeners = new Set<() => void>()

export function registerFormula(record: FormulaRecord) {
    const current = records[record.slug]
    if (current && JSON.stringify(current) === JSON.stringify(record)) return
    records = { ...records, [record.slug]: record }
    listeners.forEach((l) => l())
}

export function useFormulaCatalog(): Record<string, FormulaRecord> {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => records,
        () => SERVER_RECORDS
    )
}

export interface FormulaOption {
    slug: string
    name: string
    productType: ProductTypeId
    shadeName: string
    color: string
    baseProduct: string
    baseProductName: string
    artwork?: string
    artworkAlt?: string
    ingredient: string
    ingredientQuantity: number
}

/** The approved formulas, for the canvas and design board when no CMS list is registered. */
const SAMPLE_SHADES: Array<[string, string]> = [
    ["Petal Pink", "#E8738A"],
    ["Rose", "#C9566A"],
    ["Peach", "#F08A6C"],
    ["Berry", "#7A1F3D"],
]
const SAMPLE_BASES: Record<ProductTypeId, string> = { "cheek-tint": "Cloud Paint", "lip-tint": "Ultralip" }

/**
 * In Preview the server's catalog decides which formulas exist (and their colour
 * and cost); the CMS adds artwork and the base product's name. On the canvas the
 * registered CMS records (or the approved samples) are shown.
 */
export function formulaOptions(serverFormulas: SavedFormula[] | null, cms: Record<string, FormulaRecord>, saved: boolean): FormulaOption[] {
    if (saved) {
        return (serverFormulas ?? []).map((f) => {
            const r = cms[f.slug]
            return {
                slug: f.slug,
                name: f.name,
                productType: f.productType,
                shadeName: f.shadeName,
                color: f.color,
                baseProduct: f.baseProduct,
                baseProductName: r?.baseProductName || f.baseProduct,
                artwork: r?.artwork,
                artworkAlt: r?.artworkAlt,
                ingredient: f.ingredient,
                ingredientQuantity: f.ingredientQuantity,
            }
        })
    }
    const registered = Object.values(cms).filter((r) => r.productType !== null)
    if (registered.length > 0) {
        return registered.map((r) => ({
            slug: r.slug,
            name: r.name,
            productType: r.productType as ProductTypeId,
            shadeName: r.shadeName,
            color: r.color || "#E8738A",
            baseProduct: "",
            baseProductName: r.baseProductName,
            artwork: r.artwork,
            artworkAlt: r.artworkAlt,
            ingredient: "botanical-pigment",
            ingredientQuantity: 1,
        }))
    }
    return PRODUCT_TYPES.flatMap((t) =>
        SAMPLE_SHADES.map(([shade, color]) => ({
            slug: shade.toLowerCase().replace(/ /g, "-") + "-" + t.id,
            name: shade + " " + t.label,
            productType: t.id,
            shadeName: shade,
            color,
            baseProduct: "",
            baseProductName: SAMPLE_BASES[t.id],
            ingredient: "botanical-pigment",
            ingredientQuantity: 1,
        }))
    )
}

/** Same rules as the server: blank = use the formula's name; otherwise 1-40 characters. */
export function checkCreationName(raw: string): { name: string | null; error: string | null } {
    const name = raw.trim().replace(/\s+/g, " ")
    if (name === "") return { name: null, error: null }
    if ([...name].length > NAME_MAX_LENGTH) return { name: null, error: "Names can be up to " + NAME_MAX_LENGTH + " characters." }
    if (!NAME_CHARS.test(name)) return { name: null, error: "Use letters, numbers, spaces and simple punctuation ( ' - & . , ! ? and brackets)." }
    return { name, error: null }
}

// ---------- Formulating (saved in Convex) ----------

export type FormulationStatus =
    | "created"
    | "already-created"
    | "not-enough-ingredients"
    | "garden-closed"
    | "limit-reached"
    | "busy"
    | "invalid"
    | "network"
    | "auth"
    | "error"

export interface FormulationIngredient {
    slug: string
    name: string
    needed: number
    onHand: number
}

export interface FormulationOutcome {
    status: FormulationStatus
    creation: SavedCreation | null
    ingredient: FormulationIngredient | null
    message: string
}

export function formulationMessage(status: FormulationStatus, creation: SavedCreation | null, ingredient: FormulationIngredient | null): string {
    const ing = ingredient?.name ?? "Botanical Pigment"
    switch (status) {
        case "created":
            return "Saved “" + (creation?.name ?? "your creation") + "” to your creations. " + (ingredient?.onHand ?? 0) + " " + ing + " left."
        case "already-created":
            return "“" + (creation?.name ?? "That creation") + "” was already saved, so no extra " + ing + " was used."
        case "not-enough-ingredients":
            return "You need " + (ingredient?.needed ?? 1) + " " + ing + " and have " + (ingredient?.onHand ?? 0) + " (another tab may have used it). Harvest a bloomed plant at the Planting Bench to collect more."
        case "garden-closed":
            return "The Garden Studio is locked for this player, so nothing was made."
        case "limit-reached":
            return "You’ve saved " + CREATION_LIMIT + " creations, the most a player can keep. Nothing was used."
        default:
            return ""
    }
}

let inFlight = false

function newRequestId(): string {
    const c: any = typeof crypto !== "undefined" ? crypto : null
    if (c && typeof c.randomUUID === "function") return c.randomUUID()
    return "f-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12)
}

/** Formulates one creation. Resolves with the server's answer (or a network problem). Never throws. */
export async function formulateOnServer(formula: string, rawName: string): Promise<FormulationOutcome> {
    const fail = (status: FormulationStatus, message: string): FormulationOutcome => ({ status, creation: null, ingredient: null, message })
    startRewardSync()
    if (!savedMode()) return fail("error", "Formulations are saved in Preview.")
    if (inFlight) return fail("busy", "Already formulating…")
    if (!SLUG.test(formula)) return fail("invalid", "Choose a product type and a shade first.")
    const checked = checkCreationName(rawName)
    if (checked.error) return fail("invalid", checked.error)
    const name = checked.name ?? ""
    inFlight = true
    try {
        let requestId = newRequestId()
        try {
            const raw = JSON.parse(window.sessionStorage.getItem(UNRESOLVED_KEY) ?? "null")
            if (raw && raw.formula === formula && raw.name === name && typeof raw.requestId === "string" && REQUEST_ID.test(raw.requestId)) requestId = raw.requestId
            window.sessionStorage.setItem(UNRESOLVED_KEY, JSON.stringify({ formula, name, requestId }))
        } catch {}
        const args: Record<string, unknown> = { formula, formulationRequestId: requestId }
        if (name) args.name = name
        const r = await callAuthed<{ status: FormulationStatus; creation: SavedCreation | null; ingredient: FormulationIngredient; creationCount: number }>("mutation", "formulation:createFormulation", args)
        // Unknown outcome: keep the request ID, so trying again can't make a second creation.
        if (!r.ok && r.network) return fail("network", (r.message ?? "Network error") + ". Nothing was used twice: try again and it won’t make a second creation.")
        try {
            window.sessionStorage.removeItem(UNRESOLVED_KEY)
        } catch {}
        if (!r.ok) {
            if (r.unauthenticated) return fail("auth", r.message ?? "Not signed in")
            await refreshSavedLedger()
            return fail("error", (r.message ?? "Refused") + ". Nothing was used.")
        }
        await refreshSavedLedger()
        const v = r.value!
        return { status: v.status, creation: v.creation ?? null, ingredient: v.ingredient, message: formulationMessage(v.status, v.creation ?? null, v.ingredient) }
    } finally {
        inFlight = false
    }
}
