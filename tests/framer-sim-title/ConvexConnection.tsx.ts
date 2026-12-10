const useSyncExternalStore = (s: any, g: any, _h?: any) => g()

/**
 * Phase 1 Convex connection for Glossier Play (development deployment only).
 *
 * Talks to Convex over its HTTP API with plain fetch: Framer code files can't
 * import the Convex client from a URL. Identity uses Convex Auth (0.0.98)
 * anonymous sign-in:
 *   1. First visit: `auth:signIn({ provider: "anonymous" })` creates a user and
 *      returns an access token (signed JWT, 1 hour) and a refresh token.
 *   2. Both are kept in this browser's localStorage (memory if storage is
 *      blocked), like the official Convex Auth client does.
 *   3. Later visits reuse the access token, or exchange the refresh token for a
 *      new pair (`auth:signIn({ refreshToken })`) under a cross-tab lock, so the
 *      same user (and save) comes back.
 *
 * The client never sends a user, player or save id. The server reads the
 * caller from the verified token. Nothing secret lives here: the deployment
 * URL is public and the signing keys stay in Convex environment variables.
 *
 * This module isn't used by any gameplay page yet.
 */

export const CONVEX_URL = "https://enchanted-fennec-695.convex.cloud"
export const CONVEX_ENVIRONMENT = "development"

const STORAGE_KEY = "glossier-play:convex-auth:v1"
const LOCK_NAME = "glossier-play:convex-auth-refresh"
/** Refresh when the access token has less than this left. */
const REFRESH_MARGIN_MS = 60_000
const REQUEST_TIMEOUT_MS = 15_000

// ---------- types ----------

interface StoredTokens {
    token: string
    refreshToken: string
}

export interface MySave {
    playerId: string
    saveId: string
    isAnonymous: boolean
    playerCreatedAt: number
    saveCreatedAt: number
    lastPlayedAt: number
    schemaVersion: number
}

export type ConnectionPhase = "idle" | "connecting" | "connected" | "error"
export type StorageMode = "local" | "memory"
export type IdentitySource = "new" | "stored" | "refreshed"

export interface IsolationCheck {
    at: number
    passed: boolean
    detail: string
}

export interface ConvexConnectionState {
    phase: ConnectionPhase
    storage: StorageMode
    origin: string
    userId: string | null
    identitySource: IdentitySource | null
    save: MySave | null
    saveCreated: boolean | null
    error: string | null
    lastCheckedAt: number | null
    isolation: IsolationCheck | null
    isolationRunning: boolean
}

/** Flat result shape (Framer type-checks without strictNullChecks, so tagged unions don't narrow). */
export interface CallResult<T> {
    ok: boolean
    value?: T
    unauthenticated?: boolean
    network?: boolean
    message?: string
}

interface TokenResult {
    ok: boolean
    token?: string
    source?: IdentitySource
    message?: string
}

// ---------- storage (localStorage, falling back to memory) ----------

let memoryTokens: StoredTokens | null = null
let storageMode: StorageMode = "local"

function storageAvailable(): boolean {
    try {
        const k = STORAGE_KEY + ":probe"
        window.localStorage.setItem(k, "1")
        window.localStorage.removeItem(k)
        return true
    } catch {
        return false
    }
}

function readTokens(): StoredTokens | null {
    if (storageMode === "memory") return memoryTokens
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        if (typeof parsed?.token === "string" && typeof parsed?.refreshToken === "string") return parsed
        return null
    } catch {
        return null
    }
}

function writeTokens(tokens: StoredTokens | null) {
    memoryTokens = tokens
    if (storageMode === "memory") return
    try {
        if (tokens) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens))
        else window.localStorage.removeItem(STORAGE_KEY)
    } catch {
        storageMode = "memory"
    }
}

// ---------- token helpers (decode only, the server verifies) ----------

function decodeClaims(token: string): { sub?: string; exp?: number } | null {
    try {
        const part = token.split(".")[1]
        const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="))
        return JSON.parse(json)
    } catch {
        return null
    }
}

