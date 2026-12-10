import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { useProgress } from "../Game/StoreProgress.tsx"
import { ledgerSummary, useLedgerRegistry } from "../Game/StoreLedger.tsx"
import CoinIcon from "./CoinIcon.tsx"

interface ShopPurseProps {
    accentColor: string
    textColor: string
    mutedColor: string
    coinColor: string
    style?: CSSProperties
}

/**
 * Supplies Shop coin purse. Shows the SAME preview balance as the Store Ledger
 * (rewards earned in this tab minus Supplies Shop purchases). Temporary prototype data.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ShopPurse(props: ShopPurseProps) {
    const { accentColor, textColor, mutedColor, coinColor, style } = props
    const progress = useProgress()
    const summary = ledgerSummary(progress, useLedgerRegistry())
    const font = '"Pixelify Sans", sans-serif'
    const bought = progress.purchases.length

    return (
        <div style={{ display: "flex", alignItems: "center", gap: 16, width: "100%", fontFamily: font, color: textColor, ...style }}>
            <CoinIcon size={60} coinColor={coinColor} accentColor={accentColor} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }}>Your coins · prototype preview</span>
                <span role="status" aria-live="polite" style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>{summary.balance}</span>
                    <span style={{ fontSize: 16, fontWeight: 500, color: mutedColor }}>coins</span>
                </span>
                <span style={{ fontSize: 13, lineHeight: 1.45, color: mutedColor, fontVariantNumeric: "tabular-nums" }}>
                    {summary.earned} earned · {summary.spent} spent · {bought === 1 ? "1 supply" : bought + " supplies"} bought
                </span>
            </div>
        </div>
    )
}

ShopPurse.defaultProps = { accentColor: "#B32436", textColor: "#1B1718", mutedColor: "#6F5A57", coinColor: "#F2C9D0" }

addPropertyControls(ShopPurse, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    coinColor: { type: ControlType.Color, title: "Coin", defaultValue: "#F2C9D0" },
})
