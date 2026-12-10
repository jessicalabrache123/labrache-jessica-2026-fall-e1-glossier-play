import { afterEach, describe, expect, test, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

// Fresh modules per test: GameSettings caches the motion preference.
afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.resetModules()
    localStorage.clear()
})

function device(reduce: boolean) {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }))
    window.matchMedia = (globalThis as any).matchMedia
}

describe("reduced motion", () => {
    test("idle bob plays by default, in whole-pixel steps", async () => {
        device(false)
        const { default: AvatarPreview } = await import("../src/Components/AvatarPreview.tsx")
        render(<AvatarPreview scale={5} />)
        const s = screen.getByTestId("avatar-stage")
        expect(s.getAttribute("data-reduce-motion")).toBe("false")
        expect(JSON.parse(s.getAttribute("data-animate")!)).toEqual({ y: [0, -5, 0] })
    })

    test("the device's reduce-motion setting stops it", async () => {
        device(true)
        const { default: AvatarPreview } = await import("../src/Components/AvatarPreview.tsx")
        render(<AvatarPreview />)
        const s = screen.getByTestId("avatar-stage")
        expect(s.getAttribute("data-reduce-motion")).toBe("true")
        expect(JSON.parse(s.getAttribute("data-animate")!)).toEqual({ y: 0 })
    })

    test("the in-game Reduce Motion setting (title screen Settings) stops it too", async () => {
        device(false)
        localStorage.setItem("glossier-play:settings:v1", JSON.stringify({ reduceMotion: true }))
        const { default: AvatarPreview } = await import("../src/Components/AvatarPreview.tsx")
        render(<AvatarPreview />)
        expect(screen.getByTestId("avatar-stage").getAttribute("data-reduce-motion")).toBe("true")
    })
})

describe("pixel scaling", () => {
    test("the stage is the 32 x 48 sprite grid at a whole-number scale, pixelated", async () => {
        device(false)
        const { default: AvatarPreview } = await import("../src/Components/AvatarPreview.tsx")
        render(<AvatarPreview scale={4.6} />)
        const s = screen.getByTestId("avatar-stage")
        expect(s.style.width).toBe("160px")
        expect(s.style.height).toBe("240px")
        expect((s.parentElement as HTMLElement).style.imageRendering).toBe("pixelated")
        for (const block of Array.from(s.querySelectorAll("span"))) {
            for (const k of ["left", "top", "width", "height"] as const) expect(parseInt(block.style[k]) % 5, k).toBe(0)
        }
        // no CSS filters imitating sprites
        expect(document.body.innerHTML).not.toMatch(/filter:/)
    })
})
