import { createContext, forwardRef, type ComponentType } from "react"
import type { SupplyStatus } from "../Game/SuppliesShop.tsx"

/**
 * Component Library only (/component-library): each Supply Card example shows one
 * designed state, whatever the player's balance or progress.
 *
 * These overrides are used on the four showcase instances and nowhere else. The
 * Supplies Shop keeps its functional override (withSupplyCard in
 * SuppliesShopOverrides.tsx), which picks the state from the player's saved game.
 *
 * The variant is passed by its display name, the same way withSupplyCard does it.
 * The status badges inside the card (withSupplyAvailable, withSupplyLocked,
 * withSupplyComingSoon) read SupplyShowcaseStatus, so a showcase card shows the
 * badge for its own example state. Without this provider (the real shop) they
 * keep using the player's saved data.
 */
export const SupplyShowcaseStatus = createContext<SupplyStatus | null>(null)

type ShowcaseVariant = "Available" | "Locked" | "Not Enough Currency" | "Coming Soon"

const STATUS: Record<ShowcaseVariant, SupplyStatus> = {
    Available: "available",
    Locked: "locked",
    "Not Enough Currency": "available",
    "Coming Soon": "future",
}

function showcase(variant: ShowcaseVariant, statusNote: string) {
    return function (Component: ComponentType<any>): ComponentType<any> {
        const Wrapped = forwardRef<any, any>(function SupplyCardShowcase(props, ref) {
            return (
                <SupplyShowcaseStatus.Provider value={STATUS[variant]}>
                    <Component {...props} ref={ref} variant={variant} statusNote={statusNote} />
                </SupplyShowcaseStatus.Provider>
            )
        })
        Wrapped.displayName = "SupplyCardShowcase"
        return Wrapped
    }
}

export function withShowcaseAvailable(Component: ComponentType<any>): ComponentType<any> {
    return showcase("Available", "")(Component)
}

export function withShowcaseLocked(Component: ComponentType<any>): ComponentType<any> {
    return showcase("Locked", "Requires: finish the store tutorial")(Component)
}

export function withShowcaseNotEnoughCurrency(Component: ComponentType<any>): ComponentType<any> {
    return showcase("Not Enough Currency", "You need 5 more coins")(Component)
}

export function withShowcaseComingSoon(Component: ComponentType<any>): ComponentType<any> {
    return showcase("Coming Soon", "Coming in a future update")(Component)
}
