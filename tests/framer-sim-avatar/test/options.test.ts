import { describe, expect, test } from "vitest"
import * as O from "../src/Game/AvatarOptions.tsx"
import { cleanDisplayName } from "../../../convex/profile.ts"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"

const lists = {
    SKIN_TONES: O.SKIN_TONES,
    HAIRSTYLES: O.HAIRSTYLES,
    HAIR_COLORS: O.HAIR_COLORS,
    HEADSCARF_COLORS: O.HEADSCARF_COLORS,
    OUTFITS: O.OUTFITS,
    HEADWEAR: O.HEADWEAR,
}

/** A deterministic random source. */
function seeded(seed: number) {
    let s = seed >>> 0
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0
        return s / 2 ** 32
    }
}

describe("option catalog", () => {
    test("approved counts", () => {
        expect(O.SKIN_TONES).toHaveLength(6)
        expect(O.HAIRSTYLES.map((h) => h.label)).toEqual(["Bob", "Long Waves", "Curls", "Bun", "Braids"])
        expect(O.HAIR_COLORS).toHaveLength(5)
        expect(O.HEADSCARF_COLORS).toHaveLength(5)
        expect(O.OUTFITS).toHaveLength(4)
        expect(O.HAIR_AND_HEADWEAR_CHOICES.map((c) => c.label)).toEqual(["Bob", "Long Waves", "Curls", "Bun", "Braids", "Headscarf"])
    })

    test.each(Object.entries(lists))("%s: ids are valid slugs (Convex isSlug rule), unique, with labels and descriptions", (_name, list) => {
        const ids = list.map((o) => o.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const o of list) {
            expect(O.isOptionId(o.id), o.id).toBe(true)
            expect(o.label.trim().length).toBeGreaterThan(0)
            expect(o.description.trim().length).toBeGreaterThan(0)
        }
    })

    test("color options have hex colors; skin tones run light to deep", () => {
        for (const list of [O.SKIN_TONES, O.HAIR_COLORS, O.HEADSCARF_COLORS, O.OUTFITS]) for (const o of list) expect(o.hex).toMatch(/^#[0-9A-F]{6}$/i)
        const lum = (hex: string) => {
            const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const l = O.SKIN_TONES.map((t) => lum(t.hex))
        for (let i = 1; i < l.length; i++) expect(l[i]).toBeLessThan(l[i - 1])
    })

    test("Headscarf is headwear, not a hairstyle; outfits aren't numbered", () => {
        expect(O.HAIRSTYLES.some((h) => h.id === "headscarf")).toBe(false)
        expect(O.HEADWEAR.map((h) => h.id)).toEqual(["none", "headscarf"])
        for (const o of O.OUTFITS) expect(o.label).not.toMatch(/\d/)
    })

    test("the word Hijab never appears in player-facing text or source", () => {
        const all = Object.values(lists).flat().map((o) => o.label + " " + o.description).join(" ")
        expect(all).not.toMatch(/hijab/i)
        for (const f of ["AvatarOptions.tsx"]) {
            const src = readFileSync(fileURLToPath(new URL("../src/Game/" + f, import.meta.url)), "utf8")
            expect(src).not.toMatch(/hijab/i)
        }
        for (const f of ["AvatarCreator.tsx", "AvatarPreview.tsx", "OptionTile.tsx", "SwatchPicker.tsx", "NameField.tsx", "CategoryTabs.tsx"]) {
            const src = readFileSync(fileURLToPath(new URL("../src/Components/" + f, import.meta.url)), "utf8")
            expect(src, f).not.toMatch(/hijab/i)
        }
    })
})

describe("appearance state", () => {
    test("default appearance is valid and uses a visible hairstyle", () => {
        const a = O.defaultAppearance()
        expect(O.isValidAppearance(a)).toBe(true)
        expect(a).toEqual({ skinTone: "tone-3", hairstyle: "bob", hairColor: "dark-brown", headwear: "none", headwearColor: "rose", outfit: "cozy-cardigan" })
        expect(O.emptyDraft()).toEqual({ displayName: "", appearance: a })
        expect(Object.isFrozen(O.DEFAULT_APPEARANCE)).toBe(true)
        expect(O.isDefaultAppearance(a)).toBe(true)
    })

    test("setOption accepts only ids from the field's own catalog", () => {
        const a = O.defaultAppearance()
        expect(O.setOption(a, "skinTone", "tone-6").skinTone).toBe("tone-6")
        expect(O.setOption(a, "skinTone", "auburn")).toBe(a)
        expect(O.setOption(a, "hairstyle", "headscarf")).toBe(a)
        expect(O.setOption(a, "outfit", "<script>")).toBe(a)
        expect(O.isValidAppearance({ ...a, hairstyle: "headscarf" })).toBe(false)
    })

    test("choosing Headscarf equips it and keeps the hairstyle and hair color", () => {
        let a = O.setOption(O.setOption(O.defaultAppearance(), "hairstyle", "braids"), "hairColor", "bubblegum-pink")
        a = O.chooseHairOrHeadwear(a, "headscarf")
        expect(a).toMatchObject({ headwear: "headscarf", hairstyle: "braids", hairColor: "bubblegum-pink" })
        expect(O.hairAndHeadwearChoice(a)).toBe("headscarf")
        expect(O.hairIsVisible(a)).toBe(false)
        expect(O.chooseHairOrHeadwear(a, "headscarf")).toBe(a)
    })

    test("choosing a hairstyle unequips the Headscarf, restores hair color, keeps headscarf color", () => {
        let a = O.setOption(O.defaultAppearance(), "hairColor", "auburn")
        a = O.chooseHairOrHeadwear(a, "headscarf")
        a = O.setOption(a, "headwearColor", "sage")
        a = O.chooseHairOrHeadwear(a, "curls")
        expect(a).toMatchObject({ headwear: "none", hairstyle: "curls", hairColor: "auburn", headwearColor: "sage" })
        expect(O.hairAndHeadwearChoice(a)).toBe("curls")
        // and back on: the sage scarf is remembered
        expect(O.chooseHairOrHeadwear(a, "headscarf")).toMatchObject({ headwear: "headscarf", headwearColor: "sage", hairstyle: "curls" })
        // re-picking the shown hairstyle while it's already shown changes nothing
        expect(O.chooseHairOrHeadwear(a, "curls")).toBe(a)
        expect(O.chooseHairOrHeadwear(a, "mohawk")).toBe(a)
    })

    test("all five hair colors combine with every visible hairstyle, braids included", () => {
        for (const h of O.HAIRSTYLES)
            for (const c of O.HAIR_COLORS) {
                const a = O.setOption(O.chooseHairOrHeadwear(O.defaultAppearance(), h.id), "hairColor", c.id)
                expect(O.isValidAppearance(a)).toBe(true)
                expect(O.hairIsVisible(a)).toBe(true)
                expect(O.describeAppearance(a).find((r) => r.key === "hair")?.value).toBe(`${h.label}, ${c.label}`)
            }
    })

    test("randomize: always valid, always different, never touches the display name, headscarf sometimes", () => {
        let draft: O.AvatarDraft = { displayName: "Rosie Petal", appearance: O.defaultAppearance() }
        const rng = seeded(7)
        let scarves = 0
        const seenHair = new Set<string>()
        for (let i = 0; i < 600; i++) {
            const next = O.randomizeDraft(draft, rng)
            expect(next.displayName).toBe("Rosie Petal")
            expect(O.isValidAppearance(next.appearance)).toBe(true)
            expect(O.sameAppearance(next.appearance, draft.appearance)).toBe(false)
            if (next.appearance.headwear === "headscarf") scarves++
            seenHair.add(next.appearance.hairstyle)
            draft = next
        }
        expect(scarves).toBeGreaterThan(50)
        expect(scarves).toBeLessThan(200)
        expect(seenHair.size).toBe(5)
    })

    test("randomize with a stuck random source still changes the look", () => {
        const a = O.randomizeAppearance(O.defaultAppearance(), () => 0)
        expect(O.sameAppearance(a, O.defaultAppearance())).toBe(false)
        const b = O.randomizeAppearance(a, () => 0)
        expect(O.sameAppearance(a, b)).toBe(false)
        expect(O.isValidAppearance(b)).toBe(true)
    })

    test("reset restores defaults and keeps the display name", () => {
        const draft = { displayName: "Juniper", appearance: O.chooseHairOrHeadwear(O.setOption(O.defaultAppearance(), "outfit", "studio-apron"), "headscarf") }
        const r = O.resetAppearance(draft)
        expect(r.displayName).toBe("Juniper")
        expect(O.isDefaultAppearance(r.appearance)).toBe(true)
        expect(r.appearance).not.toBe(O.DEFAULT_APPEARANCE)
    })

    test("announcements describe what changed", () => {
        const a = O.defaultAppearance()
        expect(O.announceChange(a, a)).toBe("")
        expect(O.announceChange(a, O.setOption(a, "skinTone", "tone-6"))).toBe("Skin tone: Rich Deep.")
        const on = O.chooseHairOrHeadwear(a, "headscarf")
        expect(O.announceChange(a, on)).toBe("Headscarf on, Rose. Your Bob hairstyle and hair color are kept.")
        expect(O.announceChange(on, O.chooseHairOrHeadwear(on, "bun"))).toBe("Headscarf off. Hairstyle: Bun, Dark Brown.")
        expect(O.describeForScreenReader(on, "Ivy")).toBe("Ivy: light medium skin, a rose headscarf, wearing the Cozy Cardigan.")
    })
})

describe("display name", () => {
    test("required, trimmed, 24 characters max, no hidden characters", () => {
        expect(O.validateDisplayName("")).toMatchObject({ ok: false })
        expect(O.validateDisplayName("   ")).toMatchObject({ ok: false })
        expect(O.validateDisplayName("  Rosie   Petal ")).toEqual({ ok: true, value: "Rosie Petal", error: null })
        expect(O.validateDisplayName("x".repeat(24))).toMatchObject({ ok: true })
        expect(O.validateDisplayName("x".repeat(25))).toMatchObject({ ok: false })
        expect(O.validateDisplayName("Ro​sie")).toMatchObject({ ok: false })
        expect(O.validateDisplayName("🌸".repeat(24))).toMatchObject({ ok: true })
    })

    test("matches Convex's cleanDisplayName for every non-empty input", () => {
        const inputs = ["Rosie", "  two  spaces  ", "x".repeat(24), "x".repeat(25), "🌸".repeat(24), "🌸".repeat(25), "Zoë", "Zoë", "tab\there", "bad‮name", "a\u0000b", "﻿bom", "Ángela María", "李小龙"]
        for (const raw of inputs) {
            const mine = O.validateDisplayName(raw)
            const theirs = cleanDisplayName(raw)
            expect(mine.ok, JSON.stringify(raw)).toBe(theirs !== null)
            if (mine.ok) expect(mine.value).toBe(theirs)
        }
    })

    test("typing is limited to 24 characters without splitting emoji", () => {
        expect(O.limitNameInput("x".repeat(30))).toBe("x".repeat(24))
        expect(O.nameLength(O.limitNameInput("🌸".repeat(30)))).toBe(24)
        expect(O.limitNameInput("Rosie")).toBe("Rosie")
    })
})

describe("saving seam", () => {
    test("the experimental adapter never claims to save", async () => {
        const r = await O.experimentalSaveAdapter(O.emptyDraft())
        expect(r).toEqual({ status: "unavailable", message: "Saving isn’t available on this experimental branch. Your customized look will remain here until you leave this page." })
    })

    test("Convex fields: today's four go in `supported`; headwear is kept in `pending`, never folded into hairstyle", () => {
        const a = O.chooseHairOrHeadwear(O.setOption(O.defaultAppearance(), "hairstyle", "braids"), "headscarf")
        const f = O.toConvexAvatarFields(a)
        expect(Object.keys(f.supported).sort()).toEqual(["hairColor", "hairstyle", "outfit", "skinTone"])
        expect(f.supported.hairstyle).toBe("braids")
        expect(f.pending).toEqual({ headwear: "headscarf", headwearColor: "rose" })
        // The supported fields are exactly the current Convex avatar schema fields.
        const schema = readFileSync(resolve(process.cwd(), "../../convex/schema.ts"), "utf8")
        const avatars = schema.slice(schema.indexOf("avatars: defineTable"), schema.indexOf(".index(\"by_playerId\""))
        for (const k of Object.keys(f.supported)) expect(avatars).toContain(k + ":")
        expect(avatars).not.toContain("headwear")
        for (const v of Object.values(f.supported)) expect(O.isOptionId(v)).toBe(true)
    })
})
