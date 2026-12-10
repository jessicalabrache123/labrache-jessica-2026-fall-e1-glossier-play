import { getProgress, inventoryCounts, isRoomUnlocked, plantFromInventory, setGardenPlot, type GardenStage, type LocalProgress } from "./StoreProgress.tsx"
import { CATEGORY_GARDENING, getShop, type ShopState, type ShopSupply } from "./SuppliesShop.tsx"

/**
 * /garden-studio: first gardening activity. TEMPORARY prototype (this browser tab only).
 * Reuses the shared local progress: seeds come from the Supplies Shop inventory
 * (one Seed Packet is used up per planting, never coins), the pot stage is saved
 * with the rest of the tab-local progress, and the room opens with its Rooms CMS
 * Unlock requirement through the same local unlock preview. Replace with Convex later.
 */

export const GARDEN_ROOM_NAME = "Garden Studio"

export type GardenAccess = "open" | "closed" | "unknown"

export function gardenAccess(progress: LocalProgress, shop: ShopState): GardenAccess {
    const room = shop.rooms[GARDEN_ROOM_NAME.toLowerCase()]
    if (!room) return "unknown"
    return isRoomUnlocked(progress, room.requirement) ? "open" : "closed"
}

/** Gardening supplies from the Supplies CMS (registered by the page's hidden list). */
export function gardeningSupplies(shop: ShopState): ShopSupply[] {
    return Object.values(shop.supplies).filter((s) => s.category === CATEGORY_GARDENING)
}

const has = (s: ShopSupply, word: string) => s.slug.includes(word) || s.name.toLowerCase().includes(word)

/** Seed supplies: Gardening category items whose identifier or name mentions seeds. */
export function seedSupplies(shop: ShopState): ShopSupply[] {
    return gardeningSupplies(shop).filter((s) => has(s, "seed"))
}

/** Starter equipment the first tutorial lends for free (pot and watering can). Never used up. */
export function starterEquipment(shop: ShopState): { pot: ShopSupply | null; can: ShopSupply | null } {
    const list = gardeningSupplies(shop)
    return { pot: list.find((s) => has(s, "pot")) ?? null, can: list.find((s) => has(s, "water")) ?? null }
}

export type GardenFailure = "busy" | "closed" | "loading" | "no-seed-record" | "no-seeds" | "no-session" | "already-planted" | "not-planted" | "grown"

export type GardenResult = { ok: true; stage: GardenStage } | { ok: false; reason: GardenFailure }

/** Blocks a second action fired by the same rapid click burst (double-click, key repeat). */
const ACTION_COOLDOWN_MS = 450
let lockedUntil = 0

function guard(): GardenFailure | null {
    if (Date.now() < lockedUntil) return "busy"
    const access = gardenAccess(getProgress(), getShop())
    if (access === "unknown") return "loading"
    if (access === "closed") return "closed"
    return null
}

function lock() {
    lockedUntil = Date.now() + ACTION_COOLDOWN_MS
}

/** Step 1 (Prepare): choose a Seed Packet the player owns. Uses nothing up yet. */
export function prepareSeed(seed: string): GardenResult {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const shop = getShop()
    const p = getProgress()
    if (!seedSupplies(shop).some((s) => s.slug === seed)) return { ok: false, reason: "no-seed-record" }
    if (p.garden.stage !== "empty" && p.garden.stage !== "prepared") return { ok: false, reason: "already-planted" }
    if ((inventoryCounts(p)[seed] ?? 0) < 1) return { ok: false, reason: "no-seeds" }
    setGardenPlot({ ...p.garden, stage: "prepared", seed, plantedWith: null })
    return { ok: true, stage: "prepared" }
}

/** Puts the chosen packet back (nothing was used). */
export function cancelPrepared(): GardenResult {
    const p = getProgress()
    if (p.garden.stage !== "prepared") return { ok: false, reason: "no-session" }
    setGardenPlot({ ...p.garden, stage: "empty", seed: null, plantedWith: null })
    return { ok: true, stage: "empty" }
}

/** Step 2 (Plant): uses up exactly one of the chosen Seed Packet. */
export function plantSeed(): GardenResult {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const p = getProgress()
    if (p.garden.stage === "empty" || !p.garden.seed) return { ok: false, reason: "no-session" }
    if (p.garden.stage !== "prepared") return { ok: false, reason: "already-planted" }
    if (!seedSupplies(getShop()).some((s) => s.slug === p.garden.seed)) return { ok: false, reason: "no-seed-record" }
    if ((inventoryCounts(p)[p.garden.seed] ?? 0) < 1) return { ok: false, reason: "no-seeds" }
    lock()
    return plantFromInventory(p.garden.seed) ? { ok: true, stage: "planted" } : { ok: false, reason: "no-seeds" }
}

const NEXT: Partial<Record<GardenStage, GardenStage>> = { planted: "sprout", sprout: "bud", bud: "bloom" }

/** Step 3 (Water and grow): each watering moves the plant one stage. */
export function waterPlant(): GardenResult {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const p = getProgress()
    if (p.garden.stage === "bloom") return { ok: false, reason: "grown" }
    const next = NEXT[p.garden.stage]
    if (!next) return { ok: false, reason: "not-planted" }
    lock()
    setGardenPlot({ ...p.garden, stage: next, bloomed: p.garden.bloomed + (next === "bloom" ? 1 : 0) })
    return { ok: true, stage: next }
}

/** After a bloom: clear the pot for another planting (the grown plant isn't kept yet). */
export function clearPot(): GardenResult {
    const p = getProgress()
    if (p.garden.stage !== "bloom") return { ok: false, reason: "no-session" }
    setGardenPlot({ ...p.garden, stage: "empty", seed: null, plantedWith: null })
    return { ok: true, stage: "empty" }
}
