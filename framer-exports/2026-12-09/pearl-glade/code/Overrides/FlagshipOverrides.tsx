import {
    forwardRef,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type ComponentType,
    type KeyboardEvent,
    type MouseEvent,
    type Ref,
} from "react"
import {
    completeTutorialStep,
    currentTutorialStep,
    noteCurrentTutorialStep,
    getProgress,
    isRoomUnlocked,
    skipTutorial,
    useProgress,
    type TutorialStepInfo,
} from "../Game/StoreProgress.tsx"
import { normalizeSlug, stashTryOnProduct } from "./TryOnRoute.tsx"

/**
 * /flagship-store: point-and-click hotspots over the Rooms CMS artwork.
 * Navigation always uses each Hotspot instance's native Framer link; these
 * overrides only add focus/tooltip behaviour, tutorial guidance and the
 * temporary (local, unsaved) lock state.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
    if (typeof ref === "function") ref(value)
    else if (ref && typeof ref === "object") (ref as { current: T }).current = value
}

function readLayer(root: Element | null | undefined, name: string): string {
    return root?.querySelector('[data-framer-name="' + name + '"]')?.textContent?.trim() ?? ""
}

// ---------- Page registry (CMS data read from hidden layers) ----------

interface Registry {
    steps: Record<string, TutorialStepInfo>
    objects: string[]
    products: string[]
}
let registry: Registry = { steps: {}, objects: [], products: [] }
const SERVER_REGISTRY = registry
const listeners = new Set<() => void>()
function setRegistry(patch: Partial<Registry>) {
    registry = { ...registry, ...patch }
    listeners.forEach((l) => l())
}
function useRegistry(): Registry {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => registry,
        () => SERVER_REGISTRY
    )
}
function registerObject(object: string) {
    if (!registry.objects.includes(object)) setRegistry({ objects: [...registry.objects, object] })
}

function useCurrentStep() {
    const progress = useProgress()
    const reg = useRegistry()
    return currentTutorialStep(progress, Object.values(reg.steps), reg.objects)
}

function useValidTryOnProduct(): string | null {
    const progress = useProgress()
    const reg = useRegistry()
    return progress.tryOnProduct && reg.products.includes(progress.tryOnProduct) ? progress.tryOnProduct : null
}

function hiddenProps(props: any) {
    return { ...props, style: { ...props.style, display: "none" }, "aria-hidden": true }
}

// ---------- Hotspot behaviour ----------

interface HotspotConfig {
    /** Matched against the Tutorial Steps "Target object" text. */
    object?: string
    /** Hotspot has no link: activating it pins its tooltip (explanation / requirement). */
    blocked?: boolean
    locked?: boolean
    /** Entrance: visible only in this lock state (read from the CMS Unlock requirement). */
    roomState?: "locked" | "unlocked"
    /** Makeup Station: visible only when a valid try-on product is / isn't selected. */
    productState?: "ready" | "missing"
    onActivate?: () => void
}

