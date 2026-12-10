import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ignoredRecommendationCount, useProgress } from "../Game/StoreProgress.tsx"
import { ledgerSummary, useLedgerRegistry, type HistoryEntry, type LedgerRegistry } from "../Game/StoreLedger.tsx"
import { useRewardSync, type SavedAttempt } from "../Game/RewardSync.tsx"

interface RecommendationHistoryProps {
    /** "tab": this tab's local log (preview). "saved": recommendations saved to the account in Convex. */
    source: "tab" | "saved"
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

function savedLabel(a: SavedAttempt): string {
    switch (a.rewardStatus) {
        case "rewarded":
            return "+" + a.rewardAmount + " coins"
        case "already-rewarded":
            return "Already rewarded"
        case "not-accepted":
            return "No reward · not the accepted request"
        default:
            return "No reward"
    }
}

interface HistoryRow {
    key: string
    success: boolean
    customer: string
    request: string
    product: string
    peak: number
    at: number
    label: string
    credited: boolean
    /** Badge text (default: Success / Not a match). */
    badge?: string
    /** Second line before the time (default: product · intensity). */
    detail?: string
}

/** Saved Supplies Shop purchases (Phase 4), as history rows. */
function purchaseRows(purchases: Array<{ supply: string; supplyName: string; price: number; balanceAfter: number; createdAt: number }>): HistoryRow[] {
    return purchases.map((p, i) => ({
        key: "purchase:" + p.createdAt + ":" + p.supply + ":" + i,
        success: false,
        customer: p.supplyName,
        request: "Supplies Shop",
        product: p.supplyName,
        peak: 0,
        at: p.createdAt,
        label: "−" + p.price + " coins",
        credited: false,
        badge: "Purchase",
        detail: p.balanceAfter + " coins left",
    }))
}

/** Saved attempts shaped like local history entries, so both lists render the same way. */
function savedRows(attempts: Array<SavedAttempt & { scenarioName: string }>, reg: LedgerRegistry): HistoryRow[] {
    return attempts.map((a) => ({
        key: a.attemptKey,
        success: a.result === "success",
        customer: reg.scenarios[a.scenario]?.customerName || a.customer,
        request: a.scenarioName,
        product: reg.products[a.product]?.name ?? a.product,
        peak: a.peakIntensity,
        at: a.submittedAt,
        label: savedLabel(a),
        credited: a.rewardStatus === "rewarded",
    }))
}

/**
 * Store Ledger: recommendations evaluated on /customer-outcome, newest first.
 * Source "tab" lists this tab's local log; "saved" lists what Convex recorded
 * for this player (result and reward decided by the server).
 * Names come from the CMS; the logs store identifiers only.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function RecommendationHistory(props: RecommendationHistoryProps) {
    const { accentColor, textColor, mutedColor, surfaceColor, tintColor, borderColor, style } = props
    const registry = useLedgerRegistry()
    const summary = ledgerSummary(useProgress(), registry)
    const sync = useRewardSync()
    const isSaved = props.source === "saved"
    const ignored = isSaved ? 0 : ignoredRecommendationCount()
    const rows: HistoryRow[] = isSaved
        ? [...savedRows(sync.ledger?.attempts ?? [], registry), ...purchaseRows(sync.ledger?.purchases ?? [])].sort((a, b) => b.at - a.at)
        : summary.entries.map((entry) => ({
              key: entry.record.id,
              success: entry.record.result === "success",
              customer: entry.scenario ? entry.scenario.customerName || "Unknown customer" : "Unknown customer",
              request: entry.scenario ? entry.scenario.name : entry.record.scenario + " (not in CMS)",
              product: entry.product ? entry.product.name : entry.record.product + " (not in CMS)",
              peak: entry.record.peakIntensity,
              at: entry.record.at,
              label: creditLabel(entry),
              credited: entry.credit === "credited",
          }))
    const emptyTitle = isSaved ? (sync.phase === "off" ? "Saved recommendations appear in Preview" : sync.ledgerLoaded ? "No saved recommendations yet" : "Loading saved recommendations…") : "No recommendations yet"
    const emptyText = isSaved
        ? "Each look you submit to your accepted customer, and each Supplies Shop purchase, is checked by the server and saved to your account here."
        : "Accept a customer request, try a product on and submit the look. Each result from this tab is written here."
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
            {rows.length === 0 ? (
                <div style={{ border: "1px dashed " + borderColor, borderRadius: 16, padding: "28px 24px", textAlign: "center", display: "flex", flexDirection: "column", gap: 6 }}>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{emptyTitle}</span>
                    <span style={{ fontSize: 14, lineHeight: 1.5, color: mutedColor }}>
                        {emptyText}
                    </span>
                </div>
            ) : (
                <ol aria-label={isSaved ? "Saved recommendation history" : "Recommendation history"} style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {rows.map((row, index) => {
                        const { success, customer, request, product } = row
                        return (
                            <li
                                key={row.key}
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "auto 1fr auto",
                                    alignItems: "center",
                                    gap: 16,
                                    padding: "14px 0",
                                    borderTop: index === 0 ? "none" : "1px dashed " + borderColor,
                                }}
                            >
                                <span style={badge(success)}>{row.badge ?? (success ? "Success" : "Not a match")}</span>
                                <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                                    <span style={{ fontSize: 15, fontWeight: 600 }}>
                                        {customer}
                                        <span style={{ fontWeight: 400, color: mutedColor }}> · {request}</span>
                                    </span>
                                    <span style={{ fontSize: 13, color: mutedColor }}>
                                        {row.detail ?? product + " · intensity up to " + row.peak} · {time(row.at)}
                                    </span>
                                </span>
                                <span
                                    style={{
                                        fontSize: 14,
                                        fontWeight: 600,
                                        whiteSpace: "nowrap",
                                        fontVariantNumeric: "tabular-nums",
                                        color: row.credited ? accentColor : mutedColor,
                                    }}
                                >
                                    {row.label}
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
    source: "tab",
    accentColor: "#B32436",
    textColor: "#1B1718",
    mutedColor: "#6F5A57",
    surfaceColor: "#FBF6F4",
    tintColor: "#F8E0E3",
    borderColor: "#EBA8B8",
}

addPropertyControls(RecommendationHistory, {
    source: { type: ControlType.Enum, title: "Source", options: ["tab", "saved"], optionTitles: ["This tab", "Saved"], defaultValue: "tab" },
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    surfaceColor: { type: ControlType.Color, title: "Surface", defaultValue: "#FBF6F4" },
    tintColor: { type: ControlType.Color, title: "Tint", defaultValue: "#F8E0E3" },
    borderColor: { type: ControlType.Color, title: "Border", defaultValue: "#EBA8B8" },
})
