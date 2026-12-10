import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { AREA_LABEL, keepEditing, targetFor, tierFor, useGame } from "../Game/TryOnGameStore.tsx"

interface TryOnStatusProps {
    accentColor: string
    textColor: string
    mutedColor: string
    surfaceColor: string
    borderColor: string
    style?: CSSProperties
}

/**
 * Shows where the selected product applies, live feedback after each action,
 * and the review of the finished look. Reads page-local game state only.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function TryOnStatus(props: TryOnStatusProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, borderColor, style } = props
    const game = useGame()
    const target = targetFor(game.product)
    const font = '"Pixelify Sans", sans-serif'
    const eyebrow: CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }

    if (game.finished) {
        return (
            <div
                role="status"
                style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", padding: 20, borderRadius: 14, background: surfaceColor, border: "3px solid #3E2430", boxShadow: "inset 0px 0px 0px 2px rgba(255, 255, 255, 0.7), 0px 5px 0px rgba(62, 36, 48, 0.9)", boxSizing: "border-box", fontFamily: font, ...style }}
            >
                <span style={eyebrow}>Look complete</span>
                <span style={{ fontSize: 18, fontWeight: 600, color: textColor }}>Here's the look you created</span>
                <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, color: textColor, fontSize: 14, lineHeight: 1.45 }}>
                    {game.layers.map((layer) => (
                        <li key={layer.id}>
                            <strong style={{ fontWeight: 600 }}>{layer.productName}</strong>
                            <span style={{ color: mutedColor }}> · {AREA_LABEL[layer.area]} · {tierFor(layer.intensity)} ({layer.intensity})</span>
                        </li>
                    ))}
                </ol>
                <span style={{ fontSize: 13, color: mutedColor, lineHeight: 1.5 }}>Happy with it? Submit the look to your customer to hear what they think, or keep editing.</span>
                <button
                    type="button"
                    onClick={keepEditing}
                    style={{ alignSelf: "flex-start", border: "none", background: "none", padding: 0, fontFamily: font, fontSize: 14, fontWeight: 600, color: accentColor, cursor: "pointer" }}
                >
                    Keep editing
                </button>
            </div>
        )
    }

    const targetText = !target
        ? "Waiting for a product…"
        : target.kind === "apply"
          ? `Applies to the ${AREA_LABEL[target.area]}${target.simplified ? " (simplified set preview)" : ""}`
          : target.reason

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", fontFamily: font, ...style }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, flexShrink: 0, background: target?.kind === "apply" ? target.color : borderColor }} />
                <span style={{ fontSize: 14, fontWeight: 500, color: textColor, lineHeight: 1.45 }}>{targetText}</span>
            </div>
            <div aria-live="polite" style={{ minHeight: 20, fontSize: 13, lineHeight: 1.5, color: game.feedback?.tone === "success" ? accentColor : mutedColor, fontWeight: game.feedback?.tone === "success" ? 600 : 500 }}>
                {game.feedback ? (game.feedback.tone === "success" ? "✓ " : "") + game.feedback.message : game.layers.length === 0 ? "Choose an intensity, then Apply Makeup." : ""}
            </div>
        </div>
    )
}

TryOnStatus.defaultProps = {
    accentColor: "#B32436",
    textColor: "#1B1718",
    mutedColor: "#6F5A57",
    surfaceColor: "#F8E0E3",
    borderColor: "#F2C9D0",
}

addPropertyControls(TryOnStatus, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    surfaceColor: { type: ControlType.Color, title: "Surface", defaultValue: "#F8E0E3" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#F2C9D0" },
})
