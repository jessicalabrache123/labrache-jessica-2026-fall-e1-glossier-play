import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ensurePixelFocusStyle } from "./PixelButton.tsx"

/**
 * Pixel category tabs (WAI-ARIA tabs): one tab stop, Left/Right arrows move
 * and select (wrapping), Home/End jump to the ends. Selection follows focus.
 * Pair each tab with a role="tabpanel" whose id is panelId(prefix, tab id).
 * `scrollable` keeps the row on one line and scrolls it sideways (phones).
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"

export interface TabItem {
    id: string
    label: string
}

/**
 * Arrow-key navigation shared by the avatar controls: the next index (wrapping),
 * or null when the key doesn't move. "horizontal" ignores Up/Down (tab rows);
 * "both" uses all four arrows (radio grids).
 */
export function rovingIndex(key: string, index: number, count: number, axes: "horizontal" | "both" = "both"): number | null {
    if (count <= 0) return null
    const vertical = axes === "both"
    if (key === "ArrowRight" || (vertical && key === "ArrowDown")) return (index + 1) % count
    if (key === "ArrowLeft" || (vertical && key === "ArrowUp")) return (index - 1 + count) % count
    if (key === "Home") return 0
    if (key === "End") return count - 1
    return null
}

export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`
export const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`

interface CategoryTabsProps {
    tabs: readonly TabItem[]
    /** Controlled selection; leave unset to let the tabs keep their own. */
    selected?: string
    onSelect?: (id: string) => void
    /** Accessible name of the tab list. */
    label?: string
    /** Prefix for tab and panel ids (defaults to a generated one). */
    idPrefix?: string
    scrollable?: boolean
    style?: CSSProperties
}

const DEMO_TABS: TabItem[] = [
    { id: "skin", label: "Skin Tone" },
    { id: "hair", label: "Hair & Headwear" },
    { id: "hair-color", label: "Hair Color" },
    { id: "outfit", label: "Outfit" },
    { id: "name", label: "Name" },
]

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function CategoryTabs(props: CategoryTabsProps) {
    const { tabs = DEMO_TABS, selected, onSelect, label = "Customization categories", idPrefix, scrollable = false, style } = props
    const ownPrefix = useId()
    const prefix = idPrefix ?? ownPrefix
    const [inner, setInner] = useState(tabs[0]?.id ?? "")
    const current = selected ?? inner
    const refs = useRef<Array<HTMLButtonElement | null>>([])
    useEffect(() => ensurePixelFocusStyle(), [])

    const choose = (id: string) => {
        setInner(id)
        onSelect?.(id)
    }

    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const next = rovingIndex(e.key, index, tabs.length, "horizontal")
        if (next === null) return
        e.preventDefault()
        choose(tabs[next].id)
        const el = refs.current[next]
        el?.focus()
        if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest", inline: "nearest" })
    }

    return (
        <div
            role="tablist"
            aria-label={label}
            aria-orientation="horizontal"
            style={{
                display: "flex",
                flexWrap: scrollable ? "nowrap" : "wrap",
                gap: 8,
                overflowX: scrollable ? "auto" : "visible",
                padding: scrollable ? "4px 4px 8px" : 4,
                margin: -4,
                scrollbarWidth: "thin",
                ...style,
            }}
        >
            {tabs.map((tab, i) => {
                const on = tab.id === current
                return (
                    <button
                        key={tab.id}
                        ref={(el) => {
                            refs.current[i] = el
                        }}
                        type="button"
                        role="tab"
                        id={tabId(prefix, tab.id)}
                        aria-selected={on}
                        aria-controls={panelId(prefix, tab.id)}
                        tabIndex={on ? 0 : -1}
                        className="gp-pixel-button"
                        onClick={() => choose(tab.id)}
                        onKeyDown={(e) => onKeyDown(e, i)}
                        style={{
                            flexShrink: 0,
                            minHeight: 44,
                            padding: "8px 14px 6px",
                            boxSizing: "border-box",
                            cursor: "pointer",
                            fontFamily: FONT, fontVariantLigatures: "none",
                            fontSize: 15,
                            fontWeight: on ? 700 : 500,
                            lineHeight: 1.2,
                            whiteSpace: "nowrap",
                            color: OUTLINE,
                            background: on ? "#EBA8B8" : "#FBF6F4",
                            border: "3px solid " + (on ? OUTLINE : "rgba(62,36,48,0.35)"),
                            borderBottomWidth: on ? 6 : 3,
                            borderRadius: 10,
                            boxShadow: on ? "inset 0px 3px 0px rgba(255,255,255,0.6)" : "inset 0px 3px 0px rgba(255,255,255,0.8)",
                        }}
                    >
                        {tab.label}
                    </button>
                )
            })}
        </div>
    )
}

CategoryTabs.defaultProps = { label: "Customization categories", scrollable: false }

addPropertyControls(CategoryTabs, {
    scrollable: { type: ControlType.Boolean, title: "Scroll row", defaultValue: false, enabledTitle: "Phone", disabledTitle: "Wrap" },
})
