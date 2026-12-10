// Phase 5 simulated browser against the Convex DEV deployment, using the Framer
// modules (ConvexConnection, ProgressSync, RewardSync) and the StoreProgress excerpt
// (saved inventory, garden and room bridge). A "page load" = fresh module copies. A "tab" = its own
// sessionStorage. A "browser" = its own localStorage.
import { cpSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

type Store = Map<string, string>
const here = dirname(fileURLToPath(import.meta.url))
const mkStorage = (m: Store) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
})
const realFetch = globalThis.fetch
let offline = false
/** Next garden call reaches the server, but the browser never sees the reply. */
let loseNextGardenReply = false
let loseNextPurchaseReply = false
const sentPurchaseIds: string[] = []
const gardenBodies: any[] = []
globalThis.fetch = (async (url: any, init: any) => {
    if (offline) throw new TypeError("Failed to fetch")
    const body = typeof init?.body === "string" ? init.body : ""
    const isPurchase = body.includes("shop:purchaseSupply")
    const isGarden = body.includes("garden:")
    if (isGarden) gardenBodies.push(JSON.parse(body))
    if (isPurchase) sentPurchaseIds.push(JSON.parse(body).args.purchaseRequestId)
    const res = await (realFetch as any)(url, init)
    if (isGarden && loseNextGardenReply) {
        loseNextGardenReply = false
        await res.text()
        throw new TypeError("Failed to fetch (connection dropped after send)")
    }
    if (isPurchase && loseNextPurchaseReply) {
        loseNextPurchaseReply = false
        await res.text()
        throw new TypeError("Failed to fetch (connection dropped after send)")
    }
    return res
}) as any

