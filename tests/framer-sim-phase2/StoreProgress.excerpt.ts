// Verbatim excerpt of Framer Game/StoreProgress.tsx (tutorial + request parts only),
// with the other LocalProgress fields reduced to one opaque field and imports adapted for Node.
import { recordProgressEvent, startProgressSync, type TutorialSnapshot } from "./ProgressSync.tsx.ts"

const KEY = "glossier-play:local-progress"
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface AcceptedRequest {
    scenario: string
    customer: string
    scenarioName: string
}
interface LocalProgress {
    tutorialDone: string[]
    tutorialSkipped: boolean
    acceptedRequest: AcceptedRequest | null
    other?: string
}
const EMPTY: LocalProgress = { tutorialDone: [], tutorialSkipped: false, acceptedRequest: null }

function strings(value: unknown, max = 50): string[] {
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 200).slice(0, max) : []
}
function slug(value: unknown): string | null {
    return typeof value === "string" && value.length <= 120 && SLUG.test(value) ? value : null
}
export function parseAcceptedRequest(raw: unknown): AcceptedRequest | null {
    if (!raw || typeof raw !== "object") return null
    const data = raw as any
    const scenario = slug(data.scenario)
    const customer = slug(data.customer)
    if (!scenario || !customer) return null
    const scenarioName = typeof data.scenarioName === "string" ? data.scenarioName.trim().slice(0, 200) : ""
    return { scenario, customer, scenarioName }
}
function load(): LocalProgress {
    try {
        const d = JSON.parse((globalThis as any).window.sessionStorage.getItem(KEY) ?? "null") ?? {}
        return { ...d, tutorialDone: strings(d.tutorialDone).filter((s) => SLUG.test(s)), tutorialSkipped: d.tutorialSkipped === true, acceptedRequest: parseAcceptedRequest(d.acceptedRequest) }
    } catch {
        return { ...EMPTY }
    }
}

let progress: LocalProgress | null = null

function current(): LocalProgress {
    if (progress === null) {
        progress = load()
        // Start after this render; the sync never runs on the canvas.
        if (typeof window !== "undefined") queueMicrotask(() => startProgressSync({ snapshot: tutorialSnapshot, adopt: adoptTutorialSnapshot }))
    }
    return progress
}

function tutorialSnapshot(): TutorialSnapshot {
    const p = current()
    return { tutorialDone: [...p.tutorialDone], tutorialSkipped: p.tutorialSkipped, acceptedRequest: p.acceptedRequest }
}

function adoptTutorialSnapshot(snapshot: TutorialSnapshot) {
    update({
        tutorialDone: strings(snapshot.tutorialDone).filter((s) => SLUG.test(s)),
        tutorialSkipped: snapshot.tutorialSkipped === true,
        acceptedRequest: parseAcceptedRequest(snapshot.acceptedRequest),
    })
}

function update(patch: Partial<LocalProgress>) {
    progress = { ...current(), ...patch }
    try {
        ;(globalThis as any).window.sessionStorage.setItem(KEY, JSON.stringify(progress))
    } catch {}
}

export function getProgress(): LocalProgress {
    return current()
}

export function acceptCustomerRequest(request: AcceptedRequest): boolean {
    const parsed = parseAcceptedRequest(request)
    if (!parsed) return false
    update({ acceptedRequest: parsed })
    recordProgressEvent({ type: "acceptRequest", ...parsed })
    return true
}

export function completeTutorialStep(id: string) {
    if (current().tutorialDone.includes(id)) return
    update({ tutorialDone: [...current().tutorialDone, id] })
    recordProgressEvent({ type: "completeStep", step: id })
}

export function skipTutorial() {
    update({ tutorialSkipped: true })
    recordProgressEvent({ type: "skip" })
}

export function restartTutorial() {
    update({ tutorialDone: [], tutorialSkipped: false, acceptedRequest: null })
    recordProgressEvent({ type: "restart" })
}

export function noteCurrentTutorialStep(id: string | null) {
    if (id === null || SLUG.test(id)) recordProgressEvent({ type: "setCurrentStep", step: id })
}
