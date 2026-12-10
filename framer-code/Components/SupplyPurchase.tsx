import { useEffect, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { useProgress } from "../Game/StoreProgress.tsx"
import { purchaseSupply, shopAccess, supplyAvailability, useShop } from "../Game/SuppliesShop.tsx"
import { balanceView, savedMode, useRewardSync, type PurchaseOutcome } from "../Game/RewardSync.tsx"

interface SupplyPurchaseProps {
    accentColor: string
    textColor: string
    mutedColor: string
    surfaceColor: string
    panelColor: string
    buttonColor: string
    style?: CSSProperties
}

/**
 * Purchase panel for the supply selected on /supplies-shop (Phase 4: saved).
 * The server decides everything (price, unlocks, balance, inventory); this panel
 * only sends the supply and shows the answer. The button is disabled while a
 * purchase is pending; the server's request-ID check is the real protection.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function SupplyPurchase(props: SupplyPurchaseProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, panelColor, buttonColor, style } = props
    const progress = useProgress()
    const shop = useShop()
    const sync = useRewardSync()
    const wallet = balanceView(sync)
    const [pending, setPending] = useState(false)
    const [outcome, setOutcome] = useState<PurchaseOutcome | null>(null)

    useEffect(() => {
        setOutcome(null)
    }, [shop.selected])

    const font = '"Pixelify Sans", sans-serif'
    const supply = shop.selected ? shop.supplies[shop.selected] : undefined
    if (!supply) return null

    const saved = sync.ledger?.supplies.find((s) => s.slug === supply.slug)
    const status = supplyAvailability(progress, shop, supply)
    const balance = wallet.balance
    const owned = sync.ledger?.inventory.find((i) => i.supply === supply.slug)?.quantity ?? 0
    // The server's price is the one charged; the CMS price is shown until it loads.
    const price = saved ? saved.price : supply.price

    let blocked: string | null = null
    let label = owned > 0 ? "Buy another" : "Purchase"
    if (!savedMode()) {
        blocked = "Purchases work in Preview."
    } else if (status === "future") {
        blocked = "Coming in a future update, so it can’t be bought yet."
        label = "Coming soon"
    } else if (status === "locked") {
        blocked = shopAccess(progress, shop) === "open" ? "Locked. Meet the unlock requirement above to buy it." : "The Supplies Shop isn’t open yet."
        label = "Locked"
    } else if (status === "unknown" || !wallet.ready) {
        blocked = "Loading your saved coins…"
    } else if (price === null) {
        blocked = "This supply has no price yet."
    } else if (balance < price) {
        blocked = "Not enough coins: you need " + (price - balance) + " more."
        label = "Not enough coins"
    }
    const canBuy = blocked === null && !pending

    const buy = async () => {
        if (!canBuy) return
        setPending(true)
        setOutcome(null)
        const result = await purchaseSupply(supply.slug)
        setPending(false)
        if (result.status !== "busy") setOutcome(result)
    }

    const row: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, fontSize: 14, lineHeight: 1.45 }
    const value: CSSProperties = { fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }
    const note = (text: string, color: string) => <span style={{ fontSize: 13, lineHeight: 1.45, color }}>{text}</span>
    const confirmed = outcome && (outcome.status === "purchased" || outcome.status === "already-processed") ? outcome : null

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", fontFamily: font, color: textColor, ...style }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", borderRadius: 10, background: panelColor }}>
                <div style={row}>
                    <span style={{ color: mutedColor }}>Price</span>
                    <span style={{ ...value, color: accentColor }}>{price === null ? "—" : price + " coins"}</span>
                </div>
                <div style={row}>
                    <span style={{ color: mutedColor }}>Your coins</span>
                    <span style={value}>{wallet.ready ? balance + " coins" : "…"}</span>
                </div>
                <div style={row}>
                    <span style={{ color: mutedColor }}>In your supplies</span>
                    <span style={value}>{wallet.ready ? owned : "…"}</span>
                </div>
            </div>

            <button
                type="button"
                onClick={buy}
                disabled={!canBuy}
                aria-busy={pending}
                aria-describedby="supply-purchase-status"
                style={{
                    fontFamily: font,
                    fontSize: 16,
                    fontWeight: 600,
                    padding: "11px 22px",
                    borderRadius: 10,
                    width: "100%",
                    color: canBuy ? "#3E2430" : mutedColor,
                    cursor: canBuy ? "pointer" : pending ? "progress" : "not-allowed",
                    border: canBuy ? "3px solid #3E2430" : "3px dashed " + buttonColor,
                    background: canBuy ? buttonColor : panelColor,
                    boxShadow: canBuy ? "inset 0px 3px 0px rgba(255, 255, 255, 0.6), inset 0px -3px 0px rgba(179, 36, 54, 0.16), 0px 4px 0px #3E2430" : "none",
                    transform: pending ? "translateY(3px)" : "none",
                }}
            >
                {pending ? "Purchasing…" : price !== null && blocked === null ? label + " · " + price + " coins" : label}
            </button>

            <div id="supply-purchase-status" role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {confirmed ? (
                    <div style={{ padding: "10px 12px", borderRadius: 10, border: "3px solid #3E2430", background: surfaceColor, boxShadow: "0px 3px 0px #3E2430", fontSize: 14, lineHeight: 1.45 }}>
                        {confirmed.status === "purchased" ? (
                            <>
                                <strong style={{ fontWeight: 600 }}>Purchased!</strong> 1 × {supply.name} added to your supplies. You now have {confirmed.quantity}.{" "}
                                <span style={{ color: accentColor, fontVariantNumeric: "tabular-nums" }}>
                                    −{confirmed.price} coins · {confirmed.balance} left
                                </span>
                            </>
                        ) : (
                            <>
                                <strong style={{ fontWeight: 600 }}>Already processed.</strong> This purchase went through earlier, so you weren’t charged again. You have {confirmed.quantity} ·{" "}
                                <span style={{ fontVariantNumeric: "tabular-nums" }}>{confirmed.balance} coins left</span>
                            </>
                        )}
                    </div>
                ) : null}
                {outcome && !confirmed ? note(outcomeMessage(outcome), accentColor) : null}
                {blocked && !pending && !(outcome && !confirmed) ? note(blocked, status === "available" ? accentColor : mutedColor) : null}
            </div>

            <span style={{ fontSize: 12, lineHeight: 1.45, color: mutedColor }}>Saved to your account: prices, coins and supplies are checked by the server.</span>
        </div>
    )
}

function outcomeMessage(o: PurchaseOutcome): string {
    switch (o.status) {
        case "insufficient-funds":
            return "Not enough coins for this supply" + (o.price !== null && o.balance !== null ? ": you need " + (o.price - o.balance) + " more." : ".")
        case "locked":
            return "This supply is still locked. Meet its unlock requirement first."
        case "coming-soon":
            return "This supply arrives in a future update."
        case "shop-closed":
            return "The Supplies Shop isn’t open yet. Complete Everyday Essentials to open it."
        case "network":
            return "Couldn’t reach the server, so we don’t know if it went through. Press the button again: a retry is never charged twice."
        case "auth":
            return "Your session couldn’t be verified. Reload the page and try again; you won’t be charged twice."
        default:
            return "This purchase couldn’t be completed" + (o.message ? ": " + o.message : ".")
    }
}

SupplyPurchase.defaultProps = { accentColor: "#B32436", textColor: "#1B1718", mutedColor: "#6F5A57", surfaceColor: "#FBF6F4", panelColor: "#F8E0E3", buttonColor: "#EBA8B8" }

addPropertyControls(SupplyPurchase, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    surfaceColor: { type: ControlType.Color, title: "Surface", defaultValue: "#FBF6F4" },
    panelColor: { type: ControlType.Color, title: "Panel", defaultValue: "#F8E0E3" },
    buttonColor: { type: ControlType.Color, title: "Button", defaultValue: "#EBA8B8" },
})
