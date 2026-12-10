import { v, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { ensureMine, findMine, requireSlug } from "./model/players";

/**
 * Phase 2: tutorial and first-customer-request progress.
 *
 * The Framer game already changes this state through a few functions in
 * Game/StoreProgress.tsx (complete a step, skip, restart, accept a request,
 * clear it). The client sends those same actions here as events, and the
 * server applies them to the caller's save. All identifiers are the CMS
 * slugs (Tutorial Steps "Step identifier", Customer Scenarios "Scenario
 * Identifier", Customers "Customer Identifier").
 *
 * Applying a batch twice gives the same result as applying it once (steps are
 * a set, requests are overwritten, restart resets), so a client can safely
 * retry a batch whose response was lost.
 *
 * Currency, inventory, purchases, recommendations and unlocks are NOT stored
 * here; they stay in the local prototype until later phases.
 */

export const MAX_TUTORIAL_STEPS = 50;
export const MAX_EVENTS_PER_BATCH = 25;
const SCENARIO_NAME_MAX = 200;

export const tutorialEventValidator = v.union(
  v.object({ type: v.literal("completeStep"), step: v.string() }),
  v.object({ type: v.literal("setCurrentStep"), step: v.union(v.null(), v.string()) }),
  v.object({ type: v.literal("skip") }),
  v.object({ type: v.literal("restart") }),
  v.object({
    type: v.literal("acceptRequest"),
    scenario: v.string(),
    customer: v.string(),
    scenarioName: v.string(),
  }),
  v.object({ type: v.literal("clearRequest") }),
);

export type TutorialEvent = Infer<typeof tutorialEventValidator>;

const acceptedRequestValidator = v.object({
  scenario: v.string(),
  customer: v.string(),
  scenarioName: v.string(),
});

export const tutorialStateValidator = v.object({
  completedSteps: v.array(v.string()),
  skipped: v.boolean(),
  currentStep: v.union(v.null(), v.string()),
  acceptedRequest: v.union(v.null(), acceptedRequestValidator),
  firstRequestAccepted: v.boolean(),
  firstRequestScenario: v.union(v.null(), v.string()),
  firstRequestAcceptedAt: v.union(v.null(), v.number()),
  lastSavedAt: v.number(),
});

export type TutorialState = Infer<typeof tutorialStateValidator>;

export function tutorialStateOf(save: Doc<"gameSaves">): TutorialState {
  return {
    completedSteps: save.tutorialCompletedSteps ?? [],
    skipped: save.tutorialSkipped ?? false,
    currentStep: save.currentTutorialStep ?? null,
    acceptedRequest: save.acceptedRequest ?? null,
    firstRequestAccepted: save.firstRequestAcceptedAt !== undefined,
    firstRequestScenario: save.firstRequestScenario ?? null,
    firstRequestAcceptedAt: save.firstRequestAcceptedAt ?? null,
    lastSavedAt: save.lastSavedAt,
  };
}

/** Applies events in order. Throws on malformed identifiers, so a bad batch changes nothing. */
export function applyEvents(state: TutorialState, events: TutorialEvent[], now: number): TutorialState {
  let next = { ...state, completedSteps: [...state.completedSteps] };
  for (const event of events) {
    switch (event.type) {
      case "completeStep": {
        const step = requireSlug(event.step, "tutorial step");
        if (!next.completedSteps.includes(step)) {
          if (next.completedSteps.length >= MAX_TUTORIAL_STEPS) throw new Error("Too many tutorial steps");
          next.completedSteps.push(step);
        }
        break;
      }
      case "setCurrentStep":
        next.currentStep = event.step === null ? null : requireSlug(event.step, "tutorial step");
        break;
      case "skip":
        next.skipped = true;
        break;
      case "restart":
        // Mirrors restartTutorial(): steps, skip and the current customer task.
        // The first-request milestone is history and is kept.
        next = { ...next, completedSteps: [], skipped: false, currentStep: null, acceptedRequest: null };
        break;
      case "acceptRequest": {
        const request = {
          scenario: requireSlug(event.scenario, "scenario"),
          customer: requireSlug(event.customer, "customer"),
          scenarioName: event.scenarioName.trim().slice(0, SCENARIO_NAME_MAX),
        };
        next.acceptedRequest = request;
        if (!next.firstRequestAccepted) {
          next.firstRequestAccepted = true;
          next.firstRequestScenario = request.scenario;
          next.firstRequestAcceptedAt = now;
        }
        break;
      }
      case "clearRequest":
        next.acceptedRequest = null;
        break;
    }
  }
  return next;
}

/** The caller's tutorial progress, or null when signed out or not created yet. */
export const getMyProgress = query({
  args: {},
  returns: v.union(v.null(), tutorialStateValidator),
  handler: async (ctx) => {
    const mine = await findMine(ctx);
    return mine === null ? null : tutorialStateOf(mine.save);
  },
});

/** Applies a batch of tutorial events to the caller's save and returns the new state. */
export const applyTutorialEvents = mutation({
  args: { events: v.array(tutorialEventValidator) },
  returns: tutorialStateValidator,
  handler: async (ctx, args) => {
    if (args.events.length > MAX_EVENTS_PER_BATCH) throw new Error("Too many events in one batch");
    const { save } = await ensureMine(ctx);
    const now = Date.now();
    const next = applyEvents(tutorialStateOf(save), args.events, now);
    await ctx.db.patch("gameSaves", save._id, {
      tutorialCompletedSteps: next.completedSteps,
      tutorialSkipped: next.skipped,
      currentTutorialStep: next.currentStep ?? undefined,
      acceptedRequest: next.acceptedRequest ?? undefined,
      firstRequestAcceptedAt: next.firstRequestAcceptedAt ?? undefined,
      firstRequestScenario: next.firstRequestScenario ?? undefined,
      lastSavedAt: now,
    });
    return { ...next, lastSavedAt: now };
  },
});
