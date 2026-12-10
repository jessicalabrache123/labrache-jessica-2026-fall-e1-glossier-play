import { useSyncExternalStore } from "react"
import { isRoomUnlocked, type LocalProgress } from "./StoreProgress.tsx"
import { getRewardSyncState, purchaseSupplyOnServer, savedMode, type PurchaseOutcome } from "./RewardSync.tsx"

/**
 * /supplies-shop: TEMPORARY prototype shop (this browser tab only).
 * Supplies and rooms come from the Supplies and Rooms CMS (registered by hidden
 * bound layers). Coins are the Store Ledger's preview balance (rewards earned
 * minus purchases), so the Ledger and the Shop can never disagree. Purchases are
 * stored with the rest of the tab-local progress (sessionStorage). Nothing is
 * saved to an account or permanently unlocked. The Garden Studio reuses this
 * registry (with artwork).
 *
 * Phase 4: in Preview, coins, purchases, inventory, the shop's open state and each
 * supply's availability come from Convex (the server decides; the "Preview
 * unlocked rooms" switch doesn't unlock purchases). The canvas keeps the local rules.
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
    if (savedMode()) {
        const ledger = getRewardSyncState().ledger
        return ledger ? (ledger.shopOpen ? "open" : "closed") : "unknown"
    }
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
    if (savedMode()) {
        // Phase 4: decided by the server from its catalog and this player's saved progress.
        const ledger = getRewardSyncState().ledger
        if (!ledger) return "unknown"
        const saved = ledger.supplies.find((s) => s.slug === supply.slug)
        if (!saved) return "locked"
        return saved.status === "coming-soon" ? "future" : saved.status
    }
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

// ---------- Purchasing (Phase 4: saved in Convex) ----------

/**
 * Buys one unit on the server (Game/RewardSync.tsx). The checks on this page only
 * decide what the button shows; the server re-checks price, unlocks and balance,
 * and a repeated request is never charged twice.
 */
export async function purchaseSupply(slug: string): Promise<PurchaseOutcome> {
    const outcome = await purchaseSupplyOnServer(slug)
    if ((outcome.status === "purchased" || outcome.status === "already-processed") && outcome.price !== null && outcome.balance !== null) {
        set({ lastPurchase: { id: slug + ":" + Date.now(), supply: slug, price: outcome.price, balanceAfter: outcome.balance } })
    }
    return outcome
}
