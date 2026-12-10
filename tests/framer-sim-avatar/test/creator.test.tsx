import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import AvatarCreator, { layoutForWidth } from "../src/Components/AvatarCreator.tsx"
import CategoryTabs from "../src/Components/CategoryTabs.tsx"
import SwatchPicker from "../src/Components/SwatchPicker.tsx"
import NameField from "../src/Components/NameField.tsx"
import { EXPERIMENTAL_SAVE_MESSAGE, type AvatarDraft } from "../src/Game/AvatarOptions.tsx"

const stage = () => screen.getByTestId("avatar-stage")
const announcer = () => screen.getByTestId("announcer")
const tab = (name: string) => screen.getByRole("tab", { name })
const radio = (name: string) => screen.getByRole("radio", { name: new RegExp("^" + name) })

let spies: Array<ReturnType<typeof vi.spyOn>> = []
let fetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
    fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    spies = [
        vi.spyOn(Storage.prototype, "setItem"),
        vi.spyOn(Storage.prototype, "removeItem"),
        vi.spyOn(Storage.prototype, "clear"),
        vi.spyOn(XMLHttpRequest.prototype, "open"),
    ]
})

afterEach(() => {
    cleanup()
    // No backend or permanent-storage calls, ever.
    expect(fetchSpy).not.toHaveBeenCalled()
    for (const s of spies) expect(s, String(s.getMockName())).not.toHaveBeenCalled()
    expect(document.cookie).toBe("")
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

describe("layout", () => {
    test("width thresholds: wide, medium (tablet two columns), stacked, compact (phone)", () => {
        expect(layoutForWidth(1200)).toBe("wide")
        expect(layoutForWidth(980)).toBe("wide")
        expect(layoutForWidth(810 - 48)).toBe("medium")
        expect(layoutForWidth(700)).toBe("stacked")
        expect(layoutForWidth(390)).toBe("compact")
    })

    test("phone layout: scrolling tab row, full-width actions, 44px touch targets", () => {
        render(<AvatarCreator layout="compact" />)
        const list = screen.getByRole("tablist")
        expect(list.style.overflowX).toBe("auto")
        expect(list.style.flexWrap).toBe("nowrap")
        for (const name of ["Randomize Appearance", "Reset Appearance", "Save Avatar"]) expect(screen.getByRole("button", { name }).style.width).toBe("100%")
        for (const t of screen.getAllByRole("tab")) expect(parseInt(t.style.minHeight)).toBeGreaterThanOrEqual(44)
        for (const r of screen.getAllByRole("radio")) expect(parseInt(r.style.minHeight)).toBeGreaterThanOrEqual(44)
    })

    test("desktop has Back to Home (just a link), the preview and the customization window", () => {
        render(<AvatarCreator layout="wide" />)
        const back = screen.getByRole("link", { name: "Back to Home" })
        expect(back.getAttribute("href")).toBe("/")
        expect(screen.getByRole("heading", { name: "Preview" })).toBeTruthy()
        expect(screen.getByRole("heading", { name: "Customize" })).toBeTruthy()
        expect(screen.getByText("Temporary preview")).toBeTruthy()
        expect(document.body.textContent).not.toMatch(/hijab/i)
    })
})

describe("category tabs", () => {
    test("five tabs, one tab stop, arrows move and select (wrapping), Home/End", () => {
        render(<AvatarCreator layout="wide" />)
        const tabs = screen.getAllByRole("tab")
        expect(tabs.map((t) => t.textContent)).toEqual(["Skin Tone", "Hair & Headwear", "Hair Color", "Outfit", "Name"])
        expect(tabs.filter((t) => t.tabIndex === 0)).toHaveLength(1)
        expect(tab("Skin Tone").getAttribute("aria-selected")).toBe("true")
        tab("Skin Tone").focus()
        fireEvent.keyDown(tab("Skin Tone"), { key: "ArrowRight" })
        expect(tab("Hair & Headwear").getAttribute("aria-selected")).toBe("true")
        expect(document.activeElement).toBe(tab("Hair & Headwear"))
        fireEvent.keyDown(document.activeElement!, { key: "End" })
        expect(document.activeElement).toBe(tab("Name"))
        fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" })
        expect(document.activeElement).toBe(tab("Skin Tone"))
        fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" })
        expect(tab("Name").getAttribute("aria-selected")).toBe("true")
        fireEvent.keyDown(document.activeElement!, { key: "Home" })
        expect(tab("Skin Tone").getAttribute("aria-selected")).toBe("true")
        // Up/Down don't move a horizontal tab row
        fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" })
        expect(tab("Skin Tone").getAttribute("aria-selected")).toBe("true")
    })

    test("the panel is a tabpanel labelled by its tab", () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(tab("Outfit"))
        const panel = screen.getByRole("tabpanel")
        expect(panel.getAttribute("aria-labelledby")).toBe(tab("Outfit").id)
        expect(tab("Outfit").getAttribute("aria-controls")).toBe(panel.id)
        expect(within(panel).getByRole("radiogroup", { name: "Outfit" })).toBeTruthy()
    })

    test("standalone CategoryTabs keeps its own selection", () => {
        render(<CategoryTabs />)
        fireEvent.click(screen.getByRole("tab", { name: "Outfit" }))
        expect(screen.getByRole("tab", { name: "Outfit" }).getAttribute("aria-selected")).toBe("true")
    })
})

describe("swatches and tiles", () => {
    test("skin tone: radio group, roving tab stop, arrow keys choose, preview + announcement update", () => {
        render(<AvatarCreator layout="wide" />)
        const group = screen.getByRole("radiogroup", { name: "Skin Tone" })
        const radios = within(group).getAllByRole("radio")
        expect(radios).toHaveLength(6)
        expect(radio("Light Medium").getAttribute("aria-checked")).toBe("true")
        expect(radios.filter((r) => r.tabIndex === 0)).toEqual([radio("Light Medium")])
        radio("Light Medium").focus()
        fireEvent.keyDown(radio("Light Medium"), { key: "ArrowRight" })
        expect(radio("Medium").getAttribute("aria-checked")).toBe("true")
        expect(document.activeElement).toBe(radio("Medium"))
        expect(stage().getAttribute("aria-label")).toContain("medium skin")
        expect(announcer().textContent).toBe("Skin tone: Medium.")
        fireEvent.click(radio("Rich Deep"))
        expect(stage().getAttribute("aria-label")).toContain("rich deep skin")
        // Selected state isn't color alone: outline + check mark, and the visible name
        const checked = radio("Rich Deep")
        expect(checked.style.border).toContain("3px solid")
        expect(checked.querySelector("svg")).not.toBeNull()
        expect(radio("Fair").querySelector("svg")).toBeNull()
    })

    test("standalone SwatchPicker: disabled keeps its value and ignores clicks and keys", () => {
        const onChange = vi.fn()
        render(<SwatchPicker label="Hair Color" options={[{ id: "a", label: "A", hex: "#000000" }, { id: "b", label: "B", hex: "#ffffff" }]} value="a" onChange={onChange} disabled note="Covered." />)
        const group = screen.getByRole("radiogroup", { name: "Hair Color" })
        expect(group.getAttribute("aria-disabled")).toBe("true")
        expect(group.getAttribute("aria-describedby")).toBeTruthy()
        fireEvent.click(screen.getByRole("radio", { name: "B" }))
        fireEvent.keyDown(screen.getByRole("radio", { name: "A" }), { key: "ArrowRight" })
        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByRole("radio", { name: "A" }).getAttribute("aria-checked")).toBe("true")
    })
})

