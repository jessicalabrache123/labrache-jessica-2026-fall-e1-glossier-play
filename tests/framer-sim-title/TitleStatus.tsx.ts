const useEffect = (..._a: any[]) => {}; const useState = (v: any) => [v, () => {}]
const RenderTarget: any = { current: () => "PREVIEW", canvas: "CANVAS", thumbnail: "THUMB", export: "EXPORT" }
import { peekQuery } from "./ConvexConnection.tsx.ts"

/**
 * Home / title screen: is there a saved game to continue?
 *
 * Read-only. Uses peekQuery, so visiting Home never signs a new anonymous
 * player in, never creates a player or save, and never changes progress.
 * A browser with no stored identity is a new player and no request is sent.
 */

export const NEW_GAME_PATH = "/avatar-customization"
export const CONTINUE_PATH = "/flagship-store"

export interface TitleStatus {
    hasSave: boolean
    hasProgress: boolean
    hasAvatar: boolean
    lastPlayedAt: number | null
}

export type TitlePhase = "checking" | "ready" | "error"

export interface TitleLoad {
    phase: TitlePhase
    /** null = new player (no identity, or no save yet). */
    status: TitleStatus | null
    message: string | null
}

/** start: go straight to New Game. confirm-*: explain first (never resets). wait: still checking. */
export type NewGameAction = "start" | "confirm-returning" | "confirm-unknown" | "wait"

export interface TitleMenuState {
    newGame: NewGameAction
    continueEnabled: boolean
    /** Continue is the main action (returning players). */
    continueIsPrimary: boolean
    /** Line shown under Continue Game. */
    note: string
    lastPlayedAt: number | null
}

export function formatLastPlayed(ms: number, locale?: string): string {
    try {
        return new Date(ms).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
    } catch {
        return new Date(ms).toISOString().slice(0, 10)
    }
}

/** The menu for a status (pure: tested in tests/framer-sim-title). */
export function titleMenuState(load: TitleLoad, locale?: string): TitleMenuState {
    if (load.phase === "checking") {
        return { newGame: "wait", continueEnabled: false, continueIsPrimary: false, note: "Checking for a saved game…", lastPlayedAt: null }
    }
    if (load.phase === "error") {
        return {
            newGame: "confirm-unknown",
            continueEnabled: true,
            continueIsPrimary: true,
            note: "Couldn’t check for a saved game. Continue will try to load it.",
            lastPlayedAt: null,
        }
    }
    const s = load.status
    if (s && s.hasProgress) {
        const at = typeof s.lastPlayedAt === "number" ? s.lastPlayedAt : null
        return {
            newGame: "confirm-returning",
            continueEnabled: true,
            continueIsPrimary: true,
            note: at !== null ? "Last played " + formatLastPlayed(at, locale) : "Saved game found",
            lastPlayedAt: at,
        }
    }
    return { newGame: "start", continueEnabled: false, continueIsPrimary: false, note: "No saved game yet. Start a New Game!", lastPlayedAt: null }
}

/** Reads the caller's title status without creating anything. */
export async function loadTitleStatus(): Promise<TitleLoad> {
    const r = await peekQuery<TitleStatus | null>("players:getTitleStatus")
    if (!r.ok) return { phase: "error", status: null, message: r.message ?? "Couldn’t reach the game server" }
    if (r.noIdentity) return { phase: "ready", status: null, message: null }
    return { phase: "ready", status: r.value ?? null, message: null }
}

export type TitlePreview = "auto" | "new" | "returning"

export const SAMPLE_NEW: TitleLoad = { phase: "ready", status: null, message: null }
export const SAMPLE_RETURNING: TitleLoad = {
    phase: "ready",
    status: { hasSave: true, hasProgress: true, hasAvatar: false, lastPlayedAt: Date.UTC(2026, 10, 21, 21, 12) },
    message: null,
}

/** Preview or the live site (not the canvas, thumbnails or the screenshot renderer). */
function isLive(): boolean {
    if (typeof window === "undefined") return false
    const target = RenderTarget.current()
    if (target === RenderTarget.canvas || target === RenderTarget.thumbnail || target === RenderTarget.export) return false
    return !window.location.hostname.endsWith(".invalid")
}

/** The title status for this browser. "new" / "returning" force a sample (Design page showcases). */
export function useTitleStatus(preview: TitlePreview = "auto"): TitleLoad {
    const [load, setLoad] = useState<TitleLoad>({ phase: "checking", status: null, message: null })
    useEffect(() => {
        if (preview !== "auto") return
        if (!isLive()) {
            setLoad(SAMPLE_NEW)
            return
        }
        let alive = true
        const run = () => {
            void loadTitleStatus().then((next) => {
                if (alive) setLoad(next)
            })
        }
        run()
        // Coming back with the browser's Back button can restore this page from cache: check again.
        const onShow = (e: any) => {
            if (e && e.persisted) run()
        }
        window.addEventListener("pageshow", onShow)
        return () => {
            alive = false
            window.removeEventListener("pageshow", onShow)
        }
    }, [preview])
    if (preview === "new") return SAMPLE_NEW
    if (preview === "returning") return SAMPLE_RETURNING
    return load
}
