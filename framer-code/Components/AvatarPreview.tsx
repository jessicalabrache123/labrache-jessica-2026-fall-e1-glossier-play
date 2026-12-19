import { type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { motion } from "framer-motion"
import PixelWindow from "./PixelWindow_1.tsx"
import { useMotionPreference } from "../Game/GameSettings_1.tsx"
import {
    DEFAULT_APPEARANCE,
    HAIR_COLORS,
    HAIRSTYLES,
    HEADSCARF_COLORS,
    OUTFITS,
    SKIN_TONES,
    SPRITE_SIZE,
    describeAppearance,
    describeForScreenReader,
    isValidAppearance,
    optionHex,
    type AvatarAppearance,
    type HeadwearId,
} from "../Game/AvatarOptions.tsx"

/**
 * TEMPORARY Stage 1 preview card. A faceless block mannequin (skin, hair or
 * headscarf, outfit colors) on the planned 32 x 48 sprite grid, shown at a
 * whole-number scale, plus the name and a written summary. It is a
 * placeholder, not character art: Stage 2 replaces the stage with layered
 * pixel-art sprites (same grid, image-rendering: pixelated).
 */

const FONT = '"Pixelify Sans", sans-serif'
const OUTLINE = "#3E2430"
const TAUPE = "#6F5A57"

type Rect = [x: number, y: number, w: number, h: number, color: string]

/** Placeholder blocks in sprite pixels (outline first, then fill). */
type Box = [x: number, y: number, w: number, h: number]

/**
 * One merged shape: every outline first, then every fill 1px inside, so
 * overlapping boxes read as a single silhouette.
 */
function silhouette(boxes: Box[], color: string): Rect[] {
    return [
        ...boxes.map(([x, y, w, h]): Rect => [x, y, w, h, OUTLINE]),
        ...boxes.map(([x, y, w, h]): Rect => [x + 1, y + 1, w - 2, h - 2, color]),
    ]
}

/**
 * TEMPORARY block outlines, one per hairstyle, so each choice is visible in
 * the Stage 1 preview. "back" is drawn behind the body and head, "front" over
 * them; each inner list is its own shape. Replaced by the sprite art in Stage 2.
 */
const HAIR_BLOCKS: Record<string, { back: Box[][]; front: Box[][] }> = {
    // chin-length, with a fringe and straight sides
    bob: {
        back: [],
        front: [[[8, 6, 16, 7], [8, 11, 4, 12], [20, 11, 4, 12]]],
    },
    // long hair falling behind the shoulders, with wavy ends
    "long-waves": {
        back: [[[5, 9, 22, 24], [4, 28, 4, 7], [24, 28, 4, 7]]],
        front: [[[8, 6, 16, 7], [8, 11, 4, 17], [20, 11, 4, 17]]],
    },
    // a full, rounded cloud of curls around the head
    curls: {
        back: [[[5, 5, 22, 21], [3, 9, 5, 13], [24, 9, 5, 13], [9, 2, 14, 6]]],
        front: [[[8, 6, 16, 5]]],
    },
    // hair pulled back tight, with a bun on top
    bun: {
        back: [[[12, 1, 8, 7]]],
        front: [[[9, 6, 14, 6], [8, 9, 3, 7], [21, 9, 3, 7]]],
    },
    // two braids hanging in front of the shoulders
    braids: {
        back: [],
        front: [
            [[8, 6, 16, 7], [8, 11, 4, 9], [20, 11, 4, 9]],
            [[7, 19, 5, 4]], [[7, 22, 5, 4]], [[7, 25, 5, 4]], [[8, 28, 4, 4]],
            [[20, 19, 5, 4]], [[20, 22, 5, 4]], [[20, 25, 5, 4]], [[20, 28, 4, 4]],
        ],
    },
}

function mannequin(a: AvatarAppearance): Rect[] {
    const skin = optionHex("skinTone", a.skinTone) ?? "#D9A177"
    const outfit = optionHex("outfit", a.outfit) ?? "#F1E2C8"
    const hair = optionHex("hairColor", a.hairColor) ?? "#4E2F22"
    const scarf = optionHex("headwearColor", a.headwearColor) ?? "#E5A3B5"
    const scarfOn = a.headwear === "headscarf"
    const hairBlocks = HAIR_BLOCKS[a.hairstyle] ?? HAIR_BLOCKS.bob
    const blocks: Rect[] = []
    // hair behind the body (hidden while the headscarf is on)
    if (!scarfOn) for (const shape of hairBlocks.back) blocks.push(...silhouette(shape, hair))
    blocks.push(
        // body (outfit)
        [7, 27, 18, 20, OUTLINE],
        [8, 28, 16, 18, outfit],
        // neck
        [13, 23, 6, 6, OUTLINE],
        [14, 23, 4, 6, skin],
        // head
        [9, 8, 14, 17, OUTLINE],
        [10, 9, 12, 15, skin]
    )
    if (scarfOn) {
        // a simple hood block over the head and shoulders
        blocks.push([7, 5, 18, 26, OUTLINE], [8, 6, 16, 24, scarf], [11, 11, 10, 11, OUTLINE], [12, 12, 8, 9, skin])
    } else {
        for (const shape of hairBlocks.front) blocks.push(...silhouette(shape, hair))
    }
    return blocks
}

interface AvatarPreviewProps {
    appearance?: AvatarAppearance
    displayName?: string
    /** Whole-number pixel scale of the 32 x 48 stage. */
    scale?: number
    /** Side-by-side stage and summary (stacked tablet layout). */
    horizontal?: boolean
    style?: CSSProperties
    // Canvas controls (used when `appearance` isn't passed)
    skinTone?: string
    hairstyle?: string
    hairColor?: string
    headwear?: HeadwearId
    headwearColor?: string
    outfit?: string
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function AvatarPreview(props: AvatarPreviewProps) {
    const { displayName = "", scale: rawScale = 6, horizontal = false, style } = props
    const fromControls = {
        skinTone: props.skinTone ?? DEFAULT_APPEARANCE.skinTone,
        hairstyle: props.hairstyle ?? DEFAULT_APPEARANCE.hairstyle,
        hairColor: props.hairColor ?? DEFAULT_APPEARANCE.hairColor,
        headwear: props.headwear ?? DEFAULT_APPEARANCE.headwear,
        headwearColor: props.headwearColor ?? DEFAULT_APPEARANCE.headwearColor,
        outfit: props.outfit ?? DEFAULT_APPEARANCE.outfit,
    }
    const appearance = props.appearance ?? (isValidAppearance(fromControls) ? fromControls : { ...DEFAULT_APPEARANCE })
    const scale = Math.max(1, Math.round(rawScale))
    const { reduceMotion } = useMotionPreference()
    const name = displayName.trim()
    const rows = describeAppearance(appearance)

    const stage = (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, flexShrink: 0 }}>
            <div
                style={{
                    position: "relative",
                    padding: scale * 3,
                    background: "#F8E0E3",
                    border: "3px dashed rgba(62,36,48,0.45)",
                    borderRadius: 12,
                    imageRendering: "pixelated",
                }}
            >
                <span
                    style={{
                        position: "absolute",
                        top: 6,
                        left: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: OUTLINE,
                        background: "#FBF6F4",
                        border: "2px solid " + OUTLINE,
                        borderRadius: 6,
                        padding: "1px 6px",
                        zIndex: 1,
                    }}
                >
                    Temporary preview
                </span>
                <motion.div
                    role="img"
                    aria-label={describeForScreenReader(appearance, name)}
                    data-testid="avatar-stage"
                    data-reduce-motion={reduceMotion ? "true" : "false"}
                    animate={reduceMotion ? { y: 0 } : { y: [0, -scale, 0] }}
                    transition={reduceMotion ? { duration: 0 } : { duration: 2.4, repeat: Infinity, ease: (t: number) => (t < 0.5 ? 0 : 1) }}
                    style={{ position: "relative", width: SPRITE_SIZE.width * scale, height: SPRITE_SIZE.height * scale }}
                >
                    {mannequin(appearance).map(([x, y, w, h, color], i) => (
                        <span key={i} aria-hidden="true" style={{ position: "absolute", left: x * scale, top: y * scale, width: w * scale, height: h * scale, background: color }} />
                    ))}
                </motion.div>
            </div>
        </div>
    )

    const details = (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0, width: "100%" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: horizontal ? "flex-start" : "center", textAlign: horizontal ? "left" : "center" }}>
                <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: TAUPE }}>Display name</span>
                <p data-testid="preview-name" style={{ margin: 0, fontSize: 22, fontWeight: 700, lineHeight: 1.25, color: name ? OUTLINE : TAUPE, overflowWrap: "anywhere" }}>
                    {name || "Unnamed Shopkeeper"}
                </p>
            </div>
            <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: 8, padding: "12px 0 0", borderTop: "2px dashed #EBA8B8" }}>
                {rows.map((r) => (
                    <div key={r.key} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                        <span aria-hidden="true" style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, background: r.hex, border: "3px solid " + OUTLINE, borderRadius: 5, boxSizing: "border-box" }} />
                        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 6, minWidth: 0 }}>
                            <dt style={{ fontSize: 14, fontWeight: 600, color: OUTLINE }}>{r.label}:</dt>
                            <dd style={{ margin: 0, fontSize: 14, color: "#1B1718" }}>
                                {r.value}
                                {r.note ? <span style={{ color: TAUPE }}> ({r.note})</span> : null}
                            </dd>
                        </div>
                    </div>
                ))}
            </dl>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: TAUPE }}>Placeholder only: your pixel-art character arrives in a later update.</p>
        </div>
    )

    return (
        <PixelWindow title="Preview" style={{ width: "100%", fontVariantLigatures: "none", ...style }} bodyStyle={{ padding: horizontal ? "18px" : "20px 18px 18px" }}>
            <div style={{ display: "flex", flexDirection: horizontal ? "row" : "column", alignItems: horizontal ? "flex-start" : "center", gap: horizontal ? 20 : 16, fontFamily: FONT }}>
                {stage}
                {details}
            </div>
        </PixelWindow>
    )
}

