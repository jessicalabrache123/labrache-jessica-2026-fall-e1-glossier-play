import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type MouseEvent, type Ref } from "react"
import {
    beginOutcomeVisit,
    clearSession,
    currentEvaluation,
    getOutcomeState,
    outcomeStatus,
    parseMaxIntensity,
    parseMinIntensity,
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
import {
    attemptKeyOf,
    retryRecommendation,
    savedMode,
    submitRecommendationToConvex,
    useRewardSync,
    type RecommendationSubmission,
    type RejectionReason,
    type RewardSyncState,
    type SavedAttempt,
} from "../Game/RewardSync.tsx"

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

/**
 * Success / failure sections. In Preview they follow the SERVER's saved result (hidden while it
 * is saving or failed to save, when the Outcome Card explains why). On the canvas, and when Convex
 * is off, they follow the page's own evaluation as before.
 */
function showForResult(name: string, result: "success" | "failure") {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function ShowForResult(props, ref) {
            const outcome = useOutcome()
            const sync = useRewardSync()
            const shown = savedMode() ? savedAttemptFor(outcome, sync)?.result === result : currentEvaluation(outcome)?.result === result
            return <Component {...(shown ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

export function withShowOnSuccess(Component: ComponentType<any>): ComponentType<any> {
    return showForResult("ShowOnSuccess", "success")(Component)
}

export function withShowOnFailure(Component: ComponentType<any>): ComponentType<any> {
    return showForResult("ShowOnFailure", "failure")(Component)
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
                minIntensity: parseMinIntensity(readLayer(root, "Scenario Min Intensity")),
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
function prepareRetryLook() {
    const slug = submittedProductSlug()
    if (slug) stashTryOnProduct(slug)
    requestFreshAttempt()
    clearSession()
}

export function withRetryLook(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("RetryLook", prepareRetryLook)(Component)
}

/** Choose Another Product: back to /products, no penalty. */
function prepareChooseAnotherProduct() {
    requestFreshAttempt()
    forgetTryOnProduct()
    clearSession()
}

export function withChooseAnotherProduct(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("ChooseAnotherProduct", prepareChooseAnotherProduct)(Component)
}

/** Continue to Flagship Store. Room unlocks stay a preview for this tab (the reward itself is saved by Convex). */
function prepareLeaveOutcome() {
    // Preview-only progress for the Flagship Store's locked rooms (this tab only, not saved to an account)
    const outcome = getOutcomeState()
    const scenario = outcome.session ? outcome.scenarios[outcome.session.scenarioSlug] : null
    if (scenario && currentEvaluation(outcome)?.result === "success") recordScenarioSuccess(scenario.name)
    requestFreshAttempt()
    forgetTryOnProduct()
    clearSession()
}

export function withContinueToFlagship(Component: ComponentType<any>): ComponentType<any> {
    return beforeNavigate("ContinueToFlagship", prepareLeaveOutcome)(Component)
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

// ---------- Outcome Card (designed canvas component) ----------

/** What was submitted for this visit, in the exact shape sent to Convex (same attempt key). */
function submissionOf(outcome: OutcomeState): RecommendationSubmission | null {
    const s = outcome.session
    if (!s) return null
    return { scenario: s.scenarioSlug, product: s.productSlug, intensities: s.layers.map((layer) => layer.intensity), submittedAt: s.submittedAt }
}

/** The server's saved result for this visit's look, or null while it hasn't arrived. */
function savedAttemptFor(outcome: OutcomeState, sync: RewardSyncState): SavedAttempt | null {
    const submission = submissionOf(outcome)
    return submission ? sync.results[attemptKeyOf(submission)] ?? null : null
}

type CardVariant = "Accepted" | "Rejected" | "Saving" | "Failed"

interface CardState {
    variant: CardVariant
    reason: RejectionReason | null
    attempt: SavedAttempt | null
    /** Technical problem shown on the Failed variant. */
    problem: string | null
    /** False when the page couldn't send anything to retry (e.g. unlinked tab). */
    canRetry: boolean
}

/**
 * Picks the designed variant. Order matters:
 *  1. A saved server result always wins: Accepted, or Rejected with the server's reason.
 *  2. A technical problem (offline, refused, unlinked tab) is Failed, never Rejected.
 *  3. Anything else is still Saving.
 */
export function outcomeCardState(outcome: OutcomeState, sync: RewardSyncState): CardState {
    const attempt = savedAttemptFor(outcome, sync)
    if (attempt) return { variant: attempt.result === "success" ? "Accepted" : "Rejected", reason: attempt.reason, attempt, problem: null, canRetry: false }
    const submission = submissionOf(outcome)
    const key = submission ? attemptKeyOf(submission) : null
    const waiting = key !== null && sync.pendingKeys.includes(key)
    if (sync.phase === "local-only") return { variant: "Failed", reason: null, attempt: null, problem: sync.message ?? "This tab isn't linked to your saved game.", canRetry: false }
    if (waiting && sync.phase === "offline") return { variant: "Failed", reason: null, attempt: null, problem: sync.message ?? "You're offline.", canRetry: true }
    if (!waiting && sync.phase === "error") return { variant: "Failed", reason: null, attempt: null, problem: sync.message ?? "The recommendation couldn't be saved.", canRetry: true }
    return { variant: "Saving", reason: null, attempt: null, problem: null, canRetry: false }
}

/** Internal pages as Framer link targets (page ids on this project). */
const PAGE = {
    storeLedger: { webPageId: "ut87GCnFD" },
    flagshipStore: { webPageId: "OMDsXDAuC" },
    makeupTryOn: { webPageId: "fnN5sr5I5" },
    products: { webPageId: "xdFsVSNcy" },
}

interface CardProps {
    heading?: string
    customerDialogue?: string
    reasonLabel?: string
    rewardAmount?: number
    rewardStatus?: string
    statusMessage?: string
    primaryLabel?: string
    primaryLink?: { webPageId: string }
    onPrimary?: () => void
    secondaryLabel?: string
    secondaryLink?: { webPageId: string }
    onSecondary?: () => void
}

const REASON_LABEL: Record<RejectionReason, string> = { wrong_product: "Wrong product", too_intense: "Too intense", too_subtle: "Too subtle" }
/** Hidden layers (Scenario Data) bound to the Customer Scenarios message fields. */
const REASON_LAYER: Record<RejectionReason, string> = {
    wrong_product: "Scenario Wrong Product Message",
    too_intense: "Scenario Too Intense Message",
    too_subtle: "Scenario Too Subtle Message",
}

/** Client-side verdict, used only when Convex is off (e.g. a local test without the server). */
function localReason(outcome: OutcomeState): RejectionReason | null {
    const kind = currentEvaluation(outcome)?.reasons[0]?.kind
    if (kind === "product-mismatch" || kind === "missing-product-match") return "wrong_product"
    if (kind === "excessive-intensity") return "too_intense"
    if (kind === "too-subtle") return "too_subtle"
    return null
}

/**
 * Outcome Card instance (inside the Customer Scenarios item, so it can read that scenario's
 * dialogue). It only chooses the designed variant and fills in the card's properties and
 * click events; all layout and styling stay on the canvas component.
 */
export function withOutcomeCard(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function OutcomeCard(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const outcome = useOutcome()
        const sync = useRewardSync()
        const [dialogue, setDialogue] = useState<Record<string, string>>({})
        const lastAction = useRef(0)

        // Read this scenario's CMS text once, from the hidden layers of the enclosing item.
        useIsomorphicLayoutEffect(() => {
            const card = localRef.current
            const item = card?.closest('[data-framer-name="Outcome"]') ?? null
            // The page's own Customer Name (not the card's sample text inside it).
            const pageName = Array.from(item?.querySelectorAll('[data-framer-name="Customer Name"]') ?? []).find((node) => !card?.contains(node))
            setDialogue({
                customer: pageName?.textContent?.trim() ?? "",
                success: readLayer(item, "Scenario Success Message"),
                failure: readLayer(item, "Scenario Failure Message"),
                wrong_product: readLayer(item, REASON_LAYER.wrong_product),
                too_intense: readLayer(item, REASON_LAYER.too_intense),
                too_subtle: readLayer(item, REASON_LAYER.too_subtle),
            })
        }, [])

        // Canvas and thumbnails: keep the card exactly as designed.
        if (outcomeStatus(outcome) !== "ready" || !outcome.session) return <Component {...props} ref={setRefs} />

        let card: CardState
        if (savedMode()) card = outcomeCardState(outcome, sync)
        else {
            const local = currentEvaluation(outcome)
            card = { variant: local?.result === "success" ? "Accepted" : "Rejected", reason: localReason(outcome), attempt: null, problem: null, canRetry: false }
        }

        const name = dialogue.customer || "Your customer"
        const firstName = name.split(" ")[0]
        const reasonMessage = card.reason ? dialogue[card.reason] : ""
        const submission = submissionOf(outcome)
        const reward = card.attempt?.rewardAmount ?? 0
        const rewardStatus =
            card.attempt?.rewardStatus === "rewarded"
                ? "coins saved to your ledger"
                : card.attempt?.rewardStatus === "already-rewarded"
                  ? "coins · this request was already rewarded"
                  : card.attempt?.rewardStatus === "not-accepted"
                    ? "coins · not your accepted request"
                    : "coins"

        // Prop names are the card's own property names (Framer reads these before its internal ids).
        const byVariant: Record<CardVariant, CardProps> = {
            Accepted: {
                heading: firstName + " loves it!",
                customerDialogue: dialogue.success,
                rewardAmount: reward,
                rewardStatus,
                statusMessage: "Saved to your account.",
                primaryLabel: "View Store Ledger",
                primaryLink: PAGE.storeLedger,
                onPrimary: prepareLeaveOutcome,
                secondaryLabel: "Continue to Flagship Store",
                secondaryLink: PAGE.flagshipStore,
                onSecondary: prepareLeaveOutcome,
            },
            Rejected: {
                heading: firstName + " isn't convinced",
                customerDialogue: reasonMessage || dialogue.failure,
                reasonLabel: card.reason ? REASON_LABEL[card.reason] : "Not quite right",
                rewardAmount: 0,
                rewardStatus: "coins",
                statusMessage: "Saved. No coins this time; try again with no penalty.",
                primaryLabel: "Try Again",
                primaryLink: PAGE.makeupTryOn,
                onPrimary: prepareRetryLook,
                secondaryLabel: "Choose Another Product",
                secondaryLink: PAGE.products,
                onSecondary: prepareChooseAnotherProduct,
            },
            Saving: {
                heading: "Saving your recommendation…",
                statusMessage: "Checking with " + firstName + " and saving to your account.",
            },
            Failed: {
                heading: "Couldn't save yet",
                statusMessage: (card.problem ?? "Something went wrong.") + " Your look is kept in this tab.",
                primaryLabel: card.canRetry ? "Try Saving Again" : "Back to Try-On",
                primaryLink: card.canRetry ? undefined : PAGE.makeupTryOn,
                onPrimary: () => {
                    if (card.canRetry && submission) retryRecommendation(submission)
                    else prepareRetryLook()
                },
                secondaryLabel: "Choose Another Product",
                secondaryLink: PAGE.products,
                onSecondary: prepareChooseAnotherProduct,
            },
        }

        const { onPrimary, onSecondary, ...cardProps } = byVariant[card.variant]
        // One click runs its action once, whichever of the two routes below reaches it first.
        const once = (action?: () => void) => () => {
            const now = Date.now()
            if (!action || now - lastAction.current < 800) return
            lastAction.current = now
            action()
        }
        const primary = once(onPrimary)
        const secondary = once(onSecondary)
        return (
            <Component
                {...props}
                ref={setRefs}
                variant={card.variant}
                customerName={name}
                {...cardProps}
                // The card's "On Primary Click" / "On Secondary Click" events (readable name and variable id).
                onPrimaryClick={primary}
                gOQ2mawId={primary}
                onSecondaryClick={secondary}
                A6SZAPvGN={secondary}
                // Same actions from the card's two buttons, caught before their links navigate.
                onClickCapture={(event: MouseEvent) => {
                    props.onClickCapture?.(event)
                    const button = (event.target as Element | null)?.closest?.('[data-framer-name="Primary Action"], [data-framer-name="Secondary Action"]')
                    if (!button) return
                    if (button.getAttribute("data-framer-name") === "Primary Action") primary()
                    else secondary()
                }}
            />
        )
    })
}
