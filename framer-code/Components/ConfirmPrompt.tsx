import { useEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { addPropertyControls, ControlType } from "framer"
import PixelButton from "./PixelButton.tsx"

interface ConfirmPromptProps {
    message: ReactNode
    confirmLabel: string
    cancelLabel?: string
    onConfirm?: () => void
    onCancel?: () => void
    /** Disables the confirm button (e.g. while something else is saving). */
    disabled?: boolean
    /** danger: red, for resets. neutral: pink, for everyday confirmations. */
    tone?: "danger" | "neutral"
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'

/**
 * The second step of a two-step action: a dashed message box with a confirm
 * and a cancel button. Used by the Pigment Bench and the Testing Tools resets.
 * Moves focus to the confirm button when it appears.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ConfirmPrompt(props: ConfirmPromptProps) {
    const { message, confirmLabel, cancelLabel = "Cancel", onConfirm, onCancel, disabled = false, tone = "neutral", style } = props
    const ref = useRef<HTMLDivElement | null>(null)
    useEffect(() => {
        const button = ref.current?.querySelector("button:not([disabled])") as HTMLButtonElement | null
        button?.focus()
    }, [])
    const danger = tone === "danger"
    return (
        <div
            ref={ref}
            role="alertdialog"
            aria-label={typeof message === "string" ? message : confirmLabel}
            style={{ display: "flex", flexDirection: "column", gap: 10, margin: 0, padding: "10px 12px", border: "2px dashed " + (danger ? "#B32436" : "#EBA8B8"), borderRadius: 10, fontFamily: FONT, fontSize: 14, lineHeight: 1.45, color: danger ? "#B32436" : "#1B1718", ...style }}
        >
            <span>{message}</span>
            <span style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <PixelButton variant="primary" label={confirmLabel} disabled={disabled} onClick={onConfirm} />
                <PixelButton variant="secondary" label={cancelLabel} onClick={onCancel} />
            </span>
        </div>
    )
}

ConfirmPrompt.defaultProps = { message: "Formulate “Rose Cheek Tint”? This uses 1 Botanical Pigment.", confirmLabel: "Yes, formulate", cancelLabel: "Cancel", tone: "neutral" }

addPropertyControls(ConfirmPrompt, {
    message: { type: ControlType.String, title: "Message", defaultValue: "Formulate “Rose Cheek Tint”? This uses 1 Botanical Pigment.", displayTextArea: true },
    confirmLabel: { type: ControlType.String, title: "Confirm", defaultValue: "Yes, formulate" },
    cancelLabel: { type: ControlType.String, title: "Cancel", defaultValue: "Cancel" },
    tone: { type: ControlType.Enum, title: "Tone", options: ["neutral", "danger"], optionTitles: ["Neutral", "Danger"], defaultValue: "neutral" },
    disabled: { type: ControlType.Boolean, title: "Disabled", defaultValue: false },
})
