import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ensurePixelFocusStyle } from "./PixelButton.tsx"
import { rovingIndex } from "./CategoryTabs.tsx"
import { PixelCheck } from "./SwatchPicker.tsx"

/**
 * Text option tile for hairstyles, headwear and outfits (no artwork yet: the
 * Stage 2 sprites will add thumbnails). OptionTile is one role="radio" tile;
 * OptionTileGroup lays tiles out as a radio group with one tab stop, arrow
 * keys that move and choose, and Home/End. Selected = dark outline, hard
 * shadow and check mark (never color alone).
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"
const TAUPE = "#6F5A57"

export interface TileOption {
    id: string
    label: string
    description?: string
    /** Optional color dot (e.g. the outfit's main color). */
    hex?: string
    /** Small tag, e.g. "Headwear". */
    tag?: string
}

interface OptionTileProps {
    label: string
    description?: string
    hex?: string
    tag?: string
    selected?: boolean
    disabled?: boolean
    tabIndex?: number
    onSelect?: () => void
    onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void
    buttonRef?: Ref<HTMLButtonElement>
    style?: CSSProperties
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function OptionTile(props: OptionTileProps) {
    const { label = "Long Waves", description, hex, tag, selected = false, disabled = false, tabIndex, onSelect, onKeyDown, buttonRef, style } = props
    useEffect(() => ensurePixelFocusStyle(), [])
    return (
        <button
            ref={buttonRef}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={disabled || undefined}
            tabIndex={tabIndex}
            className="gp-pixel-button"
            onClick={() => {
                if (!disabled) onSelect?.()
            }}
            onKeyDown={onKeyDown}
            style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                minHeight: 64,
                padding: "10px 34px 10px 12px",
                boxSizing: "border-box",
                textAlign: "left",
                cursor: disabled ? "not-allowed" : "pointer",
                fontFamily: FONT, fontVariantLigatures: "none",
                color: OUTLINE,
                background: selected ? "#F8E0E3" : "#FBF6F4",
                border: selected ? "3px solid " + OUTLINE : "3px solid rgba(62,36,48,0.2)",
                borderRadius: 10,
                boxShadow: selected ? "0px 3px 0px " + OUTLINE : "none",
                opacity: disabled ? 0.55 : 1,
                ...style,
            }}
        >
            {hex ? (
                <span aria-hidden="true" style={{ width: 22, height: 22, flexShrink: 0, background: hex, border: "3px solid " + OUTLINE, borderRadius: 6, boxSizing: "border-box" }} />
            ) : null}
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                    <span style={{ fontSize: 16, fontWeight: selected ? 700 : 600, lineHeight: 1.25 }}>{label}</span>
                    {tag ? (
                        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", padding: "1px 6px", border: "2px solid " + OUTLINE, borderRadius: 6, background: "#FBF6F4" }}>
                            {tag}
                        </span>
                    ) : null}
                </span>
                {description ? <span style={{ fontSize: 13, lineHeight: 1.35, color: TAUPE }}>{description}</span> : null}
            </span>
            {selected ? (
                <span style={{ position: "absolute", top: 6, right: 6, display: "flex" }}>
                    <PixelCheck size={18} />
                </span>
            ) : null}
        </button>
    )
}

OptionTile.defaultProps = { label: "Long Waves", description: "Long hair in loose waves", selected: true }

addPropertyControls(OptionTile, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Long Waves" },
    description: { type: ControlType.String, title: "Description", defaultValue: "Long hair in loose waves" },
    tag: { type: ControlType.String, title: "Tag" },
    selected: { type: ControlType.Boolean, title: "Selected", defaultValue: true },
    disabled: { type: ControlType.Boolean, title: "Disabled", defaultValue: false },
})

// ---------- group ----------

interface OptionTileGroupProps {
    /** Visible group label. */
    label: string
    options: readonly TileOption[]
    value?: string
    onChange?: (id: string) => void
    /** Smallest tile width before the grid wraps. */
    minTileWidth?: number
    style?: CSSProperties
}

/** Tiles as one radio group (one tab stop, arrows move and choose). */
export function OptionTileGroup(props: OptionTileGroupProps) {
    const { label, options, value, onChange, minTileWidth = 180, style } = props
    const labelId = useId()
    const [inner, setInner] = useState(options[0]?.id ?? "")
    const current = value ?? inner
    const refs = useRef<Array<HTMLButtonElement | null>>([])
    const selectedIndex = Math.max(0, options.findIndex((o) => o.id === current))

    const choose = (id: string) => {
        setInner(id)
        onChange?.(id)
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontFamily: FONT, fontVariantLigatures: "none", ...style }}>
            <span id={labelId} style={{ fontSize: 16, fontWeight: 600, color: OUTLINE, lineHeight: 1.3 }}>
                {label}
            </span>
            <div role="radiogroup" aria-labelledby={labelId} style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minTileWidth}px), 1fr))`, gap: 10 }}>
                {options.map((o, i) => (
                    <OptionTile
                        key={o.id}
                        label={o.label}
                        description={o.description}
                        hex={o.hex}
                        tag={o.tag}
                        selected={o.id === current}
                        tabIndex={i === selectedIndex ? 0 : -1}
                        buttonRef={(el: HTMLButtonElement | null) => {
                            refs.current[i] = el
                        }}
                        onSelect={() => choose(o.id)}
                        onKeyDown={(e) => {
                            const next = rovingIndex(e.key, i, options.length)
                            if (next === null) return
                            e.preventDefault()
                            choose(options[next].id)
                            refs.current[next]?.focus()
                        }}
                    />
                ))}
            </div>
        </div>
    )
}
