import { forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent, type MouseEvent, type Ref } from "react"
import { useProgress } from "../Game/StoreProgress.tsx"
import {
    ALL_CATEGORIES,
    CATEGORY_FORMULATION,
    CATEGORY_GARDENING,
    CATEGORY_MERCHANDISE,
    parsePrice,
    registerRoom,
    registerSupply,
    selectSupply,
    setCategoryFilter,
    shopAccess,
    supplyAvailability,
    useShop,
    type ShopAccess,
    type ShopSupply,
    type SupplyStatus,
} from "../Game/SuppliesShop.tsx"
import { balanceView, savedMode, useRewardSync } from "../Game/RewardSync.tsx"
import { SupplyShowcaseStatus } from "./LibraryShowcaseOverrides.tsx"

/**
 * /supplies-shop wiring. Hidden layers bound to the Supplies and Rooms CMS
 * register the data; these overrides only add selection, filtering, lock badges
 * and the shop's open/closed gate. Purchases happen in Components/SupplyPurchase.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect
const ITEM_SELECTOR = '[data-framer-name="Supply Card"], [data-framer-name="Supply Detail"]'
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

function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    return value.length > 0 && value.length <= 120 && SLUG_PATTERN.test(value) ? value : null
}

function useLocalRef(forwardedRef: Ref<any>) {
    const localRef = useRef<HTMLElement | null>(null)
    const setRefs = useCallback(
        (node: HTMLElement | null) => {
            localRef.current = node
            assignRef(forwardedRef, node)
        },
        [forwardedRef]
    )
    return [localRef, setRefs] as const
}

function readSupply(root: Element | null | undefined): ShopSupply | null {
    const slug = normalizeSlug(readLayer(root, "Supply Slug"))
    if (!slug) return null
    return {
        slug,
        name: readLayer(root, "Supply Name"),
        category: readLayer(root, "Supply Category"),
        price: parsePrice(readLayer(root, "Supply Price")),
        requirement: readLayer(root, "Supply Requirement"),
    }
}

/**
 * Finds the supply for a Supply Card or Supply Detail. Details carry the CMS
 * identifier (and register the supply); cards are component instances, which
 * can't take a slug binding, so they are matched by their CMS name.
 */
function useSupplySlug(localRef: { current: HTMLElement | null }, register: boolean): string | null {
    const [found, setFound] = useState<{ slug: string | null; name: string }>({ slug: null, name: "" })
    const shop = useShop()
    useIsomorphicLayoutEffect(() => {
        const root = register ? localRef.current : localRef.current?.closest(ITEM_SELECTOR)
        const supply = readSupply(root)
        if (supply && register) registerSupply(supply)
        setFound({ slug: supply?.slug ?? null, name: readLayer(root, "Supply Name") })
    }, [])
    if (found.slug) return found.slug
    if (!found.name) return null
    const match = Object.values(shop.supplies).find((s) => s.name === found.name)
    return match ? match.slug : null
}

// ---------- CMS data readers ----------

