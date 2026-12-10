import { useEffect, useId, useState, type CSSProperties, type Ref } from "react"
import { addPropertyControls, ControlType } from "framer"
import { ensurePixelFocusStyle } from "./PixelButton.tsx"
import { DISPLAY_NAME_MAX, limitNameInput, nameLength } from "../Game/AvatarOptions.tsx"

/**
 * Pixel-styled display name input: visible label, hint, live character count
 * (24 max, counted as the player sees characters) and an error message tied
 * to the input with aria-describedby / aria-invalid.
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"
const TAUPE = "#6F5A57"

interface NameFieldProps {
    label?: string
    hint?: string
    /** Controlled value; leave unset to let the field keep its own. */
    value?: string
    onChange?: (value: string) => void
    error?: string | null
    placeholder?: string
    inputRef?: Ref<HTMLInputElement>
    style?: CSSProperties
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function NameField(props: NameFieldProps) {
    const {
        label = "Display Name",
        hint = "Your shopkeeper’s name in the store. Up to 24 characters.",
        value,
        onChange,
        error,
        placeholder = "e.g. Rosie",
        inputRef,
        style,
    } = props
    const id = useId()
    const hintId = id + "-hint"
    const countId = id + "-count"
    const errorId = id + "-error"
    const [inner, setInner] = useState("")
    const current = value ?? inner
    useEffect(() => ensurePixelFocusStyle(), [])
    const count = nameLength(current)

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontFamily: FONT, fontVariantLigatures: "none", ...style }}>
            <label htmlFor={id} style={{ fontSize: 16, fontWeight: 600, color: OUTLINE, lineHeight: 1.3 }}>
                {label}
            </label>
            <p id={hintId} style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: TAUPE }}>
                {hint}
            </p>
            <input
                ref={inputRef}
                id={id}
                type="text"
                value={current}
                placeholder={placeholder}
                autoComplete="nickname"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={[hintId, countId, error ? errorId : null].filter(Boolean).join(" ")}
                className="gp-pixel-button"
                onChange={(e) => {
                    const next = limitNameInput(e.target.value)
                    setInner(next)
                    onChange?.(next)
                }}
                style={{
                    width: "100%",
                    minHeight: 48,
                    padding: "10px 14px",
                    boxSizing: "border-box",
                    fontFamily: FONT, fontVariantLigatures: "none",
                    fontSize: 17,
                    color: "#1B1718",
                    background: "#FBF6F4",
                    border: "3px solid " + (error ? "#B32436" : OUTLINE),
                    borderRadius: 10,
                    boxShadow: "inset 0px 3px 0px rgba(62,36,48,0.12)",
                }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                <p id={errorId} role="alert" style={{ margin: 0, fontSize: 14, lineHeight: 1.45, fontWeight: 600, color: "#B32436", minHeight: error ? undefined : 0 }}>
                    {error ?? ""}
                </p>
                <span id={countId} style={{ fontSize: 13, color: count >= DISPLAY_NAME_MAX ? OUTLINE : TAUPE, fontWeight: count >= DISPLAY_NAME_MAX ? 700 : 400, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                    {count} / {DISPLAY_NAME_MAX} characters
                </span>
            </div>
        </div>
    )
}

NameField.defaultProps = { label: "Display Name" }

addPropertyControls(NameField, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Display Name" },
    error: { type: ControlType.String, title: "Error" },
})
