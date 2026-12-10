import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { addPropertyControls, ControlType } from "framer"
import { ensurePixelFocusStyle } from "./PixelButton.tsx"

/**
 * Pixel window: the Tutorial Card's window look (3px outline, hard shadow,
 * 707 title bar with the pixel heart) for code components. PixelDialog shows
 * one as an accessible modal: focus moves in and is kept inside, Esc or the
 * close button closes it, focus returns to what opened it.
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"

export function PixelHeart() {
    return (
        <svg width={16} height={14} viewBox="0 0 8 7" shapeRendering="crispEdges" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
            <path fill="#3E2430" d="M1 0h2v1H1zM5 0h2v1H5zM0 1h1v3H0zM3 1h2v1H3zM7 1h1v3H7zM1 4h1v1H1zM6 4h1v1H6zM2 5h1v1H2zM5 5h1v1H5zM3 6h2v1H3z" />
            <path fill="#E0283A" d="M1 1h2v1H1zM5 1h2v1H5zM1 2h6v2H1zM2 4h4v1H2zM3 5h2v1H3z" />
            <path fill="#FBF6F4" d="M1 1h1v1H1z" />
        </svg>
    )
}

function PixelClose() {
    return (
        <svg width={12} height={12} viewBox="0 0 6 6" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
            <path fill={OUTLINE} d="M0 0h2v1H0zM4 0h2v1H4zM1 1h2v1H1zM3 1h2v1H3zM2 2h2v2H2zM1 4h2v1H1zM3 4h2v1H3zM0 5h2v1H0zM4 5h2v1H4z" />
        </svg>
    )
}

interface PixelWindowProps {
    title: string
    /** Plain text body (canvas use). Code components pass children instead. */
    body?: string
    children?: ReactNode
    /** Shows a close button in the title bar. */
    onClose?: () => void
    closeLabel?: string
    titleId?: string
    style?: CSSProperties
    bodyStyle?: CSSProperties
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function PixelWindow(props: PixelWindowProps) {
    const { title, body, children, onClose, closeLabel = "Close", titleId, style, bodyStyle } = props
    const ownId = useId()
    const id = titleId ?? ownId
    useEffect(() => ensurePixelFocusStyle(), [])
    return (
        <section
            aria-labelledby={id}
            style={{
                display: "flex",
                flexDirection: "column",
                boxSizing: "border-box",
                fontFamily: FONT,
                color: "#1B1718",
                background: "#FBF6F4",
                border: "3px solid " + OUTLINE,
                borderRadius: 14,
                boxShadow: "inset 0px 0px 0px 2px rgba(255,255,255,0.7), 0px 5px 0px 0px rgba(62,36,48,0.9)",
                overflow: "hidden",
                ...style,
            }}
        >
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "8px 10px 8px 12px",
                    minHeight: 44,
                    boxSizing: "border-box",
                    background: "#EBA8B8",
                    borderBottom: "3px solid " + OUTLINE,
                    boxShadow: "inset 0px 3px 0px 0px rgba(255,255,255,0.45)",
                    flexShrink: 0,
                }}
            >
                <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    <PixelHeart />
                    <h2 id={id} style={{ margin: 0, fontFamily: FONT, fontSize: 16, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: OUTLINE, lineHeight: 1.2 }}>
                        {title}
                    </h2>
                </span>
                {onClose ? (
                    <button
                        type="button"
                        className="gp-pixel-button"
                        aria-label={closeLabel}
                        onClick={onClose}
                        style={{
                            width: 32,
                            height: 32,
                            flexShrink: 0,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 0,
                            cursor: "pointer",
                            background: "#FBF6F4",
                            border: "2px solid " + OUTLINE,
                            borderRadius: 8,
                            boxShadow: "inset 0px 2px 0px rgba(255,255,255,0.8), 0px 2px 0px " + OUTLINE,
                        }}
                    >
                        <PixelClose />
                    </button>
                ) : null}
            </div>
            <div style={{ padding: "16px 18px 18px", fontSize: 15, lineHeight: 1.5, minHeight: 0, overflowY: "auto", ...bodyStyle }}>
                {children ?? <p style={{ margin: 0 }}>{body}</p>}
            </div>
        </section>
    )
}

PixelWindow.defaultProps = { title: "Window", body: "Window contents." }

addPropertyControls(PixelWindow, {
    title: { type: ControlType.String, title: "Title", defaultValue: "Window" },
    body: { type: ControlType.String, title: "Body", defaultValue: "Window contents.", displayTextArea: true },
})

// ---------- modal dialog ----------

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface PixelDialogProps {
    open: boolean
    title: string
    onClose: () => void
    children: ReactNode
    /** Largest width in px (the dialog shrinks on small screens). */
    maxWidth?: number
    /** alertdialog for confirmations. */
    role?: "dialog" | "alertdialog"
}

/** A PixelWindow as a modal dialog, rendered over the page. */
export function PixelDialog(props: PixelDialogProps) {
    if (!props.open || typeof document === "undefined") return null
    return createPortal(<DialogLayer {...props} />, document.body)
}

function DialogLayer(props: PixelDialogProps) {
    const { title, onClose, children, maxWidth = 460, role = "dialog" } = props
    const titleId = useId()
    const panel = useRef<HTMLDivElement | null>(null)
    const closeRef = useRef(onClose)
    closeRef.current = onClose

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null
        const root = panel.current
        // Focus the first control in the body (e.g. the main choice), else the close button.
        const body = root ? (Array.from(root.querySelectorAll(FOCUSABLE)) as HTMLElement[]) : []
        const target = body.length > 1 ? body[1] : body[0] ?? root
        target?.focus()
        const overflow = document.body.style.overflow
        document.body.style.overflow = "hidden"
        return () => {
            document.body.style.overflow = overflow
            if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus()
        }
    }, [])

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Escape") {
            e.stopPropagation()
            closeRef.current()
            return
        }
        if (e.key !== "Tab" || !panel.current) return
        const items = Array.from(panel.current.querySelectorAll(FOCUSABLE)) as HTMLElement[]
        if (items.length === 0) {
            e.preventDefault()
            return
        }
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (e.shiftKey && (active === first || !panel.current.contains(active))) {
            e.preventDefault()
            last.focus()
        } else if (!e.shiftKey && (active === last || !panel.current.contains(active))) {
            e.preventDefault()
            first.focus()
        }
    }

    return (
        <div
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeRef.current()
            }}
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 1000,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                boxSizing: "border-box",
                background: "rgba(62,36,48,0.55)",
            }}
        >
            <div
                ref={panel}
                role={role}
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                onKeyDown={onKeyDown}
                style={{ width: "100%", maxWidth, maxHeight: "100%", display: "flex", outline: "none" }}
            >
                <PixelWindow title={title} titleId={titleId} onClose={onClose} style={{ width: "100%", maxHeight: "100%" }}>
                    {children}
                </PixelWindow>
            </div>
        </div>
    )
}
