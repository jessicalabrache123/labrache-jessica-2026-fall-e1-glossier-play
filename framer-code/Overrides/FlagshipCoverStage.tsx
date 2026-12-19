import type { ComponentType } from "react"

// Flagship Store only: keeps the artwork stage at the artwork's own proportions (1550 x 1014)
// and makes it at least as wide as the viewport AND at least as tall as the viewport,
// i.e. CSS "cover" sizing for a box. Hotspots inside the stage use % positions, so they stay
// locked to the illustration at every window size. The parent scene clips the overflow.
const RATIO = 1550 / 1014

export function withCoverStage(Component): ComponentType {
    return (props: any) => (
        <Component
            {...props}
            style={{
                ...props.style,
                width: `max(100%, calc(100vh * ${RATIO}))`,
                height: "auto",
                aspectRatio: `${RATIO}`,
            }}
        />
    )
}
