import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, type ComponentType, type MouseEvent, type Ref } from "react"
import {
    beginOutcomeVisit,
    clearSession,
    currentEvaluation,
    getOutcomeState,
    outcomeStatus,
    parseMaxIntensity,
    registerProduct,
    registerScenario,
    resolveOutcomeVisit,
    splitList,
    useOutcome,
    type OutcomeState,
} from "../Game/CustomerOutcome.tsx"
import { normalizeSlug, requestFreshAttempt, restoreLook } from "../Game/TryOnGameStore.tsx"
import { stashTryOnProduct } from "./TryOnRoute.tsx"
import { forgetTryOnProduct, recordRecommendation, recordScenarioSuccess } from "../Game/StoreProgress.tsx"
import { attemptKeyOf, submitRecommendationToConvex, useRewardSync, type RewardSyncState } from "../Game/RewardSync.tsx"

/**
 * /customer-outcome wiring. CMS data reaches the code through hidden text
 * layers bound to the Customer Scenarios and Products collections; the
 * evaluation itself lives in Game/CustomerOutcome.tsx.
 */

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect
const RESOLVE_AFTER_MS = 400

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
    if (typeof ref === "function") ref(value)
    else if (ref && typeof ref === "object") (ref as { current: T }).current = value
}

function readLayer(root: Element | null, name: string): string {
    return root?.querySelector('[data-framer-name="' + name + '"]')?.textContent?.trim() ?? ""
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

function hiddenProps(props: any) {
    return { ...props, style: { ...props.style, display: "none" }, "aria-hidden": true }
}

/** Show/hide wrapper driven by the outcome state. */
function showWhen(name: string, test: (s: OutcomeState) => boolean) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function ShowWhen(props, ref) {
            const outcome = useOutcome()
            return <Component {...(test(outcome) ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

/** Page content root: re-reads the hand-off on every visit and restores the look on the portrait. */
export function withOutcomeGate(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function OutcomeGate(props, ref) {
        const outcome = useOutcome()
        const status = outcomeStatus(outcome)

        useIsomorphicLayoutEffect(() => {
            beginOutcomeVisit()
            const timer = window.setTimeout(resolveOutcomeVisit, RESOLVE_AFTER_MS)
            return () => window.clearTimeout(timer)
        }, [])

        useEffect(() => {
            if (status !== "ready" || !outcome.session) return
            restoreLook(outcome.products[outcome.session.productSlug], outcome.session.layers)
        }, [status, outcome.session, outcome.products])

        // Store Ledger (this tab only): log the evaluated look once. The id comes from the
        // submission, so refreshing or revisiting this page never adds it (or its reward) twice.
        useEffect(() => {
            if (status !== "ready" || !outcome.session) return
            const evaluation = currentEvaluation(outcome)
            if (!evaluation) return
            recordRecommendation({
                scenario: outcome.session.scenarioSlug,
                product: outcome.session.productSlug,
                result: evaluation.result,
                peakIntensity: evaluation.peakIntensity,
                submittedAt: outcome.session.submittedAt,
            })
            const scenario = outcome.scenarios[outcome.session.scenarioSlug]
            if (evaluation.result === "success" && scenario) recordScenarioSuccess(scenario.name)
            // Phase 3: also save it to Convex. Only the submission is sent; the server
            // re-checks it against its own catalog and decides any reward (once per request).
            submitRecommendationToConvex({
                scenario: outcome.session.scenarioSlug,
                product: outcome.session.productSlug,
                intensities: outcome.session.layers.map((layer) => layer.intensity),
                submittedAt: outcome.session.submittedAt,
            })
        }, [status, outcome])

        return <Component {...props} ref={ref} />
    })
}

/** Outcome content: only once the session, product and scenario are all confirmed. */
export function withOutcomeReady(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("OutcomeReady", (s) => outcomeStatus(s) === "ready")(Component)
}

/** Empty state: checking, no session, a corrupt session, or a product/scenario missing from the CMS. */
export function withOutcomeEmptyState(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("OutcomeEmptyState", (s) => outcomeStatus(s) !== "ready")(Component)
}

export function withShowOnSuccess(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("ShowOnSuccess", (s) => currentEvaluation(s)?.result === "success")(Component)
}

export function withShowOnFailure(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("ShowOnFailure", (s) => currentEvaluation(s)?.result === "failure")(Component)
}

/**
 * Repeated Customer Scenarios item. Hands its CMS rules to the evaluation and
 * shows itself only for the scenario the look was submitted to.
 */
export function withOutcomeScenario(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function OutcomeScenario(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const slugRef = useRef<string | null>(null)
        const outcome = useOutcome()

        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = normalizeSlug(readLayer(root, "Scenario Slug"))
            slugRef.current = slug
            if (!slug || !root) return
            const matchSlugs = Array.from(root.querySelectorAll('[data-framer-name="Match Slug"]'))
                .map((node) => normalizeSlug(node.textContent))
                .filter((value): value is string => Boolean(value))
            const max = parseMaxIntensity(readLayer(root, "Scenario Max Intensity"))
            registerScenario({
                slug,
                name: readLayer(root, "Scenario Name"),
                matchSlugs: Array.from(new Set(matchSlugs)),
                keywords: splitList(readLayer(root, "Scenario Keywords")),
                desiredFinish: splitList(readLayer(root, "Scenario Finish")),
                maxIntensity: max.value,
                maxIntensityIssue: max.issue,
            })
        }, [])

        const visible = outcomeStatus(outcome) === "ready" && outcome.session?.scenarioSlug === slugRef.current
        return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
    })
}

