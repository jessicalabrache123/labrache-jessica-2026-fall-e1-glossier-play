import { useEffect, useId, useRef, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import PixelButton, { ensurePixelFocusStyle } from "./PixelButton.tsx"
import PixelWindow, { PixelDialog } from "./PixelWindow_1.tsx"
import CategoryTabs, { panelId, tabId, type TabItem } from "./CategoryTabs.tsx"
import SwatchPicker from "./SwatchPicker.tsx"
import { OptionTileGroup } from "./OptionTile.tsx"
import NameField from "./NameField.tsx"
import AvatarPreview from "./AvatarPreview.tsx"
import {
    HAIR_AND_HEADWEAR_CHOICES,
    HAIR_COLORS,
    HEADSCARF_COLORS,
    OUTFITS,
    SKIN_TONES,
    announceChange,
    chooseHairOrHeadwear,
    emptyDraft,
    experimentalSaveAdapter,
    hairAndHeadwearChoice,
    isDefaultAppearance,
    optionLabel,
    randomizeDraft,
    resetAppearance,
    setOption,
    summarizeForAnnouncement,
    validateDisplayName,
    type AppearanceField,
    type AvatarAppearance,
    type AvatarDraft,
    type AvatarSaveAdapter,
    type SaveResult,
} from "../Game/AvatarOptions.tsx"

/**
 * Avatar Customization, Stage 1: the whole character creator.
 *
 * In-page React state only: nothing is written to localStorage,
 * sessionStorage, Convex or anywhere else. Save Avatar validates the display
 * name, then hands the draft to `onSave` (an AvatarSaveAdapter). The default
 * adapter (experiments branch) reports that saving isn't available; a future
 * Convex adapter can be passed in without changing this UI.
 *
 * Responsive by its own width: wide / medium (two columns), stacked (preview
 * above) and compact (phone). Back to Home only navigates.
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"
const TAUPE = "#6F5A57"

export type CreatorLayout = "wide" | "medium" | "stacked" | "compact"
type Tab = "skin" | "hair" | "hair-color" | "outfit" | "name"

export const CREATOR_TABS: readonly TabItem[] = [
    { id: "skin", label: "Skin Tone" },
    { id: "hair", label: "Hair & Headwear" },
    { id: "hair-color", label: "Hair Color" },
    { id: "outfit", label: "Outfit" },
    { id: "name", label: "Name" },
]

/** Layout for a given component width. */
export function layoutForWidth(width: number): CreatorLayout {
    if (width >= 980) return "wide"
    if (width >= 720) return "medium"
    if (width >= 560) return "stacked"
    return "compact"
}

const visuallyHidden: CSSProperties = {
    position: "absolute",
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
    border: 0,
}

const text: CSSProperties = { margin: 0, fontFamily: FONT, fontVariantLigatures: "none", fontSize: 15, lineHeight: 1.5, color: "#1B1718" }

interface AvatarCreatorProps {
    /** "auto" follows the component's width. */
    layout?: "auto" | CreatorLayout
    initialTab?: Tab
    /** Replaceable save step (defaults to the experimental, non-saving one). */
    onSave?: AvatarSaveAdapter
    /** Starting name and look, e.g. the player's saved avatar. Read once, when the creator mounts. */
    initialDraft?: AvatarDraft
    homeHref?: string
    storeHref?: string
    style?: CSSProperties
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function AvatarCreator(props: AvatarCreatorProps) {
    const { layout: layoutProp = "auto", initialTab = "skin", onSave = experimentalSaveAdapter, homeHref = "/", storeHref = "/flagship-store", style } = props
    const prefix = useId()
    const rootRef = useRef<HTMLDivElement | null>(null)
    const nameRef = useRef<HTMLInputElement | null>(null)
    const [width, setWidth] = useState(1200)
    const [draft, setDraft] = useState<AvatarDraft>(() => props.initialDraft ?? emptyDraft())
    const [tab, setTab] = useState<Tab>(initialTab)
    const [announcement, setAnnouncement] = useState("")
    const [nameError, setNameError] = useState<string | null>(null)
    const [focusName, setFocusName] = useState(false)
    const [dialog, setDialog] = useState<null | "reset" | "save">(null)
    const [alsoClearName, setAlsoClearName] = useState(false)
    const [saving, setSaving] = useState(false)
    const [saveResult, setSaveResult] = useState<SaveResult | null>(null)

    useEffect(() => ensurePixelFocusStyle(), [])

    // Measure our own width (works on the canvas, in Preview and at any breakpoint).
    useEffect(() => {
        const el = rootRef.current
        if (!el) return
        const measure = () => setWidth(el.getBoundingClientRect().width || 1200)
        measure()
        if (typeof ResizeObserver === "undefined") return
        const ro = new ResizeObserver(measure)
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    useEffect(() => {
        if (!focusName) return
        nameRef.current?.focus()
        setFocusName(false)
    }, [focusName, tab])

    const layout: CreatorLayout = layoutProp === "auto" ? layoutForWidth(width) : layoutProp
    const twoColumns = layout === "wide" || layout === "medium"
    const compact = layout === "compact"
    const a = draft.appearance

    const update = (next: AvatarAppearance) => {
        const message = announceChange(a, next)
        if (!message) return
        setDraft((d) => ({ ...d, appearance: next }))
        setAnnouncement(message)
    }
    const setField = (field: AppearanceField) => (id: string) => update(setOption(a, field, id))

    const randomize = () => {
        const next = randomizeDraft(draft)
        setDraft(next)
        setAnnouncement("New random look. " + summarizeForAnnouncement(next.appearance))
    }

    const askReset = () => {
        if (isDefaultAppearance(a)) {
            setAnnouncement("Your look is already the starting look.")
            return
        }
        setAlsoClearName(false)
        setDialog("reset")
    }

    const confirmReset = () => {
        const clearName = alsoClearName && draft.displayName !== ""
        setDraft((d) => ({ ...resetAppearance(d), displayName: clearName ? "" : d.displayName }))
        if (clearName) setNameError(null)
        setAnnouncement("Appearance reset to the starting look." + (clearName ? " Display name cleared." : draft.displayName ? " Your display name was kept." : ""))
        setDialog(null)
    }

    const save = async () => {
        if (saving) return
        const check = validateDisplayName(draft.displayName)
        if (!check.ok) {
            setNameError(check.error)
            setTab("name")
            setFocusName(true)
            setAnnouncement(check.error)
            return
        }
        setNameError(null)
        const ready: AvatarDraft = { displayName: check.value, appearance: a }
        setDraft(ready)
        setSaving(true)
        let result: SaveResult
        try {
            result = await onSave(ready)
        } catch (e) {
            result = { status: "error", message: "Something went wrong. Your look is still here, so you can try again." }
        }
        setSaving(false)
        setSaveResult(result)
        setDialog("save")
    }

    const scarfOn = a.headwear === "headscarf"
    const keptHair = `${optionLabel("hairstyle", a.hairstyle)} hairstyle and ${optionLabel("hairColor", a.hairColor)} hair color`

    const panel = (() => {
        switch (tab) {
            case "skin":
                return <SwatchPicker label="Skin Tone" options={SKIN_TONES} value={a.skinTone} onChange={setField("skinTone")} compact={compact} />
            case "hair":
                return (
                    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                        <OptionTileGroup
                            label="Hair & Headwear"
                            options={HAIR_AND_HEADWEAR_CHOICES.map((o) => (o.id === "headscarf" ? { ...o, tag: "Headwear" } : o))}
                            value={hairAndHeadwearChoice(a)}
                            onChange={(id) => update(chooseHairOrHeadwear(a, id))}
                            minTileWidth={compact ? 140 : 180}
                        />
                        {scarfOn ? (
                            <div data-testid="headscarf-color-panel" style={{ padding: "14px 14px 16px", background: "#F8E0E3", border: "2px dashed #EBA8B8", borderRadius: 12 }}>
                                <SwatchPicker
                                    label="Headscarf Color"
                                    options={HEADSCARF_COLORS}
                                    value={a.headwearColor}
                                    onChange={setField("headwearColor")}
                                    note={`Your ${keptHair} are kept for when you choose a hairstyle again.`}
                                    compact={compact}
                                />
                            </div>
                        ) : null}
                    </div>
                )
            case "hair-color":
                return (
                    <SwatchPicker
                        label="Hair Color"
                        options={HAIR_COLORS}
                        value={a.hairColor}
                        onChange={setField("hairColor")}
                        disabled={scarfOn}
                        note={scarfOn ? `Hair is covered while the Headscarf is on. Your ${optionLabel("hairColor", a.hairColor)} hair color is kept: choose a hairstyle in Hair & Headwear to change it.` : "Every color works with every hairstyle."}
                        compact={compact}
                    />
                )
            case "outfit":
                return <OptionTileGroup label="Outfit" options={OUTFITS} value={a.outfit} onChange={setField("outfit")} minTileWidth={compact ? 240 : 200} />
            case "name":
                return (
                    <NameField
                        value={draft.displayName}
                        inputRef={nameRef}
                        error={nameError}
                        onChange={(value) => {
                            setDraft((d) => ({ ...d, displayName: value }))
                            if (nameError && validateDisplayName(value).ok) setNameError(null)
                        }}
                    />
                )
        }
    })()

    const pad = layout === "wide" ? "48px 40px 72px" : layout === "medium" ? "40px 24px 56px" : layout === "stacked" ? "32px 24px 48px" : "20px 16px 32px"
    const previewScale = layout === "wide" ? 6 : layout === "compact" ? 4 : 5

    return (
        <div ref={rootRef} style={{ width: "100%", boxSizing: "border-box", padding: pad, fontFamily: FONT, fontVariantLigatures: "none", color: "#1B1718", overflowX: "hidden", ...style }}>
            <div style={{ maxWidth: 1120, margin: "0 auto", display: "flex", flexDirection: "column", gap: compact ? 18 : 24 }}>
                <header style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: compact ? 12 : 16 }}>
                    <PixelButton variant="secondary" label="Back to Home" href={homeHref} />
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <h1 style={{ margin: 0, fontFamily: FONT, fontVariantLigatures: "none", fontSize: layout === "wide" ? 36 : compact ? 26 : 30, fontWeight: 700, lineHeight: 1.15, color: OUTLINE }}>Create Your Shopkeeper</h1>
                        <p style={{ ...text, color: TAUPE }}>Choose a look and a name before you open the Flagship Store.</p>
                    </div>
                </header>

                <div
                    data-layout={layout}
                    style={{
                        display: "grid",
                        gridTemplateColumns: twoColumns ? (layout === "wide" ? "minmax(0, 5fr) minmax(0, 7fr)" : "minmax(0, 2fr) minmax(0, 3fr)") : "minmax(0, 1fr)",
                        gap: compact ? 18 : 24,
                        alignItems: "start",
                    }}
                >
                    <AvatarPreview appearance={a} displayName={draft.displayName} scale={previewScale} horizontal={layout === "stacked"} />

                    <PixelWindow title="Customize" style={{ width: "100%" }} bodyStyle={{ padding: compact ? "14px 12px 16px" : "16px 18px 20px", overflow: "visible" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                            <CategoryTabs tabs={CREATOR_TABS} selected={tab} onSelect={(id) => setTab(id as Tab)} idPrefix={prefix} scrollable={compact} label="Customization categories" />
                            <div role="tabpanel" id={panelId(prefix, tab)} aria-labelledby={tabId(prefix, tab)} style={{ paddingTop: 14, borderTop: "2px dashed #EBA8B8", minHeight: compact ? 0 : 200 }}>
                                {panel}
                            </div>
                        </div>
                    </PixelWindow>
                </div>

                <div
                    role="group"
                    aria-label="Avatar actions"
                    style={{
                        display: "flex",
                        flexDirection: compact ? "column" : "row",
                        flexWrap: "wrap",
                        alignItems: compact ? "stretch" : "center",
                        gap: 12,
                        paddingTop: compact ? 4 : 8,
                    }}
                >
                    <PixelButton variant="secondary" label="Randomize Appearance" onClick={randomize} fullWidth={compact} />
                    <PixelButton variant="secondary" label="Reset Appearance" onClick={askReset} fullWidth={compact} />
                    <span aria-hidden="true" style={{ flex: compact ? "0 0 0px" : "1 1 0px" }} />
                    <PixelButton variant="primary" label={saving ? "Saving…" : "Save Avatar"} onClick={save} disabled={saving} fullWidth={compact} />
                </div>

                <div role="status" aria-live="polite" aria-atomic="true" data-testid="announcer" style={visuallyHidden}>
                    {announcement}
                </div>
            </div>

            <PixelDialog open={dialog === "reset"} title="Reset Appearance?" onClose={() => setDialog(null)} role="alertdialog" maxWidth={440}>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <p style={text}>This puts your skin tone, hair, headwear and outfit back to the starting look.</p>
                    {draft.displayName ? (
                        <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, cursor: "pointer", ...text }}>
                            <input
                                type="checkbox"
                                checked={alsoClearName}
                                onChange={(e) => setAlsoClearName(e.target.checked)}
                                className="gp-pixel-button"
                                style={{ width: 22, height: 22, margin: 0, accentColor: OUTLINE, flexShrink: 0 }}
                            />
                            Also clear my display name ({draft.displayName.trim()})
                        </label>
                    ) : null}
                    <p style={{ ...text, fontSize: 14, color: TAUPE }}>{draft.displayName ? "Your display name stays unless you tick the box." : "You haven’t chosen a display name yet."}</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                        <PixelButton variant="primary" label="Reset Appearance" onClick={confirmReset} />
                        <PixelButton variant="secondary" label="Cancel" onClick={() => setDialog(null)} />
                    </div>
                </div>
            </PixelDialog>

            <PixelDialog
                open={dialog === "save" && saveResult !== null}
                title={saveResult?.status === "saved" ? "Avatar Saved" : saveResult?.status === "error" ? "Couldn’t Save" : "Save Avatar"}
                onClose={() => setDialog(null)}
                maxWidth={460}
            >
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {saveResult?.status === "saved" ? (
                        <p style={text}>Your look is saved, {draft.displayName}.</p>
                    ) : (
                        <p style={text} data-testid="save-message">
                            {saveResult?.status === "unavailable" || saveResult?.status === "error" ? saveResult.message : ""}
                        </p>
                    )}
                    {saveResult?.status !== "error" ? <p style={{ ...text, fontSize: 14, color: TAUPE }}>Ready to meet your first customer, {draft.displayName}?</p> : null}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                        {saveResult?.status !== "error" ? <PixelButton variant="primary" label="Enter the Store" href={storeHref} /> : null}
                        <PixelButton variant="secondary" label="Keep Editing" onClick={() => setDialog(null)} />
                    </div>
                </div>
            </PixelDialog>
        </div>
    )
}

AvatarCreator.defaultProps = { layout: "auto", initialTab: "skin" }

addPropertyControls(AvatarCreator, {
    layout: {
        type: ControlType.Enum,
        title: "Layout",
        options: ["auto", "wide", "medium", "stacked", "compact"],
        optionTitles: ["Auto (by width)", "Wide", "Medium (tablet)", "Stacked", "Compact (phone)"],
        defaultValue: "auto",
    },
    initialTab: {
        type: ControlType.Enum,
        title: "First tab",
        options: CREATOR_TABS.map((t) => t.id),
        optionTitles: CREATOR_TABS.map((t) => t.label),
        defaultValue: "skin",
    },
})