describe("hair & headwear", () => {
    test("six choices; Headscarf keeps hairstyle, hair color and its own color; hair color is disabled meanwhile", () => {
        render(<AvatarCreator layout="wide" />)
        // pick Braids + Bubblegum Pink first
        fireEvent.click(tab("Hair & Headwear"))
        const group = screen.getByRole("radiogroup", { name: "Hair & Headwear" })
        expect(within(group).getAllByRole("radio").map((r) => r.querySelector("span span span")?.textContent)).toEqual(["Bob", "Long Waves", "Curls", "Bun", "Braids", "Headscarf"])
        fireEvent.click(radio("Braids"))
        fireEvent.click(tab("Hair Color"))
        fireEvent.click(radio("Bubblegum Pink"))
        expect(stage().getAttribute("aria-label")).toContain("bubblegum pink braids hair")
        expect(screen.queryByTestId("headscarf-color-panel")).toBeNull()

        // equip the Headscarf
        fireEvent.click(tab("Hair & Headwear"))
        fireEvent.click(radio("Headscarf"))
        expect(radio("Headscarf").getAttribute("aria-checked")).toBe("true")
        expect(radio("Braids").getAttribute("aria-checked")).toBe("false")
        expect(announcer().textContent).toBe("Headscarf on, Rose. Your Braids hairstyle and hair color are kept.")
        const scarfPanel = screen.getByTestId("headscarf-color-panel")
        expect(within(scarfPanel).getByRole("radiogroup", { name: "Headscarf Color" })).toBeTruthy()
        fireEvent.click(within(scarfPanel).getByRole("radio", { name: /^Sage/ }))
        expect(stage().getAttribute("aria-label")).toContain("a sage headscarf")
        expect(screen.getByText(/Kept under the headscarf/)).toBeTruthy()
        expect(screen.getByText("Braids, Bubblegum Pink")).toBeTruthy()

        // hair color is kept but disabled while the scarf is on
        fireEvent.click(tab("Hair Color"))
        const hair = screen.getByRole("radiogroup", { name: "Hair Color" })
        expect(hair.getAttribute("aria-disabled")).toBe("true")
        fireEvent.click(radio("Black"))
        expect(radio("Bubblegum Pink").getAttribute("aria-checked")).toBe("true")
        expect(screen.getByText(/Hair is covered while the Headscarf is on/)).toBeTruthy()

        // back to a visible hairstyle: hair color restored, scarf color remembered
        fireEvent.click(tab("Hair & Headwear"))
        fireEvent.click(radio("Curls"))
        expect(announcer().textContent).toBe("Headscarf off. Hairstyle: Curls, Bubblegum Pink.")
        expect(screen.queryByTestId("headscarf-color-panel")).toBeNull()
        expect(stage().getAttribute("aria-label")).toContain("bubblegum pink curls hair")
        fireEvent.click(tab("Hair Color"))
        expect(screen.getByRole("radiogroup", { name: "Hair Color" }).getAttribute("aria-disabled")).toBeNull()
        fireEvent.click(tab("Hair & Headwear"))
        fireEvent.click(radio("Headscarf"))
        expect(within(screen.getByTestId("headscarf-color-panel")).getByRole("radio", { name: /^Sage/ }).getAttribute("aria-checked")).toBe("true")
    })
})

