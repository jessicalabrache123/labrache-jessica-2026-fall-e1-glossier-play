// Phase 4 simulated browser against the Convex DEV deployment, using the Framer
// modules (ConvexConnection, ProgressSync, RewardSync) and the StoreProgress excerpt
// (saved-inventory bridge). A "page load" = fresh module copies. A "tab" = its own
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
/** Next purchase reaches the server, but the browser never sees the reply. */
let loseNextPurchaseReply = false
const sentPurchaseIds: string[] = []
globalThis.fetch = (async (url: any, init: any) => {
    if (offline) throw new TypeError("Failed to fetch")
    const body = typeof init?.body === "string" ? init.body : ""
    const isPurchase = body.includes("shop:purchaseSupply")
    if (isPurchase) sentPurchaseIds.push(JSON.parse(body).args.purchaseRequestId)
    const res = await (realFetch as any)(url, init)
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
const st = (p: any) => p.rewards.getRewardSyncState()
const wallet = (p: any) => p.rewards.balanceView(st(p))
const inv = (p: any) => p.sp.inventoryCounts(p.sp.getProgress())

// ----- Player A: earn 25, buy -----
const browserA: Store = new Map()
const tab1: Store = new Map()
// An old tab-local purchase from before Phase 4: left in storage, never counted.
tab1.set("glossier-play:local-progress", JSON.stringify({ purchases: [{ id: "old:1", supply: "watering-can", price: 12, at: 1 }] }))
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
const early = await p.rewards.purchaseSupplyOnServer("starter-seed-packet")
ok(early.status === "shop-closed" && wallet(p).balance === 0, "before Everyday Essentials: purchase refused by the server (shop closed)")
ok(!inv(p)["watering-can"], "old local purchase is not counted in the saved inventory (no migration)")

p.sp.acceptCustomerRequest(EVERYDAY)
await sleep(1500)
p.rewards.submitRecommendationToConvex({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 })
await until(() => st(p).ledger?.balance === 25 && st(p).ledger?.shopOpen === true)
ok(wallet(p).balance === 25 && st(p).ledger.shopOpen, "reward saved: balance 25, shop open")

// Double click while pending: the second call is refused locally (the server would dedupe anyway).
const [c1, c2] = await Promise.all([p.rewards.purchaseSupplyOnServer("starter-seed-packet"), p.rewards.purchaseSupplyOnServer("starter-seed-packet")])
ok(c1.status === "purchased" && c1.price === 10 && c1.quantity === 1 && c1.balance === 15 && c2.status === "busy", "buy with 25 coins (double click): one purchase, −10, quantity 1, 15 left")
ok(wallet(p).balance === 15 && wallet(p).spent === 10 && inv(p)["starter-seed-packet"] === 1, "Ledger balance and Garden inventory update from the same saved ledger")

// Lost reply, then retry after a refresh: same request ID, no second charge.
const sentBefore = sentPurchaseIds.length
loseNextPurchaseReply = true
const lost = await p.rewards.purchaseSupplyOnServer("ceramic-planting-pot")
ok(lost.status === "network", "reply lost: shown as a network problem")
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
const retry = await p.rewards.purchaseSupplyOnServer("ceramic-planting-pot")
ok(sentPurchaseIds.length === sentBefore + 2 && sentPurchaseIds[sentBefore] === sentPurchaseIds[sentBefore + 1], "retry reuses the same request ID")
ok(retry.status === "already-processed" && retry.balance === 7 && retry.quantity === 1, "retry after lost reply (after refresh): already processed, charged once (7 left)")
ok(wallet(p).balance === 7 && st(p).ledger.purchases.length === 2, "2 saved purchases in history, no duplicate")
const afterRetry = 7

const poor = await p.rewards.purchaseSupplyOnServer("watering-can")
ok(poor.status === "insufficient-funds", "insufficient funds refused")
const future = await p.rewards.purchaseSupplyOnServer("mixing-bowl")
ok(future.status === "coming-soon", "future supply refused")

// New tab: same saved balance and inventory.
p = await page(browserA, new Map())
await until(() => st(p).ledgerLoaded)
ok(wallet(p).balance === afterRetry && inv(p)["starter-seed-packet"] === 1 && inv(p)["ceramic-planting-pot"] === 1, "new tab: same balance and inventory")

// Offline purchase: nothing charged, network status.
offline = true
const off = await p.rewards.purchaseSupplyOnServer("starter-seed-packet")
offline = false
ok(off.status === "network", "offline: network error shown, nothing charged")

// ----- Isolation -----
p = await page(new Map(), new Map())
await until(() => st(p).ledgerLoaded)
ok(wallet(p).balance === 0 && Object.keys(inv(p)).length === 0, "another player sees none of A's coins or supplies")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
