/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import catalogFile from "../catalog/customer-scenarios.json";

const modules = import.meta.glob("./**/*.ts");

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, catalogFile);
  return t;
}

async function signedInAs(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return t.withIdentity({ subject: `${userId}|test-session` });
}

const ACCEPT_EVERYDAY = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;
const T0 = Date.UTC(2026, 10, 20, 12);
const good = (submittedAt = T0) => ({ scenario: "everyday-essentials", product: "cloud-paint", intensities: [40, 60], submittedAt });

describe("catalog import", () => {
  test("imports, re-import is unchanged, invalid files change nothing", async () => {
    const t = await setup();
    const again = await t.mutation(internal.catalog.importScenarios, catalogFile);
    expect(again.unchanged).toHaveLength(3);
    const bad = structuredClone(catalogFile);
    bad.scenarios[0].reward = 0; // blank Number field in Framer
    bad.scenarios[1].reward = 999; // would be a real change, but the file is rejected as a whole
    await expect(t.mutation(internal.catalog.importScenarios, bad)).rejects.toThrow("Reward");
    const rows = await t.query(internal.catalog.listScenarios, {});
    expect(rows.map((r) => [r.slug, r.reward, r.maxIntensity])).toEqual([
      ["everyday-essentials", 25, 66],
      ["colorful-confidence", 35, 100],
      ["effortless-elegance", 40, 75],
    ]);
    const noMax = structuredClone(catalogFile);
    noMax.scenarios[2].maxIntensity = 0;
    await expect(t.mutation(internal.catalog.importScenarios, noMax)).rejects.toThrow("Maximum Intensity");
  });
});

describe("recommendations and rewards", () => {
  test("successful recommendation for the accepted request pays the catalog reward once", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    const r = await as.mutation(api.recommendations.submitRecommendation, good());
    expect(r.attempt).toMatchObject({ result: "success", rewardStatus: "rewarded", rewardAmount: 25, peakIntensity: 60, customer: "sophie-chen" });
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.earned).toBe(25);
    expect(ledger?.transactions).toHaveLength(1);
    expect(ledger?.completedRequests.map((c) => c.scenario)).toEqual(["everyday-essentials"]);
  });

  test("same submission repeated (refresh / retry) is recorded and paid once", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    await as.mutation(api.recommendations.submitRecommendation, good());
    const again = await as.mutation(api.recommendations.submitRecommendation, good());
    expect(again.duplicate).toBe(true);
    expect(again.attempt.rewardStatus).toBe("rewarded");
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.earned).toBe(25);
    expect(ledger?.attempts).toHaveLength(1);
  });

  test("a second success for the same scenario is recorded but not paid", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    await as.mutation(api.recommendations.submitRecommendation, good(T0));
    const second = await as.mutation(api.recommendations.submitRecommendation, good(T0 + 1000));
    expect(second.attempt).toMatchObject({ result: "success", rewardStatus: "already-rewarded", rewardAmount: 0 });
    expect((await as.query(api.recommendations.getMyLedger, {}))?.earned).toBe(25);
  });

  test("failures (wrong product, too intense) are recorded without coins", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    const wrong = await as.mutation(api.recommendations.submitRecommendation, { ...good(T0), product: "futuredew" });
    const intense = await as.mutation(api.recommendations.submitRecommendation, { ...good(T0 + 1), intensities: [67] });
    expect(wrong.attempt).toMatchObject({ result: "failure", rewardStatus: "failed", rewardAmount: 0 });
    expect(intense.attempt).toMatchObject({ result: "failure", rewardStatus: "failed", peakIntensity: 67 });
    const atLimit = await as.mutation(api.recommendations.submitRecommendation, { ...good(T0 + 2), intensities: [66] });
    expect(atLimit.attempt.result).toBe("success");
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.attempts).toHaveLength(3);
    expect(ledger?.earned).toBe(25);
  });

  test("no coins unless the scenario is the accepted request", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    const none = await as.mutation(api.recommendations.submitRecommendation, good(T0));
    expect(none.attempt).toMatchObject({ result: "success", rewardStatus: "not-accepted", rewardAmount: 0 });
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    const other = await as.mutation(api.recommendations.submitRecommendation, { scenario: "colorful-confidence", product: "lip-line-duo", intensities: [90], submittedAt: T0 + 1 });
    expect(other.attempt).toMatchObject({ result: "success", rewardStatus: "not-accepted" });
    expect((await as.query(api.recommendations.getMyLedger, {}))?.earned).toBe(0);
  });

  test("tutorial restart keeps earned coins and completed requests", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    await as.mutation(api.recommendations.submitRecommendation, good());
    await as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "restart" }, ACCEPT_EVERYDAY] });
    const again = await as.mutation(api.recommendations.submitRecommendation, good(T0 + 5));
    expect(again.attempt.rewardStatus).toBe("already-rewarded");
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.earned).toBe(25);
    expect(ledger?.completedRequests).toHaveLength(1);
  });

  test("rejects unknown scenarios, bad identifiers, bad intensities and bad times; nothing recorded", async () => {
    const t = await setup();
    const as = await signedInAs(t);
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...good(), scenario: "made-up" })).rejects.toThrow("Unknown customer request");
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...good(), product: "<b>" })).rejects.toThrow();
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...good(), intensities: [] })).rejects.toThrow();
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...good(), intensities: [101] })).rejects.toThrow();
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...good(), submittedAt: Date.now() + 3_600_000 })).rejects.toThrow();
    const attempts = await t.run(async (ctx) => (await ctx.db.query("customerAttempts").take(5)).length);
    expect(attempts).toBe(0);
  });

  test("players only see their own history; signed-out callers are refused", async () => {
    const t = await setup();
    const a = await signedInAs(t);
    const b = await signedInAs(t);
    await a.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT_EVERYDAY] });
    await a.mutation(api.recommendations.submitRecommendation, good());
    // B submits the very same look: separate record, B has no accepted request, so no coins.
    const bSame = await b.mutation(api.recommendations.submitRecommendation, good());
    expect(bSame.duplicate).toBe(false);
    expect(bSame.attempt.rewardStatus).toBe("not-accepted");
    const bl = await b.query(api.recommendations.getMyLedger, {});
    expect(bl?.earned).toBe(0);
    expect(bl?.transactions).toHaveLength(0);
    expect(bl?.attempts).toHaveLength(1);
    expect((await a.query(api.recommendations.getMyLedger, {}))?.earned).toBe(25);
    expect(await t.query(api.recommendations.getMyLedger, {})).toBeNull();
    await expect(t.mutation(api.recommendations.submitRecommendation, good())).rejects.toThrow("Not signed in");
  });
});
