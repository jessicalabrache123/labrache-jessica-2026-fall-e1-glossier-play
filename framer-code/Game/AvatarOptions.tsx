/**
 * Avatar Customization (Stage 1): the option catalog and pure state helpers.
 *
 * Branch-independent: no React, no storage, no backend. Every option has a
 * stable slug id (same rule as Convex's isSlug) and a player-facing label.
 *
 * Appearance keeps the hairstyle and the equipped headwear apart, so a player
 * can put the Headscarf on and take it off without losing their hairstyle,
 * hair color or headscarf color.
 *
 * Future Convex integration (convex-phase-1, not done here):
 * - The avatars table and profile.saveMyAvatar currently hold only skinTone,
 *   hairstyle, hairColor and outfit. Add two optional string fields,
 *   `headwear` ("none" | "headscarf") and `headwearColor` (a HEADSCARF_COLORS
 *   id), to the table, to saveMyAvatar's args and to getMyProfile's result.
 *   Optional fields keep existing rows valid.
 * - Never store "headscarf" in `hairstyle`: the hairstyle stays the player's
 *   chosen hairstyle even while a headscarf is worn.
 * - Until those fields exist, a save adapter must refuse to save (or save all
 *   six fields some other way): toConvexAvatarFields() returns the headwear
 *   fields separately in `pending` so they're never silently dropped.
 * - displayName goes to profile.setMyDisplayName (players.displayName);
 *   validateDisplayName() mirrors convex/profile.ts cleanDisplayName.
 */

// ---------- catalog ----------

export interface AvatarOption {
    /** Stable slug id, safe to store. */
    id: string
    /** Player-facing name. */
    label: string
    /** Longer description for screen readers and hints. */
    description: string
}

export interface ColorOption extends AvatarOption {
    /** Swatch color for the picker and the Stage 1 preview (not a sprite color). */
    hex: string
}

export const SKIN_TONES: readonly ColorOption[] = [
    { id: "tone-1", label: "Fair", description: "Fair skin tone", hex: "#F7DCCB" },
    { id: "tone-2", label: "Light", description: "Light skin tone", hex: "#EEC3A1" },
    { id: "tone-3", label: "Light Medium", description: "Light medium skin tone", hex: "#D9A177" },
    { id: "tone-4", label: "Medium", description: "Medium skin tone", hex: "#B97D52" },
    { id: "tone-5", label: "Deep", description: "Deep skin tone", hex: "#8A5434" },
    { id: "tone-6", label: "Rich Deep", description: "Rich deep skin tone", hex: "#5A3220" },
]

/** Visible hairstyles. The Headscarf is headwear, not a hairstyle. */
export const HAIRSTYLES: readonly AvatarOption[] = [
    { id: "bob", label: "Bob", description: "Chin-length bob with a soft fringe" },
    { id: "long-waves", label: "Long Waves", description: "Long hair in loose waves" },
    { id: "curls", label: "Curls", description: "Full, bouncy curls" },
    { id: "bun", label: "Bun", description: "Hair gathered into a top bun" },
    { id: "braids", label: "Braids", description: "Long braids" },
]

export type HeadwearId = "none" | "headscarf"

export const HEADWEAR: readonly AvatarOption[] = [
    { id: "none", label: "No Headwear", description: "Hair is visible" },
    { id: "headscarf", label: "Headscarf", description: "A headscarf that covers the hair" },
]

export const HAIR_COLORS: readonly ColorOption[] = [
    { id: "black", label: "Black", description: "Soft black hair", hex: "#2A1C1A" },
    { id: "dark-brown", label: "Dark Brown", description: "Dark brown hair", hex: "#4E2F22" },
    { id: "auburn", label: "Auburn", description: "Auburn red hair", hex: "#93432A" },
    { id: "golden-blonde", label: "Golden Blonde", description: "Golden blonde hair", hex: "#D9A85B" },
    { id: "bubblegum-pink", label: "Bubblegum Pink", description: "Playful bubblegum pink hair", hex: "#E889A6" },
]

export const HEADSCARF_COLORS: readonly ColorOption[] = [
    { id: "rose", label: "Rose", description: "Rose pink headscarf", hex: "#E5A3B5" },
    { id: "sage", label: "Sage", description: "Sage green headscarf", hex: "#A9C3A2" },
    { id: "lavender", label: "Lavender", description: "Lavender headscarf", hex: "#C8B8E2" },
    { id: "butter", label: "Butter", description: "Butter yellow headscarf", hex: "#F2DFA0" },
    { id: "sky", label: "Sky", description: "Sky blue headscarf", hex: "#A8CBE4" },
]

