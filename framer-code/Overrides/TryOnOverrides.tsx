import {
    forwardRef,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ComponentType,
    type KeyboardEvent,
    type MouseEvent,
    type Ref,
    useSyncExternalStore,
} from "react"
import { readRequestedSlug as readRequestedProductSlug, stashTryOnProduct } from "./TryOnRoute.tsx"

/**
 * Select for Try-On handoff.
 *
 * Product Details (/products/<slug>)  ->  /makeup-try-on?product=<slug>
 *
 * Navigation itself is a native Framer link on the button (so it works in
 * Preview and on the published site); see TryOnRoute.tsx for the hand-off.
 *
 * The Products CMS stays the only source of product data: the Try-On page
 * renders the Products collection list, and these overrides only decide which
 * card (if any) is shown. No product data is hardcoded here.
 */

const PARAM = "product"
const TRY_ON_PATH = "/makeup-try-on"
const DETAIL_SEGMENT = "products"
// Layer name of the hidden text bound to the Product Identifier inside each Try-On card.
const SLUG_LAYER_NAME = "Try-On Slug"
// Framer slugs: lowercase letters/digits separated by single hyphens.
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_SLUG_LENGTH = 120

// Tiny shared store: the matching card publishes its slug so the Empty State
// knows a product was found. (createStore isn't available in this project.)
let matchedSlug: string | null = null
const listeners = new Set<() => void>()
function setMatchedSlug(slug: string | null) {
    if (slug === matchedSlug) return
    matchedSlug = slug
    listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}
function useMatchedSlug(): string | null {
    return useSyncExternalStore(subscribe, () => matchedSlug, () => null)
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

/** Returns a clean slug, or null when the value is missing or malformed. */
function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    if (value.length === 0 || value.length > MAX_SLUG_LENGTH) return null
    return SLUG_PATTERN.test(value) ? value : null
}

/** The product requested on /makeup-try-on (?product=, or a fresh Select for Try-On hand-off). */
function readRequestedSlug(): string | null {
    return readRequestedProductSlug()
}

/** The slug of the CMS detail page being viewed, taken from /products/<slug>. */
function readDetailSlug(): string | null {
    if (typeof window === "undefined") return null
    const parts = window.location.pathname.split("/").filter(Boolean)
    const index = parts.lastIndexOf(DETAIL_SEGMENT)
    if (index === -1 || index + 1 >= parts.length) return null
    try {
        return normalizeSlug(decodeURIComponent(parts[index + 1]))
    } catch {
        return null
    }
}

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
    if (typeof ref === "function") ref(value)
    else if (ref && typeof ref === "object") (ref as { current: T }).current = value
}

/**
 * Product Details: "Select for Try-On" button.
 * The button keeps its native Framer link to /makeup-try-on, so Framer handles
 * routing in Preview and on the published site. This override only records the
 * product's identifier (from the CMS-bound "Try-On Slug" layer inside the
 * button, falling back to the page URL) just before Framer navigates.
 */
export function withTryOnLink(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function TryOnLink(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const { onClickCapture } = props

        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )

        return (
            <Component
                {...props}
                ref={setRefs}
                onClickCapture={(event: MouseEvent) => {
                    onClickCapture?.(event)
                    const slugLayer = localRef.current?.querySelector(`[data-framer-name="${SLUG_LAYER_NAME}"]`)
                    const slug = normalizeSlug(slugLayer?.textContent) ?? readDetailSlug()
                    if (slug) stashTryOnProduct(slug)
                }}
            />
        )
    })
}

/**
 * Makeup Try-On: each repeated Selected Product Card.
 * Shows the card only when its Product Identifier equals the ?product= value.
 */
export function withSelectedProductMatch(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SelectedProductMatch(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const [isMatch, setIsMatch] = useState(false)

        useIsomorphicLayoutEffect(() => {
            const slugLayer = localRef.current?.querySelector(`[data-framer-name="${SLUG_LAYER_NAME}"]`)
            const ownSlug = normalizeSlug(slugLayer?.textContent)
            const requested = readRequestedSlug()
            const match = ownSlug !== null && ownSlug === requested
            setIsMatch(match)
            if (match) setMatchedSlug(requested)
        }, [])

        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )

        return (
            <Component
                {...props}
                ref={setRefs}
                aria-hidden={isMatch ? undefined : true}
                style={{ ...props.style, ...(isMatch ? null : { display: "none" }) }}
            />
        )
    })
}

/**
 * Makeup Try-On: Empty State.
 * Shown when ?product= is missing, malformed, or doesn't match any published product.
 */
export function withEmptyStateWhenNoParam(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function EmptyStateWhenNoParam(props, ref) {
        const matched = useMatchedSlug()
        // undefined = URL not read yet (server render), so nothing flashes before hydration.
        const [requested, setRequested] = useState<string | null | undefined>(undefined)

        useIsomorphicLayoutEffect(() => {
            setRequested(readRequestedSlug())
        }, [])

        const show = requested !== undefined && (requested === null || matched !== requested)

        return <Component {...props} ref={ref} style={{ ...props.style, ...(show ? null : { display: "none" }) }} />
    })
}
