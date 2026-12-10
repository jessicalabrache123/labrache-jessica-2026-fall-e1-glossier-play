// Simulated browser against the Convex DEV deployment.
// Each "page load" gets fresh copies of the modules (like a real reload).
// A "tab" is its own sessionStorage; a "browser" is its own localStorage (auth tokens), shared by its tabs.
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
globalThis.fetch = (async (...a: any[]) => {
    if (offline) throw new TypeError("Failed to fetch")
    return (realFetch as any)(...a)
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
    for (const f of ["ConvexConnection.tsx.ts", "ProgressSync.tsx.ts", "StoreProgress.excerpt.ts"]) cpSync(join(here, f), join(dir, f))
    const sync = await import(pathToFileURL(join(dir, "ProgressSync.tsx.ts")).href)
    const sp = await import(pathToFileURL(join(dir, "StoreProgress.excerpt.ts")).href)
    sp.getProgress() // what useProgress() does on first render
    return { sp, sync }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function settle(sync: any, want?: string) {
    for (let i = 0; i < 150; i++) {
        await sleep(100)
        const s = sync.useProgressSync()
        if (s.phase !== "loading" && s.phase !== "saving" && (!want || s.phase === want)) return s
    }
    return sync.useProgressSync()
}
const ok = (c: boolean, m: string) => {
    console.log((c ? "PASS " : "FAIL ") + m)
    if (!c) process.exitCode = 1
}
const REQ = { scenario: "everyday-natural", customer: "sophie-chen", scenarioName: "Everyday natural" }

const browserA: Store = new Map()
const tab1: Store = new Map()
let p = await page(browserA, tab1)
let s = await settle(p.sync)
ok(s.phase === "synced" && s.server?.completedSteps.length === 0, "new anonymous player: empty saved progress, tab linked")

p.sp.completeTutorialStep("welcome-to-the-store")
p.sp.noteCurrentTutorialStep("meet-your-first-customer")
p.sp.acceptCustomerRequest(REQ)
s = await settle(p.sync, "synced")
ok(
    JSON.stringify(s.server.completedSteps) === '["welcome-to-the-store"]' &&
        s.server.currentStep === "meet-your-first-customer" &&
        s.server.acceptedRequest?.scenario === REQ.scenario &&
        s.server.firstRequestAccepted,
    "tutorial step, current step and accepted request saved",
)

p = await page(browserA, tab1)
s = await settle(p.sync)
ok(s.phase === "synced" && p.sp.getProgress().tutorialDone[0] === "welcome-to-the-store" && p.sp.getProgress().acceptedRequest?.scenario === REQ.scenario, "refresh (same tab): same progress, still linked")

const tab2: Store = new Map()
p = await page(browserA, tab2)
s = await settle(p.sync)
ok(s.phase === "synced" && p.sp.getProgress().tutorialDone.includes("welcome-to-the-store") && p.sp.getProgress().acceptedRequest?.scenario === REQ.scenario, "new tab, same site: progress loaded from Convex into the empty tab")
p.sp.completeTutorialStep("browse-the-shelf")
await settle(p.sync, "synced")
p = await page(browserA, tab1)
await settle(p.sync)
ok(p.sp.getProgress().tutorialDone.includes("browse-the-shelf"), "refreshing tab 1 picks up the step completed in tab 2")

// Pre-existing local progress (played before Phase 2): never overwritten or uploaded.
const browserB: Store = new Map()
const legacy: Store = new Map()
legacy.set("glossier-play:local-progress", JSON.stringify({ tutorialDone: ["welcome-to-the-store"], tutorialSkipped: true, acceptedRequest: null, other: "keep-me" }))
p = await page(browserB, legacy)
s = await settle(p.sync)
p.sp.completeTutorialStep("another-step")
await sleep(1500)
const sB = p.sync.useProgressSync()
ok(s.phase === "local-only" && sB.server.completedSteps.length === 0 && !sB.server.skipped, "existing local progress: tab stays local-only, nothing uploaded")
const kept = JSON.parse(legacy.get("glossier-play:local-progress")!)
ok(kept.other === "keep-me" && kept.tutorialSkipped === true && kept.tutorialDone.includes("welcome-to-the-store"), "existing local progress left untouched (not overwritten)")

// Isolation: browser B is a different player.
p = await page(browserB, new Map())
s = await settle(p.sync)
ok(s.server.completedSteps.length === 0 && !s.server.acceptedRequest && p.sp.getProgress().tutorialDone.length === 0, "a different player can't see player A's progress")

// Network failure.
p = await page(browserA, tab1)
await settle(p.sync)
offline = true
p.sp.completeTutorialStep("offline-step")
await sleep(500)
s = p.sync.useProgressSync()
ok(s.phase === "offline" && s.pending === 1 && p.sp.getProgress().tutorialDone.includes("offline-step"), "offline: game keeps working, change queued (1 unsent)")
p = await page(browserA, tab1)
await sleep(800)
ok(p.sp.getProgress().tutorialDone.includes("offline-step") && p.sync.useProgressSync().phase === "offline", "reload while offline: local progress intact, still offline")
offline = false
s = await settle(p.sync, "synced")
ok(s.phase === "synced" && s.server.completedSteps.includes("offline-step"), "back online: queued change delivered after retry")
p.sp.restartTutorial()
s = await settle(p.sync, "synced")
ok(s.server.completedSteps.length === 0 && s.server.acceptedRequest === null && s.server.firstRequestAccepted === true, "restart tutorial saved; first-request milestone kept")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
