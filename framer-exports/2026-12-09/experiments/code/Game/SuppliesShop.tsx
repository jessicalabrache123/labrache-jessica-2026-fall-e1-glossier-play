import { useSyncExternalStore } from "react"
import { addPurchase, getProgress, isRoomUnlocked, type LocalProgress, type PurchaseRecord } from "./StoreProgress.tsx"
import { getLedgerRegistry, ledgerReady, ledgerSummary } from "./StoreLedger.tsx"

/**
 * /supplies-shop: TEMPORARY prototype shop (this browser tab only).
 * Supplies and rooms come from the Supplies and Rooms CMS (registered by hidden
 * bound layers). Coins are the Store Ledger's preview balance (rewards earned
 * minus purchases), so the Ledger and the Shop can never disagree. Purchases are
 * stored with the rest of the tab-local progress (sessionStorage). Nothing is
 * saved to an account or permanently unlocked. The Garden Studio reuses this
 * registry (with artwork). Replace with Convex later.
 */

export const SHOP_ROOM_NAME = "Supplies Shop"
export const ALL_CATEGORIES = "all"
/** Option names of the Supplies CMS "Category" field. */
export const CATEGORY_GARDENING = "Gardening"
export const CATEGORY_FORMULATION = "Formulation Recipes"
export const CATEGORY_MERCHANDISE = "Merchandise Design"

export interface ShopSupply {
    slug: string
    name: string
    /** Category option name from the CMS. */
    category: string
    /** CMS Price; null when blank/0 or not a whole number. */
    price: number | null
    /** CMS Unlock requirement text. */
    requirement: string
    /** CMS Supply artwork URL, when the page provides it (Garden Studio). */
    artwork?: string
    /** CMS Supply artwork alt text. */
    artworkAlt?: string
}

export interface ShopRoom {
    name: string
    requirement: string
    path: string
}

export interface LastPurchase {
    id: string
    supply: string
    price: number
    balanceAfter: number
}

export interface ShopState {
    supplies: Record<string, ShopSupply>
    /** Keyed by lower-case room name. */
    rooms: Record<string, ShopRoom>
    filter: string
    selected: string | null
    lastPurchase: LastPurchase | null
}

let state: ShopState = { supplies: {}, rooms: {}, filter: ALL_CATEGORIES, selected: null, lastPurchase: null }
const SERVER_STATE = state
const listeners = new Set<() => void>()

function set(patch: Partial<ShopState>) {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function useShop(): ShopState {
    return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE)
}

export function getShop(): ShopState {
    return state
}

export function parsePrice(text: string | null | undefined): number | null {
    const raw = (text ?? "").replace(/[,\s]/g, "")
    if (raw === "") return null
    const value = Number(raw)
    return Number.isInteger(value) && value > 0 && value <= 100000 ? value : null
}

export function registerSupply(supply: ShopSupply) {
    const current = state.supplies[supply.slug]
    if (current && JSON.stringify(current) === JSON.stringify(supply)) return
    set({ supplies: { ...state.supplies, [supply.slug]: supply } })
}

export function registerRoom(room: ShopRoom) {
    const key = room.name.trim().toLowerCase()
    if (!key) return
    const current = state.rooms[key]
    if (current && JSON.stringify(current) === JSON.stringify(room)) return
    set({ rooms: { ...state.rooms, [key]: room } })
}

export function setCategoryFilter(category: string) {
    if (state.filter !== category) set({ filter: category })
}

export function selectSupply(slug: string | null) {
    if (state.selected !== slug) set({ selected: slug, lastPurchase: null })
}

// ---------- Unlocks ----------

export type ShopAccess = "open" | "closed" | "unknown"

/** The shop opens with its Rooms CMS Unlock requirement (the same local unlock preview the Flagship Store uses). */
export function shopAccess(progress: LocalProgress, shop: ShopState): ShopAccess {
    const room = shop.rooms[SHOP_ROOM_NAME.toLowerCase()]
    if (!room) return "unknown"
    return isRoomUnlocked(progress, room.requirement) ? "open" : "closed"
}

export type SupplyStatus = "available" | "locked" | "future" | "unknown"

/**
 * A supply is available when the shop is open and every room its CMS Unlock
 * requirement names is (preview-)unlocked. "Future feature" requirements stay
 * locked, even with the preview switch, because nothing can satisfy them yet.
 * Requirements that name no room fall back to the completed-scenario check.
 */
export function supplyAvailability(progress: LocalProgress, shop: ShopState, supply: ShopSupply | null | undefined): SupplyStatus {
    if (!supply) return "unknown"
    const requirement = supply.requirement.trim().toLowerCase()
    if (requirement.startsWith("future feature")) return "future"
    const access = shopAccess(progress, shop)
    if (access === "unknown") return "unknown"
    if (access === "closed") return "locked"
    if (requirement === "") return "available"
    const named = Object.values(shop.rooms).filter((room) => requirement.includes(room.name.toLowerCase()))
    if (named.length === 0) return isRoomUnlocked(progress, supply.requirement) ? "available" : "locked"
    return named.every((room) => isRoomUnlocked(progress, room.requirement)) ? "available" : "locked"
}

// ---------- Purchasing ----------

export type PurchaseFailure = "busy" | "closed" | "locked" | "future" | "loading" | "no-price" | "funds" | "full"

export type PurchaseResult =
    | { ok: true; record: PurchaseRecord; balanceAfter: number }
    | { ok: false; reason: PurchaseFailure; balance?: number; price?: number }

/** Blocks a second purchase fired by the same rapid click burst (double-click, key repeat). */
const PURCHASE_COOLDOWN_MS = 600
let lockedUntil = 0

/**
 * Buys one unit. Every check reads the latest stored progress (not a rendered
 * snapshot), so two clicks in the same frame can't both spend the same coins.
 */
export function purchaseSupply(slug: string): PurchaseResult {
    const now = Date.now()
    if (now < lockedUntil) return { ok: false, reason: "busy" }
    const progress = getProgress()
    const supply = state.supplies[slug]
    const status = supplyAvailability(progress, state, supply)
    if (status === "unknown") return { ok: false, reason: "loading" }
    if (status === "future") return { ok: false, reason: "future" }
    if (status === "locked") return { ok: false, reason: shopAccess(progress, state) === "open" ? "locked" : "closed" }
    if (!supply || supply.price === null) return { ok: false, reason: "no-price" }
    const registry = getLedgerRegistry()
    if (!ledgerReady(progress, registry)) return { ok: false, reason: "loading" }
    const balance = ledgerSummary(progress, registry).balance
    if (balance < supply.price) return { ok: false, reason: "funds", balance, price: supply.price }
    lockedUntil = now + PURCHASE_COOLDOWN_MS
    const record = addPurchase(supply.slug, supply.price)
    if (!record) return { ok: false, reason: "full" }
    const balanceAfter = balance - supply.price
    set({ lastPurchase: { id: record.id, supply: supply.slug, price: supply.price, balanceAfter } })
    return { ok: true, record, balanceAfter }
}

