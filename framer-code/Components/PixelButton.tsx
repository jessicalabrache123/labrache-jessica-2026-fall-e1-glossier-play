import { useEffect, type CSSProperties, type ReactNode } from "react"
import * as Framer from "framer"
import { addPropertyControls, ControlType } from "framer"

/** Framer's page router when the runtime provides it (not in its type definitions); otherwise links stay plain. */
const useFramerRouter: () => any = (Framer as any).useRouter ?? (() => null)

export type PixelButtonVariant = "primary" | "secondary" | "small"

interface PixelButtonProps {
    label?: string
    children?: ReactNode
    variant: PixelButtonVariant
    disabled?: boolean
    pressed?: boolean
    href?: string
    onClick?: () => void
    ariaLabel?: string
    describedBy?: string
    fullWidth?: boolean
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'

/** Keyboard focus ring for every pixel control (inline styles can't express :focus-visible). */
const FOCUS_CSS = ".gp-pixel-button:focus{outline:none}.gp-pixel-button:focus-visible{outline:3px solid #B32436;outline-offset:3px}"

/** Adds the shared focus-ring rule to the page once. Elements opt in with className "gp-pixel-button". */
export function ensurePixelFocusStyle() {
    if (typeof document === "undefined" || document.getElementById("gp-pixel-focus")) return
    const el = document.createElement("style")
    el.id = "gp-pixel-focus"
    el.textContent = FOCUS_CSS
    document.head.appendChild(el)
}

/** Styles of the canvas Button component (Primary / Secondary / Small), for use inside code components. */
export function pixelButtonStyle(variant: PixelButtonVariant, disabled = false, fullWidth = false): CSSProperties {
    const small = variant === "small"
    return {
        fontFamily: FONT,
        fontSize: small ? 13 : 16,
        fontWeight: 600,
        lineHeight: 1.2,
        padding: small ? "6px 12px" : "11px 22px",
        borderRadius: 10,
        width: fullWidth ? "100%" : undefined,
        boxSizing: "border-box",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        textDecoration: "none",
        textAlign: "center",
        color: disabled ? "#6F5A57" : "#3E2430",
        cursor: disabled ? "not-allowed" : "pointer",
        border: disabled ? "3px dashed #EBA8B8" : "3px solid #3E2430",
        background: disabled ? "#F8E0E3" : variant === "primary" ? "#EBA8B8" : "#FBF6F4",
        boxShadow: disabled
            ? "none"
            : variant === "primary"
              ? "inset 0px 3px 0px rgba(255,255,255,0.6), inset 0px -3px 0px rgba(179,36,54,0.16), 0px 4px 0px #3E2430"
              : "inset 0px 3px 0px rgba(255,255,255,0.8), 0px " + (small ? 3 : 4) + "px 0px #3E2430",
    }
}

/** The Framer page whose path is exactly `href` (e.g. "/avatar-customization"), if any. */
function routeIdFor(router: any, href: string): string | null {
    if (!href.startsWith("/")) return null
    const match = Object.entries(router?.routes ?? {}).find(([, route]: [string, any]) => route?.path === href)
    return match ? match[0] : null
}

/**
 * Pixel button matching the Button component, for code components
 * (renders a native <button>, or <a> when given an href).
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function PixelButton(props: PixelButtonProps) {
    const { label, children, variant, disabled, pressed, href, onClick, ariaLabel, describedBy, fullWidth, style } = props
    const css = { ...pixelButtonStyle(variant, disabled, fullWidth), ...style }
    const router = useFramerRouter()
    useEffect(() => ensurePixelFocusStyle(), [])
    if (href && !disabled) {
        return (
            <a
                href={href}
                className="gp-pixel-button"
                style={css}
                aria-label={ariaLabel}
                onClick={(event) => {
                    // Internal pages go through Framer's router, so links also work in the editor
                    // Preview (not served from the site root). Modified clicks keep the browser default.
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                    const routeId = routeIdFor(router, href)
                    if (!routeId || typeof router?.navigate !== "function") return
                    event.preventDefault()
                    router.navigate(routeId)
                }}
            >
                {children ?? label}
            </a>
        )
    }
    return (
        <button type="button" className="gp-pixel-button" style={css} disabled={disabled} aria-pressed={pressed} aria-label={ariaLabel} aria-describedby={describedBy} onClick={onClick}>
            {children ?? label}
        </button>
    )
}

PixelButton.defaultProps = { label: "Button", variant: "primary" }

addPropertyControls(PixelButton, {
    label: { type: ControlType.String, title: "Label", defaultValue: "Button" },
    variant: { type: ControlType.Enum, title: "Variant", options: ["primary", "secondary", "small"], optionTitles: ["Primary", "Secondary", "Small"], defaultValue: "primary" },
    disabled: { type: ControlType.Boolean, title: "Disabled", defaultValue: false },
    href: { type: ControlType.String, title: "Link" },
})
