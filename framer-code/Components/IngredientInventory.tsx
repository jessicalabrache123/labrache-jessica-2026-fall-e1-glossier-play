import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { savedMode, useRewardSync } from "../Game/RewardSync.tsx"
import { useIngredientCatalog } from "../Game/Ingredients.tsx"
import InventoryRow from "./InventoryRow.tsx"

interface IngredientInventoryProps {
    /** garden: artwork cards (Garden Studio sidebar). ledger: compact name × quantity list (Store Ledger). */
    variant: "garden" | "ledger"
    /** Canvas / design-page sample only (Preview always shows the saved ingredients). */
    sampleName: string
    sampleQuantity: number
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const BORDER = "#EBA8B8"

interface Row {
    slug: string
    name: string
    quantity: number
}

/**
 * Harvested ingredients (Phase 6). In Preview the names and quantities are the
 * player's saved Convex inventory; artwork comes from the Ingredients CMS when
 * the page registers it. Kept apart from supplies: ingredients can't be bought.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function IngredientInventory(props: IngredientInventoryProps) {
    const { variant, sampleName, sampleQuantity, style } = props
    const sync = useRewardSync()
    const catalog = useIngredientCatalog()
    const garden = variant === "garden"

    let rows: Row[] | null
    if (!savedMode()) {
        const registered = Object.values(catalog)
        rows = registered.length > 0 ? registered.map((c) => ({ slug: c.slug, name: c.name, quantity: sampleQuantity })) : sampleName ? [{ slug: "sample", name: sampleName, quantity: sampleQuantity }] : []
    } else {
        rows = sync.ledger ? sync.ledger.ingredients.map((i) => ({ slug: i.ingredient, name: i.name, quantity: i.quantity })) : null
    }

    const note = (text: string) => <span style={{ fontSize: 12, lineHeight: 1.45, color: MUTED }}>{text}</span>
    const box = (text: string, role?: string) => (
        <div role={role} style={{ padding: 14, borderRadius: 10, border: "2px dashed " + BORDER, fontSize: 14, lineHeight: 1.45, color: MUTED, textAlign: garden ? "left" : "center" }}>
            {text}
        </div>
    )

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", fontFamily: FONT, color: INK, ...style }}>
            {rows === null ? (
                sync.phase === "offline" ? (
                    box("Can’t reach your saved game right now. Your ingredients will appear when you’re back online.", "status")
                ) : (
                    <span role="status" style={{ fontSize: 14, color: MUTED }}>Loading your ingredients…</span>
                )
            ) : rows.length === 0 ? (
                box(garden ? "No ingredients yet. Grow a plant to full bloom, then harvest it to collect one." : "No ingredients yet. Harvest a bloomed plant in the Garden Studio to collect one.")
            ) : (
                <ul aria-label="Ingredients you own" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: garden ? 10 : 8 }}>
                    {rows.map((r) => {
                        const record = catalog[r.slug]
                        return (
                            <li key={r.slug}>
                                {garden ? (
                                    <InventoryRow
                                        layout="card"
                                        title={r.name}
                                        detail={r.quantity + " in your ingredients" + (record?.grownFrom ? " · grown from " + record.grownFrom : "")}
                                        artwork={record?.artwork}
                                        artSize={56}
                                    />
                                ) : (
                                    <InventoryRow layout="compact" title={r.name} detail="Harvested" quantity={r.quantity} />
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}
            {note(garden ? "Saved to your account. Harvesting a bloomed plant gives one ingredient. Ingredients can’t be bought in the Supplies Shop." : "Saved to your account. Ingredients come from Garden Studio harvests and are kept separate from supplies.")}
        </div>
    )
}

IngredientInventory.defaultProps = { variant: "garden", sampleName: "Botanical Pigment", sampleQuantity: 1 }

addPropertyControls(IngredientInventory, {
    variant: { type: ControlType.Enum, title: "Variant", options: ["garden", "ledger"], optionTitles: ["Garden Studio", "Store Ledger"], defaultValue: "garden" },
    sampleName: { type: ControlType.String, title: "Sample name", defaultValue: "Botanical Pigment", description: "Canvas only, when no Ingredients CMS item is registered. Preview shows saved ingredients." },
    sampleQuantity: { type: ControlType.Number, title: "Sample qty", defaultValue: 1, min: 0, step: 1 },
})
