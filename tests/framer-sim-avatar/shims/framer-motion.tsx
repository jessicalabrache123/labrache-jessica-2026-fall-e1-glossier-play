// Test stand-in for framer-motion: renders plain elements and exposes the animation props as data attributes.
import { forwardRef, createElement } from "react"
const make = (tag: string) =>
    forwardRef<any, any>(function MotionShim({ animate, transition, initial, exit, ...rest }, ref) {
        return createElement(tag, { ...rest, ref, "data-animate": JSON.stringify(animate ?? null) })
    })
export const motion = new Proxy({}, { get: (_t, tag) => make(String(tag)) }) as any
