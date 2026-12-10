import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { inventoryCounts, purchasedCounts, useProgress } from "../Game/StoreProgress.tsx"
import { useShop, type ShopSupply } from "../Game/SuppliesShop.tsx"
import { cancelPrepared, gardenAccess, prepareSeed, seedSupplies, starterEquipment } from "../Game/GardenStudio.tsx"
import PixelButton from "./PixelButton.tsx"

interface GardenSuppliesProps {
    shopPath: string
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const ACCENT = "#B32436"
const PANEL = "#F8E0E3"

function Art({ supply, size }: { supply: ShopSupply | null; size: number }) {
    return (
        <span aria-hidden style={{ width: size, height: size, flexShrink: 0, borderRadius: 10, background: "#F9DDE2", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {supply?.artwork ? <img src={supply.artwork} alt="" style={{ width: "88%", height: "88%", objectFit: "contain" }} /> : null}
        </span>
    )
}

const eyebrow: CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: MUTED }
const row: CSSProperties = { display: "flex", alignItems: "center", gap: 12, padding: 10, borderRadius: 12, background: PANEL }

/**
 * Gardening supplies in the Garden Studio: Seed Packets from the shared
 * Supplies Shop inventory (Step 1: choose one) and the starter pot and
 * watering can, which are lent for free and never used up.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function GardenSupplies(props: GardenSuppliesProps) {
    const { shopPath, style } = props
    const progress = useProgress()
    const shop = useShop()
    const seeds = seedSupplies(shop)
    const { pot, can } = starterEquipment(shop)
    const onHand = inventoryCounts(progress)
    const bought = purchasedCounts(progress)
    const garden = progress.garden
    const open = gardenAccess(progress, shop) === "open"
    const loaded = Object.keys(shop.supplies).length > 0
    const planting = garden.stage !== "empty" && garden.stage !== "prepared"
    const totalSeeds = seeds.reduce((sum, s) => sum + (onHand[s.slug] ?? 0), 0)

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 18, width: "100%", fontFamily: FONT, color: INK, ...style }}>
            <section aria-label="Seed packets" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={eyebrow}>Seed packets · from your inventory</span>
                {!loaded ? (
                    <span style={{ fontSize: 14, color: MUTED }}>Loading supplies…</span>
                ) : seeds.length === 0 ? (
                    <div role="alert" style={{ ...row, background: "#FBF6F4", border: "2px dashed " + ACCENT, fontSize: 14, lineHeight: 1.45 }}>
                        No seed supplies were found in the Supplies CMS (Gardening category), so planting is unavailable.
                    </div>
                ) : (
                    seeds.map((seed) => {
                        const count = onHand[seed.slug] ?? 0
                        const chosen = garden.seed === seed.slug && garden.stage === "prepared"
                        const inPot = garden.seed === seed.slug && planting
                        return (
                            <div key={seed.slug} style={{ ...row, outline: chosen ? "3px solid " + ACCENT : "none", outlineOffset: 2 }}>
                                <Art supply={seed} size={56} />
                                <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
                                    <span style={{ fontSize: 15, fontWeight: 600 }}>{seed.name}</span>
                                    <span style={{ fontSize: 13, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
                                        {count === 1 ? "1 packet" : count + " packets"} in your supplies{inPot ? " · 1 planted" : ""}
                                    </span>
                                </div>
                                {chosen ? (
                                    <PixelButton variant="small" pressed label="Put back" ariaLabel={"Put back " + seed.name} onClick={() => cancelPrepared()} />
                                ) : (
                                    <PixelButton variant="small" pressed={false} label="Choose" ariaLabel={"Choose " + seed.name + " to plant"} disabled={!open || count < 1 || planting} onClick={() => prepareSeed(seed.slug)} />
                                )}
                            </div>
                        )
                    })
                )}
                {loaded && seeds.length > 0 && totalSeeds === 0 && !planting ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 12, border: "2px dashed #EBA8B8", fontSize: 14, lineHeight: 1.45 }}>
                        <span>
                            You don’t have any Seed Packets yet. Buy a <strong style={{ fontWeight: 600 }}>{seeds[0].name}</strong>
                            {seeds[0].price ? " (" + seeds[0].price + " coins)" : ""} in the Supplies Shop, then come back to plant it.
                        </span>
                        <PixelButton variant="secondary" label="Go to the Supplies Shop" href={shopPath} />
                    </div>
                ) : null}
            </section>

            <section aria-label="Starter equipment" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={eyebrow}>Starter equipment · lent for this tutorial</span>
                {[pot, can].map((tool, i) =>
                    tool ? (
                        <div key={tool.slug} style={{ ...row, background: "#FBF6F4", border: "2px solid #F2C9D0" }}>
                            <Art supply={tool} size={44} />
                            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
                                <span style={{ fontSize: 14, fontWeight: 600 }}>{tool.name}</span>
                                <span style={{ fontSize: 12, color: MUTED }}>
                                    Free starter tool · never used up
                                    {bought[tool.slug] ? " · you also bought " + bought[tool.slug] : ""}
                                </span>
                            </div>
                        </div>
                    ) : loaded ? (
                        <span key={i} style={{ fontSize: 13, color: MUTED }}>{i === 0 ? "Planting pot" : "Watering can"} record missing from the Supplies CMS; using the plain starter version.</span>
                    ) : null
                )}
            </section>

            <span style={{ fontSize: 12, lineHeight: 1.45, color: MUTED }}>Temporary prototype inventory, shared with the Supplies Shop. Planting uses one Seed Packet and never costs coins.</span>
        </div>
    )
}

GardenSupplies.defaultProps = { shopPath: "/supplies-shop" }

addPropertyControls(GardenSupplies, {
    shopPath: { type: ControlType.String, title: "Shop link", defaultValue: "/supplies-shop" },
})
