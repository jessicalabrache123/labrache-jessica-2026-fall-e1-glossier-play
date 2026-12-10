import { env } from "../_generated/server";

/**
 * Development testing tools (convex/devTools.ts) run only when BOTH hold:
 *  1. the function is running on the development deployment (the platform-provided
 *     deployment URL, which no caller can influence), and
 *  2. DEV_TEST_TOOLS is "enabled" in that deployment's environment settings.
 * Any other deployment (production included) refuses, even if the code and the
 * setting were copied there.
 */
export const DEV_DEPLOYMENT_URL = "https://enchanted-fennec-695.convex.cloud";

/** Cumulative test coins per player (reset by Start Fresh). */
export const MAX_TEST_COINS = 10_000;
/** Start Fresh / Reset Recommendations refuse to begin above this many rows, so they never stop half-way. */
export const MAX_RESET_ROWS = 4_000;
export const START_FRESH_CONFIRMATION = "START FRESH";

export type DevToolsStatus = { enabled: true } | { enabled: false; reason: "wrong-deployment" | "setting-off" };

export function devToolsStatus(): DevToolsStatus {
  if (env.CONVEX_CLOUD_URL !== DEV_DEPLOYMENT_URL) return { enabled: false, reason: "wrong-deployment" };
  if (env.DEV_TEST_TOOLS !== "enabled") return { enabled: false, reason: "setting-off" };
  return { enabled: true };
}

/** Call first in every testing mutation: throws (changing nothing) outside the development deployment. */
export function assertDevTools(): void {
  const status = devToolsStatus();
  if (!status.enabled) {
    throw new Error(
      status.reason === "wrong-deployment"
        ? "Testing tools are only available on the development deployment."
        : "Testing tools are turned off on this deployment (DEV_TEST_TOOLS).",
    );
  }
}
