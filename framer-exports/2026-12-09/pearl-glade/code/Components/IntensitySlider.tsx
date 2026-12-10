import { useId, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"

interface IntensitySliderProps {
    label: string
    defaultValue: number
    accentColor: string
    trackColor: string
    thumbColor: string
    textColor: string
    mutedColor: string
    outlineColor: string
    /** Optional controlled value (set by the Try-On game override). */
    value?: number
    onValueChange?: (value: number) => void
    style?: CSSProperties
}

const TIERS = [
    { name: "Light", max: 33 },
    { name: "Medium", max: 66 },
    { name: "Bold", max: 100 },
]

function tierFor(value: number) {
    return TIERS.find((tier) => value <= tier.max)?.name ?? "Bold"
}

function clamp(value: number) {
    if (!Number.isFinite(value)) return 50
    return Math.min(100, Math.max(0, Math.round(value)))
}

/**
 * Application intensity slider (0–100) with Light / Medium / Bold labels.
 * Uncontrolled by default. When `value` / `onValueChange` are supplied (the
 * withIntensityControl override on /makeup-try-on), it drives the makeup game.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function IntensitySlider(props: IntensitySliderProps) {
    const { label, defaultValue, accentColor, trackColor, thumbColor, textColor, mutedColor, outlineColor, style, onValueChange } = props
    const [localValue, setLocalValue] = useState(() => clamp(defaultValue))
    const controlled = typeof props.value === "number"
    const value = controlled ? clamp(props.value as number) : localValue
    const setValue = (next: number) => {
        if (!controlled) setLocalValue(next)
        onValueChange?.(next)
    }
    const id = useId()
    const tier = tierFor(value)
    const font = '"Pixelify Sans", sans-serif'

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", fontFamily: font, ...style }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                <label
                    htmlFor={id}
                    style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: textColor }}
                >
                    {label}
                </label>
                <span aria-hidden style={{ fontSize: 14, fontWeight: 600, color: textColor, fontVariantNumeric: "tabular-nums" }}>
                    {tier} · {value}
                </span>
            </div>

            <div style={{ position: "relative", height: 30, display: "flex", alignItems: "center" }}>
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        height: 16,
                        borderRadius: 6,
                        background: trackColor,
                        border: `3px solid ${outlineColor}`,
                        boxSizing: "border-box",
                        boxShadow: "inset 0px 3px 0px rgba(62, 36, 48, 0.12)",
                        overflow: "hidden",
                    }}
                >
                    <div
                        style={{
                            width: `${value}%`,
                            height: "100%",
                            background: accentColor,
                            boxShadow: "inset 0px 3px 0px rgba(255, 255, 255, 0.45)",
                        }}
                    />
                </div>
                <div
                    aria-hidden
                    style={{
                        position: "absolute",
                        left: `calc(${value}% - ${(value / 100) * 20}px)`,
                        top: 0,
                        width: 20,
                        height: 26,
                        borderRadius: 6,
                        background: thumbColor,
                        border: `3px solid ${outlineColor}`,
                        boxSizing: "border-box",
                        boxShadow: `inset 0px 3px 0px rgba(255, 255, 255, 0.8), inset 0px -3px 0px rgba(179, 36, 54, 0.18), 0px 3px 0px ${outlineColor}`,
                        pointerEvents: "none",
                    }}
                />
                <input
                    id={id}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={value}
                    aria-valuetext={`${tier}, ${value} of 100`}
                    onChange={(event) => setValue(clamp(Number(event.target.value)))}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "pointer" }}
                />
            </div>

            <div aria-hidden style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 500 }}>
                {TIERS.map((t) => (
                    <span key={t.name} style={{ color: t.name === tier ? textColor : mutedColor, fontWeight: t.name === tier ? 600 : 500 }}>
                        {t.name}
                    </span>
                ))}
            </div>
        </div>
    )
}

IntensitySlider.defaultProps = {
    label: "Intensity",
    defaultValue: 50,
    accentColor: "#EBA8B8",
    trackColor: "#F8E0E3",
    thumbColor: "#FBF6F4",
    textColor: "#1B1718",
    mutedColor: "#6F5A57",
    outlineColor: "#3E2430",
}

addPropertyControls(IntensitySlider, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Intensity" },
    defaultValue: { type: ControlType.Number, title: "Start", min: 0, max: 100, step: 1, defaultValue: 50 },
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#EBA8B8" },
    trackColor: { type: ControlType.Color, title: "Track", defaultValue: "#F8E0E3" },
    thumbColor: { type: ControlType.Color, title: "Thumb", defaultValue: "#FBF6F4" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#1B1718" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6F5A57" },
    outlineColor: { type: ControlType.Color, title: "Outline", defaultValue: "#3E2430" },
})
