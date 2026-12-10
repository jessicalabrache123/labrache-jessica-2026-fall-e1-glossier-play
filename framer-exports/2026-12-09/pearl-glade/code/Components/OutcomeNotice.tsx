import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { outcomeStatus, useOutcome, type OutcomeStatus } from "../Game/CustomerOutcome.tsx"

const COPY: Record<OutcomeStatus, { title: string; body: string }> = {
    checking: { title: "Checking your look…", body: "One moment while we read the finished look." },
    "no-session": {
        title: "No finished look to review",
        body: "Finish applying makeup on the Makeup Try-On page, then submit the look to your customer to see how they react.",
    },
    "invalid-session": {
        title: "This look couldn't be read",
        body: "The saved look is incomplete or was changed. Start a new try-on to continue. Nothing was lost from your progress.",
    },
    "invalid-product": {
        title: "The product for this look wasn't found",
        body: "It may have been removed from the catalog. Choose another product to try again.",
    },
    "invalid-scenario": {
        title: "The customer request wasn't found",
        body: "The request this look was made for is no longer available. Start a new try-on to continue.",
    },
    ready: { title: "", body: "" },
}

interface OutcomeNoticeProps {
    textColor: string
    mutedColor: string
    preview: OutcomeStatus | "live"
    style?: CSSProperties
}

/**
 * Empty-state copy for /customer-outcome: explains why there is no outcome.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function OutcomeNotice(props: OutcomeNoticeProps) {
    const { textColor, mutedColor, preview, style } = props
    const outcome = useOutcome()
    const live = outcomeStatus(outcome)
    const status: OutcomeStatus = preview && preview !== "live" ? preview : live === "ready" ? "no-session" : live
    const copy = COPY[status]
    return (
        <div role="status" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, width: "100%", textAlign: "center", fontFamily: '"Pixelify Sans", sans-serif', ...style }}>
            <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em", color: textColor, lineHeight: 1.25 }}>{copy.title}</span>
            <span style={{ fontSize: 15, color: mutedColor, lineHeight: 1.5, maxWidth: 440 }}>{copy.body}</span>
        </div>
    )
}

OutcomeNotice.defaultProps = { textColor: "#1B1718", mutedColor: "#6F5A57", preview: "live" }

addPropertyControls(OutcomeNotice, {
    preview: {
        type: ControlType.Enum,
        title: "Preview",
        options: ["live", "no-session", "invalid-session", "invalid-product", "invalid-scenario"],
        optionTitles: ["Live", "No session", "Unreadable look", "Product missing", "Request missing"],
        defaultValue: "live",
    },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
})
