// Test stand-in for Framer's runtime: property controls are canvas-only metadata.
export const ControlType = new Proxy({}, { get: (_t, k) => String(k) }) as any
export function addPropertyControls(_component: unknown, _controls: unknown) {}
