import { callAuthed } from "./ConvexConnection.tsx.ts"
import { getRewardSyncState, refreshSavedLedger, startRewardSync } from "./RewardSync.tsx.ts"
import { progressLink } from "./ProgressSync.tsx.ts"

/**
 * Development testing tools (the Testing Tools card on /convex-check).
 *
 * The Convex functions (convex/devTools.ts) refuse to run anywhere except the
 * development deployment with DEV_TEST_TOOLS=enabled, and only ever change the
 * signed-in player's own data. Hiding this card is not the protection; the
 * server checks are.
 */

export type DevToolsAvailability = { enabled: boolean; reason: "wrong-deployment" | "setting-off" | null }

export function devToolsAvailability(): Promise<{ ok: boolean; value: DevToolsAvailability | null; message: string | null }> {
    return callAuthed<DevToolsAvailability>("query", "devTools:status").then((r) => ({ ok: r.ok, value: r.ok ? r.value! : null, message: r.ok ? null : r.message ?? "Couldn't reach Convex" }))
}

export const TEST_COIN_AMOUNTS = [25, 100, 500] as const
export type TestCoinAmount = (typeof TEST_COIN_AMOUNTS)[number]
export const MAX_TEST_COINS = 10000

export interface DevResult {
    ok: boolean
    status: string
    message: string
}

const UNRESOLVED_GRANT_KEY = "glossier-play:convex-dev-grant:v1"
let busy = false

function newRequestId(): string {
    const c: any = typeof crypto !== "undefined" ? crypto : null
    if (c && typeof c.randomUUID === "function") return c.randomUUID()
    return "g-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12)
}

async function run(fn: () => Promise<DevResult>): Promise<DevResult> {
    startRewardSync()
    if (busy) return { ok: false, status: "busy", message: "Another testing action is still running." }
    busy = true
    try {
        return await fn()
    } finally {
        busy = false
    }
}

/**
 * Adds test coins. A grant whose reply was lost keeps its request ID, so
 * clicking the same amount again can't add it twice.
 */
export function grantTestCoins(amount: TestCoinAmount): Promise<DevResult> {
    return run(async () => {
        let requestId = newRequestId()
        try {
            const raw = JSON.parse(window.sessionStorage.getItem(UNRESOLVED_GRANT_KEY) ?? "null")
            if (raw && raw.amount === amount && typeof raw.requestId === "string") requestId = raw.requestId
            window.sessionStorage.setItem(UNRESOLVED_GRANT_KEY, JSON.stringify({ amount, requestId }))
        } catch {}
        const r = await callAuthed<{ status: "granted" | "already-granted" | "cap-reached"; amount: number; balance: number; testCoins: number }>("mutation", "devTools:grantTestCoins", { amount, grantRequestId: requestId })
        if (!r.ok && r.network) return { ok: false, status: "network", message: (r.message ?? "Network error") + ". Nothing is lost: clicking +" + amount + " again won't add it twice." }
        try {
            window.sessionStorage.removeItem(UNRESOLVED_GRANT_KEY)
        } catch {}
        if (!r.ok) return { ok: false, status: "error", message: r.message ?? "Refused" }
        await refreshSavedLedger()
        const v = r.value!
        if (v.status === "granted") return { ok: true, status: v.status, message: "Added " + v.amount + " test coins. Balance: " + v.balance + " coins." }
        if (v.status === "already-granted") return { ok: true, status: v.status, message: "That grant already went through earlier (" + v.amount + " coins), so nothing was added twice. Balance: " + v.balance + " coins." }
        return { ok: false, status: v.status, message: "Test coin limit reached (" + v.testCoins + " of " + MAX_TEST_COINS + "). Start Fresh resets it." }
    })
}

/** Unsent tutorial changes or recommendations in this tab (a reset waits for them). */
export function unsavedChanges(): number {
    return progressLink().pending + getRewardSyncState().pending
}

/** After a server reset: forget this tab's game state (not the sign-in) and reload from the saved game. */
function reloadFromSavedGame() {
    try {
        const keys: string[] = []
        for (let i = 0; i < window.sessionStorage.length; i++) {
            const key = window.sessionStorage.key(i)
            if (key && key.startsWith("glossier-play:")) keys.push(key)
        }
        keys.forEach((key) => window.sessionStorage.removeItem(key))
    } catch {}
    window.location.reload()
}

function tooLarge(v: { table: string; limit: number }): DevResult {
    return {
        ok: false,
        status: "too-large",
        message: "Nothing was changed: this player has more than " + v.limit + " " + v.table + " records, too many to reset safely in one step. Use “Forget this identity” above to start over as a new test player instead.",
    }
}

/** Option A: clears recommendation history and the accepted request. Payments, completions and unlocks stay. */
export function resetRecommendations(): Promise<DevResult> {
    return run(async () => {
        const r = await callAuthed<{ status: "reset"; attemptsRemoved: number } | { status: "too-large"; table: string; limit: number }>("mutation", "devTools:resetRecommendations")
        if (!r.ok) return { ok: false, status: r.network ? "network" : "error", message: (r.message ?? "Refused") + (r.network ? ". If the connection dropped, reload this page to see whether the reset happened." : ". Nothing was changed.") }
        if (r.value!.status === "too-large") return tooLarge(r.value as any)
        reloadFromSavedGame()
        return { ok: true, status: "reset", message: "Recommendations reset. Reloading…" }
    })
}

/** Resets this player's gameplay (all or nothing). Keeps the sign-in, display name and avatar. */
export function startFresh(): Promise<DevResult> {
    return run(async () => {
        const r = await callAuthed<{ status: "reset"; removed: Record<string, number> } | { status: "too-large"; table: string; limit: number }>("mutation", "devTools:startFresh", { confirm: "START FRESH" })
        if (!r.ok) return { ok: false, status: r.network ? "network" : "error", message: (r.message ?? "Refused") + ". If the connection dropped, reload this page to see whether the reset happened." }
        if (r.value!.status === "too-large") return tooLarge(r.value as any)
        reloadFromSavedGame()
        return { ok: true, status: "reset", message: "Fresh start. Reloading…" }
    })
}
