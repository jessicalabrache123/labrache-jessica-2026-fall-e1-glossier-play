import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { inventoryCounts, useProgress, type GardenStage } from "../Game/StoreProgress.tsx"
import { useShop } from "../Game/SuppliesShop.tsx"
import { seedSupplies } from "../Game/GardenStudio.tsx"

interface GardenGuideProps {
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const ACCENT = "#B32436"
const PANEL = "#F8E0E3"

const ORDER: GardenStage[] = ["empty", "prepared", "planted", "sprout", "bud", "bloom"]

/**
 * The three Garden Studio steps (Prepare, Plant, Water and grow) with the
 * current one highlighted and a hint for what to do next.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function GardenGuide(props: GardenGuideProps) {
    const progress = useProgress()
    const shop = useShop()
    const stage = progress.garden.stage
    const at = ORDER.indexOf(stage)
    const seeds = seedSupplies(shop)
    const hasSeeds = seeds.some((s) => (inventoryCounts(progress)[s.slug] ?? 0) > 0)
    const current = stage === "empty" ? 0 : stage === "prepared" ? 1 : stage === "bloom" ? 3 : 2

    const steps = [
        {
            title: "Prepare",
            text: hasSeeds || at > 0 ? "Choose a Seed Packet from your supplies." : "You need a Seed Packet. Buy one in the Supplies Shop.",
        },
        { title: "Plant", text: "Click the planting pot to sow the seeds. This uses one Seed Packet." },
        { title: "Water and grow", text: "Water the soil three times: seedling, bud, then bloom." },
    ]

    return (
        <ol aria-label="Gardening steps" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10, width: "100%", fontFamily: FONT, color: INK, ...props.style }}>
            {steps.map((step, i) => {
                const done = i < current
                const active = i === current
                return (
                    <li key={step.title} aria-current={active ? "step" : undefined} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "10px 12px", borderRadius: 12, background: active ? PANEL : "transparent", border: active ? "2px solid #EBA8B8" : "2px solid transparent" }}>
                        <span aria-hidden style={{ width: 28, height: 28, flexShrink: 0, borderRadius: 8, border: "2px solid #3E2430", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 600, background: done ? "#EBA8B8" : active ? "#FBF6F4" : "transparent", color: done || active ? INK : MUTED }}>
                            {done ? "✓" : i + 1}
                        </span>
                        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{ fontSize: 15, fontWeight: 600, color: done || active ? INK : MUTED }}>
                                Step {i + 1}: {step.title}
                                <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{done ? " (done)" : active ? " (current step)" : ""}</span>
                            </span>
                            <span style={{ fontSize: 13, lineHeight: 1.45, color: MUTED }}>{step.text}</span>
                        </span>
                    </li>
                )
            })}
            {stage === "bloom" ? (
                <li style={{ fontSize: 13, lineHeight: 1.45, color: ACCENT, padding: "0 12px" }}>All three steps complete. Plants grown this tab: {progress.garden.bloomed}</li>
            ) : null}
        </ol>
    )
}

addPropertyControls(GardenGuide, {})
