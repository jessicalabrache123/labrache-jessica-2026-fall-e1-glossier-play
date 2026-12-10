import type { CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import type { GardenStage } from "../Game/StoreProgress.tsx"

interface GardenPlantProps {
    stage: GardenStage
    size: number
    style?: CSSProperties
}

const SOIL = "#6B4436"
const SOIL_DARK = "#4E2F25"
const SEED = "#C9A27A"
const STEM = "#5E8C4A"
const LEAF = "#7FB069"
const LEAF_DARK = "#4F7A3D"
const PETAL = "#EBA8B8"
const PETAL_DARK = "#D97F96"
const CENTER = "#F2C94C"

type Px = [number, number, number, number, string]

function soil(): Px[] {
    return [
        [7, 22, 18, 1, SOIL],
        [5, 23, 22, 1, SOIL],
        [5, 24, 22, 1, SOIL_DARK],
    ]
}

function stem(top: number): Px[] {
    return [[15, top, 2, 22 - top, STEM]]
}

function leaf(x: number, y: number, dir: 1 | -1): Px[] {
    const at = (dx: number) => (dir === 1 ? x + dx : x - dx - 1)
    return [
        [Math.min(at(0), at(2)), y, 3, 1, LEAF],
        [Math.min(at(1), at(4)), y - 1, 4, 1, LEAF],
        [Math.min(at(2), at(4)), y - 2, 3, 1, LEAF_DARK],
    ]
}

function flower(cx: number, cy: number): Px[] {
    return [
        [cx - 1, cy - 3, 3, 2, PETAL],
        [cx - 1, cy + 2, 3, 2, PETAL_DARK],
        [cx - 3, cy - 1, 2, 3, PETAL],
        [cx + 2, cy - 1, 2, 3, PETAL_DARK],
        [cx - 2, cy - 2, 1, 1, PETAL],
        [cx + 2, cy - 2, 1, 1, PETAL],
        [cx - 2, cy + 2, 1, 1, PETAL_DARK],
        [cx + 2, cy + 2, 1, 1, PETAL_DARK],
        [cx - 1, cy - 1, 3, 3, CENTER],
    ]
}

/** Deterministic pixel art for each garden stage (no AI, no randomness). */
export function plantPixels(stage: GardenStage): Px[] {
    switch (stage) {
        case "planted":
            return [...soil(), [10, 23, 1, 1, SEED], [15, 22, 1, 1, SEED], [20, 23, 1, 1, SEED], [13, 21, 1, 1, SEED], [18, 21, 1, 1, SEED]]
        case "sprout":
            return [...soil(), ...stem(19), ...leaf(17, 20, 1), ...leaf(15, 21, -1)]
        case "bud":
            return [...soil(), ...stem(11), ...leaf(17, 20, 1), ...leaf(15, 18, -1), ...leaf(17, 15, 1), [14, 8, 4, 3, PETAL_DARK], [15, 7, 2, 1, PETAL], [15, 11, 2, 1, LEAF_DARK]]
        case "bloom":
            return [
                ...soil(),
                ...stem(9),
                [9, 13, 2, 9, STEM],
                [21, 12, 2, 10, STEM],
                [11, 16, 4, 1, STEM],
                [17, 15, 4, 1, STEM],
                ...leaf(17, 21, 1),
                ...leaf(15, 19, -1),
                ...leaf(23, 18, 1),
                ...leaf(9, 19, -1),
                ...flower(16, 7),
                ...flower(10, 11),
                ...flower(22, 10),
            ]
        default:
            return soil().slice(0, 0)
    }
}

/**
 * The growing plant in the Garden Studio pot: planted soil → sprout → bud → bloom.
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight fixed
 */
export default function GardenPlant(props: GardenPlantProps) {
    const { stage, size, style } = props
    const pixels = plantPixels(stage)
    return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden style={{ display: "block", overflow: "visible", ...style }}>
            {pixels.map(([x, y, w, h, fill], i) => (
                <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
            ))}
        </svg>
    )
}

GardenPlant.defaultProps = { stage: "bloom", size: 160 }

addPropertyControls(GardenPlant, {
    stage: { type: ControlType.Enum, title: "Stage", options: ["empty", "prepared", "planted", "sprout", "bud", "bloom"], defaultValue: "bloom" },
    size: { type: ControlType.Number, title: "Size", defaultValue: 160, min: 32, max: 480, step: 1 },
})
