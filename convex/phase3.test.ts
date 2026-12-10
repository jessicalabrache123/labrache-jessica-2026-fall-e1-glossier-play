/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import catalogFile from "../catalog/customer-scenarios.json";
import { evaluateRecommendation } from "./model/catalog";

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

// ---------- Final prototype, Phase 1: strongest-layer rule with reasons ----------

const ACCEPT = {
  "everyday-essentials": { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" },
  "colorful-confidence": { type: "acceptRequest", scenario: "colorful-confidence", customer: "avery-brooks", scenarioName: "Colorful Confidence" },
  "effortless-elegance": { type: "acceptRequest", scenario: "effortless-elegance", customer: "camille-laurent", scenarioName: "Effortless Elegance" },
} as const;

describe("evaluateRecommendation (pure rule)", () => {
  const sophie = { matchProducts: ["cloud-paint"], maxIntensity: 66, minIntensity: 15 };
  test("checks wrong product, then too intense, then too subtle; boundaries inclusive", () => {
    expect(evaluateRecommendation(sophie, "cloud-paint", 15)).toEqual({ result: "success", reason: null });
    expect(evaluateRecommendation(sophie, "cloud-paint", 66)).toEqual({ result: "success", reason: null });
    expect(evaluateRecommendation(sophie, "cloud-paint", 14)).toEqual({ result: "failure", reason: "too_subtle" });
    expect(evaluateRecommendation(sophie, "cloud-paint", 67)).toEqual({ result: "failure", reason: "too_intense" });
    // Precedence: a wrong product wins over any intensity problem.
    expect(evaluateRecommendation(sophie, "futuredew", 100)).toEqual({ result: "failure", reason: "wrong_product" });
    expect(evaluateRecommendation(sophie, "futuredew", 0)).toEqual({ result: "failure", reason: "wrong_product" });
    expect(evaluateRecommendation(sophie, "futuredew", 40)).toEqual({ result: "failure", reason: "wrong_product" });
  });
  test("a catalog row without Minimum Intensity (before migration) has no lower bound", () => {
    expect(evaluateRecommendation({ matchProducts: ["cloud-paint"], maxIntensity: 66 }, "cloud-paint", 0)).toEqual({ result: "success", reason: null });
  });
});

describe("customer reactions (server-decided reasons)", () => {
  async function playerWith(scenario: keyof typeof ACCEPT) {
    const t = await setup();
    const as = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT[scenario]] });
    let n = 0;
    const submit = (product: string, intensities: number[]) =>
      as.mutation(api.recommendations.submitRecommendation, { scenario, product, intensities, submittedAt: T0 + n++ });
    return { t, as, submit };
  }

  test("Sophie (15-66): exact boundaries and every reason", async () => {
    const { submit } = await playerWith("everyday-essentials");
    expect((await submit("cloud-paint", [14])).attempt).toMatchObject({ result: "failure", reason: "too_subtle", rewardAmount: 0 });
    expect((await submit("cloud-paint", [67])).attempt).toMatchObject({ result: "failure", reason: "too_intense", rewardAmount: 0 });
    expect((await submit("futuredew", [40])).attempt).toMatchObject({ result: "failure", reason: "wrong_product", rewardAmount: 0 });
    expect((await submit("cloud-paint", [15])).attempt).toMatchObject({ result: "success", reason: null, rewardStatus: "rewarded", rewardAmount: 25 });
    expect((await submit("ultralip", [66])).attempt).toMatchObject({ result: "success", reason: null, rewardStatus: "already-rewarded" });
  });

  test("Avery (67-100): accepted at 67 and 100, rejected below 67; too intense is unreachable", async () => {
    const { submit } = await playerWith("colorful-confidence");
    expect((await submit("cloud-paint", [66])).attempt).toMatchObject({ result: "failure", reason: "too_subtle" });
    expect((await submit("ultralip", [0])).attempt).toMatchObject({ result: "failure", reason: "too_subtle" });
    expect((await submit("futuredew", [100])).attempt).toMatchObject({ result: "failure", reason: "wrong_product" });
    expect((await submit("lip-line-duo", [100])).attempt).toMatchObject({ result: "success", reason: null, rewardStatus: "rewarded", rewardAmount: 35 });
    expect((await submit("cloud-paint", [67])).attempt).toMatchObject({ result: "success", reason: null, rewardStatus: "already-rewarded" });
  });

  test("Camille (34-75): exact boundaries and every reason", async () => {
    const { submit } = await playerWith("effortless-elegance");
    expect((await submit("boy-brow", [33])).attempt).toMatchObject({ result: "failure", reason: "too_subtle" });
    expect((await submit("boy-brow", [76])).attempt).toMatchObject({ result: "failure", reason: "too_intense" });
    expect((await submit("cloud-paint", [50])).attempt).toMatchObject({ result: "failure", reason: "wrong_product" });
    expect((await submit("futuredew", [34])).attempt).toMatchObject({ result: "success", reason: null, rewardAmount: 40 });
    expect((await submit("lip-line", [75])).attempt).toMatchObject({ result: "success", reason: null, rewardStatus: "already-rewarded" });
  });

  test("the strongest layer decides: one bold layer over subtle ones, or all layers too light", async () => {
    const { submit } = await playerWith("everyday-essentials");
    expect((await submit("cloud-paint", [5, 10, 14])).attempt).toMatchObject({ reason: "too_subtle", peakIntensity: 14 });
    expect((await submit("cloud-paint", [10, 90, 20])).attempt).toMatchObject({ reason: "too_intense", peakIntensity: 90 });
    expect((await submit("cloud-paint", [5, 40])).attempt).toMatchObject({ result: "success", peakIntensity: 40 });
  });

  test("reasons are stored and returned by the ledger; a retry returns the same reason, unpaid", async () => {
    const { t, as } = await playerWith("everyday-essentials");
    const look = { scenario: "everyday-essentials", product: "cloud-paint", intensities: [10], submittedAt: T0 };
    const first = await as.mutation(api.recommendations.submitRecommendation, look);
    const retry = await as.mutation(api.recommendations.submitRecommendation, look);
    expect(first.attempt.reason).toBe("too_subtle");
    expect(retry).toMatchObject({ duplicate: true, attempt: { reason: "too_subtle", result: "failure", rewardAmount: 0 } });
    const stored = await t.run(async (ctx) => await ctx.db.query("customerAttempts").take(5));
    expect(stored.map((a) => a.reason)).toEqual(["too_subtle"]);
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.attempts.map((a) => a.reason)).toEqual(["too_subtle"]);
    expect(ledger?.earned).toBe(0);
    // A later successful look is still paid exactly once, and its retry isn't paid again.
    const ok = { ...look, intensities: [40], submittedAt: T0 + 1 };
    await as.mutation(api.recommendations.submitRecommendation, ok);
    const okRetry = await as.mutation(api.recommendations.submitRecommendation, ok);
    expect(okRetry).toMatchObject({ duplicate: true, attempt: { rewardStatus: "rewarded", reason: null } });
    expect((await as.query(api.recommendations.getMyLedger, {}))?.earned).toBe(25);
  });

  test("attempts saved before reasons existed still load (reason: null) and replay unchanged", async () => {
    const { t, as } = await playerWith("everyday-essentials");
    const playerId = await t.run(async (ctx) => (await ctx.db.query("players").first())!._id);
    await t.run(async (ctx) => {
      await ctx.db.insert("customerAttempts", {
        playerId,
        attemptKey: `${T0}:everyday-essentials:futuredew`,
        scenario: "everyday-essentials",
        customer: "sophie-chen",
        product: "futuredew",
        peakIntensity: 40,
        result: "failure",
        rewardStatus: "failed",
        rewardAmount: 0,
        submittedAt: T0,
        attemptedAt: T0,
      });
    });
    const ledger = await as.query(api.recommendations.getMyLedger, {});
    expect(ledger?.attempts).toHaveLength(1);
    expect(ledger?.attempts[0]).toMatchObject({ result: "failure", reason: null });
    const replay = await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "futuredew", intensities: [40], submittedAt: T0 });
    expect(replay).toMatchObject({ duplicate: true, attempt: { reason: null, result: "failure" } });
  });

  test("invalid input is a validation error, not a customer reaction; nothing is recorded", async () => {
    const { t, as } = await playerWith("everyday-essentials");
    const base = { scenario: "everyday-essentials", product: "cloud-paint", submittedAt: T0 };
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...base, intensities: [-1] })).rejects.toThrow("Invalid intensity");
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...base, intensities: [Number.NaN] })).rejects.toThrow("Invalid intensity");
    await expect(as.mutation(api.recommendations.submitRecommendation, { ...base, intensities: [] })).rejects.toThrow("Invalid layers");
    expect(await t.run(async (ctx) => (await ctx.db.query("customerAttempts").take(5)).length)).toBe(0);
  });
});