/** Convex Auth subjects are "<userId>|<sessionId>". */
function userIdOf(token: string): string | null {
    const sub = decodeClaims(token)?.sub
    return typeof sub === "string" ? sub.split("|")[0] : null
}

function stillFresh(token: string): boolean {
    const exp = decodeClaims(token)?.exp
    return typeof exp === "number" && exp * 1000 - Date.now() > REFRESH_MARGIN_MS
}

// ---------- HTTP API ----------

async function call<T>(kind: "query" | "mutation" | "action", path: string, args: Record<string, unknown>, token?: string | null): Promise<CallResult<T>> {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null
    try {
        const res = await fetch(`${CONVEX_URL}/api/${kind}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ path, args, format: "json" }),
            signal: controller?.signal,
        })
        let body: any = null
        try {
            body = await res.json()
        } catch {
            body = null
        }
        if (res.status === 401) return { ok: false, unauthenticated: true, network: false, message: body?.message ?? "Unauthenticated" }
        if (body?.status === "success") return { ok: true, value: body.value as T }
        return { ok: false, unauthenticated: false, network: false, message: body?.errorMessage ?? body?.message ?? `HTTP ${res.status}` }
    } catch (e) {
        return { ok: false, unauthenticated: false, network: true, message: e instanceof Error && e.name === "AbortError" ? "Request timed out" : "Network error: couldn't reach Convex" }
    } finally {
        if (timer) clearTimeout(timer)
    }
}

type SignInResult = { tokens: StoredTokens | null }

async function signInAnonymously(): Promise<CallResult<StoredTokens>> {
    const r = await call<SignInResult>("action", "auth:signIn", { provider: "anonymous" })
    if (!r.ok) return { ok: false, unauthenticated: r.unauthenticated, network: r.network, message: r.message }
    if (!r.value?.tokens) return { ok: false, unauthenticated: false, network: false, message: "Sign-in returned no tokens" }
    return { ok: true, value: r.value.tokens }
}

/** Runs `fn` while holding a lock shared by every tab of this origin (when the browser supports it). */
async function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== "undefined" ? (navigator as any).locks : undefined
    if (locks?.request) return await locks.request(LOCK_NAME, fn)
    return await fn()
}

/**
 * A valid access token, refreshing or creating the identity as needed.
 * `forceRefresh` is used after the server rejects a token.
 */
async function obtainToken(forceRefresh: boolean): Promise<TokenResult> {
    const before = readTokens()
    if (before && !forceRefresh && stillFresh(before.token)) return { ok: true, token: before.token, source: "stored" }

    return await withRefreshLock(async (): Promise<TokenResult> => {
        // Another tab may have refreshed while we waited for the lock.
        const current = readTokens()
        if (current && current.refreshToken !== before?.refreshToken && stillFresh(current.token)) {
            return { ok: true, token: current.token, source: "stored" }
        }
        if (current) {
            const r = await call<SignInResult>("action", "auth:signIn", { refreshToken: current.refreshToken })
            if (r.ok && r.value?.tokens) {
                writeTokens(r.value.tokens)
                return { ok: true, token: r.value.tokens.token, source: "refreshed" }
            }
            if (!r.ok && r.network) return { ok: false, message: r.message }
            // The session ended (expired, signed out or invalid). Its save stays on the
            // server but can't be reached without the session, so start a new identity.
            writeTokens(null)
            emit({ error: "The previous anonymous session had ended, so a new identity was created." })
        }
        const fresh = await signInAnonymously()
        if (!fresh.ok) return { ok: false, message: fresh.message }
        writeTokens(fresh.value)
        return { ok: true, token: fresh.value.token, source: "new" }
    })
}

/** Calls an authenticated function, retrying once with a refreshed token on 401. */
async function authedCall<T>(kind: "query" | "mutation", path: string, args: Record<string, unknown> = {}): Promise<CallResult<T> & { source?: IdentitySource; token?: string }> {
    let auth = await obtainToken(false)
    if (!auth.ok) return { ok: false, unauthenticated: true, network: false, message: auth.message }
    let r = await call<T>(kind, path, args, auth.token)
    if (!r.ok && r.unauthenticated) {
        auth = await obtainToken(true)
        if (!auth.ok) return { ok: false, unauthenticated: true, network: false, message: auth.message }
        r = await call<T>(kind, path, args, auth.token)
    }
    return { ...r, source: auth.source, token: auth.token }
}

// ---------- store ----------

let state: ConvexConnectionState = {
    phase: "idle",
    storage: "local",
    origin: "",
    userId: null,
    identitySource: null,
    save: null,
    saveCreated: null,
    error: null,
    lastCheckedAt: null,
    isolation: null,
    isolationRunning: false,
}
const listeners = new Set<() => void>()

function emit(patch: Partial<ConvexConnectionState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export function useConvexConnection(): ConvexConnectionState {
    return useSyncExternalStore(subscribe, () => state, () => state)
}

let initialized = false
let inFlight: Promise<void> | null = null

function init() {
    if (initialized || typeof window === "undefined") return
    initialized = true
    storageMode = storageAvailable() ? "local" : "memory"
    // Keep tabs in step: another tab signing in or refreshing updates our identity.
    try {
        window.addEventListener("storage", (e) => {
            if (e.key !== STORAGE_KEY) return
            const t = readTokens()
            emit({ userId: t ? userIdOf(t.token) : null })
        })
    } catch {}
}

/**
 * Signs in (anonymously on first visit), then creates or loads this
 * identity's save. Safe to call repeatedly; concurrent calls share one run.
 */
export function connect(): Promise<void> {
    init()
    if (typeof window === "undefined") return Promise.resolve()
    if (inFlight) return inFlight
    inFlight = (async () => {
        emit({ phase: "connecting", error: null, storage: storageMode, origin: window.location.origin })
        const r = await authedCall<{ created: boolean; save: MySave }>("mutation", "players:ensureMySave")
        if (!r.ok) {
            emit({ phase: "error", error: r.message, storage: storageMode, lastCheckedAt: Date.now() })
            return
        }
        emit({
            phase: "connected",
            storage: storageMode,
            userId: r.token ? userIdOf(r.token) : null,
            identitySource: r.source ?? null,
            save: r.value.save,
            saveCreated: r.value.created,
            lastCheckedAt: Date.now(),
        })
    })().finally(() => {
        inFlight = null
    })
    return inFlight
}

/** Reads the save again without creating anything (what a later phase's page load would do). */
export async function recheck(): Promise<void> {
    init()
    emit({ phase: "connecting", error: null })
    const r = await authedCall<MySave | null>("query", "players:getMySave")
    if (!r.ok) return emit({ phase: "error", error: r.message, lastCheckedAt: Date.now() })
    emit({ phase: "connected", save: r.value, saveCreated: false, userId: r.token ? userIdOf(r.token) : state.userId, lastCheckedAt: Date.now() })
}

/**
 * Proves isolation from inside the browser: signs in a second, throwaway
 * anonymous identity (kept only in memory), asks the server for "my save" with
 * it, and checks that it never receives this player's save. The throwaway
 * session is signed out afterwards.
 */
export async function runIsolationCheck(): Promise<void> {
    init()
    if (!state.save) return emit({ isolation: { at: Date.now(), passed: false, detail: "Connect first so there is a save to protect." } })
    emit({ isolationRunning: true })
    const mine = state.save
    const other = await signInAnonymously()
    if (!other.ok) return emit({ isolationRunning: false, isolation: { at: Date.now(), passed: false, detail: other.message } })
    const before = await call<MySave | null>("query", "players:getMySave", {}, other.value.token)
    const own = await call<{ created: boolean; save: MySave }>("mutation", "players:ensureMySave", {}, other.value.token)
    void call("action", "auth:signOut", {}, other.value.token)
    if (!before.ok || !own.ok) {
        return emit({ isolationRunning: false, isolation: { at: Date.now(), passed: false, detail: (!before.ok ? before.message : !own.ok ? own.message : "") || "Request failed" } })
    }
    const sawNothing = before.value === null
    const separate = own.value.save.saveId !== mine.saveId && own.value.save.playerId !== mine.playerId
    emit({
        isolationRunning: false,
        isolation: {
            at: Date.now(),
            passed: sawNothing && separate,
            detail: sawNothing && separate ? "A second identity saw no save, then got its own separate one." : !sawNothing ? "A second identity could read a save. Do not continue." : "A second identity was given this player's save. Do not continue.",
        },
    })
}

/** Test page only: signs out and forgets this browser's identity. The next connect creates a new one. */
export async function forgetIdentity(): Promise<void> {
    init()
    const t = readTokens()
    if (t) void call("action", "auth:signOut", {}, t.token)
    writeTokens(null)
    emit({ phase: "idle", userId: null, identitySource: null, save: null, saveCreated: null, error: null, isolation: null })
}

export function shortId(id: string | null | undefined): string {
    if (!id) return "—"
    return id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id
}

// ---------- shared by other game modules (Phase 2) ----------

/** Calls one of the caller's own Convex functions (signs in or refreshes as needed). */
export function callAuthed<T>(kind: "query" | "mutation", path: string, args: Record<string, unknown> = {}): Promise<CallResult<T> & { source?: IdentitySource; token?: string }> {
    init()
    return authedCall<T>(kind, path, args)
}

/** The signed-in anonymous user's id on this browser, or null before the first sign-in. */
export function currentUserId(): string | null {
    init()
    const t = readTokens()
    return t ? userIdOf(t.token) : null
}

// ---------- read-only peek (Home / title screen) ----------

export interface PeekResult<T> {
    ok: boolean
    value?: T
    /** This browser has no usable identity (never played, or its session ended). Nothing was created. */
    noIdentity?: boolean
    network?: boolean
    message?: string
}

/**
 * An access token WITHOUT ever creating an identity: uses the stored one, or
 * swaps the refresh token for a new pair (that only renews the login session,
 * not the save). Never signs in anonymously. An ended session is left as it is
 * for the game pages to handle, and reported as "no identity".
 */
async function peekToken(forceRefresh: boolean): Promise<PeekResult<string>> {
    const before = readTokens()
    if (!before) return { ok: true, noIdentity: true }
    if (!forceRefresh && stillFresh(before.token)) return { ok: true, value: before.token }
    return await withRefreshLock(async (): Promise<PeekResult<string>> => {
        const current = readTokens()
        if (!current) return { ok: true, noIdentity: true }
        if (current.refreshToken !== before.refreshToken && stillFresh(current.token)) return { ok: true, value: current.token }
        const r = await call<SignInResult>("action", "auth:signIn", { refreshToken: current.refreshToken })
        if (r.ok && r.value?.tokens) {
            writeTokens(r.value.tokens)
            return { ok: true, value: r.value.tokens.token }
        }
        if (!r.ok && r.network) return { ok: false, network: true, message: r.message }
        return { ok: true, noIdentity: true }
    })
}

/**
 * Runs one of the caller's own read-only queries without signing anyone in.
 * For pages that only look (the Home / title screen): with no stored identity
 * it returns { noIdentity: true } and sends nothing. It never calls a
 * mutation and never creates a user, player or save.
 */
export async function peekQuery<T>(path: string, args: Record<string, unknown> = {}): Promise<PeekResult<T>> {
    init()
    if (typeof window === "undefined") return { ok: true, noIdentity: true }
    let auth = await peekToken(false)
    if (!auth.ok || auth.noIdentity) return { ok: auth.ok, noIdentity: auth.noIdentity, network: auth.network, message: auth.message }
    let r = await call<T>("query", path, args, auth.value)
    if (!r.ok && r.unauthenticated) {
        auth = await peekToken(true)
        if (!auth.ok || auth.noIdentity) return { ok: auth.ok, noIdentity: auth.noIdentity, network: auth.network, message: auth.message }
        r = await call<T>("query", path, args, auth.value)
    }
    if (!r.ok) return { ok: false, network: r.network, message: r.message }
    return { ok: true, value: r.value }
}
