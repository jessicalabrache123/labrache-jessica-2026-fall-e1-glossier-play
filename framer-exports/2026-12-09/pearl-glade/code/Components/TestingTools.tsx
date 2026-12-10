import { useEffect, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"
import PixelButton from "./PixelButton.tsx"
import ConfirmPrompt from "./ConfirmPrompt.tsx"
import StatusCard, { StatusList, StatusNotice, StatusRow } from "./StatusCard.tsx"
import { restartTutorial } from "../Game/StoreProgress.tsx"
import { progressLink } from "../Game/ProgressSync.tsx"
import { useRewardSync } from "../Game/RewardSync.tsx"
import {
    devToolsAvailability,
    grantTestCoins,
    MAX_TEST_COINS,
    resetRecommendations,
    startFresh,
    TEST_COIN_AMOUNTS,
    unsavedChanges,
    type DevResult,
    type DevToolsAvailability,
} from "../Game/DevTools.tsx"

interface TestingToolsProps {
    /** "live" talks to Convex in Preview; the others are fixed samples for the design board. */
    preview: "live" | "enabled" | "disabled"
    style?: CSSProperties
}

const MUTED = "#6F5A57"
const GOOD = "#2F6B3F"
const BAD = "#B32436"
const eyebrow: CSSProperties = { margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: MUTED }
const text: CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.45, color: MUTED }
const buttons: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 10 }
const group: CSSProperties = { display: "flex", flexDirection: "column", gap: 8, paddingTop: 12, borderTop: "1px dashed #EBA8B8" }

type Confirming = null | "tutorial" | "recommendations" | "fresh"

const REASON: Record<string, string> = {
    "wrong-deployment": "This isn’t the development deployment, so the server refuses every testing action.",
    "setting-off": "DEV_TEST_TOOLS isn’t enabled on this deployment, so the server refuses every testing action.",
}

