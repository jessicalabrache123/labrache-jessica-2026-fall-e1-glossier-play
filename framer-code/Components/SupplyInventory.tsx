import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { inventoryCounts, useProgress } from "../Game/StoreProgress.tsx"
import { selectSupply, useShop } from "../Game/SuppliesShop.tsx"
import InventoryRow from "./InventoryRow.tsx"

interface SupplyInventoryProps {
    accentColor: string
    textColor: string
    mutedColor: string
    panelColor: string
    borderColor: string
    style?: CSSProperties
}

/**
 * Supplies inventory: saved quantities on hand (Phase 4/5: purchases minus seeds
 * planted, from Convex), names from the Supplies CMS.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function SupplyInventory(props: SupplyInventoryProps) {
    const { accentColor, textColor, mutedColor, panelColor, borderColor, style } = props
    const progress = useProgress()
    const shop = useShop()
    const font = '"Pixelify Sans", sans-serif'
    const counts = Object.entries(inventoryCounts(progress))

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", fontFamily: font, color: textColor, ...style }}>
            {counts.length === 0 ? (
                <div style={{ padding: "14px", borderRadius: 10, border: "2px dashed " + borderColor, fontSize: 14, lineHeight: 1.45, color: mutedColor, textAlign: "center" }}>
                    Nothing here yet. Supplies you buy will appear here.
                </div>
            ) : (
                <ul aria-label="Supplies you own" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                    {counts.map(([slug, quantity]) => {
                        const supply = shop.supplies[slug]
                        return (
                            <li key={slug}>
                                <InventoryRow
                                    layout="compact"
                                    title={supply?.name || slug}
                                    detail={supply?.category || undefined}
                                    quantity={quantity}
                                    onClick={() => selectSupply(slug)}
                                    accentColor={accentColor}
                                    textColor={textColor}
                                    mutedColor={mutedColor}
                                    panelColor={panelColor}
                                />
                            </li>
                        )
                    })}
                </ul>
            )}
            <span style={{ fontSize: 12, lineHeight: 1.45, color: mutedColor }}>Saved to your account. Planting a seed in the Garden Studio uses one packet.</span>
        </div>
    )
}

SupplyInventory.defaultProps = { accentColor: "#B32436", textColor: "#1B1718", mutedColor: "#6F5A57", panelColor: "#F8E0E3", borderColor: "#EBA8B8" }

addPropertyControls(SupplyInventory, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    panelColor: { type: ControlType.Color, title: "Panel", defaultValue: "#F8E0E3" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#EBA8B8" },
})
