import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { useProgress } from "../Game/StoreProgress.tsx"
import { ledgerSummary, useLedgerRegistry } from "../Game/StoreLedger.tsx"
import CoinIcon from "./CoinIcon.tsx"

interface LedgerBalanceProps {
    accentColor: string
    textColor: string
    mutedColor: string
    coinColor: string
    borderColor: string
    style?: CSSProperties
}

/**
 * Store Ledger coin purse: the PREVIEW balance from successful recommendations
 * in this tab (each request's CMS Reward, paid once) minus Supplies Shop
 * purchases, next to the saved account balance, which stays 0 until saving is connected.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function LedgerBalance(props: LedgerBalanceProps) {
    const { accentColor, textColor, mutedColor, coinColor, borderColor, style } = props
    const summary = ledgerSummary(useProgress(), useLedgerRegistry())
    const font = '"Pixelify Sans", sans-serif'
    const row: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, fontSize: 14, lineHeight: 1.45 }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", fontFamily: font, color: textColor, ...style }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <CoinIcon size={76} coinColor={coinColor} accentColor={accentColor} />
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }}>Preview balance</span>
                    <span role="status" style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                        <span style={{ fontSize: 48, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>{summary.balance}</span>
                        <span style={{ fontSize: 18, fontWeight: 500, color: mutedColor }}>coins</span>
                    </span>
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {summary.credits.length === 0 ? (
                    <span style={{ fontSize: 14, lineHeight: 1.45, color: mutedColor }}>No rewards yet. A successful recommendation adds its request’s reward here as a preview.</span>
                ) : (
                    summary.credits.map((credit) => (
                        <div key={credit.scenario.slug} style={row}>
                            <span>
                                {credit.scenario.name}
                                {credit.scenario.customerName ? <span style={{ color: mutedColor }}> · {credit.scenario.customerName}</span> : null}
                            </span>
                            <span style={{ fontWeight: 600, color: accentColor, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>+{credit.reward} coins</span>
                        </div>
                    ))
                )}
                {summary.uncredited > 0 ? (
                    <span style={{ fontSize: 13, lineHeight: 1.45, color: accentColor }}>
                        {summary.uncredited === 1 ? "1 successful recommendation isn’t counted" : summary.uncredited + " successful recommendations aren’t counted"}: its request or Reward is missing from the CMS.
                    </span>
                ) : null}
                {summary.spent > 0 ? (
                    <div style={row}>
                        <span>
                            Spent in the Supplies Shop
                            <span style={{ color: mutedColor }}> · {summary.earned} earned</span>
                        </span>
                        <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>−{summary.spent} coins</span>
                    </div>
                ) : null}
            </div>

            <div style={{ borderTop: "1px dashed " + borderColor, paddingTop: 14, display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={row}>
                    <span style={{ color: mutedColor }}>Saved to your account</span>
                    <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>0 coins</span>
                </div>
                <span style={{ fontSize: 13, lineHeight: 1.45, color: mutedColor }}>Preview coins last for this browser tab only. Saving isn’t connected yet, so nothing is added to your account.</span>
            </div>
        </div>
    )
}

LedgerBalance.defaultProps = { accentColor: "#B32436", textColor: "#1B1718", mutedColor: "#6F5A57", coinColor: "#F2C9D0", borderColor: "#EBA8B8" }

addPropertyControls(LedgerBalance, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    coinColor: { type: ControlType.Color, title: "Coin", defaultValue: "#F2C9D0" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#EBA8B8" },
})