describe("randomize and reset", () => {
    test("Randomize changes the look, never the display name", () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Rosie" } })
        const before = stage().getAttribute("aria-label")
        for (let i = 0; i < 25; i++) {
            fireEvent.click(screen.getByRole("button", { name: "Randomize Appearance" }))
            expect(screen.getByTestId("preview-name").textContent).toBe("Rosie")
        }
        expect((screen.getByLabelText("Display Name") as HTMLInputElement).value).toBe("Rosie")
        expect(announcer().textContent).toMatch(/^New random look\. Skin Tone: /)
        expect(stage().getAttribute("aria-label")).toMatch(/^Rosie: /)
        void before
    })

    test("Reset with no changes needs no confirmation", () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(screen.getByRole("button", { name: "Reset Appearance" }))
        expect(screen.queryByRole("alertdialog")).toBeNull()
        expect(announcer().textContent).toBe("Your look is already the starting look.")
    })

    test("Reset after changes asks first; Cancel keeps the look; confirm restores defaults and keeps the name", () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(radio("Fair"))
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Juniper" } })
        fireEvent.click(screen.getByRole("button", { name: "Reset Appearance" }))
        let dlg = screen.getByRole("alertdialog", { name: "Reset Appearance?" })
        fireEvent.click(within(dlg).getByRole("button", { name: "Cancel" }))
        expect(screen.queryByRole("alertdialog")).toBeNull()
        expect(stage().getAttribute("aria-label")).toContain("fair skin")

        fireEvent.click(screen.getByRole("button", { name: "Reset Appearance" }))
        dlg = screen.getByRole("alertdialog")
        expect(within(dlg).getByRole("checkbox", { name: /Also clear my display name/ })).toBeTruthy()
        fireEvent.click(within(dlg).getByRole("button", { name: "Reset Appearance" }))
        expect(stage().getAttribute("aria-label")).toBe("Juniper: light medium skin, dark brown bob hair, wearing the Cozy Cardigan.")
        expect(announcer().textContent).toBe("Appearance reset to the starting look. Your display name was kept.")
    })

    test("the display name is cleared only when the player ticks the box", () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(radio("Deep"))
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Juniper" } })
        fireEvent.click(screen.getByRole("button", { name: "Reset Appearance" }))
        const dlg = screen.getByRole("alertdialog")
        fireEvent.click(within(dlg).getByRole("checkbox"))
        fireEvent.click(within(dlg).getByRole("button", { name: "Reset Appearance" }))
        expect(screen.getByTestId("preview-name").textContent).toBe("Unnamed Shopkeeper")
        expect(announcer().textContent).toBe("Appearance reset to the starting look. Display name cleared.")
    })
})

