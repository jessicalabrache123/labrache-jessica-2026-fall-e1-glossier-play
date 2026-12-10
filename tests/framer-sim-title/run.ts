// Home / title screen simulated browser against the Convex DEV deployment, using the Framer modules
// Game/ConvexConnection.tsx (with peekQuery) and Game/TitleStatus.tsx, plus Game/GameSettings.tsx.
// A "page load" = fresh module copies. A "browser" = its own localStorage.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

type Store = Map<string, string>
const here = dirname(fileURLToPath(import.meta.url))
const KEY = "glossier-play:convex-auth:v1"

// Build the Node copies: the Framer sources with their imports replaced by shims.
const shim = (src: string) =>
    src
        .replace('import { useSyncExternalStore } from "react"', "const useSyncExternalStore = (s: any, g: any, _h?: any) => g()")
        .replace('import { useEffect, useState } from "react"', "const useEffect = (..._a: any[]) => {}; const useState = (v: any) => [v, () => {}]")
        .replace('import { RenderTarget } from "framer"', 'const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }')
        .replace('from "./ConvexConnection.tsx"', 'from "./ConvexConnection.tsx.ts"')
const base = readFileSync(join(here, "../framer-sim-phase7/ConvexConnection.tsx.ts"), "utf8")
writeFileSync(join(here, "ConvexConnection.tsx.ts"), base.replace(/\s*$/, "\n") + readFileSync(join(here, "ConvexConnection.peek.txt"), "utf8"))
writeFileSync(join(here, "TitleStatus.tsx.ts"), shim(readFileSync(join(here, "TitleStatus.tsx"), "utf8")))
writeFileSync(join(here, "GameSettings.tsx.ts"), shim(readFileSync(join(here, "GameSettings.tsx"), "utf8")))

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
let bodies: string[] = []
let offline = false
globalThis.fetch = (async (url: any, init: any) => {
    if (offline) throw new TypeError("Failed to fetch")
    bodies.push(typeof init?.body === "string" ? init.body : "")
    return (realFetch as any)(url, init)
}) as any

let n = 0
async function page(browser: Store, opts: { reducedMotion?: boolean } = {}) {
    const listeners: any[] = []
    ;(globalThis as any).window = {
        location: { origin: "https://sim.framer.website", hostname: "sim.framer.website", reload() {} },
        addEventListener(type: string, fn: any) {
            listeners.push([type, fn])
        },
        localStorage: mkStorage(browser),
        sessionStorage: mkStorage(new Map()),
        matchMedia: () => ({ matches: opts.reducedMotion === true, addEventListener() {} }),
    }
    const dir = join(here, "loads", String(++n))
    mkdirSync(dir, { recursive: true })
    for (const f of ["ConvexConnection.tsx.ts", "TitleStatus.tsx.ts", "GameSettings.tsx.ts"]) cpSync(join(here, f), join(dir, f))
    const conn = await import(pathToFileURL(join(dir, "ConvexConnection.tsx.ts")).href)
    const title = await import(pathToFileURL(join(dir, "TitleStatus.tsx.ts")).href)
    const settings = await import(pathToFileURL(join(dir, "GameSettings.tsx.ts")).href)
    return { conn, title, settings }
}

const ok = (c: boolean, m: string) => {
    console.log((c ? "PASS " : "FAIL ") + m)
    if (!c) process.exitCode = 1
}
const sent = () => bodies.map((b) => { try { return JSON.parse(b) } catch { return {} } })
const anonymousSignIns = () => sent().filter((b) => b.path === "auth:signIn" && b.args?.provider === "anonymous").length
const mutations = () => sent().filter((b) => b.path && !["auth:signIn", "players:getTitleStatus"].includes(b.path))

// 1. A brand-new browser visits Home.
const fresh: Store = new Map()
bodies = []
let p = await page(fresh)
let load = await p.title.loadTitleStatus()
ok(load.phase === "ready" && load.status === null, "new browser: ready, no status (new player)")
ok(bodies.length === 0, "new browser: no request sent at all (no anonymous sign-in, nothing created)")
ok(fresh.size === 0, "new browser: nothing stored in localStorage")
let m = p.title.titleMenuState(load, "en-US")
ok(m.newGame === "start" && !m.continueEnabled && m.note === "No saved game yet. Start a New Game!", "new player: New Game starts, Continue disabled with a reason")

// 2. The same browser opens a game page once (creates an empty save), then comes back Home.
p = await page(fresh)
await p.conn.connect()
const save = p.conn.useConvexConnection().save
ok(!!save?.saveId, "game page created this browser's save (as before)")
bodies = []
p = await page(fresh)
load = await p.title.loadTitleStatus()
ok(load.phase === "ready" && load.status?.hasSave === true && load.status.hasProgress === false, "empty save: hasSave, no progress")
m = p.title.titleMenuState(load, "en-US")
ok(m.newGame === "start" && !m.continueEnabled, "empty save: still treated as a new game")
ok(anonymousSignIns() === 0 && mutations().length === 0, "Home sent only read-only calls")

