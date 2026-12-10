import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type Ref } from "react"
import { isRoomUnlocked, useProgress } from "../Game/StoreProgress.tsx"
import { parseReward, registerLedgerProduct, registerLedgerScenario, tutorialStatus, type TutorialStatus } from "../Game/StoreLedger.tsx"

/**
 * /store-ledger wiring. Hidden layers bound to the Customer Scenarios and
 * Products CMS register names and rewards; badges read the tab-local progress.
 * Read-only: nothing on this page changes progress or credits coins.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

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

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    if (value.length === 0 || value.length > 120) return null
    return SLUG_PATTERN.test(value) ? value : null
}

// ---------- CMS data readers ----------

/** Hidden Customer Scenarios item: identifier, name, customer and Reward. */
export function withLedgerScenario(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function LedgerScenario(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = normalizeSlug(readLayer(root, "Scenario Slug"))
            if (!slug) return
            registerLedgerScenario({
                slug,
                name: readLayer(root, "Scenario Name"),
                customerName: readLayer(root, "Customer Name"),
                reward: parseReward(readLayer(root, "Scenario Reward")),
            })
        }, [])
        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

/** Inventory item (Products CMS): registers the product's identifier and name for the history. */
export function withLedgerProduct(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function LedgerProduct(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = normalizeSlug(readLayer(root, "Product Slug"))
            if (slug) registerLedgerProduct({ slug, name: readLayer(root, "Product Name") })
        }, [])
        return <Component {...props} ref={setRefs} />
    })
}

// ---------- Rooms ----------

/** Lock state of the enclosing "Ledger Room" item, from its CMS Unlock requirement and this tab's progress. */
function roomBadge(name: string, showWhenUnlocked: boolean) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function RoomBadge(props, forwardedRef) {
            const [localRef, setRefs] = useLocalRef(forwardedRef)
            const [requirement, setRequirement] = useState<string | null>(null)
            const progress = useProgress()
            useIsomorphicLayoutEffect(() => {
                const room = localRef.current?.closest('[data-framer-name="Ledger Room"]')
                setRequirement(readLayer(room, "Room Requirement"))
            }, [])
            const visible = requirement !== null && isRoomUnlocked(progress, requirement) === showWhenUnlocked
            return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withRoomUnlocked(Component: ComponentType<any>): ComponentType<any> {
    return roomBadge("RoomUnlocked", true)(Component)
}

/** Also used on the requirement text, which only matters while locked. */
export function withRoomLocked(Component: ComponentType<any>): ComponentType<any> {
    return roomBadge("RoomLocked", false)(Component)
}

// ---------- Tutorial ----------

function tutorialState(name: string, status: TutorialStatus) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function TutorialState(props, ref) {
            const visible = tutorialStatus(useProgress()) === status
            return <Component {...(visible ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withTutorialComplete(Component: ComponentType<any>): ComponentType<any> {
    return tutorialState("TutorialComplete", "complete")(Component)
}

export function withTutorialInProgress(Component: ComponentType<any>): ComponentType<any> {
    return tutorialState("TutorialInProgress", "in-progress")(Component)
}

export function withTutorialSkipped(Component: ComponentType<any>): ComponentType<any> {
    return tutorialState("TutorialSkipped", "skipped")(Component)
}

export function withTutorialNotStarted(Component: ComponentType<any>): ComponentType<any> {
    return tutorialState("TutorialNotStarted", "not-started")(Component)
}