/** Hidden Rooms item: name, Unlock requirement and page path. */
export function withShopRoom(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function ShopRoom(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const name = readLayer(root, "Room Name")
            if (name) registerRoom({ name, requirement: readLayer(root, "Room Requirement"), path: readLayer(root, "Room Path") })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

// ---------- Shop gate ----------

function shopGate(name: string, show: ShopAccess) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function ShopGate(props, ref) {
            const visible = shopAccess(useProgress(), useShop()) === show
            return <Component {...(visible ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withShopOpen(Component: ComponentType<any>): ComponentType<any> {
    return shopGate("ShopOpen", "open")(Component)
}

export function withShopClosed(Component: ComponentType<any>): ComponentType<any> {
    return shopGate("ShopClosed", "closed")(Component)
}

// ---------- Category filters ----------

function filterButton(name: string, category: string) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function FilterButton(props, ref) {
            const active = useShop().filter === category
            const { onClick, onKeyDown, style } = props
            return (
                <Component
                    {...props}
                    ref={ref}
                    variant={active ? "Primary" : "Secondary"}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    style={{ ...style, cursor: "pointer" }}
                    onClick={(event: MouseEvent) => {
                        onClick?.(event)
                        setCategoryFilter(category)
                    }}
                    onKeyDown={(event: KeyboardEvent) => {
                        onKeyDown?.(event)
                        if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault()
                            setCategoryFilter(category)
                        }
                    }}
                />
            )
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withFilterAll(Component: ComponentType<any>): ComponentType<any> {
    return filterButton("FilterAll", ALL_CATEGORIES)(Component)
}
export function withFilterGardening(Component: ComponentType<any>): ComponentType<any> {
    return filterButton("FilterGardening", CATEGORY_GARDENING)(Component)
}
export function withFilterFormulation(Component: ComponentType<any>): ComponentType<any> {
    return filterButton("FilterFormulation", CATEGORY_FORMULATION)(Component)
}
export function withFilterMerchandise(Component: ComponentType<any>): ComponentType<any> {
    return filterButton("FilterMerchandise", CATEGORY_MERCHANDISE)(Component)
}

/** Category section (its Collection List is filtered by the CMS Category field). */
function categorySection(name: string, category: string) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function CategorySection(props, ref) {
            const filter = useShop().filter
            const visible = filter === ALL_CATEGORIES || filter === category
            return <Component {...(visible ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withGardeningSection(Component: ComponentType<any>): ComponentType<any> {
    return categorySection("GardeningSection", CATEGORY_GARDENING)(Component)
}
export function withFormulationSection(Component: ComponentType<any>): ComponentType<any> {
    return categorySection("FormulationSection", CATEGORY_FORMULATION)(Component)
}
export function withMerchandiseSection(Component: ComponentType<any>): ComponentType<any> {
    return categorySection("MerchandiseSection", CATEGORY_MERCHANDISE)(Component)
}

// ---------- Cards & details ----------

type SupplyCardVariant = "Available" | "Locked" | "Not Enough Currency" | "Coming Soon"

/**
 * Which designed Supply Card variant to show. In Preview the status and price come from the
 * server (saved catalog + this player's progress) and the balance from the saved ledger; the
 * server re-checks all of it when buying. null = keep the card as designed (canvas, or not loaded yet).
 */
export function supplyCardView(status: SupplyStatus, price: number | null, balance: { saved: boolean; ready: boolean; balance: number }, requirement: string): { variant: SupplyCardVariant; statusNote: string } | null {
    if (status === "unknown") return null
    if (status === "future") return { variant: "Coming Soon", statusNote: "Coming in a future update" }
    if (status === "locked") return { variant: "Locked", statusNote: requirement.trim() || "Locked for now" }
    if (balance.saved && !balance.ready) return null
    if (balance.saved && price !== null && price > balance.balance) {
        const short = price - balance.balance
        return { variant: "Not Enough Currency", statusNote: "Need " + short + " more coin" + (short === 1 ? "" : "s") }
    }
    return { variant: "Available", statusNote: "" }
}

/** Supply Card instance: finds its CMS item (registered by the details list), picks its variant, and selects it on click, Enter or Space. */
export function withSupplyCard(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SupplyCard(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const slug = useSupplySlug(localRef, false)
        const shop = useShop()
        const sync = useRewardSync()
        const progress = useProgress()
        const supply = slug ? shop.supplies[slug] : undefined
        const serverPrice = savedMode() ? sync.ledger?.supplies.find((s) => s.slug === slug)?.price ?? null : null
        const view = supply ? supplyCardView(supplyAvailability(progress, shop, supply), serverPrice ?? supply.price, balanceView(sync), supply.requirement) : null
        const selected = Boolean(slug) && shop.selected === slug
        const { onClick, onKeyDown, style } = props
        const choose = () => {
            if (slug) selectSupply(slug)
        }
        return (
            <Component
                {...props}
                {...(view ? { variant: view.variant, statusNote: view.statusNote } : {})}
                ref={setRefs}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={supply?.name ? "Show details for " + supply.name : undefined}
                style={{ ...style, cursor: "pointer", borderRadius: 14, ...(selected ? { outline: "3px solid #B32436", outlineOffset: 4 } : {}) }}
                onClick={(event: MouseEvent) => {
                    onClick?.(event)
                    choose()
                }}
                onKeyDown={(event: KeyboardEvent) => {
                    onKeyDown?.(event)
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        choose()
                    }
                }}
            />
        )
    })
}

/** Repeated Supplies item in the details panel: shows only the selected supply. */
export function withSupplyDetail(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SupplyDetail(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const slug = useSupplySlug(localRef, true)
        const shop = useShop()
        const visible = Boolean(slug) && shop.selected === slug
        return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
    })
}

/** Details panel prompt, shown until a supply is chosen. */
export function withNoSupplySelected(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function NoSupplySelected(props, ref) {
        const shop = useShop()
        const visible = !shop.selected || !shop.supplies[shop.selected]
        return <Component {...(visible ? props : hiddenProps(props))} ref={ref} />
    })
}

/**
 * Status badge / note inside a Supply Card or Supply Detail.
 * A Component Library example provides its own state (SupplyShowcaseStatus); the shop doesn't,
 * so there the state comes from the player's saved game as before.
 */
function supplyState(name: string, test: (status: SupplyStatus) => boolean) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function SupplyState(props, forwardedRef) {
            const [localRef, setRefs] = useLocalRef(forwardedRef)
            const showcase = useContext(SupplyShowcaseStatus)
            const slug = useSupplySlug(localRef, false)
            const shop = useShop()
            const progress = useProgress()
            const status = showcase ?? supplyAvailability(progress, shop, slug ? shop.supplies[slug] : null)
            return <Component {...(test(status) ? props : hiddenProps(props))} ref={setRefs} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

/**
 * "Available" badge (Supply Card and Supply Details). For a supply that is open but costs more
 * than the saved balance it reads "Not enough coins", matching the card's Not Enough Currency
 * variant and the purchase button, so the panel never says Available when it can't be bought.
 */
export function withSupplyAvailable(Component: ComponentType<any>): ComponentType<any> {
    const Wrapped = forwardRef<any, any>(function SupplyAvailable(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const showcase = useContext(SupplyShowcaseStatus)
        const slug = useSupplySlug(localRef, false)
        const shop = useShop()
        const sync = useRewardSync()
        const progress = useProgress()
        const supply = slug ? shop.supplies[slug] : undefined
        const status = showcase ?? supplyAvailability(progress, shop, supply)
        if (status !== "available") return <Component {...hiddenProps(props)} ref={setRefs} />
        const serverPrice = savedMode() ? sync.ledger?.supplies.find((s) => s.slug === slug)?.price ?? null : null
        const view = showcase || !supply ? null : supplyCardView(status, serverPrice ?? supply.price, balanceView(sync), supply.requirement)
        const label = view?.variant === "Not Enough Currency" ? "Not enough coins" : "Available"
        return <Component {...props} label={label} ref={setRefs} />
    })
    Wrapped.displayName = "SupplyAvailable"
    return Wrapped
}
export function withSupplyLocked(Component: ComponentType<any>): ComponentType<any> {
    return supplyState("SupplyLocked", (s) => s === "locked")(Component)
}
export function withSupplyComingSoon(Component: ComponentType<any>): ComponentType<any> {
    return supplyState("SupplyComingSoon", (s) => s === "future")(Component)
}
/** Unlock requirement box: only while the supply can't be bought. */
export function withSupplyRequirement(Component: ComponentType<any>): ComponentType<any> {
    return supplyState("SupplyRequirement", (s) => s === "locked" || s === "future")(Component)
}
