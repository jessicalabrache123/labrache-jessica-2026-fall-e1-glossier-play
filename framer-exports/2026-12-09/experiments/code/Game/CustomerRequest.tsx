import { useSyncExternalStore } from "react"
import {
    acceptCustomerRequest,
    completeTutorialStep,
    currentTutorialStep,
    getProgress,
    isRequestAccepted,
    tutorialSequence,
    useProgress,
    type LocalProgress,
    type TutorialStepInfo,
} from "./StoreProgress.tsx"

/**
 * /customer-request: dialogue progression and request acceptance (temporary, tab-local).
 * Customer and scenario content stays in the Customers / Customer Scenarios CMS
 * (read from bound layers); this module only tracks where the player is in the
 * conversation. Acceptance is stored in the tab-local progress (StoreProgress).
 */

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Same rule as Overrides/TryOnRoute.tsx normalizeSlug: a clean identifier or null. */
export function normalizeSlug(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null
    const value = raw.trim().toLowerCase()
    if (value.length === 0 || value.length > 120) return null
    return SLUG_PATTERN.test(value) ? value : null
}

export type DialogueStage = "intro" | "request" | "review"
export type RequestIssue = "missing-scenario-identifier" | "missing-customer" | "missing-request-text"

export interface RequestScenario {
    slug: string | null
    name: string
    customerSlug: string | null
    customerName: string
    /** Customers "Dialogue" has text. */
    hasIntro: boolean
    /** Customer Scenarios "Customer Request" has text. */
    hasRequest: boolean
}

/** Tutorial Steps whose "Target object" mentions these are handled on this page. */
export const REQUEST_OBJECTS = { dialogue: "customer dialogue", accept: "accept request", products: "products page" } as const
const PAGE_OBJECTS = [REQUEST_OBJECTS.dialogue, REQUEST_OBJECTS.accept]

export function readScenario(raw: { slug: string; name: string; customerSlug: string; customerName: string; intro: string; request: string }): RequestScenario {
    return {
        slug: normalizeSlug(raw.slug),
        name: raw.name.trim(),
        customerSlug: normalizeSlug(raw.customerSlug),
        customerName: raw.customerName.trim(),
        hasIntro: raw.intro.trim().length > 0,
        hasRequest: raw.request.trim().length > 0,
    }
}

export function scenarioIssues(s: RequestScenario): RequestIssue[] {
    const issues: RequestIssue[] = []
    if (!s.slug) issues.push("missing-scenario-identifier")
    if (!s.customerSlug) issues.push("missing-customer")
    if (!s.hasRequest) issues.push("missing-request-text")
    return issues
}

interface PageState {
    scenario: RequestScenario | null
    stage: DialogueStage | null
    steps: Record<string, TutorialStepInfo>
}
let state: PageState = { scenario: null, stage: null, steps: {} }
const SERVER_STATE = state
const listeners = new Set<() => void>()

function set(patch: Partial<PageState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
}

function usePage(): PageState {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l)
            return () => {
                listeners.delete(l)
            }
        },
        () => state,
        () => SERVER_STATE
    )
}

/** Called by the scenario item on every visit; the conversation starts over unless the request was accepted. */
export function registerRequestScenario(scenario: RequestScenario) {
    set({ scenario, stage: null })
}

export function registerRequestStep(step: TutorialStepInfo) {
    set({ steps: { ...state.steps, [step.id]: step } })
}

export interface RequestView {
    ready: boolean
    scenario: RequestScenario | null
    issues: RequestIssue[]
    valid: boolean
    accepted: boolean
    stage: DialogueStage
    tutorialStepId: string | null
}

export function viewFor(page: PageState, progress: LocalProgress): RequestView {
    const s = page.scenario
    const issues = s ? scenarioIssues(s) : []
    const accepted = Boolean(s) && isRequestAccepted(progress, s!.slug)
    const stage: DialogueStage = page.stage ?? (accepted ? "review" : s && s.hasIntro ? "intro" : "request")
    const step = currentTutorialStep(progress, Object.values(page.steps), PAGE_OBJECTS)
    return { ready: Boolean(s), scenario: s, issues, valid: Boolean(s) && issues.length === 0, accepted, stage, tutorialStepId: step?.id ?? null }
}

export function useRequestView(): RequestView {
    return viewFor(usePage(), useProgress())
}

export function getRequestView(): RequestView {
    return viewFor(state, getProgress())
}

function completeObject(object: string) {
    const [step] = tutorialSequence(Object.values(state.steps), [object])
    if (step) completeTutorialStep(step.id)
}

/** Continue button / click on the dialogue: intro -> request -> review. */
export function continueDialogue() {
    const view = getRequestView()
    if (!view.ready) return
    if (view.stage === "intro") set({ stage: "request" })
    else if (view.stage === "request") {
        set({ stage: "review" })
        completeObject(REQUEST_OBJECTS.dialogue)
    }
}

export function replayDialogue() {
    const view = getRequestView()
    if (!view.ready) return
    set({ stage: view.scenario!.hasIntro ? "intro" : "request" })
}

/** Accept Request: only from the review step, with complete CMS data. */
export function acceptRequest(): boolean {
    const view = getRequestView()
    const s = view.scenario
    if (!s || !view.valid || view.accepted || view.stage !== "review") return false
    const ok = acceptCustomerRequest({ scenario: s.slug!, customer: s.customerSlug!, scenarioName: s.name })
    if (ok) {
        completeObject(REQUEST_OBJECTS.dialogue)
        completeObject(REQUEST_OBJECTS.accept)
    }
    return ok
}

/** Browse Products (native link): the tutorial's "open the Products page" step. */
export function noteBrowseProducts() {
    if (getRequestView().accepted) completeObject(REQUEST_OBJECTS.products)
}
