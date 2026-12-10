// Phase 6 simulated browser against the Convex DEV deployment, using the Framer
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
const SEED = "starter-seed-packet"
const PIGMENT = "botanical-pigment"
const st = (p: any) => p.rewards.getRewardSyncState()
const garden = (p: any) => p.sp.gardenOf(p.sp.getProgress())
const seeds = (p: any) => p.sp.inventoryCounts(p.sp.getProgress())[SEED] ?? 0
const pigments = (p: any) => st(p).ledger?.ingredients.find((i: any) => i.ingredient === PIGMENT)?.quantity ?? 0
const harvestCalls = () => gardenBodies.filter((b) => b.path === "garden:harvestPlant")

const browserA: Store = new Map()
const tab1: Store = new Map()
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
ok(Array.isArray(st(p).ledger?.ingredients) && st(p).ledger.ingredients.length === 0 && st(p).ledger.harvests.length === 0, "new player: no ingredients, no harvests")

p.sp.acceptCustomerRequest(EVERYDAY)
await sleep(1500)
p.rewards.submitRecommendationToConvex({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 })
await until(() => st(p).ledger?.garden.open === true)
await p.rewards.purchaseSupplyOnServer(SEED)
await p.rewards.purchaseSupplyOnServer(SEED)
const planted = await p.rewards.plantSeedOnServer(SEED)
const id = planted.planting.id
ok(planted.status === "planted" && seeds(p) === 1, "planted one of two seeds")

const early = await p.rewards.harvestPlantOnServer(id)
ok(early.status === "not-grown" && garden(p).stage === "planted" && pigments(p) === 0, "harvest before bloom refused; plant unchanged")
await p.rewards.waterPlantOnServer(id, "planted")
await p.rewards.waterPlantOnServer(id, "sprout")
await p.rewards.waterPlantOnServer(id, "bud")
ok(garden(p).stage === "bloom", "watered to bloom")
const before = { ...st(p).ledger }

// Double click: the second click is refused locally while the first is in flight.
const [h1, h2] = await Promise.all([p.rewards.harvestPlantOnServer(id), p.rewards.harvestPlantOnServer(id)])
ok(h1.status === "harvested" && h2.status === "busy", "double click: one harvest request (" + h1.status + "," + h2.status + ")")
ok(h1.ingredient?.slug === PIGMENT && h1.ingredient.quantity === 1 && h1.ingredient.onHand === 1 && h1.ingredient.name === "Botanical Pigment", "server says: 1 Botanical Pigment, 1 on hand")
ok(Object.keys(harvestCalls().at(-1).args).join() === "planting", "the page sends only the plant id (no ingredient or quantity)")
ok(pigments(p) === 1 && garden(p).stage === "empty", "ledger: 1 pigment, pot empty")
const l = st(p).ledger
ok(l.balance === before.balance && l.spent === before.spent && l.earned === before.earned && l.purchases.length === before.purchases.length, "no currency change; purchases intact")
ok(seeds(p) === 1 && !l.inventory.some((i: any) => i.supply.includes(PIGMENT)), "seed count unchanged; pigment isn't a supply")
ok(l.harvests.length === 1 && l.harvests[0].seedName === "Starter Seed Packet" && l.harvests[0].ingredientName === "Botanical Pigment", "harvest history saved")

// Second tab (stale, still thinks the plant is in bloom) harvests again.
const again = await p.rewards.harvestPlantOnServer(id)
ok(again.status === "already-harvested" && again.ingredient?.onHand === 1 && pigments(p) === 1, "stale retry / other tab: already harvested, nothing added")

// Lost reply on a second plant, then retry.
const p2 = await p.rewards.plantSeedOnServer(SEED)
ok(p2.status === "planted" && seeds(p) === 0, "the freed pot takes the second seed")
const id2 = p2.planting.id
for (const s of ["planted", "sprout", "bud"]) await p.rewards.waterPlantOnServer(id2, s)
offline = true
const off = await p.rewards.harvestPlantOnServer(id2)
offline = false
await p.rewards.refreshSavedLedger()
ok(off.status === "network" && garden(p).stage === "bloom" && pigments(p) === 1, "offline: nothing changed, plant still in bloom")
loseNextGardenReply = true
const lost = await p.rewards.harvestPlantOnServer(id2)
ok(lost.status === "network", "harvest reply lost: network message")
const retried = await p.rewards.harvestPlantOnServer(id2)
ok(retried.status === "already-harvested" && retried.ingredient?.onHand === 2, "retry after the lost reply: already harvested, 2 on hand (not 3)")
ok(pigments(p) === 2, "ledger shows 2 pigments")

// Refresh and new tab
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
ok(pigments(p) === 2 && st(p).ledger.harvests.length === 2 && garden(p).stage === "empty", "refresh: 2 pigments, history and the empty pot restored")
const tab2 = await page(browserA, new Map())
await until(() => st(tab2).ledgerLoaded)
ok(pigments(tab2) === 2 && st(tab2).ledger.harvests.length === 2, "new tab: same ingredients and history")
ok((await tab2.rewards.harvestPlantOnServer(id2)).status === "already-harvested" && pigments(tab2) === 2, "harvesting again from the new tab adds nothing")

// Isolation
const other = await page(new Map(), new Map())
await until(() => st(other).ledgerLoaded)
const steal = await other.rewards.harvestPlantOnServer(id)
ok(steal.status === "not-planted" && !steal.ingredient && pigments(other) === 0 && st(other).ledger.harvests.length === 0, "another player can't harvest or see A's ingredients")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
