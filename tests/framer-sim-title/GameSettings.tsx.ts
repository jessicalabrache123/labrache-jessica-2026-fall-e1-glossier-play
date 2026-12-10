const useSyncExternalStore = (s: any, g: any, _h?: any) => g()

/**
 * Player settings kept in this browser only (localStorage), never in Convex.
 *
 * Reduce Motion: null = follow the device's "reduce motion" setting
 * (prefers-reduced-motion), true / false = the player's own choice.
 */

const KEY = "glossier-play:settings:v1"
const QUERY = "(prefers-reduced-motion: reduce)"

export interface GameSettings {
    reduceMotion: boolean | null
}

export interface MotionPreference {
    /** The player's saved choice, or null to follow the device. */
    setting: boolean | null
    /** The device asks for reduced motion. */
    system: boolean
    /** What to do: setting if chosen, otherwise the device. */
    reduceMotion: boolean
}

export function parseSettings(raw: unknown): GameSettings {
    const data = raw && typeof raw === "object" ? (raw as any) : {}
    return { reduceMotion: typeof data.reduceMotion === "boolean" ? data.reduceMotion : null }
}

function readSettings(): GameSettings {
    try {
        return parseSettings(JSON.parse(window.localStorage.getItem(KEY) ?? "null"))
    } catch {
        return { reduceMotion: memorySetting }
    }
}

function systemReducedMotion(): boolean {
    try {
        return typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches
    } catch {
        return false
    }
}

export function motionPreference(settings: GameSettings, system: boolean): MotionPreference {
    return { setting: settings.reduceMotion, system, reduceMotion: settings.reduceMotion ?? system }
}

const SERVER: MotionPreference = { setting: null, system: false, reduceMotion: false }
let memorySetting: boolean | null = null
let snapshot: MotionPreference | null = null
const listeners = new Set<() => void>()
let wired = false

function refresh() {
    snapshot = motionPreference(readSettings(), systemReducedMotion())
    listeners.forEach((l) => l())
}

function wire() {
    if (wired || typeof window === "undefined") return
    wired = true
    try {
        window.addEventListener("storage", (e) => {
            if (e.key === KEY) refresh()
        })
    } catch {}
    try {
        const mq = window.matchMedia(QUERY)
        if (typeof mq.addEventListener === "function") mq.addEventListener("change", refresh)
        else if (typeof (mq as any).addListener === "function") (mq as any).addListener(refresh)
    } catch {}
}

function getSnapshot(): MotionPreference {
    if (typeof window === "undefined") return SERVER
    if (snapshot === null) snapshot = motionPreference(readSettings(), systemReducedMotion())
    return snapshot
}

function subscribe(listener: () => void) {
    wire()
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

/** The Reduce Motion preference, updating live (other tabs, device setting changes). */
export function useMotionPreference(): MotionPreference {
    return useSyncExternalStore(subscribe, getSnapshot, () => SERVER)
}

/** Saves Reduce Motion for this browser (null = follow the device again). */
export function setReduceMotion(value: boolean | null) {
    if (typeof window === "undefined") return
    memorySetting = value
    try {
        const next: GameSettings = { ...readSettings(), reduceMotion: value }
        if (next.reduceMotion === null) window.localStorage.removeItem(KEY)
        else window.localStorage.setItem(KEY, JSON.stringify(next))
    } catch {}
    refresh()
}