describe("catalog import: Minimum Intensity", () => {
  test("imports the approved ranges; re-import is unchanged", async () => {
    const t = await setup();
    const rows = await t.query(internal.catalog.listScenarios, {});
    expect(rows.map((r) => [r.slug, r.minIntensity, r.maxIntensity, r.reward])).toEqual([
      ["everyday-essentials", 15, 66, 25],
      ["colorful-confidence", 67, 100, 35],
      ["effortless-elegance", 34, 75, 40],
    ]);
    expect((await t.mutation(internal.catalog.importScenarios, catalogFile)).unchanged).toHaveLength(3);
  });

  test("rejects a minimum above the maximum or outside 0-100; changes nothing", async () => {
    const t = await setup();
    for (const [min, message] of [
      [67, "must not be above Maximum Intensity"],
      [-1, "Minimum Intensity must be a whole number"],
      [101, "Minimum Intensity must be a whole number"],
      [12.5, "Minimum Intensity must be a whole number"],
    ] as const) {
      const bad = structuredClone(catalogFile);
      bad.scenarios[0].minIntensity = min;
      await expect(t.mutation(internal.catalog.importScenarios, bad)).rejects.toThrow(message);
    }
    const rows = await t.query(internal.catalog.listScenarios, {});
    expect(rows[0].minIntensity).toBe(15);
  });

  test("min = max and min = 0 are allowed; an older file without minimums still imports", async () => {
    const t = convexTest(schema, modules);
    const edge = structuredClone(catalogFile);
    edge.scenarios[0].minIntensity = 66;
    edge.scenarios[1].minIntensity = 0;
    await t.mutation(internal.catalog.importScenarios, edge);
    const legacy = structuredClone(catalogFile) as { source: string; scenarios: Array<Record<string, unknown>> };
    for (const s of legacy.scenarios) delete s.minIntensity;
    const t2 = convexTest(schema, modules);
    const r = await t2.mutation(internal.catalog.importScenarios, legacy as typeof catalogFile);
    expect(r.inserted).toHaveLength(3);
    expect((await t2.query(internal.catalog.listScenarios, {})).every((row) => row.minIntensity === undefined)).toBe(true);
  });
});
