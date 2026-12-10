import { useEffect, type CSSProperties } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"
import PixelButton from "./PixelButton.tsx"
import StatusCard, { StatusList, StatusNotice, StatusRow as Row } from "./StatusCard.tsx"
import {
    CONVEX_ENVIRONMENT,
    connect,
    forgetIdentity,
    recheck,
    runIsolationCheck,
    shortId,
    useConvexConnection,
    type ConvexConnectionState,
} from "../Game/ConvexConnection.tsx"

interface ConvexStatusProps {
    /** "live" connects to Convex; the others show a fixed sample for the design board. */
    preview: "live" | "connected" | "connecting" | "error"
    showTools: boolean
    style?: CSSProperties
}

const MUTED = "#6F5A57"
const GOOD = "#2F6B3F"
const BAD = "#B32436"

const SAMPLE: Record<Exclude<ConvexStatusProps["preview"], "live">, ConvexConnectionState> = {
    connected: {
        phase: "connected", storage: "local", origin: "https://example.framer.app", userId: "k57abc0000000000wxyz", identitySource: "stored",
        save: { playerId: "j97abc0000000000p1ay", saveId: "m17abc0000000000sav3", isAnonymous: true, playerCreatedAt: 0, saveCreatedAt: 0, lastPlayedAt: 0, schemaVersion: 1 },
        saveCreated: false, error: null, lastCheckedAt: 0, isolation: { at: 0, passed: true, detail: "A second identity saw no save, then got its own separate one." }, isolationRunning: false,
    },
    connecting: { phase: "connecting", storage: "local", origin: "", userId: null, identitySource: null, save: null, saveCreated: null, error: null, lastCheckedAt: null, isolation: null, isolationRunning: false },
    error: { phase: "error", storage: "memory", origin: "", userId: null, identitySource: null, save: null, saveCreated: null, error: "Network error: couldn't reach Convex", lastCheckedAt: null, isolation: null, isolationRunning: false },
}

const PHASE_LABEL: Record<ConvexConnectionState["phase"], string> = {
    idle: "Not connected",
    connecting: "Connecting…",
    connected: "Connected",
    error: "Connection problem",
}

const SOURCE_LABEL = { new: "New identity created", stored: "Same identity (saved token)", refreshed: "Same identity (token refreshed)" } as const


/**
 * Pixel status card for the Convex connection test (/convex-check).
 * In "live" mode it signs in anonymously and loads this identity's save.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ConvexStatus(props: ConvexStatusProps) {
    const live = useConvexConnection()
    // Only Preview and the live site connect. The canvas and Framer's screenshot renderer show a sample instead.
    const isLive =
        props.preview === "live" &&
        RenderTarget.current() !== RenderTarget.canvas &&
        RenderTarget.current() !== RenderTarget.thumbnail &&
        !(typeof window !== "undefined" && window.location.hostname.endsWith(".invalid"))
    const s = isLive ? live : SAMPLE[props.preview === "live" ? "connecting" : props.preview]

    useEffect(() => {
        if (isLive) void connect()
    }, [isLive])

    const dot = s.phase === "connected" ? GOOD : s.phase === "error" ? BAD : MUTED
    const busy = s.phase === "connecting" || s.isolationRunning

    return (
        <StatusCard title="Convex connection" tag={CONVEX_ENVIRONMENT} ariaLabel="Convex connection status" statusLabel={PHASE_LABEL[s.phase]} statusColor={dot} style={props.style}>
            {!isLive && props.preview === "live" && <p style={{ margin: 0, fontSize: 13, color: MUTED }}>Sample on the canvas. Open Preview to connect.</p>}

            <StatusList>
                <Row label="Identity" value={s.identitySource ? SOURCE_LABEL[s.identitySource] : "—"} />
                <Row label="User" value={shortId(s.userId)} mono />
                <Row label="Player" value={shortId(s.save?.playerId)} mono />
                <Row label="Save" value={s.save ? `${shortId(s.save.saveId)}${s.saveCreated ? " (new)" : ""}` : "—"} mono />
                <Row label="Anonymous" value={s.save ? (s.save.isAnonymous ? "Yes" : "No") : "—"} />
                <Row label="Token storage" value={s.storage === "local" ? "This browser (localStorage)" : "Memory only, lost on reload"} />
                {s.origin && <Row label="Origin" value={s.origin} mono />}
            </StatusList>

            {s.error && (
                <StatusNotice error={s.phase === "error"} role="alert">
                    {s.error}
                </StatusNotice>
            )}

            {s.isolation && (
                <p style={{ margin: 0, fontSize: 14, color: s.isolation.passed ? GOOD : BAD }}>
                    Isolation check: {s.isolation.passed ? "passed" : "failed"}. {s.isolation.detail}
                </p>
            )}

            {props.showTools && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    <PixelButton variant="primary" label={s.phase === "error" ? "Try again" : "Reconnect"} disabled={busy || !isLive} onClick={() => void connect()} />
                    <PixelButton variant="secondary" label="Re-read save" disabled={busy || !isLive || !s.save} onClick={() => void recheck()} />
                    <PixelButton variant="secondary" label={s.isolationRunning ? "Checking…" : "Check isolation"} disabled={busy || !isLive || !s.save} onClick={() => void runIsolationCheck()} />
                    <PixelButton variant="small" label="Forget this identity" disabled={busy || !isLive} onClick={() => void forgetIdentity()} />
                </div>
            )}
        </StatusCard>
    )
}

ConvexStatus.defaultProps = { preview: "live", showTools: true }

addPropertyControls(ConvexStatus, {
    preview: {
        type: ControlType.Enum,
        title: "Preview",
        options: ["live", "connected", "connecting", "error"],
        optionTitles: ["Live", "Connected", "Connecting", "Error"],
        defaultValue: "live",
    },
    showTools: { type: ControlType.Boolean, title: "Test tools", defaultValue: true },
})
