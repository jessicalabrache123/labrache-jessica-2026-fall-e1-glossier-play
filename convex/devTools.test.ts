/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import scenariosFile from "../catalog/customer-scenarios.json";
import suppliesFile from "../catalog/supplies.json";
import ingredientsFile from "../catalog/ingredients.json";
import { DEV_DEPLOYMENT_URL, MAX_RESET_ROWS } from "./model/devTools";

const modules = import.meta.glob("./**/*.ts");
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;
const SEED = "starter-seed-packet";
const POT = "starter-pot";

// convex-test runs functions in this process, so the deployment checks read these.
const saved = { url: process.env.CONVEX_CLOUD_URL, flag: process.env.DEV_TEST_TOOLS };
function deployment(url: string | undefined, flag: string | undefined) {
  if (url === undefined) delete process.env.CONVEX_CLOUD_URL;
  else process.env.CONVEX_CLOUD_URL = url;
  if (flag === undefined) delete process.env.DEV_TEST_TOOLS;
  else process.env.DEV_TEST_TOOLS = flag;
}
beforeEach(() => deployment(DEV_DEPLOYMENT_URL, "enabled"));
afterEach(() => deployment(saved.url, saved.flag));

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, scenariosFile);
  await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
  await t.mutation(internal.catalog.importIngredients, ingredientsFile);
  return t;
}
async function player(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return t.withIdentity({ subject: `${userId}|test-session` });
}
type P = Awaited<ReturnType<typeof player>>;
let n = 0;
const rid = () => `req-${Date.now()}-${++n}`;
const ledger = (as: P) => as.query(api.recommendations.getMyLedger, {});
const recommend = (as: P, at = Date.UTC(2026, 10, 21) + ++n) =>
  as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: at });
async function unlocked(as: P) {
  await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT, { type: "completeStep", step: "welcome" }] });
  await recommend(as);
}
const grant = (as: P, amount: 25 | 100 | 500, id = rid()) => as.mutation(api.devTools.grantTestCoins, { amount, grantRequestId: id });

describe("deployment checks (production refuses)", () => {
  const cases = [
    ["production URL, setting enabled", "https://some-prod-123.convex.cloud", "enabled", "only available on the development deployment"],
    ["no URL", undefined, "enabled", "only available on the development deployment"],
    ["dev URL, setting missing", DEV_DEPLOYMENT_URL, undefined, "turned off"],
    ["dev URL, setting not exactly enabled", DEV_DEPLOYMENT_URL, "true", "turned off"],
  ] as const;
  for (const [name, url, flag, message] of cases) {
    test(name + ": every tool refuses and nothing changes", async () => {
      const t = await setup();
      const as = await player(t);
      await unlocked(as);
      const before = await ledger(as);
      deployment(url, flag);
      expect((await as.query(api.devTools.status, {})).enabled).toBe(false);
      await expect(grant(as, 100)).rejects.toThrow(message);
      await expect(as.mutation(api.devTools.resetRecommendations, {})).rejects.toThrow(message);
      await expect(as.mutation(api.devTools.startFresh, { confirm: "START FRESH" })).rejects.toThrow(message);
      deployment(DEV_DEPLOYMENT_URL, "enabled");
      expect(await ledger(as)).toEqual(before);
    });
  }

  test("signed-out callers are refused", async () => {
    const t = await setup();
    await expect(t.mutation(api.devTools.grantTestCoins, { amount: 25, grantRequestId: rid() })).rejects.toThrow("Not signed in");
    await expect(t.mutation(api.devTools.startFresh, { confirm: "START FRESH" })).rejects.toThrow("Not signed in");
  });
});

