import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import ShadeSwatch from "./ShadeSwatch.tsx"

interface ChoiceTileProps {
    label: string
    detail?: string
    selected?: boolean
    disabled?: boolean
    onClick?: () => void
    /** Shows a shade swatch... */
    color?: string
    /** ...or artwork (e.g. a CMS product image). */
    artwork?: string
    /** row: art beside the text. stack: art above a centred label. */
    layout?: "row" | "stack"
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'

/**
 * One selectable option (a pressed-state pixel button): product types and
 * shades on the Pigment Bench. Uses aria-pressed for the chosen state.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ChoiceTile(props: ChoiceTileProps) {
    const { label, detail, selected = false, disabled = false, onClick, color, artwork, layout = "row", style } = props
    const stack = layout === "stack"
    return (
        <button
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={onClick}
            style={{
                all: "unset",
                boxSizing: "border-box",
                width: "100%",
                display: "flex",
                flexDirection: stack ? "column" : "row",
                alignItems: "center",
                gap: stack ? 8 : 12,
                padding: stack ? "12px 8px 10px" : "10px 12px",
                borderRadius: 12,
                fontFamily: FONT,
                color: disabled ? "#6F5A57" : "#1B1718",
                cursor: disabled ? "not-allowed" : "pointer",
                border: disabled ? "3px dashed #EBA8B8" : "3px solid #3E2430",
                background: selected ? "#EBA8B8" : "#FBF6F4",
                boxShadow: disabled ? "none" : selected ? "inset 0px 3px 0px rgba(62,36,48,0.18), 0px 1px 0px #3E2430" : "inset 0px 3px 0px rgba(255,255,255,0.8), 0px 4px 0px #3E2430",
                transform: selected ? "translateY(3px)" : undefined,
                marginBottom: selected ? 3 : 0,
                outlineOffset: 3,
                textAlign: stack ? "center" : "left",
                ...style,
            }}
        >
            {artwork ? (
                <span aria-hidden style={{ width: stack ? 56 : 44, height: stack ? 56 : 44, flexShrink: 0, borderRadius: 10, background: "#F9DDE2", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                    <img src={artwork} alt="" style={{ width: "88%", height: "88%", objectFit: "contain" }} />
                </span>
            ) : color ? (
                <ShadeSwatch color={color} size={stack ? 36 : 28} />
            ) : null}
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2 }}>{label}</span>
                {detail ? <span style={{ fontSize: 12, lineHeight: 1.3, color: "#6F5A57" }}>{detail}</span> : null}
            </span>
        </button>
    )
}

ChoiceTile.defaultProps = { label: "Rose", detail: "", selected: false, disabled: false, color: "#C9566A", layout: "stack" }

addPropertyControls(ChoiceTile, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Rose" },
    detail: { type: ControlType.String, title: "Detail", defaultValue: "" },
    selected: { type: ControlType.Boolean, title: "Selected", defaultValue: false },
    disabled: { type: ControlType.Boolean, title: "Disabled", defaultValue: false },
    color: { type: ControlType.Color, title: "Swatch", defaultValue: "#C9566A" },
    artwork: { type: ControlType.Image, title: "Artwork" },
    layout: { type: ControlType.Enum, title: "Layout", options: ["row", "stack"], optionTitles: ["Row", "Stack"], defaultValue: "stack" },
})
