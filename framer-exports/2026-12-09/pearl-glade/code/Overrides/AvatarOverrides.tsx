import { forwardRef, type ComponentType } from "react"
import { saveMyAvatar, setMyDisplayName } from "../Game/PlayerProfile.tsx"
import { toConvexAvatarFields, type AvatarSaveAdapter } from "../Game/AvatarOptions.tsx"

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

/** Avatar Creator instance: saves to the signed-in player's Convex profile. */
export function withConvexAvatarSave(Component: ComponentType<any>): ComponentType<any> {
    const Wrapped = forwardRef<any, any>(function ConvexAvatarSave(props, ref) {
        return <Component {...props} ref={ref} onSave={convexAvatarSave} />
    })
    Wrapped.displayName = "ConvexAvatarSave"
    return Wrapped
}
