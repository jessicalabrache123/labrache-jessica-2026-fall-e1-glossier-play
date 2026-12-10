// Phase 7 (Pigment Bench) simulated browser against the Convex DEV deployment, using the Framer modules
// (ConvexConnection, ProgressSync, RewardSync, Formulation) and the StoreProgress excerpt.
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
let loseNextFormulationReply = false
const formBodies: any[] = []
globalThis.fetch = (async (url: any, init: any) => {
    const body = typeof init?.body === "string" ? init.body : ""
    const isForm = body.includes("formulation:createFormulation")
    if (isForm) formBodies.push(JSON.parse(body))
    const res = await (realFetch as any)(url, init)
    if (isForm && loseNextFormulationReply) {
        loseNextFormulationReply = false
        await res.text()
        throw new TypeError("Failed to fetch (connection dropped after send)")
    }
    return res
}) as any

let n = 0
async function page(browser: Store, tab: Store) {
    ;(globalThis as any).window = {
        location: { origin: "https://sim.framer.website", hostname: "sim.framer.website", reload() {} },
        addEventListener() {},
        localStorage: mkStorage(browser),
        sessionStorage: mkStorage(tab),
    }
    const dir = join(here, "loads", String(++n))
    mkdirSync(dir, { recursive: true })
    for (const f of ["ConvexConnection.tsx.ts", "ProgressSync.tsx.ts", "RewardSync.tsx.ts", "StoreProgress.excerpt.ts", "Formulation.tsx.ts"]) cpSync(join(here, f), join(dir, f))
    const rewards = await import(pathToFileURL(join(dir, "RewardSync.tsx.ts")).href)
    const sp = await import(pathToFileURL(join(dir, "StoreProgress.excerpt.ts")).href)
    const form = await import(pathToFileURL(join(dir, "Formulation.tsx.ts")).href)
    const conn = await import(pathToFileURL(join(dir, "ConvexConnection.tsx.ts")).href)
    sp.getProgress()
    rewards.startRewardSync()
    return { sp, rewards, form, conn, tab }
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
const UNRESOLVED = "glossier-play:convex-formulation:v1"
const st = (p: any) => p.rewards.getRewardSyncState()
const pigments = (p: any) => st(p).ledger?.ingredients.find((i: any) => i.ingredient === "botanical-pigment")?.quantity ?? 0
const creations = (p: any) => st(p).ledger?.creations ?? []
async function growPigment(p: any) {
    await p.rewards.purchaseSupplyOnServer(SEED)
    const planted = await p.rewards.plantSeedOnServer(SEED)
    const id = planted.planting.id
    for (const s of ["planted", "sprout", "bud"]) await p.rewards.waterPlantOnServer(id, s)
    return (await p.rewards.harvestPlantOnServer(id)).status
}

const browserA: Store = new Map()
const tab1: Store = new Map()
let p = await page(browserA, tab1)
await until(() => st(p).ledgerLoaded)
const l0 = st(p).ledger
ok(l0.formulas.length === 8 && l0.creations.length === 0 && l0.creationLimit === 100, "saved snapshot: 8 formulas, no creations, limit 100")
ok(p.form.formulaOptions(l0.formulas, {}, true).filter((o: any) => o.productType === "lip-tint").map((o: any) => o.shadeName).sort().join(",") === "Berry,Peach,Petal Pink,Rose", "Pigment Bench options come from the server catalog (4 lip shades)")

const closed = await p.form.formulateOnServer("rose-cheek-tint", "")
ok(closed.status === "garden-closed" && !tab1.has(UNRESOLVED), "Garden Studio locked: refused, nothing pending")

p.sp.acceptCustomerRequest(EVERYDAY)
await sleep(1500)
p.rewards.submitRecommendationToConvex({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 })
await until(() => st(p).ledger?.garden.open === true)
const none = await p.form.formulateOnServer("rose-cheek-tint", "")
ok(none.status === "not-enough-ingredients" && none.ingredient.onHand === 0 && /Harvest a bloomed plant/.test(none.message), "0 pigment: not enough, with harvest instructions")

const sentBefore = formBodies.length
const bad = await p.form.formulateOnServer("rose-cheek-tint", "x".repeat(41))
const bad2 = await p.form.formulateOnServer("rose-cheek-tint", "<script>")
ok(bad.status === "invalid" && bad2.status === "invalid" && formBodies.length === sentBefore, "41 characters / symbols refused in the browser (nothing sent)")

ok((await growPigment(p)) === "harvested" && (await growPigment(p)) === "harvested" && pigments(p) === 2, "grew and harvested 2 Botanical Pigment")
const before = { ...st(p).ledger }

// Double click: one request, the second click is busy.
const [d1, d2] = await Promise.all([p.form.formulateOnServer("rose-cheek-tint", "  Sunday   Flush "), p.form.formulateOnServer("rose-cheek-tint", "Sunday Flush")])
ok(d1.status === "created" && d2.status === "busy", "double click: created once, second click busy")
ok(pigments(p) === 1 && creations(p).length === 1 && creations(p)[0].name === "Sunday Flush" && creations(p)[0].color === "#C9566A", "ledger refreshed: 1 pigment left; creation saved with the server's shade")
ok(st(p).ledger.balance === before.balance && JSON.stringify(st(p).ledger.inventory) === JSON.stringify(before.inventory) && st(p).ledger.attempts.length === before.attempts.length, "coins, supplies and recommendations unchanged")
ok(!tab1.has(UNRESOLVED), "answered request cleared from the tab")

// Lost reply, then retry with the same choice: same request ID, no second pigment used.
loseNextFormulationReply = true
const lost = await p.form.formulateOnServer("berry-lip-tint", "")
ok(lost.status === "network" && tab1.has(UNRESOLVED), "reply lost: network message, request kept for retry")
const retry = await p.form.formulateOnServer("berry-lip-tint", "")
const fids = formBodies.filter((b) => b.args.formula === "berry-lip-tint").map((b) => b.args.formulationRequestId)
ok(retry.status === "already-created" && fids.at(-1) === fids.at(-2) && /no extra Botanical Pigment/.test(retry.message), "retry reuses the request ID: already created")
ok(pigments(p) === 0 && creations(p).length === 2 && creations(p)[0].name === "Berry Lip Tint", "pigment used once; default name; newest first")
const fresh = await p.form.formulateOnServer("berry-lip-tint", "")
ok(fresh.status === "not-enough-ingredients" && formBodies.at(-1).args.formulationRequestId !== fids.at(-1), "a later click is a new request (and has no pigment)")

// Two tabs of the same browser, one pigment.
await p.conn.callAuthed("mutation", "devTools:grantTestCoins", { amount: 25, grantRequestId: crypto.randomUUID() })
ok((await growPigment(p)) === "harvested" && pigments(p) === 1, "third pigment (seed bought with test coins)")
const tabA = await page(browserA, new Map())
const tabB = await page(browserA, new Map())
await until(() => st(tabA).ledgerLoaded && st(tabB).ledgerLoaded)
const [ta, tb] = await Promise.all([tabA.form.formulateOnServer("peach-cheek-tint", ""), tabB.form.formulateOnServer("petal-pink-lip-tint", "Tab B")])
const sts = [ta.status, tb.status].sort().join(",")
ok(sts === "created,not-enough-ingredients", "two tabs, one pigment: exactly one created (" + sts + ")")
await tabA.rewards.refreshSavedLedger()
ok(pigments(tabA) === 0 && creations(tabA).length === 3, "never negative; 3 creations")

// Reload restores; another player sees none.
p = await page(browserA, new Map())
await until(() => st(p).ledgerLoaded)
ok(creations(p).length === 3 && creations(p).at(-1).name === "Sunday Flush", "new page load: creations restored from Convex")
const other = await page(new Map(), new Map())
await until(() => st(other).ledgerLoaded)
ok(creations(other).length === 0, "another browser (player) sees none")

// Message mapping for states the live run can't reach cheaply.
ok(/100 creations/.test(p.form.formulationMessage("limit-reached", null, null)) && /locked/.test(p.form.formulationMessage("garden-closed", null, null)), "limit-reached and garden-closed messages")
ok(p.form.checkCreationName("   ").name === null && p.form.checkCreationName("Été rosé").name === "Été rosé" && p.form.checkCreationName("a".repeat(40)).error === null, "name rules: blank = default, unicode ok, 40 ok")

globalThis.fetch = realFetch
process.exit(process.exitCode ?? 0)
