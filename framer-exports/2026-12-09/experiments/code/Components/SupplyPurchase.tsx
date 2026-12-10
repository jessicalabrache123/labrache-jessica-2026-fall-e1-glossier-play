import { useEffect, useRef, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { inventoryCounts, useProgress } from "../Game/StoreProgress.tsx"
import { ledgerReady, ledgerSummary, useLedgerRegistry } from "../Game/StoreLedger.tsx"
import { purchaseSupply, shopAccess, supplyAvailability, useShop, type PurchaseFailure } from "../Game/SuppliesShop.tsx"

interface SupplyPurchaseProps {
    accentColor: string
    textColor: string
    mutedColor: string
    surfaceColor: string
    panelColor: string
    buttonColor: string
    style?: CSSProperties
}

const FAILURES: Record<PurchaseFailure, string> = {
    busy: "",
    closed: "The Supplies Shop isn’t open yet.",
    locked: "This supply is still locked.",
    future: "This supply arrives in a future update.",
    loading: "Still loading the shop. Try again in a moment.",
    "no-price": "This supply has no price in the CMS yet.",
    funds: "Not enough coins for this supply.",
    full: "Your prototype inventory is full. Reset local progress to start over.",
}

/**
 * Purchase panel for the supply selected on /supplies-shop. Spends the shared
 * Store Ledger preview balance and adds one unit to the temporary inventory.
 * Rapid repeat clicks are ignored while a purchase settles.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function SupplyPurchase(props: SupplyPurchaseProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, panelColor, buttonColor, style } = props
    const progress = useProgress()
    const registry = useLedgerRegistry()
    const shop = useShop()
    const [pending, setPending] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const timer = useRef<number | null>(null)

    useEffect(() => {
        setError(null)
    }, [shop.selected])
    useEffect(
        () => () => {
            if (timer.current !== null) window.clearTimeout(timer.current)
        },
        []
    )

    const font = '"Pixelify Sans", sans-serif'
    const supply = shop.selected ? shop.supplies[shop.selected] : undefined
    if (!supply) return null

    const status = supplyAvailability(progress, shop, supply)
    const balance = ledgerSummary(progress, registry).balance
    const owned = inventoryCounts(progress)[supply.slug] ?? 0
    const price = supply.price

    let blocked: string | null = null
    let label = owned > 0 ? "Buy another" : "Purchase"
    if (status === "future") {
        blocked = "Coming in a future update, so it can’t be bought yet."
        label = "Coming soon"
    } else if (status === "locked") {
        blocked = shopAccess(progress, shop) === "open" ? "Locked. Meet the unlock requirement above to buy it." : "The Supplies Shop isn’t open yet."
        label = "Locked"
    } else if (status === "unknown" || !ledgerReady(progress, registry)) {
        blocked = "Loading the shop…"
    } else if (price === null) {
        blocked = "This supply has no price in the CMS yet."
    } else if (balance < price) {
        blocked = "Not enough coins: you need " + (price - balance) + " more."
        label = "Not enough coins"
    }
    const canBuy = blocked === null && !pending
    const confirmation = shop.lastPurchase && shop.lastPurchase.supply === supply.slug ? shop.lastPurchase : null

    const buy = () => {
        if (!canBuy) return
        const result = purchaseSupply(supply.slug)
        if (result.ok) {
            setError(null)
            setPending(true)
            if (timer.current !== null) window.clearTimeout(timer.current)
            timer.current = window.setTimeout(() => setPending(false), 600)
        } else if ("reason" in result && result.reason !== "busy") {
            setError(FAILURES[result.reason])
        }
    }

    const row: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, fontSize: 14, lineHeight: 1.45 }
    const value: CSSProperties = { fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%", fontFamily: font, color: textColor, ...style }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", borderRadius: 10, background: panelColor }}>
                <div style={row}>
                    <span style={{ color: mutedColor }}>Price</span>
                    <span style={{ ...value, color: accentColor }}>{price === null ? "—" : price + " coins"}</span>
                </div>
                <div style={row}>
                    <span style={{ color: mutedColor }}>Your coins</span>
                    <span style={value}>{balance} coins</span>
                </div>
                <div style={row}>
                    <span style={{ color: mutedColor }}>In your supplies</span>
                    <span style={value}>{owned}</span>
                </div>
            </div>

            <button
                type="button"
                onClick={buy}
                disabled={!canBuy}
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
                {confirmation ? (
                    <div style={{ padding: "10px 12px", borderRadius: 10, border: "3px solid #3E2430", background: surfaceColor, boxShadow: "0px 3px 0px #3E2430", fontSize: 14, lineHeight: 1.45 }}>
                        <strong style={{ fontWeight: 600 }}>Purchased!</strong> 1 × {supply.name} added to your supplies. You now have {owned}.{" "}
                        <span style={{ color: accentColor, fontVariantNumeric: "tabular-nums" }}>
                            −{confirmation.price} coins · {confirmation.balanceAfter} left
                        </span>
                    </div>
                ) : null}
                {error ? <span style={{ fontSize: 13, lineHeight: 1.45, color: accentColor }}>{error}</span> : null}
                {blocked && !pending ? <span style={{ fontSize: 13, lineHeight: 1.45, color: status === "available" ? accentColor : mutedColor }}>{blocked}</span> : null}
            </div>

            <span style={{ fontSize: 12, lineHeight: 1.45, color: mutedColor }}>Temporary prototype purchase: coins and supplies last for this browser tab only and aren’t saved to an account.</span>
        </div>
    )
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

