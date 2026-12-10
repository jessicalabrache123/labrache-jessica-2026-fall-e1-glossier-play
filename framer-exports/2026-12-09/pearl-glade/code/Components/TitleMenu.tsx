import { useId, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType } from "framer"
import { motion } from "framer-motion"
import PixelButton from "./PixelButton.tsx"
import PixelWindow, { PixelDialog } from "./PixelWindow.tsx"
import { CONTINUE_PATH, NEW_GAME_PATH, titleMenuState, useTitleStatus, type TitlePreview } from "../Game/TitleStatus.tsx"
import { setReduceMotion, useMotionPreference } from "../Game/GameSettings.tsx"

/**
 * Home / title screen main menu: New Game, Continue Game, Settings, How to
 * Play, Credits. Reads the saved-game status without creating or changing
 * anything (Game/TitleStatus.tsx). New Game never resets a save: a returning
 * player is offered Continue Game instead.
 */

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const TAUPE = "#6F5A57"
const OUTLINE = "#3E2430"

type Panel = null | "new-game" | "settings" | "how-to-play" | "credits"

interface TitleMenuProps {
    layout: "wide" | "stacked"
    preview: TitlePreview
    style?: CSSProperties
}

const text: CSSProperties = { margin: 0, fontFamily: FONT, fontSize: 15, lineHeight: 1.5, color: INK }
const secondaryPadding: CSSProperties = { padding: "11px 10px" }

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function TitleMenu(props: TitleMenuProps) {
    const { layout = "wide", preview = "auto", style } = props
    const load = useTitleStatus(preview)
    const menu = titleMenuState(load)
    const motionPref = useMotionPreference()
    const [panel, setPanel] = useState<Panel>(null)
    const noteId = useId()
    const close = () => setPanel(null)
    const stacked = layout === "stacked"

    const newGameButton =
        menu.newGame === "start" ? (
            <PixelButton variant="primary" label="New Game" href={NEW_GAME_PATH} fullWidth />
        ) : (
            <PixelButton
                variant={menu.continueIsPrimary ? "secondary" : "primary"}
                label="New Game"
                fullWidth
                disabled={menu.newGame === "wait"}
                onClick={() => setPanel("new-game")}
            />
        )
    const continueButton = menu.continueEnabled ? (
        <PixelButton variant="primary" label="Continue Game" href={CONTINUE_PATH} fullWidth />
    ) : (
        <PixelButton variant="primary" label="Continue Game" disabled describedBy={noteId} fullWidth />
    )

    return (
        <motion.div
            initial={motionPref.reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={motionPref.reduceMotion ? { duration: 0 } : { duration: 0.45, delay: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            style={{ width: "100%", ...style }}
        >
            <PixelWindow title="Main Menu" style={{ width: "100%" }} bodyStyle={{ padding: stacked ? "16px" : "18px 20px 20px" }}>
                <nav aria-label="Main menu" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {menu.continueIsPrimary ? continueButton : newGameButton}
                    {menu.continueIsPrimary ? newGameButton : continueButton}
                    <p id={noteId} role="status" style={{ ...text, fontSize: 14, color: TAUPE, textAlign: "center", minHeight: 21 }}>
                        {menu.note}
                    </p>
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns: stacked ? "1fr" : "repeat(3, minmax(0, 1fr))",
                            gap: 10,
                            paddingTop: 12,
                            borderTop: "2px dashed #EBA8B8",
                        }}
                    >
                        <PixelButton variant="secondary" label="Settings" fullWidth style={secondaryPadding} onClick={() => setPanel("settings")} />
                        <PixelButton variant="secondary" label="How to Play" fullWidth style={secondaryPadding} onClick={() => setPanel("how-to-play")} />
                        <PixelButton variant="secondary" label="Credits" fullWidth style={secondaryPadding} onClick={() => setPanel("credits")} />
                    </div>
                </nav>
            </PixelWindow>

            <PixelDialog open={panel === "new-game"} title="Saved Game Found" onClose={close} role="alertdialog" maxWidth={420}>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <p style={text}>
                        {menu.newGame === "confirm-unknown"
                            ? "We couldn’t check whether this browser has a saved game. To keep any progress safe, choose Continue Game."
                            : "This browser already has a saved game. Your progress is safe: choose Continue Game to pick up where you left off."}
                    </p>
                    {menu.lastPlayedAt !== null ? <p style={{ ...text, fontSize: 14, color: TAUPE }}>{menu.note}</p> : null}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                        <PixelButton variant="primary" label="Continue Game" href={CONTINUE_PATH} />
                        <PixelButton variant="secondary" label="Cancel" onClick={close} />
                    </div>
                </div>
            </PixelDialog>

            <PixelDialog open={panel === "settings"} title="Settings" onClose={close} maxWidth={420}>
                <SettingsBody pref={motionPref} onDone={close} />
            </PixelDialog>

            <PixelDialog open={panel === "how-to-play"} title="How to Play" onClose={close} maxWidth={500}>
                <HowToPlayBody onDone={close} />
            </PixelDialog>

            <PixelDialog open={panel === "credits"} title="Credits" onClose={close} maxWidth={440}>
                <CreditsBody onDone={close} />
            </PixelDialog>
        </motion.div>
    )
}

TitleMenu.defaultProps = { layout: "wide", preview: "auto" }

addPropertyControls(TitleMenu, {
    layout: { type: ControlType.Enum, title: "Layout", options: ["wide", "stacked"], optionTitles: ["Wide", "Stacked"], defaultValue: "wide", displaySegmentedControl: true },
    preview: {
        type: ControlType.Enum,
        title: "State",
        options: ["auto", "new", "returning"],
        optionTitles: ["Live save", "New player", "Returning"],
        defaultValue: "auto",
    },
})

// ---------- panels ----------

function SettingsBody(props: { pref: ReturnType<typeof useMotionPreference>; onDone: () => void }) {
    const { pref, onDone } = props
    const labelId = useId()
    const descId = useId()
    const on = pref.reduceMotion
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span id={labelId} style={{ ...text, fontSize: 17, fontWeight: 600, color: OUTLINE }}>
                    Reduce Motion
                </span>
                <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-labelledby={labelId}
                    aria-describedby={descId}
                    className="gp-pixel-button"
                    onClick={() => setReduceMotion(!on)}
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        minHeight: 44,
                        padding: "6px 10px 6px 6px",
                        cursor: "pointer",
                        fontFamily: FONT,
                        fontSize: 15,
                        fontWeight: 600,
                        color: OUTLINE,
                        background: on ? "#EBA8B8" : "#FBF6F4",
                        border: "3px solid " + OUTLINE,
                        borderRadius: 10,
                        boxShadow: "inset 0px 3px 0px rgba(255,255,255,0.6), 0px 3px 0px " + OUTLINE,
                    }}
                >
                    <span
                        aria-hidden="true"
                        style={{
                            display: "inline-flex",
                            justifyContent: on ? "flex-end" : "flex-start",
                            width: 40,
                            height: 22,
                            padding: 2,
                            boxSizing: "border-box",
                            background: on ? "#B32436" : "#F8E0E3",
                            border: "2px solid " + OUTLINE,
                            borderRadius: 6,
                        }}
                    >
                        <span style={{ width: 14, height: 14, background: "#FBF6F4", border: "2px solid " + OUTLINE, borderRadius: 3, boxSizing: "border-box" }} />
                    </span>
                    {on ? "On" : "Off"}
                </button>
            </div>
            <p id={descId} style={{ ...text, fontSize: 14, color: TAUPE }}>
                Turns off the floating logo and slide-in menu on the title screen.
            </p>
            <p style={{ ...text, fontSize: 14, color: TAUPE }}>
                {pref.setting === null
                    ? "Following your device’s reduce-motion setting (" + (pref.system ? "On" : "Off") + ")."
                    : "Saved for this browser."}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <PixelButton variant="primary" label="Done" onClick={onDone} />
                {pref.setting !== null ? <PixelButton variant="secondary" label="Use device setting" onClick={() => setReduceMotion(null)} /> : null}
            </div>
        </div>
    )
}

