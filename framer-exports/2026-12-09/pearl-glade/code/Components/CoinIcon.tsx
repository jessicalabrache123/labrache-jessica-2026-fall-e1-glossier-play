import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"

interface CoinIconProps {
    size: number
    coinColor: string
    accentColor: string
    style?: CSSProperties
}

/**
 * The pixel coin used wherever preview coins are shown (Store Ledger, Supplies Shop).
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight fixed
 */
export default function CoinIcon(props: CoinIconProps) {
    const { size, coinColor, accentColor, style } = props
    const inner = Math.round(size * 0.68)
    const star = Math.round(size * 0.32)
    return (
        <div
            aria-hidden
            style={{
                width: size,
                height: size,
                flexShrink: 0,
                borderRadius: "50%",
                background: coinColor,
                boxShadow: "inset 0 -4px 0 rgba(179, 36, 54, 0.18), 0 6px 14px rgba(179, 36, 54, 0.18)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                ...style,
            }}
        >
            <div style={{ width: inner, height: inner, borderRadius: "50%", border: "2px dashed " + accentColor, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width={star} height={star} viewBox="0 0 24 24" fill={accentColor}>
                    <path d="M12 2l2.2 6.6L21 9.3l-5.4 4.2L17.4 21 12 16.9 6.6 21l1.8-7.5L3 9.3l6.8-.7z" />
                </svg>
            </div>
        </div>
    )
}

CoinIcon.defaultProps = { size: 76, coinColor: "#F2C9D0", accentColor: "#B32436" }

addPropertyControls(CoinIcon, {
    size: { type: ControlType.Number, title: "Size", defaultValue: 76, min: 24, max: 200, step: 1 },
    coinColor: { type: ControlType.Color, title: "Coin", defaultValue: "#F2C9D0" },
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#B32436" },
})
