import { forwardRef, type ComponentType } from "react"
import { useMotionPreference } from "../Game/GameSettings_1.tsx"

/** Home / title screen: the logo bobs gently in 1px pixel steps, unless Reduce Motion is on. */
const pixelSteps = (t: number) => Math.round(t * 6) / 6

export function withTitleLogoFloat(Component: ComponentType<any>): ComponentType<any> {
    return forwardRef<any, any>(function TitleLogoFloat(props, ref) {
        const { reduceMotion } = useMotionPreference()
        return (
            <Component
                {...props}
                ref={ref}
                animate={reduceMotion ? { y: 0 } : { y: [0, -6, 0] }}
                transition={reduceMotion ? { duration: 0 } : { duration: 3.2, repeat: Infinity, ease: pixelSteps }}
            />
        )
    })
}