const STEPS: Array<[string, string]> = [
    ["Explore the Flagship Store.", "It’s your home base. Click or tap the service bell, product shelf and makeup station to use them."],
    ["Help customers.", "Read each customer’s request, try products at the Makeup Station, then recommend the look that fits."],
    ["Earn coins and buy supplies.", "Good recommendations earn coins. Spend them in the Supplies Shop."],
    ["Grow ingredients.", "Plant seeds in the Garden Studio, water them until they bloom, then harvest."],
    ["Formulate your own makeup.", "At the Pigment Bench, turn harvested pigment into cheek and lip tints for your collection."],
]

function HowToPlayBody(props: { onDone: () => void }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p style={text}>Run a cozy little beauty shop, one customer at a time.</p>
            <ol style={{ margin: 0, paddingLeft: 22, display: "flex", flexDirection: "column", gap: 10 }}>
                {STEPS.map(([lead, rest]) => (
                    <li key={lead} style={{ ...text, paddingLeft: 4 }}>
                        <strong style={{ fontWeight: 600, color: OUTLINE }}>{lead}</strong> {rest}
                    </li>
                ))}
            </ol>
            <p style={{ ...text, fontSize: 14, color: TAUPE }}>
                New here? Tutorial cards in the store guide your first customer. Menus also work with a keyboard: Tab to move, Enter to choose, Esc to close.
            </p>
            <div>
                <PixelButton variant="primary" label="Got it" onClick={props.onDone} />
            </div>
        </div>
    )
}

function CreditsBody(props: { onDone: () => void }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={text}>
                Created and designed by <strong style={{ fontWeight: 600, color: OUTLINE }}>Jessica Wu</strong>.
            </p>
            <p style={text}>Pixel-art assets created with AI assistance and curated for this project.</p>
            <p style={{ ...text, fontSize: 14, color: TAUPE }}>
                Glossier Play is an independent educational concept project and is not affiliated with or endorsed by Glossier.
            </p>
            <div>
                <PixelButton variant="primary" label="Close" onClick={props.onDone} />
            </div>
        </div>
    )
}