describe("test coins", () => {
  test("grant updates the authoritative balance, is labeled, and is used once per request ID", async () => {
    const t = await setup();
    const as = await player(t);
    await unlocked(as); // 25 earned from the reward
    const id = rid();
    const rs = await Promise.all([grant(as, 100, id), grant(as, 100, id), grant(as, 100, id)]);
    expect(rs.filter((r) => r.status === "granted")).toHaveLength(1);
    expect(rs.filter((r) => r.status === "already-granted")).toHaveLength(2);
    const l = await ledger(as);
    expect({ earned: l?.earned, spent: l?.spent, balance: l?.balance, testCoins: l?.testCoins }).toEqual({ earned: 125, spent: 0, balance: 125, testCoins: 100 });
    expect(l?.testCoinGrants).toMatchObject([{ amount: 100, balanceAfter: 125 }]);
    // Reward history shows only the real reward.
    expect(l?.transactions).toMatchObject([{ scenario: "everyday-essentials", amount: 25 }]);
    expect(await t.run((ctx) => ctx.db.query("currencyTransactions").collect())).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "devGrant", amount: 100, grantRequestId: id })]),
    );
  });

  test("only 25, 100 or 500, and a valid request ID", async () => {
    const t = await setup();
    const as = await player(t);
    await expect(as.mutation(api.devTools.grantTestCoins, { amount: 1000 as any, grantRequestId: rid() })).rejects.toThrow();
    await expect(as.mutation(api.devTools.grantTestCoins, { amount: 25, grantRequestId: "x" })).rejects.toThrow("Invalid grant request ID");
  });

  test("cumulative cap of 10,000 test coins", async () => {
    const t = await setup();
    const as = await player(t);
    for (let i = 0; i < 20; i++) expect((await grant(as, 500)).status).toBe("granted");
    expect(await grant(as, 25)).toMatchObject({ status: "cap-reached", testCoins: 10000 });
    expect((await ledger(as))?.balance).toBe(10000);
  });

  test("purchases still use the unchanged purchase check; rewards still pay once", async () => {
    const t = await setup();
    const as = await player(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
    await grant(as, 25); // before any reward: the shop is still closed
    expect((await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() })).status).toBe("shop-closed");
    expect((await recommend(as)).attempt.rewardStatus).toBe("rewarded");
    expect((await recommend(as)).attempt.rewardStatus).toBe("already-rewarded");
    const p = await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
    expect(p).toMatchObject({ status: "purchased", balance: 40 });
    expect(await ledger(as)).toMatchObject({ earned: 50, spent: 10, balance: 40, testCoins: 25 });
  });

  test("another player's grants never reach me", async () => {
    const t = await setup();
    const a = await player(t);
    const b = await player(t);
    await grant(b, 500);
    expect(await ledger(a)).toBeNull(); // A has no save yet: nothing was created for A
    await grant(a, 25);
    expect(await ledger(a)).toMatchObject({ balance: 25, testCoins: 25 });
    expect(await ledger(b)).toMatchObject({ balance: 500, testCoins: 500 });
  });
});

describe("reset recommendations (replayable only)", () => {
  test("clears history and the accepted request; payments, completions and unlocks stay; no second payout", async () => {
    const t = await setup();
    const as = await player(t);
    await unlocked(as);
    await recommend(as);
    const before = await ledger(as);
    expect(before?.attempts).toHaveLength(2);
    expect(await as.mutation(api.devTools.resetRecommendations, {})).toEqual({ status: "reset", attemptsRemoved: 1 });
    const after = await ledger(as);
    // Only the recommendation that earned the payment remains (it belongs to the reward).
    expect(after?.attempts).toMatchObject([{ rewardStatus: "rewarded", product: "cloud-paint" }]);
    expect((await as.query(api.progress.getMyProgress, {}))?.acceptedRequest).toBeNull();
    expect((await as.query(api.progress.getMyProgress, {}))?.completedSteps).toEqual(["welcome"]);
    expect({ earned: after?.earned, balance: after?.balance, transactions: after?.transactions, completed: after?.completedRequests, shop: after?.shopOpen, garden: after?.garden.open }).toEqual({
      earned: before?.earned,
      balance: before?.balance,
      transactions: before?.transactions,
      completed: before?.completedRequests,
      shop: true,
      garden: true,
    });
    // Replay: not accepted until accepted again, then already rewarded (0 coins).
    expect((await recommend(as)).attempt.rewardStatus).toBe("not-accepted");
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
    expect((await recommend(as)).attempt).toMatchObject({ rewardStatus: "already-rewarded", rewardAmount: 0 });
    expect((await ledger(as))?.earned).toBe(before?.earned);
  });

  test("refuses above the limit without deleting anything", async () => {
    const t = await setup();
    const as = await player(t);
    await unlocked(as);
    const playerId = await t.run(async (ctx) => (await ctx.db.query("players").first())!._id);
    await t.run(async (ctx) => {
      for (let i = 0; i < MAX_RESET_ROWS; i++)
        await ctx.db.insert("customerAttempts", { playerId, attemptKey: "k" + i, scenario: "x", customer: "y", product: "z", peakIntensity: 1, result: "failure", rewardStatus: "failed", rewardAmount: 0, submittedAt: i, attemptedAt: i });
    });
    expect(await as.mutation(api.devTools.resetRecommendations, {})).toEqual({ status: "too-large", table: "customerAttempts", limit: MAX_RESET_ROWS });
    expect(await t.run((ctx) => ctx.db.query("customerAttempts").collect().then((r) => r.length))).toBe(MAX_RESET_ROWS + 1);
    expect((await as.query(api.progress.getMyProgress, {}))?.acceptedRequest).not.toBeNull();
  });
});

