import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"

interface ShadeSwatchProps {
    color: string
    size: number
    /** Accent ring (e.g. the chosen shade). */
    selected?: boolean
    /** Accessible name; without it the swatch is decorative. */
    label?: string
    style?: CSSProperties
}

/**
 * A pixel colour chip: ink outline, light top highlight and a hard drop shadow.
 * Shared by Choice Tile, the Pigment Bench preview and Creation Collection.
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function ShadeSwatch(props: ShadeSwatchProps) {
    const { color, size, selected = false, label, style } = props
    const ring = selected ? ", 0px 0px 0px 3px #FBF6F4, 0px 0px 0px 6px #B32436" : ""
    return (
        <span
            role={label ? "img" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            style={{
                display: "inline-block",
                flexShrink: 0,
                boxSizing: "border-box",
                width: size,
                height: size,
                borderRadius: Math.max(4, Math.round(size / 4)),
                background: color,
                border: "3px solid #3E2430",
                boxShadow: "inset 0px " + Math.max(2, Math.round(size / 9)) + "px 0px rgba(255,255,255,0.45), 0px 2px 0px #3E2430" + ring,
                ...style,
            }}
        />
    )
}

ShadeSwatch.defaultProps = { color: "#C9566A", size: 32, selected: false }

addPropertyControls(ShadeSwatch, {
    color: { type: ControlType.Color, title: "Color", defaultValue: "#C9566A" },
    size: { type: ControlType.Number, title: "Size", defaultValue: 32, min: 12, max: 120, step: 2 },
    selected: { type: ControlType.Boolean, title: "Selected", defaultValue: false },
    label: { type: ControlType.String, title: "Label" },
})
