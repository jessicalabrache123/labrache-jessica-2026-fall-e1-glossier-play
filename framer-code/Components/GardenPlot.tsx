import { useEffect, useRef, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { gardenOf, useProgress, type GardenStage } from "../Game/StoreProgress.tsx"
import { useShop } from "../Game/SuppliesShop.tsx"
import { gardenAccess, harvestPlant, plantSeed, starterEquipment, waterPlant, type GardenFailure, type GardenResult } from "../Game/GardenStudio.tsx"
import GardenPlant from "./GardenPlant.tsx"
import PixelButton from "./PixelButton.tsx"

interface GardenPlotProps {
    previewStage: GardenStage | "live"
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const ACCENT = "#B32436"
const PANEL = "#F8E0E3"

export const STAGE_LABEL: Record<GardenStage, string> = {
    empty: "Empty pot",
    prepared: "Ready to plant",
    planted: "Seeds planted",
    sprout: "Seedling",
    bud: "Budding",
    bloom: "In bloom",
}

const FAILURES: Record<GardenFailure, string> = {
    busy: "",
    closed: "The Garden Studio isn’t open yet.",
    loading: "Still loading the studio. Try again in a moment.",
    "no-seed-record": "That seed isn’t in the Supplies CMS, so it can’t be planted.",
    "no-seeds": "You don’t have a Seed Packet to plant. Buy one in the Supplies Shop.",
    "no-session": "Choose a Seed Packet from your supplies first.",
    "already-planted": "Seeds are already planted. Water them to help them grow.",
    "not-planted": "Plant a seed before watering. There’s nothing in the pot yet.",
    "not-grown": "This plant isn’t fully grown yet. Water it until it blooms, then harvest it.",
    "no-ingredient": "This seed doesn’t grow an ingredient in the Ingredients CMS yet, so it can’t be harvested. Nothing was changed.",
    grown: "This plant is fully grown. Harvest it to collect its ingredient and free the pot.",
    stale: "Your garden changed in another tab. It now shows the saved stage, so try again from here.",
    network: "Couldn’t reach the server, so we don’t know if that went through. Try again: a retry never uses a second seed or skips a stage.",
    auth: "Your session couldn’t be verified. Reload the page and try again.",
    error: "That didn’t work. Please try again.",
}

const SUCCESS: Partial<Record<GardenStage, string>> = {
    planted: "Planted! One Seed Packet was used. Now water the soil.",
    sprout: "A little sprout popped up. Water it again.",
    bud: "A bud is forming. One more watering!",
    bloom: "Your plant is in full bloom!",
}

const WATERINGS: Partial<Record<GardenStage, number>> = { planted: 0, sprout: 1, bud: 2, bloom: 3 }

/**
 * The Garden Studio planting pot: click the pot to plant the chosen seed, then
 * water it three times (deterministic stages, no timers). Phase 5: saved to the
 * player's account in Preview; the server checks every step.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function GardenPlot(props: GardenPlotProps) {
    const { previewStage, style } = props
    const progress = useProgress()
    const shop = useShop()
    /** Display-only sample (Design page showcase). Real pages keep "live". */
    const sample = previewStage !== "live"
    const garden = gardenOf(progress)
    const stage: GardenStage = sample ? previewStage : garden.stage
    const seed = garden.seed ? shop.supplies[garden.seed] : undefined
    const { pot, can } = starterEquipment(shop)
    const ready = !sample && gardenAccess(progress, shop) === "open"
    const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null)
    const [growing, setGrowing] = useState(false)
    /** A saved action is on its way: buttons stay disabled until the server answers. */
    const [pending, setPending] = useState(false)
    const timer = useRef<number | null>(null)
    useEffect(() => () => {
        if (timer.current !== null) window.clearTimeout(timer.current)
    }, [])
    useEffect(() => {
        if (garden.stage === "empty") setMessage(null)
    }, [garden.stage])

    const report = (result: GardenResult) => {
        if (result.ok && result.harvest) {
            const h = result.harvest
            const got = h.quantity + " " + h.name
            setMessage({
                text: result.repeat
                    ? "Already harvested: you received " + got + " earlier, so nothing was added twice. You have " + h.onHand + "."
                    : "Harvested! " + got + " was added to your ingredients (you have " + h.onHand + "). The pot is ready for another seed.",
                tone: "ok",
            })
        } else if (result.ok && result.repeat) {
            setMessage({ text: "Already saved: that step went through earlier, so nothing was used or watered twice.", tone: "ok" })
        } else if (result.ok) {
            setMessage({ text: SUCCESS[result.stage] ?? "", tone: "ok" })
            setGrowing(true)
            if (timer.current !== null) window.clearTimeout(timer.current)
            timer.current = window.setTimeout(() => setGrowing(false), 450)
        } else if ("reason" in result && result.reason !== "busy") {
            setMessage({ text: result.reason === "error" && result.message ? FAILURES.error + " (" + result.message + ")" : FAILURES[result.reason], tone: "error" })
        }
    }
    const run = async (action: () => Promise<GardenResult>) => {
        if (pending) return
        setPending(true)
        try {
            report(await action())
        } finally {
            setPending(false)
        }
    }
    const onPot = () => {
        if (pending) return
        if (stage === "prepared") run(plantSeed)
        else if (stage === "empty") setMessage({ text: FAILURES["no-session"], tone: "error" })
        else if (stage === "bloom") setMessage({ text: FAILURES.grown, tone: "error" })
        else setMessage({ text: "Seeds are planted. Use the watering can to help them grow.", tone: "ok" })
    }

    const potLabel =
        stage === "prepared"
            ? "Plant " + (seed?.name ?? "the chosen seed") + " in the pot"
            : stage === "empty"
              ? "Planting pot, empty. Choose a Seed Packet first"
              : "Planting pot: " + STAGE_LABEL[stage]
    const waterings = WATERINGS[stage]
    const open = ready && !pending
    const width = 300

    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, width: "100%", fontFamily: FONT, color: INK, ...style }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: MUTED }}>Planting pot</span>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.04em", padding: "3px 8px", borderRadius: 6, border: "2px solid #3E2430", background: stage === "bloom" ? "#EBA8B8" : "#FBF6F4" }}>{STAGE_LABEL[stage]}</span>
                {waterings !== undefined ? <span style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums" }}>Watered {waterings}/3</span> : null}
            </div>

            <button
                type="button"
                onClick={onPot}
                disabled={!open}
                aria-label={potLabel}
                aria-describedby="garden-plot-status"
                style={{
                    all: "unset",
                    position: "relative",
                    width,
                    height: width + 70,
                    cursor: open ? "pointer" : pending ? "progress" : "not-allowed",
                    borderRadius: 16,
                    outlineOffset: 6,
                    transition: "transform 0.2s ease",
                    transform: growing ? "translateY(-4px)" : "none",
                }}
            >
                <span aria-hidden style={{ position: "absolute", left: "50%", bottom: 0, transform: "translateX(-50%)", width, height: width, display: "block" }}>
                    {pot?.artwork ? (
                        <img src={pot.artwork} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                    ) : (
                        <span style={{ position: "absolute", left: 60, right: 60, top: 110, bottom: 40, display: "block", borderRadius: "10px 10px 40px 40px", border: "3px solid #3E2430", background: "#F2C9D0" }} />
                    )}
                </span>
                <span aria-hidden style={{ position: "absolute", left: "50%", top: -8, transform: "translateX(-50%)", display: "block" }}>
                    <GardenPlant stage={stage} size={208} />
                </span>
                {stage === "prepared" ? (
                    <span aria-hidden style={{ position: "absolute", left: "50%", top: 128, width: 200, height: 40, transform: "translateX(-50%)", borderRadius: "50%", border: "3px dashed " + ACCENT, boxShadow: "0 0 0 4px rgba(251, 246, 244, 0.6)" }} />
                ) : null}
            </button>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                {stage === "bloom" ? (
                    <PixelButton variant="primary" label={pending ? "Harvesting…" : "Harvest the plant"} disabled={!open} onClick={() => run(harvestPlant)} describedBy="garden-plot-status" />
                ) : stage === "prepared" ? (
                    <PixelButton variant="primary" disabled={!open} onClick={() => run(plantSeed)} describedBy="garden-plot-status">
                        {pending ? "Planting…" : "Plant " + (seed?.name ?? "seeds")}
                    </PixelButton>
                ) : (
                    <PixelButton variant={stage === "empty" ? "secondary" : "primary"} disabled={!open || stage === "empty"} onClick={() => run(waterPlant)} describedBy="garden-plot-status">
                        {can?.artwork ? <img src={can.artwork} alt="" style={{ width: 26, height: 26, objectFit: "contain", margin: "-4px 0" }} /> : null}
                        {pending ? "Watering…" : "Water the plant"}
                    </PixelButton>
                )}
            </div>

            <div id="garden-plot-status" role="status" aria-live="polite" style={{ minHeight: 22, textAlign: "center", maxWidth: 420 }}>
                {stage === "bloom" ? (
                    <div style={{ padding: "12px 14px", borderRadius: 10, border: "3px solid #3E2430", background: "#FBF6F4", boxShadow: "0px 3px 0px #3E2430", fontSize: 14, lineHeight: 1.45 }}>
                        <strong style={{ fontWeight: 600 }}>Your first flower bloomed!</strong> {seed?.name ? "Your " + seed.name + " grew into a small flowering plant. " : ""}
                        Harvest it to collect its ingredient, then use it at the Pigment Bench below to formulate your own makeup.
                    </div>
                ) : message && message.text ? (
                    <span style={{ fontSize: 14, lineHeight: 1.45, color: message.tone === "error" ? ACCENT : INK }}>{message.text}</span>
                ) : null}
            </div>
        </div>
    )
}

GardenPlot.defaultProps = { previewStage: "live" }

addPropertyControls(GardenPlot, {
    previewStage: {
        type: ControlType.Enum,
        title: "Stage",
        description: "Keep “Player’s stage” on real pages. Other options show a display-only sample.",
        options: ["live", "empty", "prepared", "planted", "sprout", "bud", "bloom"],
        optionTitles: ["Player’s stage", "Empty", "Prepared", "Planted", "Sprout", "Bud", "Bloom"],
        defaultValue: "live",
    },
})
