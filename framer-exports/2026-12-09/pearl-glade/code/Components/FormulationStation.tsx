import { useId, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { savedMode, useRewardSync, type ProductTypeId } from "../Game/RewardSync.tsx"
import { useIngredientCatalog } from "../Game/Ingredients.tsx"
import {
    checkCreationName,
    CREATION_LIMIT,
    formulaOptions,
    formulateOnServer,
    NAME_MAX_LENGTH,
    PRODUCT_TYPES,
    productTypeLabel,
    useFormulaCatalog,
    type FormulationOutcome,
} from "../Game/Formulation.tsx"
import ChoiceTile from "./ChoiceTile.tsx"
import ConfirmPrompt from "./ConfirmPrompt.tsx"
import InventoryRow from "./InventoryRow.tsx"
import PixelButton from "./PixelButton.tsx"
import ShadeSwatch from "./ShadeSwatch.tsx"

interface FormulationStationProps {
    /** live: the player's saved game in Preview. ready / empty: display-only samples (canvas, design board). */
    preview: "live" | "ready" | "empty"
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const OUTLINE = "#3E2430"
const ACCENT = "#B32436"
const PANEL = "#F8E0E3"
const DEFAULT_INGREDIENT = "botanical-pigment"

const stepTitle: CSSProperties = { margin: 0, padding: 0, fontSize: 15, fontWeight: 600, color: INK }
const fieldset: CSSProperties = { margin: 0, padding: 0, border: "none", display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }
const muted: CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.45, color: MUTED }

/**
 * The Pigment Bench (Phase 7): choose a product type and a shade, optionally
 * name it, preview it, then confirm. Each formulation uses one Botanical
 * Pigment and is saved to the player's account (Convex). The server checks the
 * formula, the ingredient on hand and the Garden Studio unlock; this card only
 * collects the choice. Always visible in an open Garden Studio: with no pigment
 * it explains how to get one and the Formulate button stays disabled.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function FormulationStation(props: FormulationStationProps) {
    const { preview, style } = props
    const ids = useId()
    const sync = useRewardSync()
    const cms = useFormulaCatalog()
    const ingredients = useIngredientCatalog()
    const live = preview === "live" && savedMode()
    const ledger = live ? sync.ledger : null

    const options = formulaOptions(ledger ? ledger.formulas : null, cms, live)
    const [type, setType] = useState<ProductTypeId | null>(null)
    const [shade, setShade] = useState<string | null>(null)
    const [name, setName] = useState("")
    const [confirming, setConfirming] = useState(false)
    const [busy, setBusy] = useState(false)
    const [result, setResult] = useState<FormulationOutcome | null>(null)

    const sampleType = preview === "ready" ? "cheek-tint" : null
    const chosenType = live ? type : type ?? sampleType
    const chosenShade = live ? shade : shade ?? (preview === "ready" ? "Rose" : null)
    const shades = options.filter((o) => o.productType === (chosenType ?? "cheek-tint"))
    const selected = chosenType && chosenShade ? options.find((o) => o.productType === chosenType && o.shadeName === chosenShade) ?? null : null

    const ingredientSlug = selected?.ingredient ?? options[0]?.ingredient ?? DEFAULT_INGREDIENT
    const ingredientRecord = ingredients[ingredientSlug]
    const savedIngredient = ledger?.ingredients.find((i) => i.ingredient === ingredientSlug)
    const ingredientName = savedIngredient?.name ?? ingredientRecord?.name ?? "Botanical Pigment"
    const onHand = live ? (ledger ? savedIngredient?.quantity ?? 0 : null) : preview === "empty" ? 0 : 2
    const cost = selected?.ingredientQuantity ?? options[0]?.ingredientQuantity ?? 1
    const enough = onHand !== null && onHand >= cost
    const creationCount = live ? ledger?.creations.length ?? 0 : 0
    const limit = ledger?.creationLimit ?? CREATION_LIMIT
    const gardenOpen = live ? ledger?.garden.open ?? false : true

    const checked = checkCreationName(name)
    const displayName = checked.name ?? selected?.name ?? ""

    let blocked: string | null = null
    if (preview !== "live") blocked = "Sample on the canvas. Formulating works in Preview."
    else if (!live) blocked = "Formulating works in Preview."
    else if (!ledger) blocked = sync.phase === "offline" ? "Can’t reach your saved game right now." : "Loading your saved game…"
    else if (!gardenOpen) blocked = "The Garden Studio is locked."
    else if (options.length === 0) blocked = "No formulas are available yet."
    else if (creationCount >= limit) blocked = "You’ve saved " + limit + " creations, the most a player can keep."
    else if (!enough) blocked = "You need " + cost + " " + ingredientName + " to formulate."
    else if (!selected) blocked = "Choose a product type and a shade first."
    else if (checked.error) blocked = checked.error
    const canFormulate = blocked === null && !busy

    const pick = (fn: () => void) => {
        fn()
        setConfirming(false)
        setResult(null)
    }

    const formulate = async () => {
        if (!selected) return
        setBusy(true)
        setConfirming(false)
        setResult(null)
        try {
            const outcome = await formulateOnServer(selected.slug, name)
            setResult(outcome)
            if (outcome.status === "created" || outcome.status === "already-created") setName("")
        } finally {
            setBusy(false)
        }
    }

    const good = result && (result.status === "created" || result.status === "already-created")

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", boxSizing: "border-box", fontFamily: FONT, color: INK, ...style }}>
            <InventoryRow
                layout="card"
                surface="plain"
                title={ingredientName}
                detail={(onHand === null ? "…" : onHand) + " in your ingredients · each formulation uses " + cost}
                artwork={ingredientRecord?.artwork}
                artSize={48}
            />
            {onHand === 0 ? (
                <div role="status" style={{ padding: "12px 14px", borderRadius: 10, border: "2px dashed " + ACCENT, fontSize: 14, lineHeight: 1.45, color: INK }}>
                    <strong style={{ fontWeight: 600 }}>You need {cost} {ingredientName} to formulate.</strong> Plant a Starter Seed Packet at the Planting Bench, water it to full bloom and harvest it, then come back here. You can still explore the shades below.
                </div>
            ) : null}

            <fieldset style={fieldset}>
                <legend style={stepTitle}>1 · Choose a product type</legend>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, paddingTop: 10 }}>
                    {PRODUCT_TYPES.map((t) => {
                        const sample = options.find((o) => o.productType === t.id)
                        return (
                            <ChoiceTile
                                key={t.id}
                                layout="row"
                                label={t.label}
                                detail={sample ? sample.baseProductName + " base" : undefined}
                                artwork={sample?.artwork}
                                color={sample?.artwork ? undefined : sample?.color}
                                selected={chosenType === t.id}
                                disabled={busy || !sample}
                                onClick={() => pick(() => setType(t.id))}
                            />
                        )
                    })}
                </div>
            </fieldset>

            <fieldset style={fieldset}>
                <legend style={stepTitle}>2 · Choose a shade</legend>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 12, paddingTop: 10 }}>
                    {shades.map((o) => (
                        <ChoiceTile
                            key={o.shadeName}
                            layout="stack"
                            label={o.shadeName}
                            color={o.color}
                            selected={chosenShade === o.shadeName}
                            disabled={busy}
                            onClick={() => pick(() => setShade(o.shadeName))}
                        />
                    ))}
                </div>
            </fieldset>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label htmlFor={ids + "-name"} style={stepTitle}>
                    3 · Name it <span style={{ fontWeight: 400, color: MUTED }}>(optional)</span>
                </label>
                <input
                    id={ids + "-name"}
                    type="text"
                    value={name}
                    maxLength={NAME_MAX_LENGTH}
                    placeholder={selected?.name ?? "Rose Cheek Tint"}
                    disabled={busy}
                    aria-invalid={checked.error ? true : undefined}
                    aria-describedby={ids + "-name-help"}
                    onChange={(e) => {
                        setName(e.target.value)
                        setConfirming(false)
                    }}
                    style={{ boxSizing: "border-box", width: "100%", fontFamily: FONT, fontSize: 15, color: INK, padding: "10px 12px", borderRadius: 10, border: "3px solid " + (checked.error ? ACCENT : OUTLINE), background: "#FBF6F4", boxShadow: "inset 0px 3px 0px rgba(62,36,48,0.08)" }}
                />
                <p id={ids + "-name-help"} style={{ ...muted, color: checked.error ? ACCENT : MUTED, display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <span>{checked.error ?? (selected ? "Leave it blank to call it “" + selected.name + "”." : "Leave it blank to use the formula’s name.")}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                        {[...name.trim()].length}/{NAME_MAX_LENGTH}
                    </span>
                </p>
            </div>

            <section aria-label="Preview" style={{ display: "flex", alignItems: "center", gap: 16, padding: 14, borderRadius: 12, background: PANEL }}>
                <span aria-hidden style={{ position: "relative", width: 88, height: 88, flexShrink: 0, borderRadius: 12, background: "#F9DDE2", border: "3px solid " + OUTLINE, display: "flex", alignItems: "center", justifyContent: "center", overflow: "visible" }}>
                    {selected?.artwork ? <img src={selected.artwork} alt="" style={{ width: "84%", height: "84%", objectFit: "contain" }} /> : null}
                    {selected ? <ShadeSwatch color={selected.color} size={selected.artwork ? 30 : 48} style={selected.artwork ? { position: "absolute", right: -10, bottom: -10 } : undefined} /> : null}
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: MUTED }}>Preview</span>
                    {selected ? (
                        <>
                            <span style={{ fontSize: 18, fontWeight: 600, overflowWrap: "anywhere" }}>{displayName}</span>
                            <span style={{ fontSize: 13, color: MUTED }}>
                                {selected.shadeName} · {productTypeLabel(selected.productType)} · {selected.baseProductName} base
                            </span>
                        </>
                    ) : (
                        <span style={{ fontSize: 14, color: MUTED }}>Choose a product type and a shade to see your creation.</span>
                    )}
                </span>
            </section>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {confirming && selected ? (
                    <ConfirmPrompt
                        message={"Formulate “" + displayName + "”? This uses " + cost + " " + ingredientName + " (you have " + onHand + ")."}
                        confirmLabel={busy ? "Formulating…" : "Yes, formulate"}
                        disabled={!canFormulate}
                        onConfirm={() => void formulate()}
                        onCancel={() => setConfirming(false)}
                    />
                ) : (
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                        <PixelButton variant="primary" label={busy ? "Formulating…" : "Formulate…"} disabled={!canFormulate} describedBy={ids + "-status"} onClick={() => setConfirming(true)} />
                        {blocked ? <span style={muted}>{blocked}</span> : <span style={muted}>Uses {cost} {ingredientName}. You’ll confirm first.</span>}
                    </div>
                )}
                <div id={ids + "-status"} role="status" aria-live="polite">
                    {result && result.message ? (
                        <p style={{ margin: 0, padding: "10px 12px", borderRadius: 10, fontSize: 14, lineHeight: 1.45, border: good ? "3px solid " + OUTLINE : "2px dashed " + ACCENT, background: good ? "#FBF6F4" : "transparent", boxShadow: good ? "0px 3px 0px " + OUTLINE : "none", color: good ? INK : ACCENT }}>
                            {result.message}
                        </p>
                    ) : null}
                </div>
                <p style={muted}>Saved to your account. Creations are your own makeup collection: they don’t change customer requests, rewards or the Products shelf.</p>
            </div>
        </div>
    )
}

FormulationStation.defaultProps = { preview: "live" }

addPropertyControls(FormulationStation, {
    preview: {
        type: ControlType.Enum,
        title: "Preview",
        description: "Keep “Live” on real pages. The others are display-only samples.",
        options: ["live", "ready", "empty"],
        optionTitles: ["Live", "Sample: has pigment", "Sample: no pigment"],
        defaultValue: "live",
    },
})
