// Phase 3 simulated browser against the Convex DEV deployment, using the Framer
// modules (ConvexConnection, ProgressSync, RewardSync) and the StoreProgress excerpt.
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
})
const realFetch = globalThis.fetch
let offline = false
/** Next submitRecommendation reaches the server, but the browser never sees the reply. */
let loseNextSubmitReply = false
let submitCalls = 0
globalThis.fetch = (async (url: any, init: any) => {
    if (offline) throw new TypeError("Failed to fetch")
    const isSubmit = typeof init?.body === "string" && init.body.includes("recommendations:submitRecommendation")
    if (isSubmit) submitCalls++
    const res = await (realFetch as any)(url, init)
    if (isSubmit && loseNextSubmitReply) {
        loseNextSubmitReply = false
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
    sp.getProgress() // first render: starts the tutorial sync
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
const COLORFUL = { scenario: "colorful-confidence", customer: "avery-brooks", scenarioName: "Colorful Confidence" }
const T = Date.now() - 120_000
const look = (submittedAt: number, product = "cloud-paint", intensities = [40, 60]) => ({ scenario: "everyday-essentials", product, intensities, submittedAt })
const keyOf = (s: any) => `${s.submittedAt}:${s.scenario}:${s.product}`
const st = (p: any) => p.rewards.getRewardSyncState()

// ----- Player A -----
const browserA: Store = new Map()
const tab1: Store = new Map()
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
p.sp.acceptCustomerRequest(EVERYDAY)
const fail = look(T, "futuredew")
p.rewards.submitRecommendationToConvex(fail)
await until(() => Boolean(st(p).results[keyOf(fail)]))
ok(st(p).results[keyOf(fail)]?.rewardStatus === "failed" && st(p).ledger?.earned === 0, "failed recommendation saved, no coins")

const win = look(T + 1000)
p.rewards.submitRecommendationToConvex(win)
await until(() => Boolean(st(p).results[keyOf(win)]) && st(p).ledger?.earned === 25)
ok(st(p).results[keyOf(win)]?.rewardStatus === "rewarded" && st(p).ledger?.earned === 25, "success for the accepted request: +25 saved")

const callsBefore = submitCalls
p.rewards.submitRecommendationToConvex(win) // the effect re-running on the same page
await sleep(500)
ok(submitCalls === callsBefore, "same look reported again on the page: not re-sent")

p = await page(browserA, tab1) // refresh /customer-outcome: the hand-off is re-read and re-reported
p.rewards.submitRecommendationToConvex(win)
await until(() => st(p).ledgerLoaded)
await sleep(500)
ok(submitCalls === callsBefore && st(p).ledger?.earned === 25 && st(p).ledger?.attempts.length === 2, "refresh: nothing re-sent, balance unchanged (25), 2 attempts")

p = await page(browserA, new Map()) // new tab, same site address
await until(() => st(p).ledgerLoaded)
ok(st(p).ledger?.earned === 25 && st(p).ledger?.transactions.length === 1, "new tab: same saved rewards")

// Lost reply: the server records the reward but the browser gets a network error, then retries.
p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
const again = look(T + 2000)
loseNextSubmitReply = true
p.rewards.submitRecommendationToConvex(again)
await until(() => st(p).phase === "offline")
ok(st(p).phase === "offline" && st(p).pending === 1, "reply lost: kept as unsent and shown as offline")
await until(() => Boolean(st(p).results[keyOf(again)]), 15000)
ok(st(p).results[keyOf(again)]?.rewardStatus === "already-rewarded" && st(p).ledger?.earned === 25 && st(p).ledger?.transactions.length === 1, "retry after lost reply: no duplicate transaction")

// ----- Player C: everything happens offline, then a reload, then back online -----
const browserC: Store = new Map()
const tabC: Store = new Map()
p = await page(browserC, tabC)
await until(() => st(p).ledgerLoaded)
offline = true
p.sp.acceptCustomerRequest(COLORFUL)
const cLook = { scenario: "colorful-confidence", product: "lip-line-duo", intensities: [95], submittedAt: T + 3000 }
p.rewards.submitRecommendationToConvex(cLook)
await sleep(800)
ok(st(p).pending === 1 && st(p).phase === "waiting", "offline: recommendation queued behind the unsaved accepted request")
p = await page(browserC, tabC) // reload while offline
await sleep(800)
ok(st(p).pending === 1, "reload while offline: queued recommendation survives")
offline = false
await until(() => Boolean(st(p).results[keyOf(cLook)]) && st(p).ledger?.earned === 35, 40000)
ok(st(p).results[keyOf(cLook)]?.rewardStatus === "rewarded" && st(p).ledger?.earned === 35, "back online: request saved first, then rewarded once (+35)")

// ----- Older tab with unlinked local progress (no migration) -----
const browserD: Store = new Map()
const legacy: Store = new Map()
legacy.set("glossier-play:local-progress", JSON.stringify({ tutorialDone: ["welcome-to-the-store"], acceptedRequest: EVERYDAY }))
p = await page(browserD, legacy)
await until(() => st(p).ledgerLoaded)
await sleep(1500)
const before = submitCalls
p.rewards.submitRecommendationToConvex(look(T + 4000))
await sleep(1500)
ok(submitCalls === before && st(p).phase === "local-only" && (st(p).ledger?.attempts.length ?? 0) === 0, "unlinked older tab: nothing sent, local game unchanged")

// ----- Isolation -----
p = await page(new Map(), new Map())
await until(() => st(p).ledgerLoaded)
ok(st(p).ledger?.earned === 0 && st(p).ledger?.attempts.length === 0, "a different player sees none of A's or C's rewards")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