/** Repeated Products item in "Recommended product": registers CMS data, shows the submitted product. */
export function withOutcomeProduct(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function OutcomeProduct(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const slugRef = useRef<string | null>(null)
        const outcome = useOutcome()

        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const slug = normalizeSlug(readLayer(root, "Game Slug"))
            slugRef.current = slug
            if (!slug) return
            registerProduct({
                slug,
                name: readLayer(root, "Game Name"),
                category: readLayer(root, "Game Category"),
                shade: readLayer(root, "Game Shade"),
                finish: readLayer(root, "Game Finish"),
                tags: readLayer(root, "Game Tags"),
            })
        }, [])

        const visible = Boolean(slugRef.current) && outcome.session?.productSlug === slugRef.current
        return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
    })
}

/** Navigation buttons: native Framer links; these only tidy up local state just before navigating. */
function beforeNavigate(name: string, action: () => void) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function BeforeNavigate(props, ref) {
            const { onClickCapture } = props
            return (
                <Component
                    {...props}
                    ref={ref}
                    onClickCapture={(event: MouseEvent) => {
                        onClickCapture?.(event)
                        action()
                    }}
                />
            )
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

function submittedProductSlug(): string | null {
    return getOutcomeState().session?.productSlug ?? null
}

/** Back to Try-On: returns to the same finished look (nothing is cleared). */
export function withBackToTryOn(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("BackToTryOn", () => {
        const slug = submittedProductSlug()
        if (slug) stashTryOnProduct(slug)
    })(Component)
}

/** Retry: same product, clean face, no penalty. */
export function withRetryLook(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("RetryLook", () => {
        const slug = submittedProductSlug()
        if (slug) stashTryOnProduct(slug)
        requestFreshAttempt()
        clearSession()
    })(Component)
}

/** Choose Another Product: back to /products, no penalty. */
export function withChooseAnotherProduct(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("ChooseAnotherProduct", () => {
        requestFreshAttempt()
        forgetTryOnProduct()
        clearSession()
    })(Component)
}

/** Continue to Flagship Store. Room unlocks stay a preview for this tab (the reward itself is saved by Convex). */
export function withContinueToFlagship(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("ContinueToFlagship", () => {
        // Preview-only progress for the Flagship Store's locked rooms (this tab only, not saved to an account)
        const outcome = getOutcomeState()
        const scenario = outcome.session ? outcome.scenarios[outcome.session.scenarioSlug] : null
        if (scenario && currentEvaluation(outcome)?.result === "success") recordScenarioSuccess(scenario.name)
        requestFreshAttempt()
        forgetTryOnProduct()
        clearSession()
    })(Component)
}

// ---------- Saved reward (Convex) ----------

/** What Convex recorded for this look, for the "Saved to your account" line. Null keeps the layer's own text. */
export function savedRewardText(sync: RewardSyncState, key: string | null): string | null {
    if (sync.phase === "off" || !key) return null
    const saved = sync.results[key]
    if (saved) {
        if (saved.rewardStatus === "rewarded") return "+" + saved.rewardAmount + " coins saved"
        if (saved.rewardStatus === "already-rewarded") return "0 coins · this request was already rewarded"
        if (saved.rewardStatus === "not-accepted") return "0 coins · not your accepted request"
        return "0 coins · the server didn’t accept this look"
    }
    if (sync.phase === "local-only") return "0 coins · this tab isn’t linked to your saved game"
    if (sync.phase === "error") return "Not saved · " + (sync.message ?? "error")
    if (sync.pendingKeys.includes(key) && sync.phase === "offline") return "Not saved yet · offline, will retry"
    return "Saving…"
}

/** "Saved to your account" value on the reward card: the server's decision for this look. */
export function withSavedRewardStatus(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function SavedRewardStatus(props, ref) {
        const outcome = useOutcome()
        const sync = useRewardSync()
        const s = outcome.session
        const key = s ? attemptKeyOf({ submittedAt: s.submittedAt, scenario: s.scenarioSlug, product: s.productSlug }) : null
        const text = savedRewardText(sync, key)
        return <Component {...props} ref={ref} {...(text === null ? {} : { text })} />
    })
}
