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
} from "react"
import {
    acceptRequest,
    continueDialogue,
    normalizeSlug,
    noteBrowseProducts,
    readScenario,
    registerRequestScenario,
    registerRequestStep,
    replayDialogue,
    useRequestView,
    type RequestView,
} from "../Game/CustomerRequest.tsx"
import { isRequestAccepted, noteCurrentTutorialStep, useProgress } from "../Game/StoreProgress.tsx"

/**
 * /customer-request wiring. All copy comes from the bound CMS layers; these
 * overrides only show the current part of the conversation, run Continue /
 * Accept, and read identifiers from hidden bound layers. Links (Browse Products,
 * Back to Flagship Store) stay native Framer links.
 * Also: the Try-On reminder shown when the request hasn't been accepted.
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

/** Shows the layer only while the test holds for the current view. */
function showWhen(name: string, test: (view: RequestView) => boolean) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function ShowWhen(props, ref) {
            const view = useRequestView()
            return <Component {...(test(view) ? props : hiddenProps(props))} ref={ref} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

/** Button instance without a link: click, Enter and Space run the action. */
function actionButton(name: string, isShown: (view: RequestView) => boolean, isEnabled: (view: RequestView) => boolean, action: () => void) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function ActionButton(props, ref) {
            const view = useRequestView()
            if (!isShown(view)) return <Component {...hiddenProps(props)} ref={ref} />
            const enabled = isEnabled(view)
            const { onClick, onKeyDown, style, ...rest } = props
            const run = () => {
                if (enabled) action()
            }
            return (
                <Component
                    {...rest}
                    ref={ref}
                    {...(enabled ? {} : { variant: "Disabled" })}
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

const inDialogue = (v: RequestView) => v.ready && (v.stage === "intro" || v.stage === "request")
const inReview = (v: RequestView) => v.ready && v.stage === "review"

// ---------- CMS data readers ----------

/** Repeated Customer Scenarios item: reads identifiers and which dialogue lines have text. */
export function withRequestScenario(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function RequestScenario(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            registerRequestScenario(
                readScenario({
                    slug: readLayer(root, "Scenario Slug"),
                    name: readLayer(root, "Scenario Name"),
                    customerSlug: readLayer(root, "Customer Slug"),
                    customerName: readLayer(root, "Customer Name"),
                    intro: readLayer(root, "Intro Line"),
                    request: readLayer(root, "Request Line"),
                })
            )
        }, [])
        return <Component {...props} ref={setRefs} />
    })
}

/** Repeated Tutorial Steps item: registers the step; shows only the step that belongs to this moment. */
export function withRequestTutorialStep(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function RequestTutorialStep(props, forwardedRef) {
        const [localRef, setRefs] = useLocalRef(forwardedRef)
        const [id, setId] = useState<string | null>(null)
        const view = useRequestView()
        useIsomorphicLayoutEffect(() => {
            const root = localRef.current
            const stepId = normalizeSlug(readLayer(root, "Step Identifier"))
            const number = Number(readLayer(root, "Step Number"))
            if (!stepId || !Number.isFinite(number)) return
            setId(stepId)
            registerRequestStep({ id: stepId, number, target: readLayer(root, "Target Object") })
        }, [])
        const visible = view.ready && id !== null && view.tutorialStepId === id
        useEffect(() => {
            if (visible && id) noteCurrentTutorialStep(id)
        }, [visible, id])
        return <Component {...(visible ? props : hiddenProps(props))} ref={setRefs} />
    })
}

// ---------- Dialogue ----------

/** Customers "Dialogue" line: the customer's introduction. */
export function withIntroLine(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("IntroLine", (v) => v.ready && v.stage === "intro")(Component)
}

/** Customer Scenarios "Customer Request" line: shown from the second step on. */
export function withRequestLine(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("RequestLine", (v) => v.ready && v.stage !== "intro")(Component)
}

/** Dialogue text box: click / Enter / Space also continues while the customer is talking. */
export function withDialogueBox(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function DialogueBox(props, ref) {
        const view = useRequestView()
        if (!inDialogue(view)) return <Component {...props} ref={ref} />
        const { onClick, onKeyDown, style } = props
        return (
            <Component
                {...props}
                ref={ref}
                role="button"
                tabIndex={0}
                aria-label="Continue the conversation"
                style={{ ...style, cursor: "pointer" }}
                onClick={(event: MouseEvent) => {
                    onClick?.(event)
                    continueDialogue()
                }}
                onKeyDown={(event: KeyboardEvent) => {
                    onKeyDown?.(event)
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        continueDialogue()
                    }
                }}
            />
        )
    })
}

