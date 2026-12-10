import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { savedMode, useRewardSync, type SavedCreation } from "../Game/RewardSync.tsx"
import { CREATION_LIMIT, productTypeLabel, useFormulaCatalog } from "../Game/Formulation.tsx"
import InventoryRow from "./InventoryRow.tsx"
import ShadeSwatch from "./ShadeSwatch.tsx"

interface CreationCollectionProps {
    /** garden: newest few with artwork (Garden Studio sidebar). ledger: every creation, compact (Store Ledger). */
    variant: "garden" | "ledger"
    /** Canvas / design-board sample only (Preview always shows the player's saved creations). */
    sampleCount: number
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const BORDER = "#EBA8B8"
const GARDEN_SHOWN = 4

const SAMPLES: SavedCreation[] = [
    { id: "s1", formula: "rose-cheek-tint", name: "Sunday Flush", productType: "cheek-tint", baseProduct: "cloud-paint", shadeName: "Rose", color: "#C9566A", ingredientsUsed: [], createdAt: Date.UTC(2026, 10, 22) },
    { id: "s2", formula: "berry-lip-tint", name: "Berry Lip Tint", productType: "lip-tint", baseProduct: "ultralip", shadeName: "Berry", color: "#7A1F3D", ingredientsUsed: [], createdAt: Date.UTC(2026, 10, 21) },
    { id: "s3", formula: "peach-cheek-tint", name: "Peach Cheek Tint", productType: "cheek-tint", baseProduct: "cloud-paint", shadeName: "Peach", color: "#F08A6C", ingredientsUsed: [], createdAt: Date.UTC(2026, 10, 20) },
    { id: "s4", formula: "petal-pink-lip-tint", name: "Garden Party", productType: "lip-tint", baseProduct: "ultralip", shadeName: "Petal Pink", color: "#E8738A", ingredientsUsed: [], createdAt: Date.UTC(2026, 10, 19) },
]

function day(ms: number): string {
    try {
        return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    } catch {
        return ""
    }
}

/**
 * The player's saved Pigment Bench creations (Phase 7), newest first. In
 * Preview they come from Convex; artwork comes from the Formulas CMS when the
 * page registers it (Garden Studio). Creations are player data, never CMS items.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function CreationCollection(props: CreationCollectionProps) {
    const { variant, sampleCount, style } = props
    const sync = useRewardSync()
    const cms = useFormulaCatalog()
    const garden = variant === "garden"
    const saved = savedMode()
    const all: SavedCreation[] | null = saved ? sync.ledger?.creations ?? null : SAMPLES.slice(0, Math.max(0, Math.min(SAMPLES.length, sampleCount)))
    const limit = (saved ? sync.ledger?.creationLimit : null) ?? CREATION_LIMIT
    const shown = all && garden ? all.slice(0, GARDEN_SHOWN) : all

    const note = (text: string) => <span style={{ fontSize: 12, lineHeight: 1.45, color: MUTED }}>{text}</span>
    const box = (text: string, role?: string) => (
        <div role={role} style={{ padding: 14, borderRadius: 10, border: "2px dashed " + BORDER, fontSize: 14, lineHeight: 1.45, color: MUTED, textAlign: garden ? "left" : "center" }}>
            {text}
        </div>
    )

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", fontFamily: FONT, color: INK, ...style }}>
            {all === null || shown === null ? (
                sync.phase === "offline" ? box("Can’t reach your saved game right now. Your creations will appear when you’re back online.", "status") : <span role="status" style={{ fontSize: 14, color: MUTED }}>Loading your creations…</span>
            ) : all.length === 0 ? (
                box(garden ? "No creations yet. Formulate one at the Pigment Bench." : "No creations yet. Formulate one at the Pigment Bench in the Garden Studio.")
            ) : (
                <>
                    <ul aria-label="Your creations" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: garden ? 10 : 8 }}>
                        {shown.map((c) => {
                            const kind = c.shadeName + " " + productTypeLabel(c.productType)
                            const detail = (c.name.toLowerCase() === kind.toLowerCase() ? "" : kind + " · ") + day(c.createdAt)
                            return (
                                <li key={c.id}>
                                    {garden ? (
                                        <InventoryRow
                                            layout="card"
                                            size="small"
                                            title={c.name}
                                            detail={detail}
                                            artwork={cms[c.formula]?.artwork}
                                            artSize={48}
                                            trailing={<ShadeSwatch color={c.color} size={28} label={c.shadeName + " shade"} />}
                                        />
                                    ) : (
                                        <InventoryRow layout="compact" title={c.name} detail={detail} quantity={null} leading={<ShadeSwatch color={c.color} size={22} label={c.shadeName + " shade"} />} />
                                    )}
                                </li>
                            )
                        })}
                    </ul>
                    {garden && all.length > shown.length ? note("Showing your newest " + shown.length + " of " + all.length + ". See them all in the Store Ledger.") : null}
                </>
            )}
            {note((all ? all.length : 0) + " of " + limit + " saved to your account. Each creation used one Botanical Pigment.")}
        </div>
    )
}

CreationCollection.defaultProps = { variant: "garden", sampleCount: 2 }

addPropertyControls(CreationCollection, {
    variant: { type: ControlType.Enum, title: "Variant", options: ["garden", "ledger"], optionTitles: ["Garden Studio", "Store Ledger"], defaultValue: "garden" },
    sampleCount: { type: ControlType.Number, title: "Sample count", defaultValue: 2, min: 0, max: 4, step: 1, description: "Canvas only. Preview shows the player’s saved creations." },
})
