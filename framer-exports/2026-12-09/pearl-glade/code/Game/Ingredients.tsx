import { useSyncExternalStore } from "react"

/**
 * Ingredients CMS records (Phase 6), registered by a hidden Ingredients list
 * (withIngredient in Overrides/GardenStudioOverrides.tsx). Used only for
 * artwork and labels: saved quantities always come from Convex (RewardSync).
 */

export interface IngredientRecord {
    slug: string
    name: string
    /** Name of the seed supply it grows from (Ingredients CMS "Grown from"). */
    grownFrom: string
    artwork?: string
    artworkAlt?: string
}

export type IngredientCatalog = Record<string, IngredientRecord>

let catalog: IngredientCatalog = {}
const SERVER_CATALOG = catalog
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function registerIngredient(record: IngredientRecord) {
    const current = catalog[record.slug]
    if (current && JSON.stringify(current) === JSON.stringify(record)) return
    catalog = { ...catalog, [record.slug]: record }
    listeners.forEach((listener) => listener())
}

export function useIngredientCatalog(): IngredientCatalog {
    return useSyncExternalStore(subscribe, () => catalog, () => SERVER_CATALOG)
}