/**
 * Development testing tools for /convex-check: test coins, tutorial and
 * recommendation resets, and Start Fresh. The server (convex/devTools.ts)
 * refuses outside the development deployment and only touches the signed-in
 * player; hiding this card is not the protection.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function TestingTools(props: TestingToolsProps) {
    const isLive =
        props.preview === "live" &&
        typeof window !== "undefined" &&
        RenderTarget.current() !== RenderTarget.canvas &&
        RenderTarget.current() !== RenderTarget.thumbnail &&
        !window.location.hostname.endsWith(".invalid")
    const sync = useRewardSync()
    const [availability, setAvailability] = useState<DevToolsAvailability | null>(null)
    const [checkError, setCheckError] = useState<string | null>(null)
    const [busy, setBusy] = useState<string | null>(null)
    const [result, setResult] = useState<DevResult | null>(null)
    const [confirming, setConfirming] = useState<Confirming>(null)

    useEffect(() => {
        if (!isLive) return
        let alive = true
        void devToolsAvailability().then((r) => {
            if (!alive) return
            setAvailability(r.value)
            setCheckError(r.message)
        })
        return () => {
            alive = false
        }
    }, [isLive])

    const sample = props.preview === "enabled" ? { enabled: true, reason: null } : props.preview === "disabled" ? { enabled: false, reason: "setting-off" as const } : null
    const avail = isLive ? availability : sample
    const enabled = avail?.enabled === true
    const ledger = isLive ? sync.ledger : null
    const balance = isLive ? (ledger ? ledger.balance : null) : 125
    const testCoins = isLive ? (ledger ? ledger.testCoins : null) : 100
    const pending = isLive ? unsavedChanges() : 0
    const canAct = enabled && isLive && !busy

    const act = async (name: string, fn: () => Promise<DevResult>) => {
        setBusy(name)
        setResult(null)
        setConfirming(null)
        try {
            setResult(await fn())
        } finally {
            setBusy(null)
        }
    }

    const statusLabel = !isLive && props.preview === "live" ? "Sample on the canvas" : avail === null ? (checkError ? "Couldn’t check" : "Checking…") : enabled ? "Enabled on the development deployment" : "Turned off"
    const statusColor = avail === null ? MUTED : enabled ? GOOD : BAD

    const confirmBox = (what: Confirming, message: string, yes: string, run: () => void) =>
        confirming === what ? <ConfirmPrompt tone="danger" message={message} confirmLabel={yes} disabled={!canAct || pending > 0} onConfirm={run} onCancel={() => setConfirming(null)} /> : null

    return (
        <StatusCard title="Testing tools" tag="dev deployment only" statusLabel={statusLabel} statusColor={statusColor} style={props.style}>
            <p style={text}>For playtesting only. Every action changes only your own test player, and the server refuses it anywhere but the Convex development deployment.</p>
            {avail && !avail.enabled ? <StatusNotice error>{REASON[avail.reason ?? ""] ?? "Testing tools are turned off."}</StatusNotice> : null}
            {checkError ? <StatusNotice error>{checkError}</StatusNotice> : null}

            <StatusList>
                <StatusRow label="Saved balance" value={balance === null ? "…" : balance + " coins"} />
                <StatusRow label="Test coins added" value={testCoins === null ? "…" : testCoins + " of " + MAX_TEST_COINS.toLocaleString("en-US")} />
            </StatusList>

            <div style={group}>
                <p style={eyebrow}>Add test coins</p>
                <div style={buttons}>
                    {TEST_COIN_AMOUNTS.map((amount) => (
                        <PixelButton
                            key={amount}
                            variant="secondary"
                            label={busy === "grant-" + amount ? "Adding…" : "+" + amount + " coins"}
                            ariaLabel={"Add " + amount + " test coins"}
                            disabled={!canAct}
                            onClick={() => void act("grant-" + amount, () => grantTestCoins(amount))}
                        />
                    ))}
                </div>
                <p style={text}>Counted in your saved balance (the Supplies Shop and Store Ledger use it) and labeled as development test coins. Customer rewards don’t change.</p>
            </div>

            <div style={group}>
                <p style={eyebrow}>Reset tutorial</p>
                <p style={text}>Clears completed steps, your place in the tutorial and the accepted customer request. Coins, supplies, ingredients, the garden and room unlocks stay.</p>
                {confirming !== "tutorial" ? (
                    <div style={buttons}>
                        <PixelButton variant="secondary" label="Reset tutorial…" disabled={!canAct} onClick={() => setConfirming("tutorial")} />
                    </div>
                ) : null}
                {confirmBox("tutorial", "Reset the tutorial for this test player?", "Yes, reset tutorial", () => {
                    setConfirming(null)
                    if (progressLink().localOnly) {
                        setResult({ ok: false, status: "local-only", message: "This tab isn’t linked to your saved game (older local progress). Open /convex-check in a new tab and try again." })
                        return
                    }
                    restartTutorial()
                    setResult({ ok: true, status: "reset", message: "Tutorial reset. It’s saved to your account; replay it from the Flagship Store." })
                })}
            </div>

            <div style={group}>
                <p style={eyebrow}>Reset customer recommendations</p>
                <p style={text}>Clears your recommendation history and the accepted request so you can replay requests. Rewards already paid stay paid (a replay earns 0 coins), and completed requests and unlocks stay.</p>
                {confirming !== "recommendations" ? (
                    <div style={buttons}>
                        <PixelButton variant="secondary" label="Reset recommendations…" disabled={!canAct} onClick={() => setConfirming("recommendations")} />
                    </div>
                ) : null}
                {confirmBox("recommendations", "Clear this test player’s recommendation history? The page reloads afterwards.", "Yes, reset recommendations", () => void act("recommendations", resetRecommendations))}
            </div>

            <div style={group}>
                <p style={eyebrow}>Start fresh</p>
                <p style={text}>Resets this test player to a new game: tutorial, requests, recommendations, coins (including test coins), purchases, supplies, the garden, ingredients and Pigment Bench creations. Keeps your sign-in, display name and avatar. Other players are never affected.</p>
                {confirming !== "fresh" ? (
                    <div style={buttons}>
                        <PixelButton variant="secondary" label={busy === "fresh" ? "Starting fresh…" : "Start fresh…"} disabled={!canAct} onClick={() => setConfirming("fresh")} />
                    </div>
                ) : null}
                {confirmBox(
                    "fresh",
                    "This permanently erases this test player’s progress, coins, supplies, garden, ingredients and creations. It can’t be undone. The page reloads afterwards.",
                    "Yes, start fresh",
                    () => void act("fresh", startFresh)
                )}
            </div>

            {pending > 0 ? <StatusNotice>Waiting for {pending} unsaved change(s) to reach your saved game before a reset…</StatusNotice> : null}
            {result ? (
                <StatusNotice error={!result.ok} role="status">
                    {result.message}
                </StatusNotice>
            ) : null}
            <p style={text}>Other open tabs keep showing old numbers until you reload them.</p>
        </StatusCard>
    )
}

TestingTools.defaultProps = { preview: "live" }

addPropertyControls(TestingTools, {
    preview: { type: ControlType.Enum, title: "Preview", options: ["live", "enabled", "disabled"], optionTitles: ["Live", "Enabled", "Turned off"], defaultValue: "live" },
})
