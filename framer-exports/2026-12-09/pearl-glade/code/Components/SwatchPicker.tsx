import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ensurePixelFocusStyle } from "./PixelButton.tsx"
import { rovingIndex } from "./CategoryTabs.tsx"

/**
 * Compact pixel color picker (radio group). Every swatch shows its name, the
 * chosen one gets a dark outline, a hard shadow and a check mark, so the
 * selection never depends on color alone. One tab stop; arrow keys move and
 * choose (wrapping), Home/End jump. `disabled` keeps the value but blocks
 * changes and explains why with `note`.
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"
const TAUPE = "#6F5A57"

export interface Swatch {
    id: string
    label: string
    hex: string
    description?: string
}

/** Pixel check mark used for selected states. */
export function PixelCheck(props: { size?: number }) {
    const s = props.size ?? 20
    return (
        <span
            aria-hidden="true"
            style={{
                width: s,
                height: s,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: OUTLINE,
                border: "2px solid #FBF6F4",
                borderRadius: 6,
                boxSizing: "border-box",
                flexShrink: 0,
            }}
        >
            <svg width={s - 8} height={Math.round(((s - 8) * 6) / 7)} viewBox="0 0 7 6" shapeRendering="crispEdges" focusable="false">
                <path fill="#FBF6F4" d="M6 0h1v2H6zM5 1h1v2H5zM4 2h1v2H4zM3 3h1v2H3zM2 4h1v2H2zM1 3h1v2H1zM0 2h1v2H0z" />
            </svg>
        </span>
    )
}

interface SwatchPickerProps {
    /** Visible group label. */
    label: string
    options: readonly Swatch[]
    /** Controlled value; leave unset to let the picker keep its own. */
    value?: string
    onChange?: (id: string) => void
    disabled?: boolean
    /** Explanation shown under the label (and read with the group). */
    note?: ReactNode
    compact?: boolean
    style?: CSSProperties
}

const DEMO: Swatch[] = [
    { id: "black", label: "Black", hex: "#2A1C1A" },
    { id: "dark-brown", label: "Dark Brown", hex: "#4E2F22" },
    { id: "auburn", label: "Auburn", hex: "#93432A" },
    { id: "golden-blonde", label: "Golden Blonde", hex: "#D9A85B" },
    { id: "bubblegum-pink", label: "Bubblegum Pink", hex: "#E889A6" },
]

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function SwatchPicker(props: SwatchPickerProps) {
    const { label = "Hair Color", options = DEMO, value, onChange, disabled = false, note, compact = false, style } = props
    const labelId = useId()
    const noteId = useId()
    const [inner, setInner] = useState(options[0]?.id ?? "")
    const current = value ?? inner
    const refs = useRef<Array<HTMLButtonElement | null>>([])
    useEffect(() => ensurePixelFocusStyle(), [])
    const selectedIndex = Math.max(0, options.findIndex((o) => o.id === current))

    const choose = (id: string) => {
        if (disabled) return
        setInner(id)
        onChange?.(id)
    }

    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const next = rovingIndex(e.key, index, options.length)
        if (next === null) return
        e.preventDefault()
        if (disabled) return
        choose(options[next].id)
        refs.current[next]?.focus()
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontFamily: FONT, fontVariantLigatures: "none", ...style }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span id={labelId} style={{ fontSize: 16, fontWeight: 600, color: OUTLINE, lineHeight: 1.3 }}>
                    {label}
                </span>
                {note ? (
                    <p id={noteId} style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: TAUPE }}>
                        {note}
                    </p>
                ) : null}
            </div>
            <div
                role="radiogroup"
                aria-labelledby={labelId}
                aria-describedby={note ? noteId : undefined}
                aria-disabled={disabled || undefined}
                style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 68 : 84}px, 1fr))`,
                    gap: compact ? 8 : 10,
                    opacity: disabled ? 0.55 : 1,
                }}
            >
                {options.map((o, i) => {
                    const on = o.id === current
                    return (
                        <button
                            key={o.id}
                            ref={(el) => {
                                refs.current[i] = el
                            }}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-disabled={disabled || undefined}
                            title={o.description}
                            tabIndex={i === selectedIndex ? 0 : -1}
                            className="gp-pixel-button"
                            onClick={() => choose(o.id)}
                            onKeyDown={(e) => onKeyDown(e, i)}
                            style={{
                                position: "relative",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 6,
                                minHeight: 44,
                                minWidth: 0,
                                padding: compact ? "8px 4px 6px" : "10px 6px 8px",
                                boxSizing: "border-box",
                                cursor: disabled ? "not-allowed" : "pointer",
                                fontFamily: FONT, fontVariantLigatures: "none",
                                color: OUTLINE,
                                background: on ? "#F8E0E3" : "#FBF6F4",
                                border: on ? "3px solid " + OUTLINE : "3px solid rgba(62,36,48,0.2)",
                                borderRadius: 10,
                                boxShadow: on ? "0px 3px 0px " + OUTLINE : "none",
                            }}
                        >
                            <span
                                aria-hidden="true"
                                style={{
                                    width: compact ? 30 : 36,
                                    height: compact ? 30 : 36,
                                    background: o.hex,
                                    border: "3px solid " + OUTLINE,
                                    borderRadius: 8,
                                    boxSizing: "border-box",
                                    boxShadow: "inset 0px 3px 0px rgba(255,255,255,0.35)",
                                }}
                            />
                            <span style={{ fontSize: 13, fontWeight: on ? 700 : 500, lineHeight: 1.2, textAlign: "center", overflowWrap: "anywhere" }}>{o.label}</span>
                            {on ? (
                                <span style={{ position: "absolute", top: 3, right: 3, display: "flex" }}>
                                    <PixelCheck size={18} />
                                </span>
                            ) : null}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

SwatchPicker.defaultProps = { label: "Hair Color", disabled: false, compact: false }

addPropertyControls(SwatchPicker, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Hair Color" },
    disabled: { type: ControlType.Boolean, title: "Disabled", defaultValue: false },
    compact: { type: ControlType.Boolean, title: "Compact", defaultValue: false },
})