let n = 0
async function page(browser: Store, tab: Store) {
    ;(globalThis as any).window = {
        location: { origin: "https://sim.framer.website", hostname: "sim.framer.website" },
        addEventListener() {},
        localStorage: mkStorage(browser),
        sessionStorage: mkStorage(tab),
    }
    const dir = join(here, "loads", String(++n))
    mkdirSync(dir, { recursive: true })
    for (const f of ["ConvexConnection.tsx.ts", "ProgressSync.tsx.ts", "RewardSync.tsx.ts", "StoreProgress.excerpt.ts"]) cpSync(join(here, f), join(dir, f))
    const rewards = await import(pathToFileURL(join(dir, "RewardSync.tsx.ts")).href)
    const sp = await import(pathToFileURL(join(dir, "StoreProgress.excerpt.ts")).href)
    sp.getProgress() // first render: starts both syncs
    rewards.startRewardSync()
    return { sp, rewards }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function until(f: () => boolean, ms = 20000) {
    for (let t = 0; t < ms; t += 100) {
        if (f()) return true
        await sleep(100)
    }
    return false
}
const ok = (c: boolean, m: string) => {
    console.log((c ? "PASS " : "FAIL ") + m)
    if (!c) process.exitCode = 1
}
const EVERYDAY = { scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" }
const GARDEN_REQ = "Complete the introductory Everyday Essentials customer request successfully. The Garden Studio unlocks alongside the Supplies Shop after the player receives their first customer reward."
const SEED = "starter-seed-packet"
const st = (p: any) => p.rewards.getRewardSyncState()
const garden = (p: any) => p.sp.gardenOf(p.sp.getProgress())
const seeds = (p: any) => p.sp.inventoryCounts(p.sp.getProgress())[SEED] ?? 0

const browserA: Store = new Map()
const tab1: Store = new Map()
// Old tab-local garden progress from before Phase 5: left in storage, never shown in Preview.
tab1.set("glossier-play:local-progress", JSON.stringify({ previewUnlockAll: true, garden: { stage: "bud", seed: SEED, plantedWith: "old:1", bloomed: 0 }, used: [{ id: "old:1", supply: SEED, by: "garden", at: 1 }] }))
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
ok(st(p).ledger?.garden.open === false && !p.sp.isRoomUnlocked(p.sp.getProgress(), GARDEN_REQ), "locked before Everyday Essentials, even with the old preview switch on")
ok(garden(p).stage === "empty", "old local garden (bud) isn't shown or migrated")
const early = await p.rewards.plantSeedOnServer(SEED)
ok(early.status === "garden-closed", "planting refused while locked")

p.sp.acceptCustomerRequest(EVERYDAY)
await sleep(1500)
p.rewards.submitRecommendationToConvex({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 })
await until(() => st(p).ledger?.garden.open === true)
ok(p.sp.isRoomUnlocked(p.sp.getProgress(), GARDEN_REQ), "unlocked after the validated recommendation (Flagship door, Ledger card, garden gate)")

ok((await p.rewards.plantSeedOnServer(SEED)).status === "no-seeds", "no seeds: can't plant")
await p.rewards.purchaseSupplyOnServer(SEED)
await p.rewards.purchaseSupplyOnServer(SEED)
ok(seeds(p) === 2 && st(p).ledger.balance === 5, "bought 2 Seed Packets: shop and garden both show 2")

p.sp.setPreparedSeed(SEED)
ok(garden(p).stage === "prepared" && seeds(p) === 2, "choosing a seed uses nothing")

// Lost reply, then refresh and retry: same request ID, one seed used.
loseNextGardenReply = true
const lost = await p.rewards.plantSeedOnServer(SEED)
ok(lost.status === "network", "plant reply lost: network message")
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
ok(garden(p).stage === "planted" && seeds(p) === 1, "after refresh: the planting the server made is shown (1 seed left)")
const retry = await p.rewards.plantSeedOnServer(SEED)
const plantIds = gardenBodies.filter((b) => b.path === "garden:plantSeed" && b.args.seed === SEED).map((b) => b.args.plantRequestId)
ok(retry.status === "pot-in-use" && plantIds[plantIds.length - 1] !== plantIds[plantIds.length - 2] && seeds(p) === 1, "after a refresh the saved plant is shown; planting again is refused (pot in use), no second seed")
ok(st(p).ledger.balance === 5 && st(p).ledger.purchases.length === 2, "planting cost no coins; purchase history intact")

// Watering: double click and lost reply never skip.
const id = garden(p).plantedWith
const [w1, w2] = await Promise.all([p.rewards.waterPlantOnServer(id, "planted"), p.rewards.waterPlantOnServer(id, "planted")])
ok(w1.status === "watered" && w2.status === "busy" && garden(p).stage === "sprout", "double click: one watering (sprout)")
loseNextGardenReply = true
ok((await p.rewards.waterPlantOnServer(id, "sprout")).status === "network", "watering reply lost")
const w3 = await p.rewards.waterPlantOnServer(id, "sprout")
await p.rewards.refreshSavedLedger()
ok(w3.status === "already-processed" && garden(p).stage === "bud", "retry from the same stage: no skip (bud)")

// New tab, then a stale first tab.
const tab2 = await page(browserA, new Map())
await until(() => st(tab2).ledgerLoaded)
ok(garden(tab2).stage === "bud" && seeds(tab2) === 1 && tab2.sp.isRoomUnlocked(tab2.sp.getProgress(), GARDEN_REQ), "new tab: same stage, seeds and unlock")
const b = await tab2.rewards.waterPlantOnServer(id, "bud")
ok(b.status === "watered" && b.planting?.stage === "bloom", "watered to bloom in the new tab")
const stale = await tab2.rewards.waterPlantOnServer(id, "sprout")
ok(stale.status === "stale" && stale.planting?.stage === "bloom", "an out-of-date tab can't change the plant")

offline = true
const off = await tab2.rewards.harvestPlantOnServer(id)
offline = false
ok(off.status === "network", "offline: network error, nothing changed")
ok((await tab2.rewards.harvestPlantOnServer(id)).status === "harvested" && garden(tab2).stage === "empty", "harvest after bloom frees the pot (Phase 6 replaces Clear the pot)")

// Isolation
const other = await page(new Map(), new Map())
await until(() => st(other).ledgerLoaded)
ok(garden(other).stage === "empty" && st(other).ledger.garden.open === false && (await other.rewards.waterPlantOnServer(id, "bloom")).status === "not-planted", "another player sees and changes nothing")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