function dot(name: string, isCurrent: (v: RequestView) => boolean) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function Dot(props, ref) {
            const view = useRequestView()
            const current = view.ready && isCurrent(view)
            return <Component {...props} ref={ref} style={{ ...props.style, opacity: current ? 1 : 0.3, transition: "opacity 0.2s" }} />
        })
        Wrapped.displayName = name
        return Wrapped
    }
}

/** Step indicator: first dot = the customer's introduction. */
export function withDialogueDot1(Component: ComponentType<any>): ComponentType<any> {
    return dot("DialogueDot1", (v) => v.stage === "intro")(Component)
}

/** Step indicator: second dot = the request. */
export function withDialogueDot2(Component: ComponentType<any>): ComponentType<any> {
    return dot("DialogueDot2", (v) => v.stage !== "intro")(Component)
}

/** Footer shown while the customer is talking (Continue + hint). */
export function withDialogueActions(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("DialogueActions", inDialogue)(Component)
}

/** Footer shown on the review step (Replay + Accept / Browse Products). */
export function withReviewActions(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("ReviewActions", inReview)(Component)
}

export function withContinueDialogue(Component: ComponentType<any>): ComponentType<any> {
    return actionButton("ContinueDialogue", inDialogue, () => true, continueDialogue)(Component)
}

export function withReplayDialogue(Component: ComponentType<any>): ComponentType<any> {
    return actionButton("ReplayDialogue", inReview, () => true, replayDialogue)(Component)
}

// ---------- Request ----------

/** Request details card (Desired finish, Matching keywords, Hint): the review step. */
export function withRequestDetails(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("RequestDetails", inReview)(Component)
}

/** Accept Request: disabled when the CMS data is incomplete; hidden once accepted. */
export function withAcceptRequest(Component: ComponentType<any>): ComponentType<any> {
    return actionButton(
        "AcceptRequest",
        (v) => inReview(v) && !v.accepted,
        (v) => v.valid,
        () => {
            acceptRequest()
        }
    )(Component)
}

/** Browse Products (native link to /products), shown after accepting. */
export function withBrowseProducts(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function BrowseProducts(props, ref) {
        const view = useRequestView()
        if (!(inReview(view) && view.accepted)) return <Component {...hiddenProps(props)} ref={ref} />
        const { onClickCapture } = props
        return (
            <Component
                {...props}
                ref={ref}
                onClickCapture={(event: MouseEvent) => {
                    onClickCapture?.(event)
                    noteBrowseProducts()
                }}
            />
        )
    })
}

/** "Request accepted" banner. */
export function withRequestAccepted(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("RequestAccepted", (v) => inReview(v) && v.accepted)(Component)
}

/** Shown when the scenario's CMS data can't support the request (no customer, no request text, bad identifier). */
export function withRequestDataIssue(Component: ComponentType<any>): ComponentType<any> {
    return showWhen("RequestDataIssue", (v) => v.ready && !v.valid)(Component)
}

/** Shown when the Customer Scenarios list rendered no "Request Scene" item (scenario missing or a draft). */
export function withRequestEmptyState(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function RequestEmptyState(props, ref) {
        const [found, setFound] = useState<boolean | null>(null)
        useEffect(() => {
            setFound(document.querySelector('[data-framer-name="Request Scene"]') !== null)
        }, [])
        return <Component {...(found === false ? props : hiddenProps(props))} ref={ref} />
    })
}

// ---------- Makeup Try-On reminder ----------

/** Reads the scenario shown on the Try-On page (its hidden "Scenario Slug" layer). */
function useTryOnScenarioAccepted(): boolean | null {
    const progress = useProgress()
    const [slug, setSlug] = useState<string | null | undefined>(undefined)
    useIsomorphicLayoutEffect(() => {
        setSlug(normalizeSlug(document.querySelector('[data-framer-name="Scenario Slug"]')?.textContent))
    }, [])
    if (slug === undefined) return null
    return isRequestAccepted(progress, slug)
}

/** Try-On: explains the prerequisite. Submitting still works so standalone testing isn't blocked. */
export function withRequestNotAccepted(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function RequestNotAccepted(props, ref) {
        const accepted = useTryOnScenarioAccepted()
        return <Component {...(accepted === false ? props : hiddenProps(props))} ref={ref} />
    })
}

/** Try-On: confirms the customer task in progress. */
export function withRequestAcceptedNote(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function RequestAcceptedNote(props, ref) {
        const accepted = useTryOnScenarioAccepted()
        return <Component {...(accepted === true ? props : hiddenProps(props))} ref={ref} />
    })
}
