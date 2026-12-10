import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import CoinIcon from "./CoinIcon.tsx"
import { balanceView, useRewardSync } from "../Game/RewardSync.tsx"

interface LedgerBalanceProps {
    accentColor: string
    textColor: string
    mutedColor: string
    coinColor: string
    borderColor: string
    style?: CSSProperties
}

/**
 * Store Ledger coin purse (Phase 4): the player's SAVED balance from Convex,
 * the same one the Supplies Shop shows and spends. Rewards come from checked
 * recommendations (once per request); spending comes from saved purchases.
 * The old tab-only preview balance is retired.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function LedgerBalance(props: LedgerBalanceProps) {
    const { accentColor, textColor, mutedColor, coinColor, borderColor, style } = props
    const sync = useRewardSync()
    const wallet = balanceView(sync)
    const rewards = sync.ledger?.transactions ?? []
    const font = '"Pixelify Sans", sans-serif'
    const row: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, fontSize: 14, lineHeight: 1.45 }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", fontFamily: font, color: textColor, ...style }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <CoinIcon size={76} coinColor={coinColor} accentColor={accentColor} />
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }}>Saved balance</span>
                    <span role="status" aria-live="polite" style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                        <span style={{ fontSize: 48, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>{wallet.ready ? wallet.balance : "…"}</span>
                        <span style={{ fontSize: 18, fontWeight: 500, color: mutedColor }}>coins</span>
                    </span>
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {!wallet.saved ? (
                    <span style={{ fontSize: 14, lineHeight: 1.45, color: mutedColor }}>Your saved coins appear here in Preview.</span>
                ) : !wallet.ready ? (
                    <span style={{ fontSize: 14, lineHeight: 1.45, color: mutedColor }}>Loading your saved coins…</span>
                ) : rewards.length === 0 ? (
                    <span style={{ fontSize: 14, lineHeight: 1.45, color: mutedColor }}>No rewards yet. A successful recommendation for your accepted request adds its reward here.</span>
                ) : (
                    rewards.map((t) => (
                        <div key={t.scenario} style={row}>
                            <span>{t.scenarioName}</span>
                            <span style={{ fontWeight: 600, color: accentColor, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>+{t.amount} coins</span>
                        </div>
                    ))
                )}
                {wallet.ready && sync.ledger && sync.ledger.testCoins > 0 ? (
                    <div style={row}>
                        <span>
                            Development test coins
                            <span style={{ color: mutedColor }}> · testing tools only</span>
                        </span>
                        <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>+{sync.ledger.testCoins} coins</span>
                    </div>
                ) : null}
                {wallet.ready && wallet.spent > 0 ? (
                    <div style={row}>
                        <span>
                            Spent in the Supplies Shop
                            <span style={{ color: mutedColor }}> · {wallet.earned} earned</span>
                        </span>
                        <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>−{wallet.spent} coins</span>
                    </div>
                ) : null}
            </div>

            <div style={{ borderTop: "1px dashed " + borderColor, paddingTop: 14 }}>
                <span style={{ fontSize: 13, lineHeight: 1.45, color: mutedColor }}>
                    Saved to your account and checked by the server. The Supplies Shop spends this same balance.
                    {wallet.ready && sync.ledger && sync.ledger.testCoins > 0 ? " Includes " + sync.ledger.testCoins + " development test coins." : ""}
                </span>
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
