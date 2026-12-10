import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { resetLocalProgress, restartTutorial, setPreviewUnlockAll, useProgress } from "../Game/StoreProgress.tsx"
import { savedMode, useRewardSync } from "../Game/RewardSync.tsx"

interface ProgressPreviewProps {
    accentColor: string
    textColor: string
    mutedColor: string
    surfaceColor: string
    borderColor: string
    style?: CSSProperties
}

/**
 * Prototype-only controls for the temporary local progress (this tab only).
 * Lets testers see locked and unlocked room states. Nothing is saved to an account.
 * Phase 5: in Preview, rooms unlock only from saved progress (server-checked), so
 * the preview switch is shown on the canvas only.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ProgressPreview(props: ProgressPreviewProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, borderColor, style } = props
    const progress = useProgress()
    const sync = useRewardSync()
    const saved = savedMode()
    const openRooms = (sync.ledger?.rooms ?? []).filter((r) => r.open && r.slug !== "flagship-store").map((r) => r.name)
    const font = '"Pixelify Sans", sans-serif'
    const button = (primary: boolean): CSSProperties => ({
        fontFamily: font,
        fontSize: 15,
        fontWeight: 600,
        padding: "7px 14px",
        borderRadius: 10,
        cursor: "pointer",
        border: "3px solid #3E2430",
        background: primary ? "#EBA8B8" : surfaceColor,
        color: "#3E2430",
        boxShadow: "inset 0px 3px 0px rgba(255, 255, 255, 0.6), inset 0px -3px 0px rgba(179, 36, 54, 0.16), 0px 4px 0px #3E2430",
    })
    const completed = progress.completedScenarios
    const status = saved
        ? !sync.ledger
            ? "Loading your saved rooms…"
            : openRooms.length > 0
              ? "Unlocked on your account: " + openRooms.join(", ") + "."
              : "Rooms unlock when your saved progress completes Everyday Essentials."
        : progress.previewUnlockAll
        ? "All rooms shown as unlocked (preview switch on)."
        : completed.length > 0
          ? "Preview unlocks from completed requests: " + completed.join(", ") + "."
          : "Rooms are locked until a request is completed in this tab."

    return (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, width: "100%", fontFamily: font, ...style }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 320px" }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }}>{saved ? "Room unlocks · saved to your account" : "Prototype progress · this tab only, not saved"}</span>
                <span role="status" style={{ fontSize: 14, color: textColor, lineHeight: 1.45 }}>{status}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {saved ? null : (
                    <button type="button" aria-pressed={progress.previewUnlockAll} style={button(!progress.previewUnlockAll)} onClick={() => setPreviewUnlockAll(!progress.previewUnlockAll)}>
                        {progress.previewUnlockAll ? "Show locked rooms" : "Preview unlocked rooms"}
                    </button>
                )}
                <button type="button" style={button(false)} onClick={restartTutorial}>
                    Restart tutorial
                </button>
                <button type="button" style={button(false)} onClick={resetLocalProgress}>
                    Reset local progress
                </button>
            </div>
        </div>
    )
}

ProgressPreview.defaultProps = { accentColor: "#B32436", textColor: "#1B1718", mutedColor: "#6F5A57", surfaceColor: "#FBF6F4", borderColor: "#F2C9D0" }

addPropertyControls(ProgressPreview, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    surfaceColor: { type: ControlType.Color, title: "Surface", defaultValue: "#FBF6F4" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#F2C9D0" },
})
