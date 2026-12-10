import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, type ComponentType, type Ref } from "react"
import { useProgress } from "../Game/StoreProgress.tsx"
import { parsePrice, registerSupply, useShop } from "../Game/SuppliesShop.tsx"
import { gardenAccess, type GardenAccess } from "../Game/GardenStudio.tsx"
import { registerIngredient } from "../Game/Ingredients.tsx"
import { productTypeFromLabel, registerFormula } from "../Game/Formulation.tsx"

/**
 * /garden-studio wiring. A hidden Supplies list registers the CMS records
 * (with artwork) for the Garden Studio code components; the room gate shows
 * the Garden or its Rooms CMS requirement. Rooms register via withShopRoom.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
    if (typeof ref === "function") ref(value)
    else if (ref && typeof ref === "object") (ref as { current: T }).current = value
}

function readLayer(root: Element | null | undefined, name: string): string {
    return root?.querySelector('[data-framer-name="' + name + '"]')?.textContent?.trim() ?? ""
}

function hiddenProps(props: any) {
    return { ...props, style: { ...props.style, display: "none" }, "aria-hidden": true }
}

/** Hidden Supplies item: registers identifier, name, category, price, requirement and artwork. */
export function withGardenSupply(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function GardenSupply(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = readLayer(root, "Supply Slug").toLowerCase()
            if (!SLUG_PATTERN.test(slug) || slug.length > 120) return
            const img = root?.querySelector('[data-framer-name="Supply Artwork"] img') as HTMLImageElement | null
            registerSupply({
                slug,
                name: readLayer(root, "Supply Name"),
                category: readLayer(root, "Supply Category"),
                price: parsePrice(readLayer(root, "Supply Price")),
                requirement: readLayer(root, "Supply Requirement"),
                artwork: img?.currentSrc || img?.src || undefined,
                artworkAlt: img?.alt || undefined,
            })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

/** Hidden Ingredients item (Phase 6): registers identifier, name, the seed it grows from and artwork. */
export function withIngredient(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function Ingredient(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = readLayer(root, "Ingredient Slug").toLowerCase()
            if (!SLUG_PATTERN.test(slug) || slug.length > 120) return
            const img = root?.querySelector('[data-framer-name="Ingredient Artwork"] img') as HTMLImageElement | null
            registerIngredient({
                slug,
                name: readLayer(root, "Ingredient Name"),
                grownFrom: readLayer(root, "Ingredient Grown From"),
                artwork: img?.currentSrc || img?.src || undefined,
                artworkAlt: img?.alt || undefined,
            })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

/** Hidden Formulas item (Phase 7): registers identifier, name, type, shade, colour, base product name and its artwork. */
export function withFormula(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function Formula(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = readLayer(root, "Formula Slug").toLowerCase()
            if (!SLUG_PATTERN.test(slug) || slug.length > 120) return
            const img = root?.querySelector('[data-framer-name="Formula Artwork"] img') as HTMLImageElement | null
            const swatch = root?.querySelector('[data-framer-name="Formula Color"]') as HTMLElement | null
            let color: string | undefined
            try {
                color = swatch ? window.getComputedStyle(swatch).backgroundColor || undefined : undefined
            } catch {}
            registerFormula({
                slug,
                name: readLayer(root, "Formula Name"),
                productType: productTypeFromLabel(readLayer(root, "Formula Type")),
                shadeName: readLayer(root, "Formula Shade"),
                color,
                baseProductName: readLayer(root, "Formula Base Product"),
                artwork: img?.currentSrc || img?.src || undefined,
                artworkAlt: img?.alt || undefined,
            })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

function gardenGate(name: string, show: GardenAccess) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function GardenGate(props, ref) {
            const visible = gardenAccess(useProgress(), useShop()) === show
            return <Component {...(visible ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withGardenOpen(Component: ComponentType<any>): ComponentType<any> {
    return gardenGate("GardenOpen", "open")(Component)
}

export function withGardenClosed(Component: ComponentType<any>): ComponentType<any> {
    return gardenGate("GardenClosed", "closed")(Component)
}
