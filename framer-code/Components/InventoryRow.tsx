import type { CSSProperties, ReactNode } from "react"
import { addPropertyControls, ControlType } from "framer"

interface InventoryRowProps {
    /** compact: one line, name · detail and × quantity (Store Ledger, Supplies Shop). card: artwork, name and a detail line (Garden Studio). */
    layout?: "compact" | "card"
    title: string
    detail?: string
    /** compact only: shown as × n. */
    quantity?: number | null
    artwork?: string
    artSize?: number
    /** card only: regular (15/13 px) or small (14/12 px) text. */
    size?: "regular" | "small"
    /** card only: pink panel, or milk with a soft border. */
    surface?: "panel" | "plain"
    /** card only: accent outline (e.g. the chosen seed). */
    highlighted?: boolean
    /** card only: e.g. a button. */
    trailing?: ReactNode
    /** compact only: shown before the name (e.g. a shade swatch). */
    leading?: ReactNode
    /** compact only: makes the row a button. */
    onClick?: () => void
    accentColor?: string
    textColor?: string
    mutedColor?: string
    panelColor?: string
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'

/**
 * One inventory line, shared by Supply Inventory, Garden Supplies and
 * Ingredient Inventory so supplies and ingredients look the same everywhere.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function InventoryRow(props: InventoryRowProps) {
    const {
        layout = "card",
        title,
        detail,
        quantity,
        artwork,
        artSize = 56,
        size = "regular",
        surface = "panel",
        highlighted = false,
        trailing,
        leading,
        onClick,
        accentColor = "#B32436",
        textColor = "#1B1718",
        mutedColor = "#6F5A57",
        panelColor = "#F8E0E3",
        style,
    } = props

    if (layout === "compact") {
        const content = (
            <>
                <span style={leading ? { display: "flex", alignItems: "center", gap: 10, minWidth: 0 } : undefined}>
                    {leading}
                    <span>
                        {title}
                        {detail ? <span style={{ color: mutedColor }}> · {detail}</span> : null}
                    </span>
                </span>
                {quantity !== undefined && quantity !== null ? <span style={{ fontWeight: 600, color: accentColor, fontVariantNumeric: "tabular-nums" }}>× {quantity}</span> : null}
            </>
        )
        const base: CSSProperties = { boxSizing: "border-box", width: "100%", display: "flex", justifyContent: "space-between", alignItems: leading ? "center" : "baseline", gap: 12, padding: "10px 12px", borderRadius: 10, background: panelColor, fontFamily: FONT, fontSize: 14, lineHeight: 1.45, color: textColor, ...style }
        return onClick ? (
            <button type="button" onClick={onClick} style={{ all: "unset", ...base, cursor: "pointer" }}>
                {content}
            </button>
        ) : (
            <div style={base}>{content}</div>
        )
    }

    const small = size === "small"
    return (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: 10,
                borderRadius: 12,
                background: surface === "plain" ? "#FBF6F4" : panelColor,
                border: surface === "plain" ? "2px solid #F2C9D0" : undefined,
                outline: highlighted ? "3px solid " + accentColor : "none",
                outlineOffset: 2,
                fontFamily: FONT,
                color: textColor,
                ...style,
            }}
        >
            <span aria-hidden style={{ width: artSize, height: artSize, flexShrink: 0, borderRadius: 10, background: "#F9DDE2", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {artwork ? <img src={artwork} alt="" style={{ width: "88%", height: "88%", objectFit: "contain" }} /> : null}
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: small ? 14 : 15, fontWeight: 600 }}>{title}</span>
                {detail ? <span style={{ fontSize: small ? 12 : 13, color: mutedColor, fontVariantNumeric: "tabular-nums" }}>{detail}</span> : null}
            </div>
            {trailing}
        </div>
    )
}

InventoryRow.defaultProps = {
    layout: "card",
    title: "Botanical Pigment",
    detail: "1 in your ingredients",
    quantity: 1,
    artSize: 56,
    size: "regular",
    surface: "panel",
    highlighted: false,
    accentColor: "#B32436",
    textColor: "#1B1718",
    mutedColor: "#6F5A57",
    panelColor: "#F8E0E3",
}

addPropertyControls(InventoryRow, {
    layout: { type: ControlType.Enum, title: "Layout", options: ["card", "compact"], optionTitles: ["Card", "Compact"], defaultValue: "card" },
    title: { type: ControlType.String, title: "Name", defaultValue: "Botanical Pigment" },
    detail: { type: ControlType.String, title: "Detail", defaultValue: "1 in your ingredients" },
    quantity: { type: ControlType.Number, title: "Quantity", defaultValue: 1, min: 0, step: 1, hidden: (p: any) => p.layout !== "compact" },
    artwork: { type: ControlType.Image, title: "Artwork", hidden: (p: any) => p.layout !== "card" },
    artSize: { type: ControlType.Number, title: "Art size", defaultValue: 56, min: 24, max: 96, step: 2, hidden: (p: any) => p.layout !== "card" },
    size: { type: ControlType.Enum, title: "Text", options: ["regular", "small"], optionTitles: ["Regular", "Small"], defaultValue: "regular", hidden: (p: any) => p.layout !== "card" },
    surface: { type: ControlType.Enum, title: "Surface", options: ["panel", "plain"], optionTitles: ["Panel", "Plain"], defaultValue: "panel", hidden: (p: any) => p.layout !== "card" },
    highlighted: { type: ControlType.Boolean, title: "Highlighted", defaultValue: false, hidden: (p: any) => p.layout !== "card" },
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text color", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    panelColor: { type: ControlType.Color, title: "Panel", defaultValue: "#F8E0E3" },
})
