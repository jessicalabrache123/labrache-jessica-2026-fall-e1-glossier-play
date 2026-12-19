import { forwardRef, useEffect, useState, type ComponentType } from "react"
import { loadMyProfile, saveMyAvatar, setMyDisplayName, type PlayerProfile } from "../Game/PlayerProfile.tsx"
import { savedMode } from "../Game/RewardSync.tsx"
import {
    defaultAppearance,
    findOption,
    limitNameInput,
    toConvexAvatarFields,
    type AppearanceField,
    type AvatarDraft,
    type AvatarSaveAdapter,
} from "../Game/AvatarOptions.tsx"

/**
 * /avatar-customization: plugs the Convex save into the unchanged Avatar
 * Creator (Components/AvatarCreator.tsx), which accepts any save adapter.
 *
 * Identity comes from the anonymous sign-in token (ConvexConnection), never
 * from the typed name: the name is only a profile label.
 *
 * Saves the display name (profile.setMyDisplayName), then all six look fields
 * (profile.saveMyAvatar). Headwear is never silently dropped: if the deployed
 * server doesn't know the headwear fields yet, a look without a headscarf is
 * saved with the four fields it has, and a headscarf look is refused with an
 * explanation. Nothing is written locally.
 *
 * On open, the player's saved name and look are loaded (profile.getMyProfile)
 * and handed to the creator as its starting draft, so Continue Game and a
 * page refresh show the saved shopkeeper. Unknown or missing saved values
 * fall back to the default option for that field.
 */

const OLD_SERVER = /extra field|not in the validator/i

export const convexAvatarSave: AvatarSaveAdapter = async (draft) => {
    const named = await setMyDisplayName(draft.displayName)
    if (!named.ok) return { status: "error", message: "We couldn’t save your name right now. Your look is still here, so you can try again." }
    const { supported, pending } = toConvexAvatarFields(draft.appearance)
    let saved = await saveMyAvatar({ ...supported, ...pending })
    if (!saved.ok && OLD_SERVER.test(saved.message ?? "")) {
        if (pending.headwear !== "none") {
            return { status: "error", message: "Headscarf looks can’t be saved until the game server is updated. Remove the headscarf to save now, or keep editing." }
        }
        saved = await saveMyAvatar(supported)
    }
    if (!saved.ok) return { status: "error", message: "We couldn’t reach the game server. Your look is still here, so you can try again." }
    return { status: "saved" }
}

/** The creator's starting draft for a saved profile, or null when nothing is saved yet. */
export function draftFromProfile(profile: PlayerProfile | null): AvatarDraft | null {
    if (!profile || (!profile.avatar && !profile.displayName)) return null
    const appearance = defaultAppearance()
    const saved = profile.avatar
    if (saved) {
        const keep = (field: AppearanceField, value: string | null) => {
            if (value && findOption(field, value)) (appearance as Record<AppearanceField, string>)[field] = value
        }
        keep("skinTone", saved.skinTone)
        keep("hairstyle", saved.hairstyle)
        keep("hairColor", saved.hairColor)
        keep("outfit", saved.outfit)
        keep("headwear", saved.headwear)
        keep("headwearColor", saved.headwearColor)
    }
    return { displayName: limitNameInput(profile.displayName ?? ""), appearance }
}

/** Avatar Creator instance: saves to the signed-in player's Convex profile and starts from the saved look. */
export function withConvexAvatarSave(Component: ComponentType<any>): ComponentType<any> {
    const Wrapped = forwardRef<any, any>(function ConvexAvatarSave(props, ref) {
        const live = savedMode() // Preview and the live site; the canvas keeps the designed default
        const [saved, setSaved] = useState<AvatarDraft | null>(null)
        useEffect(() => {
            if (!live) return
            let active = true
            loadMyProfile().then((profile) => {
                if (active) setSaved(draftFromProfile(profile))
            })
            return () => {
                active = false
            }
        }, [live])
        // The creator reads its starting draft once, so it is remounted when the saved look arrives.
        return <Component {...props} ref={ref} key={saved ? "saved" : "new"} initialDraft={saved ?? undefined} onSave={convexAvatarSave} />
    })
    Wrapped.displayName = "ConvexAvatarSave"
    return Wrapped
}
