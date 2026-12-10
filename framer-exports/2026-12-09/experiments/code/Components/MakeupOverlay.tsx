import { useId, type CSSProperties, type ReactNode } from "react"
import { addPropertyControls, ControlType } from "framer"
import { useGame, type Layer } from "../Game/TryOnGameStore.tsx"

/**
 * Transparent 2D makeup layers drawn over Sophie Chen's portrait.
 *
 * Coordinates are in the portrait's own pixel space (1254 × 1254) and were
 * measured from the artwork, so the SVG scales with the portrait frame
 * (square, cover-fit). Sophie's head is tilted about 16°.
 * The artwork underneath is never modified.
 *
 * @framerSupportedLayoutWidth fixed
 * @framerSupportedLayoutHeight fixed
 */
const SIZE = 1254
const TILT = -16

const FACE = {
    cheeks: [
        { cx: 472, cy: 524, rx: 78, ry: 50 },
        { cx: 740, cy: 464, rx: 84, ry: 54 },
    ],
    lips: "M575,617 C594,600 624,586 650,580 C672,576 700,578 716,575 C712,600 694,628 660,638 C630,645 600,633 575,617 Z",
    lipHighlight: { cx: 652, cy: 624, rx: 20, ry: 5 },
    brows: ["M456,391 Q500,369 546,375", "M602,326 Q672,304 746,334"],
    lashes: ["M430,463 C448,442 488,428 532,448", "M638,413 C655,385 700,366 768,362"],
    lashFlicks: ["M432,461 L414,452", "M764,363 L784,352"],
    face: { cx: 612, cy: 500, rx: 196, ry: 214 },
    highlights: [
        { cx: 594, cy: 470, rx: 10, ry: 32 },
        { cx: 500, cy: 494, rx: 32, ry: 14 },
        { cx: 742, cy: 430, rx: 34, ry: 15 },
    ],
}

const strength = (layer: Layer) => layer.intensity / 100

function renderPigment(layer: Layer, ids: Ids): ReactNode {
    const s = strength(layer)
    const fade = { animation: "tryonFadeIn 600ms ease-out" }
    switch (layer.area) {
        case "cheeks":
            return (
                <g key={layer.id} opacity={0.2 + 0.7 * s} style={fade} filter={`url(#${ids.soft})`}>
                    {FACE.cheeks.map((c, i) => (
                        <ellipse key={i} {...c} fill={`url(#${ids.grad}-${layer.id})`} transform={`rotate(${TILT} ${c.cx} ${c.cy})`} />
                    ))}
                </g>
            )
        case "lips": {
            const balm = layer.lipStyle === "balm" ? 0.55 : 1
            if (layer.lipStyle === "liner") {
                return (
                    <path
                        key={layer.id}
                        d={FACE.lips}
                        fill="none"
                        stroke={layer.color}
                        strokeWidth={3 + 4 * s}
                        strokeLinejoin="round"
                        opacity={0.25 + 0.5 * s}
                        filter={`url(#${ids.line})`}
                        style={fade}
                    />
                )
            }
            return (
                <path key={layer.id} d={FACE.lips} fill={layer.color} opacity={(0.16 + 0.46 * s) * balm} filter={`url(#${ids.lip})`} style={fade} />
            )
        }
        case "brows":
            return (
                <g key={layer.id} opacity={0.14 + 0.4 * s} filter={`url(#${ids.line})`} style={fade}>
                    {FACE.brows.map((d, i) => (
                        <path key={i} d={d} fill="none" stroke={layer.color} strokeWidth={9 + 9 * s} strokeLinecap="round" />
                    ))}
                </g>
            )
        case "lashes":
            return (
                <g key={layer.id} opacity={0.35 + 0.5 * s} filter={`url(#${ids.line})`} style={fade}>
                    {[...FACE.lashes, ...FACE.lashFlicks].map((d, i) => (
                        <path key={i} d={d} fill="none" stroke={layer.color} strokeWidth={2.5 + 5 * s} strokeLinecap="round" />
                    ))}
                </g>
            )
        default:
            return null
    }
}

function renderLight(layer: Layer, ids: Ids): ReactNode {
    const s = strength(layer)
    const fade = { animation: "tryonFadeIn 600ms ease-out" }
    if (layer.area === "glow") {
        return (
            <g key={layer.id} style={fade}>
                <ellipse
                    {...FACE.face}
                    fill={`url(#${ids.glow})`}
                    opacity={0.08 + 0.2 * s}
                    transform={`rotate(${TILT} ${FACE.face.cx} ${FACE.face.cy})`}
                />
                <g opacity={0.12 + 0.3 * s} filter={`url(#${ids.soft})`}>
                    {FACE.highlights.map((h, i) => (
                        <ellipse key={i} {...h} fill="#FFFFFF" transform={`rotate(${TILT} ${h.cx} ${h.cy})`} />
                    ))}
                </g>
            </g>
        )
    }
    if (layer.area === "lips" && (layer.glossy || layer.lipStyle === "balm")) {
        const h = FACE.lipHighlight
        return (
            <ellipse
                key={layer.id}
                {...h}
                fill="#FFFFFF"
                opacity={0.2 + 0.35 * s}
                filter={`url(#${ids.lip})`}
                transform={`rotate(${TILT} ${h.cx} ${h.cy})`}
                style={fade}
            />
        )
    }
    return null
}

