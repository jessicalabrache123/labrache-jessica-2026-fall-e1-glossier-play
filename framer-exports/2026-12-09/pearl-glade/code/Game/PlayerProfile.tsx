import { useSyncExternalStore } from "react"
import { callAuthed } from "./ConvexConnection.tsx"

/**
 * Phase 2 data layer for the player's profile and avatar (Convex development
 * deployment). Used by Overrides/AvatarOverrides.tsx to save the Avatar
 * Creator's name and look.
 *
 * Avatar fields hold option identifiers (lowercase slugs such as "tone-3").
 * The display name is a profile label, never an identity.
 */

export interface AvatarSelection {
    skinTone: string | null
    hairstyle: string | null
    hairColor: string | null
    outfit: string | null
    /** "none" | "headscarf" (null on avatars saved before headwear existed). */
    headwear: string | null
    headwearColor: string | null
    updatedAt: number
}

export interface PlayerProfile {
    displayName: string | null
    avatar: AvatarSelection | null
}

export interface ProfileState {
    status: "idle" | "loading" | "ready" | "error"
    profile: PlayerProfile | null
    error: string | null
}

let state: ProfileState = { status: "idle", profile: null, error: null }
const listeners = new Set<() => void>()
function emit(patch: Partial<ProfileState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
}

export function useMyProfile(): ProfileState {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => state,
        () => state
    )
}

/** Loads the caller's profile. A player with nothing saved yet gets { displayName: null, avatar: null }. */
export async function loadMyProfile(): Promise<PlayerProfile | null> {
    emit({ status: "loading", error: null })
    const r = await callAuthed<PlayerProfile | null>("query", "profile:getMyProfile")
    if (!r.ok) {
        emit({ status: "error", error: r.message ?? "Couldn't load the profile" })
        return null
    }
    const profile = r.value ?? { displayName: null, avatar: null }
    emit({ status: "ready", profile })
    return profile
}

/** Saves avatar selections. Fields left out keep their saved value; null clears one. */
export async function saveMyAvatar(selection: Partial<Record<"skinTone" | "hairstyle" | "hairColor" | "outfit" | "headwear" | "headwearColor", string | null>>): Promise<{ ok: boolean; message?: string }> {
    const r = await callAuthed<null>("mutation", "profile:saveMyAvatar", selection)
    if (!r.ok) return { ok: false, message: r.message }
    await loadMyProfile()
    return { ok: true }
}

/** Sets the display name (1–24 characters), or clears it with null. */
export async function setMyDisplayName(name: string | null): Promise<{ ok: boolean; message?: string }> {
    const r = await callAuthed<string | null>("mutation", "profile:setMyDisplayName", { displayName: name })
    if (!r.ok) return { ok: false, message: r.message }
    await loadMyProfile()
    return { ok: true }
}