describe("start fresh", () => {
  async function playedEverything(t: ReturnType<typeof convexTest>) {
    const as = await player(t);
    await as.mutation(api.profile.setMyDisplayName, { displayName: "Tester" });
    await as.mutation(api.profile.saveMyAvatar, { skinTone: "tone-3" } as any);
    await unlocked(as);
    await grant(as, 100);
    await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
    await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
    const { planting } = await as.mutation(api.garden.plantSeed, { seed: SEED, plot: POT, plantRequestId: rid() });
    for (const s of ["planted", "sprout", "bud"] as const) await as.mutation(api.garden.waterPlant, { planting: planting!.id, fromStage: s });
    await as.mutation(api.garden.harvestPlant, { planting: planting!.id });
    await as.mutation(api.garden.plantSeed, { seed: SEED, plot: POT, plantRequestId: rid() });
    return as;
  }

  test("needs the exact confirmation", async () => {
    const t = await setup();
    const as = await player(t);
    await expect(as.mutation(api.devTools.startFresh, { confirm: "start fresh" } as any)).rejects.toThrow();
    await expect(as.mutation(api.devTools.startFresh, {} as any)).rejects.toThrow();
  });

  test("resets all gameplay, keeps identity, profile and avatar, and leaves other players alone", async () => {
    const t = await setup();
    const as = await playedEverything(t);
    const other = await playedEverything(t);
    const otherBefore = await ledger(other);
    const idsBefore = await t.run(async (ctx) => ({ users: (await ctx.db.query("users").collect()).length, players: (await ctx.db.query("players").collect()).map((p) => p._id) }));

    const r = await as.mutation(api.devTools.startFresh, { confirm: "START FRESH" });
    expect(r).toEqual({
      status: "reset",
      removed: { customerAttempts: 1, currencyTransactions: 4, inventoryItems: 2, gardenPlantings: 2, formulations: 0, unlocks: 0, tryOnSessions: 0 },
    });
    const l = await ledger(as);
    expect(l).toMatchObject({
      earned: 0, spent: 0, balance: 0, testCoins: 0, transactions: [], purchases: [], inventory: [], attempts: [], completedRequests: [],
      shopOpen: false, garden: { open: false, planting: null }, ingredients: [], harvests: [], testCoinGrants: [],
    });
    expect(await as.query(api.progress.getMyProgress, {})).toMatchObject({ completedSteps: [], skipped: false, currentStep: null, acceptedRequest: null, firstRequestAccepted: false });
    expect(await as.query(api.profile.getMyProfile, {})).toMatchObject({ displayName: "Tester", avatar: { skinTone: "tone-3" } });
    const idsAfter = await t.run(async (ctx) => ({ users: (await ctx.db.query("users").collect()).length, players: (await ctx.db.query("players").collect()).map((p) => p._id) }));
    expect(idsAfter).toEqual(idsBefore);
    expect(await ledger(other)).toEqual(otherBefore);

    // A fresh playthrough: the first request pays again; a repeated start fresh is harmless.
    await unlocked(as);
    expect(await ledger(as)).toMatchObject({ earned: 25, balance: 25, shopOpen: true });
    expect((await as.mutation(api.devTools.startFresh, { confirm: "START FRESH" })).status).toBe("reset");
  });

  test("refuses above the limit, before changing anything", async () => {
    const t = await setup();
    const as = await playedEverything(t);
    const playerId = await t.run(async (ctx) => (await ctx.db.query("players").first())!._id);
    await t.run(async (ctx) => {
      for (let i = 0; i < MAX_RESET_ROWS; i++) await ctx.db.insert("tryOnSessions", { playerId, productId: "p", shadeId: "s", createdAt: i });
    });
    const before = await ledger(as);
    expect(await as.mutation(api.devTools.startFresh, { confirm: "START FRESH" })).toEqual({ status: "too-large", table: "tryOnSessions", limit: MAX_RESET_ROWS });
    expect(await ledger(as)).toEqual(before);
    expect((await as.query(api.progress.getMyProgress, {}))?.completedSteps).toEqual(["welcome"]);
  });
});