// 3. Play a little (complete a tutorial step) on a game page, then back to Home.
p = await page(fresh)
const done = await p.conn.callAuthed("mutation", "progress:applyTutorialEvents", { events: [{ type: "completeStep", step: "ring-the-bell" }] })
ok(done.ok, "played: completed a tutorial step")
const progressBefore = (await p.conn.callAuthed("query", "progress:getMyProgress")).value
bodies = []
p = await page(fresh)
load = await p.title.loadTitleStatus()
ok(load.status?.hasProgress === true && typeof load.status.lastPlayedAt === "number", "returning: hasProgress with lastPlayedAt")
m = p.title.titleMenuState(load, "en-US")
ok(m.newGame === "confirm-returning" && m.continueEnabled && m.continueIsPrimary && /^Last played /.test(m.note), "returning: Continue primary, New Game asks first, Last played shown: " + m.note)
ok(anonymousSignIns() === 0 && mutations().length === 0, "returning: Home sent only read-only calls")
p = await page(fresh)
const progressAfter = (await p.conn.callAuthed("query", "progress:getMyProgress")).value
ok(progressAfter.lastSavedAt === progressBefore.lastSavedAt && progressAfter.completedSteps.join() === progressBefore.completedSteps.join(), "saved progress unchanged by visiting Home")

// 4. Expired access token: Home refreshes the session (same player), never signs in anew.
const stored = JSON.parse(fresh.get(KEY)!)
fresh.set(KEY, JSON.stringify({ token: "expired.token.x", refreshToken: stored.refreshToken }))
bodies = []
p = await page(fresh)
load = await p.title.loadTitleStatus()
ok(load.status?.hasProgress === true, "expired access token: refreshed, same saved game found")
ok(anonymousSignIns() === 0 && sent().some((b) => b.path === "auth:signIn" && b.args?.refreshToken), "expired access token: refresh only, no new identity")
ok(JSON.parse(fresh.get(KEY)!).refreshToken !== stored.refreshToken, "refreshed tokens stored for the game pages")

// 5. Server rejects a fresh-looking token (401): refresh once and retry.
const now = JSON.parse(fresh.get(KEY)!)
const parts = now.token.split(".")
const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString())
claims.sub = "forged|x"
fresh.set(KEY, JSON.stringify({ token: [parts[0], Buffer.from(JSON.stringify(claims)).toString("base64url"), parts[2]].join("."), refreshToken: now.refreshToken }))
bodies = []
p = await page(fresh)
load = await p.title.loadTitleStatus()
ok(load.status?.hasProgress === true && anonymousSignIns() === 0, "rejected token: refreshed and retried, same save, no new identity")

// 6. Ended session (refresh token no longer valid): new player, and the stored tokens are left alone.
const ended: Store = new Map([[KEY, JSON.stringify({ token: "expired.token.x", refreshToken: "ended-session" })]])
bodies = []
p = await page(ended)
load = await p.title.loadTitleStatus()
ok(load.phase === "ready" && load.status === null, "ended session: treated as a new player")
ok(anonymousSignIns() === 0 && JSON.parse(ended.get(KEY)!).refreshToken === "ended-session", "ended session: no new identity, stored tokens untouched")

// 7. Offline: error state keeps saves safe.
offline = true
p = await page(fresh)
load = await p.title.loadTitleStatus()
offline = false
m = p.title.titleMenuState(load, "en-US")
ok(load.phase === "error" && m.newGame === "confirm-unknown" && m.continueEnabled, "offline: Continue available, New Game asks first (never starts over blindly)")

// 8. Another browser can't see this player's status.
const other: Store = new Map()
p = await page(other)
await p.conn.connect()
p = await page(other)
load = await p.title.loadTitleStatus()
ok(load.status?.hasProgress === false, "isolation: a second browser sees only its own (empty) save")

// 9. Checking state.
m = p.title.titleMenuState({ phase: "checking", status: null, message: null })
ok(m.newGame === "wait" && !m.continueEnabled, "while checking: both main buttons wait")

// 10. Reduce Motion setting (browser-only).
const prefs: Store = new Map()
p = await page(prefs, { reducedMotion: true })
let pref = p.settings.useMotionPreference()
ok(pref.setting === null && pref.system === true && pref.reduceMotion === true, "Reduce Motion follows the device by default (device: reduce)")
p.settings.setReduceMotion(false)
pref = p.settings.useMotionPreference()
ok(pref.reduceMotion === false && prefs.get("glossier-play:settings:v1") === '{"reduceMotion":false}', "player choice overrides the device and is saved locally")
p = await page(prefs, { reducedMotion: true })
ok(p.settings.useMotionPreference().reduceMotion === false, "choice persists across page loads")
p.settings.setReduceMotion(null)
ok(!prefs.has("glossier-play:settings:v1") && p.settings.useMotionPreference().reduceMotion === true, "Use device setting clears the saved choice")
p = await page(new Map([["glossier-play:settings:v1", "{not json"]]))
ok(p.settings.useMotionPreference().setting === null, "corrupt saved setting is ignored")