export const OUTFITS: readonly ColorOption[] = [
    { id: "cozy-cardigan", label: "Cozy Cardigan", description: "Cream knit cardigan over a pink top", hex: "#F1E2C8" },
    { id: "denim-overalls", label: "Denim Overalls", description: "Soft denim overalls with a striped tee", hex: "#86A6CB" },
    { id: "floral-sundress", label: "Floral Sundress", description: "Pastel floral sundress", hex: "#F2B6C6" },
    { id: "studio-apron", label: "Studio Apron", description: "Sage shop apron over a white blouse", hex: "#A9C3A2" },
]

/** The Hair & Headwear tab shows the five hairstyles plus the Headscarf as one set of six choices. */
export const HAIR_AND_HEADWEAR_CHOICES: readonly AvatarOption[] = [...HAIRSTYLES, HEADWEAR[1]]

/**
 * Planned sprite canvas for Stage 2 (in art pixels). Every layer will share
 * this size and anchor and be shown at a whole-number scale with
 * image-rendering: pixelated. The Stage 1 placeholder uses the same grid.
 */
export const SPRITE_SIZE = { width: 32, height: 48 } as const

// ---------- ids ----------

/** Same rule as convex/model/players.ts isSlug. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_SLUG_LENGTH = 120

export function isOptionId(value: unknown): value is string {
    return typeof value === "string" && value.length > 0 && value.length <= MAX_SLUG_LENGTH && SLUG.test(value)
}

// ---------- state ----------

export interface AvatarAppearance {
    skinTone: string
    /** Always a visible hairstyle, kept while headwear is worn. */
    hairstyle: string
    /** Kept while headwear is worn. */
    hairColor: string
    headwear: HeadwearId
    /** Kept while headwear is off. */
    headwearColor: string
    outfit: string
}

export interface AvatarDraft {
    displayName: string
    appearance: AvatarAppearance
}

export type AppearanceField = keyof AvatarAppearance

export const CATALOG: Record<AppearanceField, readonly AvatarOption[]> = {
    skinTone: SKIN_TONES,
    hairstyle: HAIRSTYLES,
    hairColor: HAIR_COLORS,
    headwear: HEADWEAR,
    headwearColor: HEADSCARF_COLORS,
    outfit: OUTFITS,
}

export const FIELD_LABELS: Record<AppearanceField, string> = {
    skinTone: "Skin tone",
    hairstyle: "Hairstyle",
    hairColor: "Hair color",
    headwear: "Headwear",
    headwearColor: "Headscarf color",
    outfit: "Outfit",
}

export const DEFAULT_APPEARANCE: Readonly<AvatarAppearance> = Object.freeze({
    skinTone: "tone-3",
    hairstyle: "bob",
    hairColor: "dark-brown",
    headwear: "none",
    headwearColor: "rose",
    outfit: "cozy-cardigan",
})

export function defaultAppearance(): AvatarAppearance {
    return { ...DEFAULT_APPEARANCE }
}

export function emptyDraft(): AvatarDraft {
    return { displayName: "", appearance: defaultAppearance() }
}

export function findOption(field: AppearanceField, id: string): AvatarOption | undefined {
    return CATALOG[field].find((o) => o.id === id)
}

export function optionLabel(field: AppearanceField, id: string): string {
    return findOption(field, id)?.label ?? id
}

export function optionHex(field: AppearanceField, id: string): string | undefined {
    const o = findOption(field, id) as ColorOption | undefined
    return o?.hex
}

/** Every field holds an id from its own catalog. */
export function isValidAppearance(a: unknown): a is AvatarAppearance {
    if (!a || typeof a !== "object") return false
    const v = a as Record<string, unknown>
    return (Object.keys(CATALOG) as AppearanceField[]).every((f) => typeof v[f] === "string" && findOption(f, v[f] as string) !== undefined)
}

/** Sets one field. Unknown ids are ignored (returns the same object). */
export function setOption(a: AvatarAppearance, field: AppearanceField, id: string): AvatarAppearance {
    if (a[field] === id || findOption(field, id) === undefined) return a
    return { ...a, [field]: id } as AvatarAppearance
}

/** The choice shown as selected in Hair & Headwear: the Headscarf while it's worn, else the hairstyle. */
export function hairAndHeadwearChoice(a: AvatarAppearance): string {
    return a.headwear === "headscarf" ? "headscarf" : a.hairstyle
}

