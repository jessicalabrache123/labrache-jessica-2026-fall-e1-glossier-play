// Testing Tools simulated browser against the Convex DEV deployment, using the Framer modules
// (ConvexConnection, ProgressSync, RewardSync, DevTools) and the StoreProgress excerpt.
// A "page load" = fresh module copies. A "tab" = its own sessionStorage. A "browser" = its own localStorage.
import { cpSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

type Store = Map<string, string>
const here = dirname(fileURLToPath(import.meta.url))
const mkStorage = (m: Store) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
        return m.size
    },
})
const realFetch = globalThis.fetch
let loseNextDevReply = false
const devBodies: any[] = []
globalThis.fetch = (async (url: any, init: any) => {
    const body = typeof init?.body === "string" ? init.body : ""
    const isDev = body.includes("devTools:") && !body.includes("devTools:status")
    if (isDev) devBodies.push(JSON.parse(body))
    const res = await (realFetch as any)(url, init)
    if (isDev && loseNextDevReply) {
        loseNextDevReply = false
        await res.text()
        throw new TypeError("Failed to fetch (connection dropped after send)")
    }
    return res
}) as any

let n = 0
let reloads = 0
async function page(browser: Store, tab: Store) {
    ;(globalThis as any).window = {
        location: { origin: "https://sim.framer.website", hostname: "sim.framer.website", reload: () => void reloads++ },
        addEventListener() {},
        localStorage: mkStorage(browser),
        sessionStorage: mkStorage(tab),
    }
    const dir = join(here, "loads", String(++n))
    mkdirSync(dir, { recursive: true })
    for (const f of ["ConvexConnection.tsx.ts", "ProgressSync.tsx.ts", "RewardSync.tsx.ts", "StoreProgress.excerpt.ts", "DevTools.tsx.ts"]) cpSync(join(here, f), join(dir, f))
    const rewards = await import(pathToFileURL(join(dir, "RewardSync.tsx.ts")).href)
    const sp = await import(pathToFileURL(join(dir, "StoreProgress.excerpt.ts")).href)
    const dev = await import(pathToFileURL(join(dir, "DevTools.tsx.ts")).href)
    sp.getProgress()
    rewards.startRewardSync()
    return { sp, rewards, dev }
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
const st = (p: any) => p.rewards.getRewardSyncState()

const browserA: Store = new Map()
const tab1: Store = new Map()
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
ok((await p.dev.devToolsAvailability()).value?.enabled === true, "panel sees the tools enabled on dev")

// Test coins: double click, lost reply + retry.
const [g1, g2] = await Promise.all([p.dev.grantTestCoins(100), p.dev.grantTestCoins(100)])
ok(g1.status === "granted" && g2.status === "busy" && st(p).ledger.balance === 100 && st(p).ledger.testCoins === 100, "double click: one grant of 100")
loseNextDevReply = true
const lost = await p.dev.grantTestCoins(25)
ok(lost.status === "network", "grant reply lost: network message")
const retry = await p.dev.grantTestCoins(25)
const ids = devBodies.filter((b) => b.path === "devTools:grantTestCoins").map((b) => b.args.grantRequestId)
ok(retry.status === "already-granted" && ids.at(-1) === ids.at(-2) && st(p).ledger.balance === 125, "retry reuses the request ID: already granted, balance 125 (not 150)")
const next = await p.dev.grantTestCoins(25)
ok(next.status === "granted" && st(p).ledger.balance === 150, "a later click is a new grant (150)")
ok(st(p).ledger.testCoinGrants.length === 3 && st(p).ledger.transactions.length === 0, "grants listed as test coins, not as rewards")

// Play: unlock, buy a seed with test coins.
p.sp.acceptCustomerRequest(EVERYDAY)
await sleep(1500)
p.rewards.submitRecommendationToConvex({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 })
await until(() => st(p).ledger?.shopOpen === true)
const buy = await p.rewards.purchaseSupplyOnServer(SEED)
ok(buy.status === "purchased" && buy.balance === 165, "Supplies Shop buys with the granted balance (175 − 10)")

// Reset recommendations: reload, history cleared except the paid one, request cleared.
const before = reloads
const rr = await p.dev.resetRecommendations()
ok(rr.status === "reset" && reloads === before + 1 && ![...tab1.keys()].some((k) => k.startsWith("glossier-play:")), "reset recommendations: tab game state cleared, page reloads")
ok(browserA.has("glossier-play:convex-auth:v1"), "sign-in kept (browser storage untouched)")
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
await sleep(1500)
const l = st(p).ledger
ok(l.attempts.length === 1 && l.attempts[0].rewardStatus === "rewarded" && l.balance === 165 && l.shopOpen && p.sp.getProgress().acceptedRequest === null, "after reload: accepted request cleared; coins, completion and unlock kept")

// Start Fresh
const sf = await p.dev.startFresh()
ok(sf.status === "reset" && reloads === before + 2, "start fresh: page reloads")
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
await sleep(1500)
const f = st(p).ledger
ok(f.balance === 0 && f.testCoins === 0 && f.inventory.length === 0 && f.attempts.length === 0 && !f.shopOpen && p.sp.getProgress().tutorialDone.length === 0, "after reload: a fresh game (0 coins, no supplies, shop locked)")
ok(p.sp.inventoryCounts(p.sp.getProgress())[SEED] === undefined, "Supplies Shop inventory is empty")

// New tab of the same browser sees the same fresh state.
const tab2 = await page(browserA, new Map())
await until(() => st(tab2).ledgerLoaded)
ok(st(tab2).ledger.balance === 0 && st(tab2).ledger.attempts.length === 0, "new tab: same fresh state, same identity")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
