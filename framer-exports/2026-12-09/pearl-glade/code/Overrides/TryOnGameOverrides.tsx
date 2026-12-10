import {
    forwardRef,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    type ComponentType,
    type KeyboardEvent,
    type MouseEvent,
    type Ref,
} from "react"
import {
    applyMakeup,
    canApply,
    canFinish,
    canReset,
    canUndo,
    finish,
    normalizeSlug,
    readRequestedSlug,
    registerInitialIntensity,
    reset,
    selectProduct,
    setIntensity,
    undo,
    useGame,
    type GameState,
} from "../Game/TryOnGameStore.tsx"
import { buildSession, clearSession, saveSession } from "../Game/CustomerOutcome.tsx"

/**
 * Makeup Try-On mini-game wiring. URL-based product selection stays in
 * Overrides/TryOnOverrides.tsx; these overrides only read from it.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
    if (typeof ref === "function") ref(value)
    else if (ref && typeof ref === "object") (ref as { current: T }).current = value
}

function readLayer(root: HTMLElement | null, name: string): string {
    return root?.querySelector(`[data-framer-name="${name}"]`)?.textContent?.trim() ?? ""
}

/**
 * Hidden "Game Data" frame inside each Try-On product card. Its text layers are
 * bound to the Products CMS; the card matching ?product= hands its data to the game.
 */
export function withGameProduct(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function GameProduct(props, forwardedRef) {
        const localRef = useRef<HTMLElement | null>(null)

        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = normalizeSlug(readLayer(root, "Game Slug"))
            if (!slug || slug !== readRequestedSlug()) return
            selectProduct({
                slug,
                name: readLayer(root, "Game Name"),
                category: readLayer(root, "Game Category"),
                shade: readLayer(root, "Game Shade"),
                finish: readLayer(root, "Game Finish"),
                tags: readLayer(root, "Game Tags"),
            })
        }, [])

        const setRefs = useCallback(
            (node: HTMLElement | null) => {
                localRef.current = node
                assignRef(forwardedRef, node)
            },
            [forwardedRef]
        )

        return <Component {...props} ref={setRefs} aria-hidden />
    })
}

/** Intensity Slider instance: drives the shared intensity (Reset returns it to its Start value). */
export function withIntensityControl(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function IntensityControl(props, ref) {
        const game = useGame()
        const start = typeof props.defaultValue === "number" ? props.defaultValue : 50

        useEffect(() => {
            registerInitialIntensity(start)
        }, [start])

        return <Component {...props} ref={ref} value={game.intensity} onValueChange={setIntensity} />
    })
}

/** Shared behaviour for the Button instances: live variant, disabled state, click + keyboard. */
function gameButton(
    name: string,
    isEnabled: (game: GameState) => boolean,
    action: () => void,
    enabledVariant: "Primary" | "Secondary",
    isHidden: (game: GameState) => boolean = () => false
) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function GameButton(props, ref) {
            const game = useGame()
            const enabled = isEnabled(game)
            const { onClick, onKeyDown, style, ...rest } = props
            const run = () => {
                if (enabled) action()
            }
            if (isHidden(game)) return <Component {...rest} ref={ref} style={{ ...style, display: "none" }} aria-hidden />
            return (
                <Component
                    {...rest}
                    ref={ref}
                    variant={enabled ? enabledVariant : "Disabled"}
                    role="button"
                    tabIndex={enabled ? 0 : -1}
                    aria-disabled={!enabled}
                    style={{ ...style, cursor: enabled ? "pointer" : "not-allowed" }}
                    onClick={(event: MouseEvent) => {
                        onClick?.(event)
                        run()
                    }}
                    onKeyDown={(event: KeyboardEvent) => {
                        onKeyDown?.(event)
                        if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault()
                            run()
                        }
                    }}
                />
            )
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

/** Apply Makeup: adds a layer for the selected product at the current intensity. */
export function withApplyMakeup(Component: ComponentType<any>): ComponentType<any> {
    return gameButton("ApplyMakeup", canApply, applyMakeup, "Primary")(Component)
}

/** Undo: removes the most recent layer. The selected product is unchanged. */
export function withUndo(Component: ComponentType<any>): ComponentType<any> {
    return gameButton("Undo", canUndo, undo, "Secondary")(Component)
}

/** Reset: removes all layers and returns the slider to its Start value. */
export function withReset(Component: ComponentType<any>): ComponentType<any> {
    return gameButton("Reset", canReset, reset, "Secondary")(Component)
}

/** Finish Application: enabled once makeup is applied; shows the review state (Submit takes its place). */
export function withFinishApplication(Component: ComponentType<any>): ComponentType<any> {
    return gameButton("FinishApplication", canFinish, finish, "Primary", (game) => game.finished)(Component)
}

/**
 * Submit Look to Customer: appears in the review state. The Button keeps its
 * native link to /customer-outcome; just before Framer navigates, the finished
 * look (product identifier + applied layers/intensity) and the scenario shown
 * on this page are handed off for evaluation.
 */
export function withSubmitLook(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SubmitLook(props, ref) {
        const game = useGame()
        const { onClickCapture, style } = props
        if (!game.finished || game.layers.length === 0) {
            return <Component {...props} ref={ref} style={{ ...style, display: "none" }} aria-hidden />
        }
        return (
            <Component
                {...props}
                ref={ref}
                onClickCapture={(event: MouseEvent) => {
                    onClickCapture?.(event)
                    const scenarioSlug = normalizeSlug(
                        document.querySelector('[data-framer-name="Scenario Slug"]')?.textContent
                    )
                    const session = buildSession(scenarioSlug, game.product, game.layers)
                    if (session) saveSession(session)
                    else clearSession() // the outcome page then explains that no valid look was received
                }}
            />
        )
    })
}
