import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { currentEvaluation, useOutcome, type CheckStatus } from "../Game/CustomerOutcome.tsx"
import { AREA_LABEL, tierFor } from "../Game/TryOnGameStore.tsx"

interface OutcomeReportProps {
    passColor: string
    failColor: string
    textColor: string
    mutedColor: string
    borderColor: string
    reasonSurface: string
    /** "Why it was declined" box. Off where the Outcome Card already gives the server's reason. */
    showReasons: boolean
    style?: CSSProperties
}

const MARK: Record<CheckStatus, string> = { pass: "✓", fail: "✕", "not-evaluated": "–", info: "•" }
const LABEL: Record<CheckStatus, string> = { pass: "Met", fail: "Not met", "not-evaluated": "Not evaluated", info: "Noted" }

/**
 * How the submitted look was judged against the Customer Scenarios CMS,
 * plus the layers that were applied. Reads local outcome state only.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function OutcomeReport(props: OutcomeReportProps) {
    const { passColor, failColor, textColor, mutedColor, borderColor, reasonSurface, showReasons = true, style } = props
    const outcome = useOutcome()
    const evaluation = currentEvaluation(outcome)
    const font = '"Pixelify Sans", sans-serif'
    const eyebrow: CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: mutedColor }
    const wrap: CSSProperties = { display: "flex", flexDirection: "column", gap: 16, width: "100%", fontFamily: font, ...style }

    if (!evaluation || !outcome.session) {
        return (
            <div style={wrap}>
                <span style={eyebrow}>How the look was judged</span>
                <span style={{ fontSize: 14, color: mutedColor, lineHeight: 1.5 }}>Appears after a finished look is submitted from Makeup Try-On.</span>
            </div>
        )
    }

    const colorFor = (status: CheckStatus) => (status === "pass" ? passColor : status === "fail" ? failColor : mutedColor)

    return (
        <div style={wrap}>
            {showReasons && evaluation.result === "failure" && evaluation.reasons.length > 0 && (
                <div role="note" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", borderLeft: "3px solid " + failColor, background: reasonSurface }}>
                    <span style={{ ...eyebrow, color: failColor }}>Why it was declined</span>
                    <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, color: textColor, fontSize: 14, lineHeight: 1.5 }}>
                        {evaluation.reasons.map((reason) => (
                            <li key={reason.kind}>{reason.message}</li>
                        ))}
                    </ul>
                </div>
            )}
            <span style={eyebrow}>How the look was judged</span>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
                {evaluation.checks.map((check, index) => (
                    <li
                        key={check.id}
                        style={{ display: "flex", gap: 12, padding: "12px 0", borderTop: index === 0 ? "none" : "1px solid " + borderColor }}
                    >
                        <span aria-hidden style={{ width: 20, flexShrink: 0, fontSize: 15, fontWeight: 700, color: colorFor(check.status), textAlign: "center", lineHeight: 1.4 }}>
                            {MARK[check.status]}
                        </span>
                        <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
                            <span style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, fontWeight: 600, color: textColor, lineHeight: 1.4 }}>
                                {check.title}
                                <span style={{ fontSize: 12, fontWeight: 600, color: colorFor(check.status) }}>{LABEL[check.status]}</span>
                            </span>
                            <span style={{ fontSize: 13, color: mutedColor, lineHeight: 1.5 }}>{check.detail}</span>
                        </span>
                    </li>
                ))}
            </ul>
            <span style={eyebrow}>Applied</span>
            <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4, color: textColor, fontSize: 14, lineHeight: 1.45 }}>
                {outcome.session.layers.map((layer) => (
                    <li key={layer.id}>
                        <strong style={{ fontWeight: 600 }}>{layer.productName}</strong>
                        <span style={{ color: mutedColor }}> · {AREA_LABEL[layer.area]} · {tierFor(layer.intensity)} ({layer.intensity})</span>
                    </li>
                ))}
            </ol>
        </div>
    )
}

OutcomeReport.defaultProps = { passColor: "#B32436", failColor: "#E0283A", textColor: "#1B1718", mutedColor: "#6F5A57", borderColor: "#F2C9D0", reasonSurface: "#F8E0E3", showReasons: true }

addPropertyControls(OutcomeReport, {
    passColor: { type: ControlType.Color, title: "Met", defaultValue: "#B32436" },
    failColor: { type: ControlType.Color, title: "Not met", defaultValue: "#E0283A" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    borderColor: { type: ControlType.Color, title: "Divider", defaultValue: "#F2C9D0" },
    reasonSurface: { type: ControlType.Color, title: "Reasons", defaultValue: "#F8E0E3" },
    showReasons: { type: ControlType.Boolean, title: "Declined reasons", defaultValue: true },
})
