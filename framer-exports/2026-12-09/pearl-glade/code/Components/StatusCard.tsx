import type { CSSProperties, ReactNode } from "react"
import { addPropertyControls, ControlType } from "framer"

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const OUTLINE = "#3E2430"
const CARD = "#FBF6F4"
const PANEL = "#F8E0E3"
const BAD = "#B32436"

interface StatusCardProps {
    title: string
    /** Small outlined tag in the header, e.g. "development". */
    tag: string
    ariaLabel?: string
    /** The status line under the header (colored square + text). Omit to hide it. */
    statusLabel?: string
    statusColor: string
    children?: ReactNode
    style?: CSSProperties
}

/**
 * Pixel status card used on /convex-check (Convex connection, Saved progress,
 * Testing tools): outlined card, header with a tag, and a status line.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function StatusCard(props: StatusCardProps) {
    const { title, tag, ariaLabel, statusLabel, statusColor, children, style } = props
    return (
        <section
            aria-label={ariaLabel ?? title}
            style={{ width: "100%", boxSizing: "border-box", fontFamily: FONT, color: INK, background: CARD, border: `3px solid ${OUTLINE}`, borderRadius: 16, boxShadow: `0px 4px 0px ${OUTLINE}`, padding: 20, display: "flex", flexDirection: "column", gap: 14, ...style }}
        >
            <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{title}</h2>
                {tag ? <span style={{ fontSize: 12, padding: "3px 8px", borderRadius: 8, border: `2px solid ${OUTLINE}`, background: PANEL }}>{tag}</span> : null}
            </header>
            {statusLabel ? (
                <p role="status" aria-live="polite" style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 600 }}>
                    <span aria-hidden style={{ width: 12, height: 12, background: statusColor, border: `2px solid ${OUTLINE}`, display: "inline-block", flexShrink: 0 }} />
                    {statusLabel}
                </p>
            ) : null}
            {children}
        </section>
    )
}

StatusCard.defaultProps = { title: "Status card", tag: "development", statusLabel: "Connected", statusColor: "#2F6B3F" }

addPropertyControls(StatusCard, {
    title: { type: ControlType.String, title: "Title", defaultValue: "Status card" },
    tag: { type: ControlType.String, title: "Tag", defaultValue: "development" },
    statusLabel: { type: ControlType.String, title: "Status", defaultValue: "Connected" },
    statusColor: { type: ControlType.Color, title: "Status color", defaultValue: "#2F6B3F" },
})

/** Label/value list on a pink panel. */
export function StatusList({ children }: { children?: ReactNode }) {
    return <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6, padding: 12, borderRadius: 12, background: PANEL }}>{children}</dl>
}

export function StatusRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, lineHeight: 1.35 }}>
            <dt style={{ color: MUTED, flexShrink: 0 }}>{label}</dt>
            <dd style={{ margin: 0, textAlign: "right", fontFamily: mono ? "ui-monospace, monospace" : FONT, fontSize: mono ? 13 : 14, wordBreak: mono ? "break-all" : "break-word" }}>{value}</dd>
        </div>
    )
}

/** Dashed message box: a problem (red) or a neutral note. */
export function StatusNotice({ error, children, role }: { error?: boolean; children?: ReactNode; role?: string }) {
    return (
        <p role={role ?? (error ? "alert" : undefined)} style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: error ? BAD : INK, padding: "8px 10px", border: `2px dashed ${error ? BAD : "#EBA8B8"}`, borderRadius: 10 }}>
            {children}
        </p>
    )
}
