import { useEffect, type CSSProperties } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"
import PixelButton from "./PixelButton.tsx"
import { useProgress } from "../Game/StoreProgress.tsx"
import { refreshServerProgress, useProgressSync, type ProgressSyncState } from "../Game/ProgressSync.tsx"
import { loadMyProfile, useMyProfile } from "../Game/PlayerProfile.tsx"

interface ProgressStatusProps {
    /** "live" reads the real saved progress; the others show fixed samples for the design board. */
    preview: "live" | "synced" | "local-only" | "offline"
    style?: CSSProperties
}

const FONT = '"Pixelify Sans", sans-serif'
const INK = "#1B1718"
const MUTED = "#6F5A57"
const OUTLINE = "#3E2430"
const CARD = "#FBF6F4"
const PANEL = "#F8E0E3"
const GOOD = "#2F6B3F"
const BAD = "#B32436"

const SAMPLE_SERVER = {
    completedSteps: ["ring-the-bell", "meet-the-customer"],
    skipped: false,
    currentStep: "browse-the-shelf",
    acceptedRequest: { scenario: "dewy-first-date", customer: "mila", scenarioName: "Dewy first date" },
    firstRequestAccepted: true,
    firstRequestScenario: "dewy-first-date",
    firstRequestAcceptedAt: 0,
    lastSavedAt: 0,
}
const SAMPLES: Record<Exclude<ProgressStatusProps["preview"], "live">, ProgressSyncState> = {
    synced: { phase: "synced", pending: 0, message: null, unmigrated: null, server: SAMPLE_SERVER, lastSyncedAt: 0 },
    "local-only": {
        phase: "local-only",
        pending: 0,
        message: "This tab already had tutorial progress that isn't in your saved game. It's kept as is in this tab only and isn't uploaded. A new tab uses your saved progress.",
        unmigrated: { tutorialDone: ["ring-the-bell"], tutorialSkipped: false, acceptedRequest: null },
        server: { ...SAMPLE_SERVER, completedSteps: [], currentStep: null, acceptedRequest: null, firstRequestAccepted: false, firstRequestScenario: null },
        lastSyncedAt: null,
    },
    offline: { phase: "offline", pending: 2, message: "Network error: couldn't reach Convex. Changes are kept in this tab and will be retried.", unmigrated: null, server: SAMPLE_SERVER, lastSyncedAt: 0 },
}

const PHASE: Record<ProgressSyncState["phase"], { label: string; color: string }> = {
    off: { label: "Not syncing", color: MUTED },
    loading: { label: "Loading saved progress…", color: MUTED },
    synced: { label: "Saved", color: GOOD },
    saving: { label: "Saving…", color: MUTED },
    offline: { label: "Offline, will retry", color: BAD },
    "local-only": { label: "Local only (not migrated)", color: BAD },
    error: { label: "Save problem", color: BAD },
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, lineHeight: 1.35 }}>
            <dt style={{ color: MUTED, flexShrink: 0 }}>{label}</dt>
            <dd style={{ margin: 0, textAlign: "right", fontFamily: mono ? "ui-monospace, monospace" : FONT, fontSize: mono ? 13 : 14, wordBreak: "break-word" }}>{value}</dd>
        </div>
    )
}

