import { useSyncExternalStore } from "react"
import { spentCoins, type LocalProgress, type RecommendationRecord } from "./StoreProgress.tsx"

/**
 * /store-ledger: read-only view over the tab-local progress.
 * Names, customers and rewards come from the CMS (registered by hidden bound
 * layers on the page); the local log only holds identifiers. Nothing is saved
 * to an account: the balance is a preview computed on every render, so
 * refreshing or revisiting can never add coins twice. Supplies Shop purchases
 * are subtracted here, so the Ledger and the Shop always show the same balance.
 */

export interface LedgerScenario {
    slug: string
    name: string
    customerName: string
    /** Customer Scenarios "Reward"; null when blank/0 or not a whole number. */
    reward: number | null
}

export interface LedgerProduct {
    slug: string
    name: string
}

export interface LedgerRegistry {
    scenarios: Record<string, LedgerScenario>
    products: Record<string, LedgerProduct>
}

let registry: LedgerRegistry = { scenarios: {}, products: {} }
const SERVER_REGISTRY = registry
const listeners = new Set<() => void>()

function set(patch: Partial<LedgerRegistry>) {
    registry = { ...registry, ...patch }
    listeners.forEach((l) => l())
}

export function registerLedgerScenario(scenario: LedgerScenario) {
    const current = registry.scenarios[scenario.slug]
    if (current && JSON.stringify(current) === JSON.stringify(scenario)) return
    set({ scenarios: { ...registry.scenarios, [scenario.slug]: scenario } })
}

export function registerLedgerProduct(product: LedgerProduct) {
    const current = registry.products[product.slug]
    if (current && current.name === product.name) return
    set({ products: { ...registry.products, [product.slug]: product } })
}

export function useLedgerRegistry(): LedgerRegistry {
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

/** Current registry snapshot (for non-React code such as the Supplies Shop purchase check). */
export function getLedgerRegistry(): LedgerRegistry {
    return registry
}

/**
 * Successful recommendations can't be credited until the scenario rewards are
 * registered from the CMS; until then the balance would read low.
 */
export function ledgerReady(progress: LocalProgress, reg: LedgerRegistry): boolean {
    const needsRewards = progress.recommendations.some((r) => r.result === "success")
    return !needsRewards || Object.keys(reg.scenarios).length > 0
}

/** Reads the bound "Reward" text. Framer shows a blank Number field as 0, so 0 counts as "not set". */
export function parseReward(text: string | null | undefined): number | null {
    const raw = (text ?? "").replace(/[,\s]/g, "")
    if (raw === "") return null
    const value = Number(raw)
    return Number.isInteger(value) && value > 0 && value <= 100000 ? value : null
}

export type CreditStatus = "credited" | "already-credited" | "missing-scenario" | "missing-reward" | "none"

export interface HistoryEntry {
    record: RecommendationRecord
    scenario: LedgerScenario | null
    product: LedgerProduct | null
    credit: CreditStatus
    /** Coins this entry added to the preview balance (only when credited). */
    reward: number | null
}

export interface LedgerSummary {
    /** Newest first. */
    entries: HistoryEntry[]
    /** Coins left: earned rewards minus Supplies Shop spending. */
    balance: number
    /** Sum of credited rewards. */
    earned: number
    /** Spent on Supplies Shop purchases in this tab. */
    spent: number
    credits: Array<{ scenario: LedgerScenario; reward: number }>
    successes: number
    failures: number
    /** Successful recommendations that couldn't be credited because the CMS data is missing. */
    uncredited: number
}

/**
 * Each customer request pays its CMS Reward once: the first successful
 * recommendation for a scenario is credited; later successes for the same
 * scenario are shown as "already credited".
 */
export function ledgerSummary(progress: LocalProgress, reg: LedgerRegistry): LedgerSummary {
    const credited = new Set<string>()
    const credits: LedgerSummary["credits"] = []
    let successes = 0
    let failures = 0
    let uncredited = 0
    const entries = [...progress.recommendations]
        .sort((a, b) => a.at - b.at)
        .map((record): HistoryEntry => {
            const scenario = reg.scenarios[record.scenario] ?? null
            const product = reg.products[record.product] ?? null
            if (record.result === "failure") {
                failures++
                return { record, scenario, product, credit: "none", reward: null }
            }
            successes++
            if (credited.has(record.scenario)) return { record, scenario, product, credit: "already-credited", reward: null }
            if (!scenario || scenario.reward === null) {
                uncredited++
                return { record, scenario, product, credit: scenario ? "missing-reward" : "missing-scenario", reward: null }
            }
            credited.add(record.scenario)
            credits.push({ scenario, reward: scenario.reward })
            return { record, scenario, product, credit: "credited", reward: scenario.reward }
        })
    const earned = credits.reduce((sum, c) => sum + c.reward, 0)
    const spent = spentCoins(progress)
    return {
        entries: entries.reverse(),
        balance: earned - spent,
        earned,
        spent,
        credits,
        successes,
        failures,
        uncredited,
    }
}

export type TutorialStatus = "complete" | "in-progress" | "skipped" | "not-started"

/** The first-customer tutorial is complete once the accepted tutorial request has a successful recommendation. */
export function tutorialStatus(p: LocalProgress): TutorialStatus {
    const request = p.acceptedRequest
    if (request && p.recommendations.some((r) => r.scenario === request.scenario && r.result === "success")) return "complete"
    if (p.tutorialSkipped) return "skipped"
    if (request || p.tutorialDone.length > 0) return "in-progress"
    return "not-started"
}