/**
 * Picks one of the six Hair & Headwear choices.
 * - "headscarf" equips the headscarf and keeps the hairstyle (and hair color).
 * - A hairstyle shows that hairstyle and takes the headscarf off (its color is kept).
 */
export function chooseHairOrHeadwear(a: AvatarAppearance, choice: string): AvatarAppearance {
    if (choice === "headscarf") return a.headwear === "headscarf" ? a : { ...a, headwear: "headscarf" }
    if (findOption("hairstyle", choice) === undefined) return a
    if (a.hairstyle === choice && a.headwear === "none") return a
    return { ...a, hairstyle: choice, headwear: "none" }
}

export function hairIsVisible(a: AvatarAppearance): boolean {
    return a.headwear === "none"
}

export function sameAppearance(a: AvatarAppearance, b: AvatarAppearance): boolean {
    return (Object.keys(CATALOG) as AppearanceField[]).every((f) => a[f] === b[f])
}

export function isDefaultAppearance(a: AvatarAppearance): boolean {
    return sameAppearance(a, DEFAULT_APPEARANCE)
}

/** Restores the starting look. The display name is never touched here. */
export function resetAppearance(draft: AvatarDraft): AvatarDraft {
    return { ...draft, appearance: defaultAppearance() }
}

type Rng = () => number

function pick<T>(list: readonly T[], rng: Rng): T {
    const i = Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)))
    return list[i]
}

/**
 * A random, valid look that differs from the current one. The Headscarf is one
 * of the six Hair & Headwear choices, so it comes up about one time in six.
 * Only the appearance changes: the display name is untouched.
 */
export function randomizeAppearance(current: AvatarAppearance, rng: Rng = Math.random): AvatarAppearance {
    for (let attempt = 0; attempt < 20; attempt++) {
        const choice = pick(HAIR_AND_HEADWEAR_CHOICES, rng).id
        const next: AvatarAppearance = {
            skinTone: pick(SKIN_TONES, rng).id,
            hairstyle: choice === "headscarf" ? pick(HAIRSTYLES, rng).id : choice,
            hairColor: pick(HAIR_COLORS, rng).id,
            headwear: choice === "headscarf" ? "headscarf" : "none",
            headwearColor: pick(HEADSCARF_COLORS, rng).id,
            outfit: pick(OUTFITS, rng).id,
        }
        if (!sameAppearance(next, current)) return next
    }
    // A stuck random source: change the outfit so the button always does something.
    const i = OUTFITS.findIndex((o) => o.id === current.outfit)
    return { ...current, outfit: OUTFITS[(i + 1) % OUTFITS.length].id }
}

export function randomizeDraft(draft: AvatarDraft, rng: Rng = Math.random): AvatarDraft {
    return { ...draft, appearance: randomizeAppearance(draft.appearance, rng) }
}

// ---------- display name ----------

export const DISPLAY_NAME_MAX = 24

/** Control, zero-width and bidi-override characters (same rule as convex/profile.ts). */
function isHiddenOrControl(ch: string): boolean {
    const c = ch.codePointAt(0) ?? 0
    return c < 0x20 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || c === 0xfeff
}

/** Characters as the player sees them (code points), for the counter and the limit. */
export function nameLength(raw: string): number {
    return [...raw].length
}

/** Keeps typing within the limit without splitting an emoji or accented letter. */
export function limitNameInput(raw: string): string {
    const chars = [...raw]
    return chars.length <= DISPLAY_NAME_MAX ? raw : chars.slice(0, DISPLAY_NAME_MAX).join("")
}

export type NameCheck = { ok: true; value: string; error: null } | { ok: false; value: null; error: string }

/** Mirrors convex/profile.ts cleanDisplayName, with player-facing messages. A name is required to save. */
export function validateDisplayName(raw: string): NameCheck {
    const name = raw.normalize("NFC").replace(/\s+/g, " ").trim()
    if (name.length === 0) return { ok: false, value: null, error: "Please choose a display name for your shopkeeper." }
    if ([...name].length > DISPLAY_NAME_MAX) return { ok: false, value: null, error: `Display names can be up to ${DISPLAY_NAME_MAX} characters.` }
    if ([...name].some(isHiddenOrControl)) return { ok: false, value: null, error: "Please remove hidden or special control characters from the name." }
    return { ok: true, value: name, error: null }
}