interface Ids {
    soft: string
    lip: string
    line: string
    glow: string
    grad: string
}

const svgStyle = (blend: CSSProperties["mixBlendMode"]): CSSProperties => ({
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    mixBlendMode: blend,
})

type Preview = "none" | "cheeks" | "lips" | "brows" | "lashes" | "glow" | "all"

// Design-time alignment check only. Ignored as soon as the player applies makeup.
const PREVIEW_LAYERS: Record<Exclude<Preview, "none">, Layer[]> = {
    cheeks: [{ id: -1, productName: "Preview", area: "cheeks", color: "#F08A6C", lipStyle: "tint", glossy: false, intensity: 85 }],
    lips: [{ id: -2, productName: "Preview", area: "lips", color: "#C9566A", lipStyle: "tint", glossy: true, intensity: 85 }],
    brows: [{ id: -3, productName: "Preview", area: "brows", color: "#5A3A2C", lipStyle: "tint", glossy: false, intensity: 85 }],
    lashes: [{ id: -4, productName: "Preview", area: "lashes", color: "#1B1718", lipStyle: "tint", glossy: false, intensity: 85 }],
    glow: [{ id: -5, productName: "Preview", area: "glow", color: "#FFF4EA", lipStyle: "tint", glossy: false, intensity: 85 }],
    all: [],
}
PREVIEW_LAYERS.all = [...PREVIEW_LAYERS.glow, ...PREVIEW_LAYERS.cheeks, ...PREVIEW_LAYERS.brows, ...PREVIEW_LAYERS.lashes, ...PREVIEW_LAYERS.lips]

export default function MakeupOverlay(props: { preview?: Preview; previewIntensity?: number; style?: CSSProperties }) {
    const game = useGame()
    const preview = props.preview ?? "none"
    const previewIntensity = Math.min(100, Math.max(0, props.previewIntensity ?? 85))
    const layers =
        game.layers.length > 0 || preview === "none"
            ? game.layers
            : PREVIEW_LAYERS[preview].map((layer) => ({ ...layer, intensity: previewIntensity }))
    const uid = useId().replace(/:/g, "")
    const ids: Ids = { soft: `soft${uid}`, lip: `lip${uid}`, line: `line${uid}`, glow: `glow${uid}`, grad: `grad${uid}` }

    return (
        <div aria-hidden style={{ position: "relative", width: "100%", height: "100%", pointerEvents: "none", ...props.style }}>
            <style>{"@keyframes tryonFadeIn { from { opacity: 0 } }"}</style>
            {/* Pigments: multiply keeps the artwork's shading and texture visible underneath */}
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="xMidYMid slice" style={svgStyle("multiply")}>
                <defs>
                    <filter id={ids.soft} x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="10" />
                    </filter>
                    <filter id={ids.lip} x="-20%" y="-50%" width="140%" height="200%">
                        <feGaussianBlur stdDeviation="3" />
                    </filter>
                    <filter id={ids.line} x="-20%" y="-50%" width="140%" height="200%">
                        <feGaussianBlur stdDeviation="1.6" />
                    </filter>
                    {layers
                        .filter((l) => l.area === "cheeks")
                        .map((l) => (
                            <radialGradient key={l.id} id={`${ids.grad}-${l.id}`}>
                                <stop offset="0%" stopColor={l.color} stopOpacity={1} />
                                <stop offset="55%" stopColor={l.color} stopOpacity={0.65} />
                                <stop offset="100%" stopColor={l.color} stopOpacity={0} />
                            </radialGradient>
                        ))}
                </defs>
                {layers.map((layer) => renderPigment(layer, ids))}
            </svg>
            {/* Light: glow and gloss highlights */}
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} preserveAspectRatio="xMidYMid slice" style={svgStyle("screen")}>
                <defs>
                    <filter id={`${ids.soft}l`} x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="10" />
                    </filter>
                    <radialGradient id={ids.glow}>
                        <stop offset="0%" stopColor="#FFF6EC" stopOpacity={1} />
                        <stop offset="70%" stopColor="#FFF6EC" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#FFF6EC" stopOpacity={0} />
                    </radialGradient>
                </defs>
                {layers.map((layer) => renderLight(layer, { ...ids, soft: `${ids.soft}l` }))}
            </svg>
        </div>
    )
}

MakeupOverlay.defaultProps = { preview: "none", previewIntensity: 85 }

addPropertyControls(MakeupOverlay, {
    preview: {
        type: ControlType.Enum,
        title: "Preview",
        description: "Design-time alignment check. Keep on None for the live game.",
        options: ["none", "cheeks", "lips", "brows", "lashes", "glow", "all"],
        optionTitles: ["None", "Cheeks", "Lips", "Brows", "Lashes", "Glow", "All"],
        defaultValue: "none",
    },
    previewIntensity: {
        type: ControlType.Number,
        title: "Strength",
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 85,
        hidden: (props: { preview?: Preview }) => (props.preview ?? "none") === "none",
    },
})
