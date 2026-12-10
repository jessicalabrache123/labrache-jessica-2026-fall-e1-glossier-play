import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ignoredRecommendationCount, useProgress } from "../Game/StoreProgress.tsx"
import { ledgerSummary, useLedgerRegistry, type HistoryEntry } from "../Game/StoreLedger.tsx"

interface RecommendationHistoryProps {
    accentColor: string
    textColor: string
    mutedColor: string
    surfaceColor: string
    tintColor: string
    borderColor: string
    style?: CSSProperties
}

function time(at: number): string {
    try {
        return new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    } catch {
        return ""
    }
}

function creditLabel(entry: HistoryEntry): string {
    switch (entry.credit) {
        case "credited":
            return "+" + entry.reward + " coins"
        case "already-credited":
            return "Already rewarded"
        case "missing-scenario":
            return "Not counted · request not in CMS"
        case "missing-reward":
            return "Not counted · no Reward in CMS"
        default:
            return "No reward"
    }
}

/**
 * Store Ledger: recommendations evaluated on /customer-outcome in this tab,
 * newest first. Names come from the CMS; the log stores identifiers only.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function RecommendationHistory(props: RecommendationHistoryProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, tintColor, borderColor, style } = props
    const summary = ledgerSummary(useProgress(), useLedgerRegistry())
    const ignored = ignoredRecommendationCount()
    const font = '"Pixelify Sans", sans-serif'

    const badge = (success: boolean): CSSProperties => ({
        fontSize: 12,
        fontWeight: 600,
        padding: "4px 10px",
        borderRadius: 999,
        whiteSpace: "nowrap",
        background: success ? accentColor : tintColor,
        color: success ? surfaceColor : accentColor,
    })

    return (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", fontFamily: font, color: textColor, ...style }}>
            {ignored > 0 ? (
                <div role="note" style={{ fontSize: 13, lineHeight: 1.45, color: accentColor, background: tintColor, borderRadius: 12, padding: "10px 14px", marginBottom: 12 }}>
                    Some saved session data couldn’t be read and was left out. Nothing was credited for it.
                </div>
            ) : null}
            {summary.entries.length === 0 ? (
                <div style={{ border: "1px dashed " + borderColor, borderRadius: 16, padding: "28px 24px", textAlign: "center", display: "flex", flexDirection: "column", gap: 6 }}>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>No recommendations yet</span>
                    <span style={{ fontSize: 14, lineHeight: 1.5, color: mutedColor }}>
                        Accept a customer request, try a product on and submit the look. Each result from this tab is written here.
                    </span>
                </div>
            ) : (
                <ol aria-label="Recommendation history" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {summary.entries.map((entry, index) => {
                        const success = entry.record.result === "success"
                        const customer = entry.scenario ? entry.scenario.customerName || "Unknown customer" : "Unknown customer"
                        const request = entry.scenario ? entry.scenario.name : entry.record.scenario + " (not in CMS)"
                        const product = entry.product ? entry.product.name : entry.record.product + " (not in CMS)"
                        return (
                            <li
                                key={entry.record.id}
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "auto 1fr auto",
                                    alignItems: "center",
                                    gap: 16,
                                    padding: "14px 0",
                                    borderTop: index === 0 ? "none" : "1px dashed " + borderColor,
                                }}
                            >
                                <span style={badge(success)}>{success ? "Success" : "Not a match"}</span>
                                <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                                    <span style={{ fontSize: 15, fontWeight: 600 }}>
                                        {customer}
                                        <span style={{ fontWeight: 400, color: mutedColor }}> · {request}</span>
                                    </span>
                                    <span style={{ fontSize: 13, color: mutedColor }}>
                                        {product} · intensity up to {entry.record.peakIntensity} · {time(entry.record.at)}
                                    </span>
                                </span>
                                <span
                                    style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        whiteSpace: "nowrap",
                                        fontVariantNumeric: "tabular-nums",
                                        color: entry.credit === "credited" ? accentColor : mutedColor,
                                    }}
                                >
                                    {creditLabel(entry)}
                                </span>
                            </li>
                        )
                    })}
                </ol>
            )}
        </div>
    )
}

RecommendationHistory.defaultProps = {
    accentColor: "#B32436",
    textColor: "#1B1718",
    mutedColor: "#6F5A57",
    surfaceColor: "#FBF6F4",
    tintColor: "#F8E0E3",
    borderColor: "#EBA8B8",
}

addPropertyControls(RecommendationHistory, {
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    surfaceColor: { type: ControlType.Color, title: "Surface", defaultValue: "#FBF6F4" },
    tintColor: { type: ControlType.Color, title: "Tint", defaultValue: "#F8E0E3" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#EBA8B8" },
})