// ---------- descriptions ----------

export interface SummaryRow {
    key: string
    label: string
    value: string
    hex?: string
    note?: string
}

/** What the preview's summary lists, in order. */
export function describeAppearance(a: AvatarAppearance): SummaryRow[] {
    const rows: SummaryRow[] = [{ key: "skinTone", label: "Skin Tone", value: optionLabel("skinTone", a.skinTone), hex: optionHex("skinTone", a.skinTone) }]
    if (a.headwear === "headscarf") {
        rows.push({ key: "headwear", label: "Headwear", value: "Headscarf, " + optionLabel("headwearColor", a.headwearColor), hex: optionHex("headwearColor", a.headwearColor) })
        rows.push({
            key: "hair",
            label: "Hair",
            value: optionLabel("hairstyle", a.hairstyle) + ", " + optionLabel("hairColor", a.hairColor),
            hex: optionHex("hairColor", a.hairColor),
            note: "Kept under the headscarf",
        })
    } else {
        rows.push({ key: "hair", label: "Hair", value: optionLabel("hairstyle", a.hairstyle) + ", " + optionLabel("hairColor", a.hairColor), hex: optionHex("hairColor", a.hairColor) })
    }
    rows.push({ key: "outfit", label: "Outfit", value: optionLabel("outfit", a.outfit), hex: optionHex("outfit", a.outfit) })
    return rows
}

/** One sentence for the preview's accessible name. */
export function describeForScreenReader(a: AvatarAppearance, displayName: string): string {
    const who = displayName.trim() ? displayName.trim() : "Your shopkeeper"
    const skin = optionLabel("skinTone", a.skinTone).toLowerCase() + " skin"
    const head =
        a.headwear === "headscarf"
            ? "a " + optionLabel("headwearColor", a.headwearColor).toLowerCase() + " headscarf"
            : optionLabel("hairColor", a.hairColor).toLowerCase() + " " + optionLabel("hairstyle", a.hairstyle).toLowerCase() + " hair"
    return `${who}: ${skin}, ${head}, wearing the ${optionLabel("outfit", a.outfit)}.`
}

/** What to announce after a change (live region). */
export function announceChange(before: AvatarAppearance, after: AvatarAppearance): string {
    if (sameAppearance(before, after)) return ""
    if (before.headwear !== after.headwear) {
        return after.headwear === "headscarf"
            ? `Headscarf on, ${optionLabel("headwearColor", after.headwearColor)}. Your ${optionLabel("hairstyle", after.hairstyle)} hairstyle and hair color are kept.`
            : `Headscarf off. Hairstyle: ${optionLabel("hairstyle", after.hairstyle)}, ${optionLabel("hairColor", after.hairColor)}.`
    }
    const changed = (Object.keys(CATALOG) as AppearanceField[]).filter((f) => before[f] !== after[f])
    return changed.map((f) => `${FIELD_LABELS[f]}: ${optionLabel(f, after[f])}.`).join(" ")
}

export function summarizeForAnnouncement(a: AvatarAppearance): string {
    return describeAppearance(a)
        .map((r) => `${r.label}: ${r.value}.`)
        .join(" ")
}

// ---------- saving ----------

export type SaveResult = { status: "saved" } | { status: "unavailable"; message: string } | { status: "error"; message: string }

/** Replaceable save step: AvatarCreator calls it with a validated draft. */
export type AvatarSaveAdapter = (draft: AvatarDraft) => Promise<SaveResult>

export const EXPERIMENTAL_SAVE_MESSAGE = "Saving isn’t available on this experimental branch. Your customized look will remain here until you leave this page."

/** experiments branch: nothing is stored anywhere. */
export const experimentalSaveAdapter: AvatarSaveAdapter = async () => ({ status: "unavailable", message: EXPERIMENTAL_SAVE_MESSAGE })

/**
 * Splits an appearance into what today's Convex avatar schema accepts and the
 * headwear fields it doesn't have yet (see the notes at the top of this file).
 */
export function toConvexAvatarFields(a: AvatarAppearance): {
    supported: { skinTone: string; hairstyle: string; hairColor: string; outfit: string }
    pending: { headwear: HeadwearId; headwearColor: string }
} {
    return {
        supported: { skinTone: a.skinTone, hairstyle: a.hairstyle, hairColor: a.hairColor, outfit: a.outfit },
        pending: { headwear: a.headwear, headwearColor: a.headwearColor },
    }
}