/**
 * Pixel status card for Phase 2 (/convex-check): what this tab syncs and
 * what's saved in Convex for this player (tutorial, first request, profile).
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ProgressStatus(props: ProgressStatusProps) {
    const live = useProgressSync()
    const local = useProgress() // also starts the sync in Preview
    const profile = useMyProfile()
    const isLive =
        props.preview === "live" &&
        RenderTarget.current() !== RenderTarget.canvas &&
        RenderTarget.current() !== RenderTarget.thumbnail &&
        !(typeof window !== "undefined" && window.location.hostname.endsWith(".invalid"))
    const s = isLive ? live : SAMPLES[props.preview === "live" ? "synced" : props.preview]
    const server = s.server

    useEffect(() => {
        if (isLive) void loadMyProfile()
    }, [isLive])

    const phase = PHASE[s.phase]
    const steps = server?.completedSteps ?? []
    const avatar = isLive ? profile.profile?.avatar : null
    const name = isLive ? profile.profile?.displayName : null

    return (
        <section
            aria-label="Saved progress"
            style={{ width: "100%", boxSizing: "border-box", fontFamily: FONT, color: INK, background: CARD, border: `3px solid ${OUTLINE}`, borderRadius: 16, boxShadow: `0px 4px 0px ${OUTLINE}`, padding: 20, display: "flex", flexDirection: "column", gap: 14, ...props.style }}
        >
            <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Saved progress</h2>
                <span style={{ fontSize: 12, padding: "3px 8px", borderRadius: 8, border: `2px solid ${OUTLINE}`, background: PANEL }}>development</span>
            </header>

            <p role="status" aria-live="polite" style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 16, fontWeight: 600 }}>
                <span aria-hidden style={{ width: 12, height: 12, background: phase.color, border: `2px solid ${OUTLINE}`, display: "inline-block" }} />
                {phase.label}
                {s.pending > 0 ? ` · ${s.pending} unsent` : ""}
            </p>
            {!isLive && props.preview === "live" && <p style={{ margin: 0, fontSize: 13, color: MUTED }}>Sample on the canvas. Open Preview to load your saved progress.</p>}

            <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6, padding: 12, borderRadius: 12, background: PANEL }}>
                <Row label="Steps completed" value={steps.length ? `${steps.length}: ${steps.join(", ")}` : "None"} mono={steps.length > 0} />
                <Row label="Current step" value={server?.currentStep ?? "—"} mono={Boolean(server?.currentStep)} />
                <Row label="Tutorial skipped" value={server ? (server.skipped ? "Yes" : "No") : "—"} />
                <Row label="Accepted request" value={server?.acceptedRequest ? server.acceptedRequest.scenarioName || server.acceptedRequest.scenario : "None"} />
                <Row label="First request accepted" value={server ? (server.firstRequestAccepted ? `Yes (${server.firstRequestScenario})` : "Not yet") : "—"} />
                <Row label="Display name" value={name ?? "Not set"} />
                <Row label="Avatar" value={avatar ? [avatar.skinTone, avatar.hairstyle, avatar.hairColor, avatar.outfit].filter(Boolean).join(", ") || "Saved (empty)" : "Not saved yet"} />
                {isLive && <Row label="This tab" value={`${local.tutorialDone.length} step(s)${local.tutorialSkipped ? ", skipped" : ""}${local.acceptedRequest ? ", request accepted" : ""}`} />}
            </dl>

            {s.message && (
                <p role="alert" style={{ margin: 0, fontSize: 14, color: s.phase === "synced" ? INK : BAD, padding: "8px 10px", border: `2px dashed ${s.phase === "synced" ? "#EBA8B8" : BAD}`, borderRadius: 10 }}>
                    {s.message}
                </p>
            )}
            {s.unmigrated && (
                <p style={{ margin: 0, fontSize: 13, color: MUTED }}>
                    Not uploaded from this tab: {s.unmigrated.tutorialDone.length} step(s){s.unmigrated.tutorialSkipped ? ", tutorial skipped" : ""}
                    {s.unmigrated.acceptedRequest ? `, accepted request “${s.unmigrated.acceptedRequest.scenarioName || s.unmigrated.acceptedRequest.scenario}”` : ""}. A new tab uses your saved progress.
                </p>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <PixelButton
                    variant="secondary"
                    label="Re-read saved progress"
                    disabled={!isLive}
                    onClick={() => {
                        void refreshServerProgress()
                        void loadMyProfile()
                    }}
                />
            </div>
        </section>
    )
}

ProgressStatus.defaultProps = { preview: "live" }

addPropertyControls(ProgressStatus, {
    preview: {
        type: ControlType.Enum,
        title: "Preview",
        options: ["live", "synced", "local-only", "offline"],
        optionTitles: ["Live", "Saved", "Local only", "Offline"],
        defaultValue: "live",
    },
})
