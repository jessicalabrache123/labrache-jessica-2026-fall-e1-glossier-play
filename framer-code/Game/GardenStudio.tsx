import { getProgress, gardenOf, inventoryCounts, isRoomUnlocked, plantFromInventory, setGardenPlot, setPreparedSeed, type GardenStage, type LocalProgress } from "./StoreProgress.tsx"
import { CATEGORY_GARDENING, getShop, type ShopState, type ShopSupply } from "./SuppliesShop.tsx"
import { getRewardSyncState, harvestPlantOnServer, plantSeedOnServer, savedMode, waterPlantOnServer, type GardenIngredient, type GardenOutcome } from "./RewardSync.tsx"

/**
 * /garden-studio: first gardening activity.
 *
 * Phase 5: in Preview the Garden Studio is saved in Convex. The room unlock,
 * Seed Packets, the pot's planting and its growth stage come from the server
 * (Game/RewardSync.tsx), which checks every action: planting uses exactly one
 * Seed Packet (never coins), each watering moves the plant one stage. Choosing a
 * seed ("prepared") is only a selection in this tab and uses nothing up.
 * Phase 6: a bloomed plant is harvested: the server adds one ingredient from
 * its trusted catalog, keeps the plant in history and frees the pot.
 * On the canvas the old local rules still drive the design-time preview.
 */

export const GARDEN_ROOM_NAME = "Garden Studio"

export type GardenAccess = "open" | "closed" | "unknown"