function hotspot(name: string, config: HotspotConfig) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function Hotspot(props, forwardedRef) {
            const localRef = useRef<HTMLElement | null>(null)
            const setRefs = useCallback(
                (node: HTMLElement | null) => {
                    localRef.current = node
                    assignRef(forwardedRef, node)
                },
                [forwardedRef]
            )
            const [focused, setFocused] = useState(false)
            const [pinned, setPinned] = useState(false)
            const [requirement, setRequirement] = useState<string | null>(null)
            const progress = useProgress()
            const step = useCurrentStep()
            const validProduct = useValidTryOnProduct()

            useIsomorphicLayoutEffect(() => {
                if (config.object) registerObject(config.object)
                if (config.roomState) {
                    const entrance = localRef.current?.closest('[data-framer-name="Room Entrance"]')
                    setRequirement(readLayer(entrance, "Room Requirement"))
                }
            }, [])

            let visible = true
            if (config.roomState) {
                const unlocked = requirement !== null && isRoomUnlocked(progress, requirement)
                visible = config.roomState === "unlocked" ? unlocked : !unlocked
            }
            if (config.productState) visible = config.productState === "ready" ? Boolean(validProduct) : !validProduct

            const guided = Boolean(config.object && step && step.object === config.object)
            const active = focused || pinned
            const variant = config.locked ? (active ? "Locked Active" : "Locked") : guided ? "Guided" : active ? "Active" : "Idle"

            const { onFocus, onBlur, onClickCapture, onClick, onKeyDown, style, ...rest } = props
            if (!visible) return <Component {...hiddenProps(props)} ref={setRefs} />

            const activate = () => {
                if (step && config.object && step.object === config.object) completeTutorialStep(step.id)
                config.onActivate?.()
            }
            return (
                <Component
                    {...rest}
                    ref={setRefs}
                    variant={variant}
                    style={{ ...style, cursor: config.blocked ? "help" : "pointer" }}
                    {...(config.blocked ? { role: "button", tabIndex: 0, "aria-expanded": pinned } : {})}
                    onFocus={(event: any) => {
                        onFocus?.(event)
                        setFocused(true)
                    }}
                    onBlur={(event: any) => {
                        onBlur?.(event)
                        setFocused(false)
                        setPinned(false)
                    }}
                    onClickCapture={(event: MouseEvent) => {
                        onClickCapture?.(event)
                        if (!config.blocked) activate()
                    }}
                    onClick={(event: MouseEvent) => {
                        onClick?.(event)
                        if (config.blocked) setPinned((value) => !value)
                    }}
                    onKeyDown={(event: KeyboardEvent) => {
                        onKeyDown?.(event)
                        if (event.key === "Escape") setPinned(false)
                        if (config.blocked && (event.key === "Enter" || event.key === " ")) {
                            event.preventDefault()
                            setPinned((value) => !value)
                        }
                    }}
                />
            )
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withServiceBell(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("ServiceBell", { object: "service bell" })(Component)
}

export function withProductShelf(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("ProductShelf", { object: "product shelf" })(Component)
}

export function withStoreLedger(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("StoreLedger", { object: "store ledger" })(Component)
}

/** Makeup Station with a selected product: hands the product to /makeup-try-on. */
export function withMakeupStationReady(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("MakeupStationReady", {
        object: "makeup station",
        productState: "ready",
        onActivate: () => {
            const slug = getProgress().tryOnProduct
            if (slug && normalizeSlug(slug)) stashTryOnProduct(slug)
        },
    })(Component)
}

/** Makeup Station without a product: explains instead of navigating. */
export function withMakeupStationNeedsProduct(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("MakeupStationNeedsProduct", { object: "makeup station", productState: "missing", blocked: true })(Component)
}

export function withRoomEntranceLocked(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("RoomEntranceLocked", { roomState: "locked", blocked: true, locked: true })(Component)
}

export function withRoomEntranceUnlocked(Component: ComponentType<any>): ComponentType<any> {
    return hotspot("RoomEntranceUnlocked", { roomState: "unlocked" })(Component)
}

// ---------- CMS data readers ----------

/** Repeated Tutorial Steps item: registers the step; shows only the current step. */
export function withTutorialStep(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function TutorialStep(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const idRef = useRef<string | null>(null)
        const step = useCurrentStep()
        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const id = normalizeSlug(readLayer(root, "Step Identifier"))
            const number = Number(readLayer(root, "Step Number"))
            idRef.current = id
            if (!id || !Number.isFinite(number)) return
            setRegistry({ steps: { ...registry.steps, [id]: { id, number, target: readLayer(root, "Target Object") } } })
        }, [])
        const visible = Boolean(step && idRef.current && step.id === idRef.current)
        useEffect(() => {
            if (visible && idRef.current) noteCurrentTutorialStep(idRef.current)
        }, [visible])
        return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
    })
}

/** Hidden Products item: lets the Makeup Station confirm the remembered product still exists. */
export function withStoreProductData(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function StoreProductData(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)
        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )
        useIsomorphicLayoutEffect(() => {
            const slug = normalizeSlug(readLayer(localRef.current, "Product Slug"))
            if (slug && !registry.products.includes(slug)) setRegistry({ products: [...registry.products, slug] })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

/** "Skip tutorial" Button instance (no link). */
export function withSkipTutorial(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SkipTutorial(props, ref) {
        const { onClick, onKeyDown } = props
        return (
            <Component
                {...props}
                ref={ref}
                role="button"
                tabIndex={0}
                onClick={(event: MouseEvent) => {
                    onClick?.(event)
                    skipTutorial()
                }}
                onKeyDown={(event: KeyboardEvent) => {
                    onKeyDown?.(event)
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        skipTutorial()
                    }
                }}
            />
        )
    })
}