AvatarPreview.defaultProps = { scale: 6, displayName: "", horizontal: false }

const ids = (list: readonly { id: string }[]) => list.map((o) => o.id)
const titles = (list: readonly { label: string }[]) => list.map((o) => o.label)

addPropertyControls(AvatarPreview, {
    displayName: { type: ControlType.String, title: "Name", defaultValue: "" },
    scale: { type: ControlType.Number, title: "Scale", defaultValue: 6, min: 2, max: 8, step: 1, displayStepper: true },
    horizontal: { type: ControlType.Boolean, title: "Side by side", defaultValue: false },
    skinTone: { type: ControlType.Enum, title: "Skin", options: ids(SKIN_TONES), optionTitles: titles(SKIN_TONES), defaultValue: DEFAULT_APPEARANCE.skinTone },
    hairstyle: { type: ControlType.Enum, title: "Hairstyle", options: ids(HAIRSTYLES), optionTitles: titles(HAIRSTYLES), defaultValue: DEFAULT_APPEARANCE.hairstyle },
    hairColor: { type: ControlType.Enum, title: "Hair color", options: ids(HAIR_COLORS), optionTitles: titles(HAIR_COLORS), defaultValue: DEFAULT_APPEARANCE.hairColor },
    headwear: { type: ControlType.Enum, title: "Headwear", options: ["none", "headscarf"], optionTitles: ["None", "Headscarf"], defaultValue: "none" },
    headwearColor: { type: ControlType.Enum, title: "Scarf color", options: ids(HEADSCARF_COLORS), optionTitles: titles(HEADSCARF_COLORS), defaultValue: DEFAULT_APPEARANCE.headwearColor },
    outfit: { type: ControlType.Enum, title: "Outfit", options: ids(OUTFITS), optionTitles: titles(OUTFITS), defaultValue: DEFAULT_APPEARANCE.outfit },
})