export function gardenAccess(progress: LocalProgress, shop: ShopState): GardenAccess {
    if (savedMode()) {
        const ledger = getRewardSyncState().ledger
        return ledger ? (ledger.garden.open ? "open" : "closed") : "unknown"
    }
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

export type GardenFailure =
    | "busy"
    | "closed"
    | "loading"
    | "no-seed-record"
    | "no-seeds"
    | "no-session"
    | "already-planted"
    | "not-planted"
    | "not-grown"
    | "no-ingredient"
    | "grown"
    | "stale"
    | "network"
    | "auth"
    | "error"

/** `repeat`: the server had already done this (a retry or another tab), nothing changed twice. */
export type GardenResult = { ok: true; stage: GardenStage; repeat?: boolean; harvest?: GardenIngredient } | { ok: false; reason: GardenFailure; message?: string }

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

/** Maps a server answer to the page's results. */
function fromServer(o: GardenOutcome, success: GardenOutcome["status"]): GardenResult {
    const inPot = o.planting && (o.planting.status === "growing" || o.planting.status === "complete")
    const stage: GardenStage = inPot ? o.planting!.stage : "empty"
    const harvest = o.ingredient ?? undefined
    switch (o.status) {
        case success:
            return { ok: true, stage, harvest }
        case "already-processed":
        case "already-harvested":
            return { ok: true, stage, repeat: true, harvest }
        case "not-grown":
            return { ok: false, reason: "not-grown" }
        case "no-ingredient":
            return { ok: false, reason: "no-ingredient" }
        case "garden-closed":
            return { ok: false, reason: "closed" }
        case "not-a-seed":
            return { ok: false, reason: "no-seed-record" }
        case "no-seeds":
            return { ok: false, reason: "no-seeds" }
        case "pot-in-use":
            return { ok: false, reason: "already-planted" }
        case "stale":
            return { ok: false, reason: "stale" }
        case "grown":
            return { ok: false, reason: "grown" }
        case "not-planted":
            return { ok: false, reason: "not-planted" }
        case "busy":
            return { ok: false, reason: "busy" }
        case "network":
            return { ok: false, reason: "network" }
        case "auth":
            return { ok: false, reason: "auth" }
        default:
            return { ok: false, reason: "error", message: o.message ?? undefined }
    }
}

/** Step 1 (Prepare): choose a Seed Packet the player owns. Uses nothing up yet. */
export function prepareSeed(seed: string): GardenResult {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const shop = getShop()
    const p = getProgress()
    const garden = gardenOf(p)
    if (!seedSupplies(shop).some((s) => s.slug === seed)) return { ok: false, reason: "no-seed-record" }
    if (garden.stage !== "empty" && garden.stage !== "prepared") return { ok: false, reason: "already-planted" }
    if ((inventoryCounts(p)[seed] ?? 0) < 1) return { ok: false, reason: "no-seeds" }
    if (savedMode()) setPreparedSeed(seed)
    else setGardenPlot({ ...p.garden, stage: "prepared", seed, plantedWith: null })
    return { ok: true, stage: "prepared" }
}

/** Puts the chosen packet back (nothing was used). */
export function cancelPrepared(): GardenResult {
    const p = getProgress()
    if (gardenOf(p).stage !== "prepared") return { ok: false, reason: "no-session" }
    if (savedMode()) setPreparedSeed(null)
    else setGardenPlot({ ...p.garden, stage: "empty", seed: null, plantedWith: null })
    return { ok: true, stage: "empty" }
}

/** Step 2 (Plant): uses up exactly one of the chosen Seed Packet. */
export async function plantSeed(): Promise<GardenResult> {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const p = getProgress()
    const garden = gardenOf(p)
    if (garden.stage === "empty" || !garden.seed) return { ok: false, reason: "no-session" }
    if (garden.stage !== "prepared") return { ok: false, reason: "already-planted" }
    if (!seedSupplies(getShop()).some((s) => s.slug === garden.seed)) return { ok: false, reason: "no-seed-record" }
    if ((inventoryCounts(p)[garden.seed] ?? 0) < 1) return { ok: false, reason: "no-seeds" }
    lock()
    if (savedMode()) {
        const result = fromServer(await plantSeedOnServer(garden.seed), "planted")
        if (result.ok || ("reason" in result && result.reason === "already-planted")) setPreparedSeed(null)
        return result
    }
    return plantFromInventory(garden.seed) ? { ok: true, stage: "planted" } : { ok: false, reason: "no-seeds" }
}

const NEXT: Partial<Record<GardenStage, GardenStage>> = { planted: "sprout", sprout: "bud", bud: "bloom" }

/** Step 3 (Water and grow): each watering moves the plant one stage. */
export async function waterPlant(): Promise<GardenResult> {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const p = getProgress()
    const garden = gardenOf(p)
    if (garden.stage === "bloom") return { ok: false, reason: "grown" }
    const next = NEXT[garden.stage]
    if (!next) return { ok: false, reason: "not-planted" }
    lock()
    if (savedMode()) {
        if (!garden.plantedWith) return { ok: false, reason: "not-planted" }
        return fromServer(await waterPlantOnServer(garden.plantedWith, garden.stage as "planted" | "sprout" | "bud"), "watered")
    }
    setGardenPlot({ ...p.garden, stage: next, bloomed: p.garden.bloomed + (next === "bloom" ? 1 : 0) })
    return { ok: true, stage: next }
}

/** Step 4 (Harvest): a bloomed plant gives one ingredient and frees the pot. */
export async function harvestPlant(): Promise<GardenResult> {
    const blocked = guard()
    if (blocked) return { ok: false, reason: blocked }
    const p = getProgress()
    const garden = gardenOf(p)
    if (garden.stage === "empty" || garden.stage === "prepared") return { ok: false, reason: "not-planted" }
    if (garden.stage !== "bloom") return { ok: false, reason: "not-grown" }
    lock()
    if (savedMode()) {
        if (!garden.plantedWith) return { ok: false, reason: "not-planted" }
        return fromServer(await harvestPlantOnServer(garden.plantedWith), "harvested")
    }
    // Canvas only: the design-time sample empties the pot (no saved ingredient).
    setGardenPlot({ ...p.garden, stage: "empty", seed: null, plantedWith: null })
    return { ok: true, stage: "empty" }
}