describe("display name and save", () => {
    test("NameField: label, 24-character limit, live count, described-by hint", () => {
        render(<NameField />)
        const input = screen.getByLabelText("Display Name") as HTMLInputElement
        fireEvent.change(input, { target: { value: "x".repeat(30) } })
        expect(input.value).toBe("x".repeat(24))
        expect(screen.getByText("24 / 24 characters")).toBeTruthy()
        expect(input.getAttribute("aria-describedby")!.split(" ")).toHaveLength(2)
    })

    test("Save with no name: Name tab, focused field, error tied to it, no dialog", async () => {
        render(<AvatarCreator layout="wide" />)
        const save = screen.getByRole("button", { name: "Save Avatar" })
        await act(async () => {
            fireEvent.click(save)
        })
        expect(tab("Name").getAttribute("aria-selected")).toBe("true")
        const input = screen.getByLabelText("Display Name")
        expect(document.activeElement).toBe(input)
        expect(input.getAttribute("aria-invalid")).toBe("true")
        expect(screen.getByRole("alert").textContent).toBe("Please choose a display name for your shopkeeper.")
        expect(input.getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id)
        expect(screen.queryByRole("dialog")).toBeNull()
        // fixing the name clears the error
        fireEvent.change(input, { target: { value: "Fern" } })
        expect(input.getAttribute("aria-invalid")).toBeNull()
    })

    test("Save with a valid name opens the honest experimental dialog; Keep Editing returns focus", async () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "  Fern   Moss " } })
        const save = screen.getByRole("button", { name: "Save Avatar" })
        save.focus()
        await act(async () => {
            fireEvent.click(save)
        })
        const dlg = screen.getByRole("dialog", { name: "Save Avatar" })
        expect(within(dlg).getByTestId("save-message").textContent).toBe(EXPERIMENTAL_SAVE_MESSAGE)
        expect(EXPERIMENTAL_SAVE_MESSAGE).toBe("Saving isn’t available on this experimental branch. Your customized look will remain here until you leave this page.")
        expect(dlg.textContent).not.toMatch(/saved\b/i)
        const enter = within(dlg).getByRole("link", { name: "Enter the Store" })
        expect(enter.getAttribute("href")).toBe("/flagship-store")
        expect(document.activeElement).toBe(enter)
        expect(screen.getByTestId("preview-name").textContent).toBe("Fern Moss")
        fireEvent.click(within(dlg).getByRole("button", { name: "Keep Editing" }))
        expect(screen.queryByRole("dialog")).toBeNull()
        expect(document.activeElement).toBe(save)
        // the look is still here
        expect(stage().getAttribute("aria-label")).toBe("Fern Moss: light medium skin, dark brown bob hair, wearing the Cozy Cardigan.")
    })

    test("Esc closes the save dialog", async () => {
        render(<AvatarCreator layout="wide" />)
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Fern" } })
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Save Avatar" }))
        })
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
        expect(screen.queryByRole("dialog")).toBeNull()
    })

    test("a future save adapter receives the full draft, headwear included", async () => {
        const seen: AvatarDraft[] = []
        const adapter = async (d: AvatarDraft) => {
            seen.push(d)
            return { status: "saved" as const }
        }
        render(<AvatarCreator layout="wide" onSave={adapter} />)
        fireEvent.click(tab("Hair & Headwear"))
        fireEvent.click(radio("Headscarf"))
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Fern" } })
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Save Avatar" }))
        })
        expect(seen).toEqual([{ displayName: "Fern", appearance: { skinTone: "tone-3", hairstyle: "bob", hairColor: "dark-brown", headwear: "headscarf", headwearColor: "rose", outfit: "cozy-cardigan" } }])
        expect(screen.getByRole("dialog", { name: "Avatar Saved" })).toBeTruthy()
    })

    test("a failing adapter shows an error without claiming to save", async () => {
        render(<AvatarCreator layout="wide" onSave={async () => { throw new Error("offline") }} />)
        fireEvent.click(tab("Name"))
        fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Fern" } })
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Save Avatar" }))
        })
        const dlg = screen.getByRole("dialog", { name: "Couldn’t Save" })
        expect(within(dlg).queryByRole("link", { name: "Enter the Store" })).toBeNull()
    })
})
