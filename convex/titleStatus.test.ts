/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

async function signedInAs(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return { userId, as: t.withIdentity({ subject: `${userId}|test-session` }) };
}

/** Every row of every table the title status could touch, to prove the query writes nothing. */
async function dump(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const tables = ["users", "players", "gameSaves", "avatars", "customerAttempts", "inventoryItems", "gardenPlantings", "formulations", "currencyTransactions"] as const;
    const out: Record<string, unknown[]> = {};
    for (const table of tables) out[table] = await ctx.db.query(table).take(1000);
    return out;
  });
}

async function newSave(t: ReturnType<typeof convexTest>) {
  const who = await signedInAs(t);
  const { save } = await who.as.mutation(api.players.ensureMySave, {});
  return { ...who, playerId: save.playerId as Id<"players">, saveId: save.saveId as Id<"gameSaves"> };
}

describe("players.getTitleStatus (Home / title screen)", () => {
  test("signed-out callers get null", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.players.getTitleStatus, {})).toBeNull();
  });

  test("a signed-in identity without a save gets null and nothing is created", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    const before = await dump(t);
    expect(await as.query(api.players.getTitleStatus, {})).toBeNull();
    expect(await dump(t)).toEqual(before);
    expect(before.players).toHaveLength(0);
  });

  test("an empty save (visited a game page, did nothing) is not progress", async () => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    const status = await as.query(api.players.getTitleStatus, {});
    expect(status).toMatchObject({ hasSave: true, hasProgress: false, hasAvatar: false });
    expect(typeof status?.lastPlayedAt).toBe("number");
  });

  test("a current tutorial step alone (shown, not completed) is not progress", async () => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "setCurrentStep", step: "ring-the-bell" }] });
    expect((await as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(false);
  });

  test.each([
    ["a completed tutorial step", [{ type: "completeStep", step: "ring-the-bell" }]],
    ["a skipped tutorial", [{ type: "skip" }]],
    ["an accepted request", [{ type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" }]],
  ] as const)("%s is progress", async (_label, events) => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [...events] });
    expect((await as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(true);
  });

  test("a first request accepted and later cleared still counts (milestone kept)", async () => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    await as.mutation(api.progress.applyTutorialEvents, {
      events: [{ type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" }, { type: "restart" }],
    });
    expect((await as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(true);
  });

  test("saved economy, garden and formulation rows each count as progress", async () => {
    const rows: Array<[string, (playerId: Id<"players">, saveId: Id<"gameSaves">) => (ctx: any) => Promise<unknown>]> = [
      ["completed request", (_p, s) => (ctx) => ctx.db.patch("gameSaves", s, { completedRequests: [{ scenario: "x", completedAt: 1 }] })],
      ["coins spent", (_p, s) => (ctx) => ctx.db.patch("gameSaves", s, { coinsSpent: 5 })],
      ["inventory", (p) => (ctx) => ctx.db.insert("inventoryItems", { playerId: p, itemId: "seed", itemType: "supply", quantity: 0 })],
      ["attempt", (p) => (ctx) => ctx.db.insert("customerAttempts", { playerId: p, attemptKey: "k", scenario: "s", customer: "c", product: "p", peakIntensity: 1, result: "failure", rewardStatus: "failed", rewardAmount: 0, submittedAt: 1, attemptedAt: 1 })],
      ["planting", (p) => (ctx) => ctx.db.insert("gardenPlantings", { playerId: p, plot: "starter-pot", seed: "seed", stage: "planted", status: "growing", plantRequestId: "r", plantedAt: 1, updatedAt: 1 })],
      ["formulation", (p) => (ctx) => ctx.db.insert("formulations", { playerId: p, formula: "f", name: "n", productType: "lip-tint", baseProduct: "b", shadeName: "s", color: "#ffffff", ingredientsUsed: [], formulationRequestId: "r", createdAt: 1 })],
    ];
    for (const [label, write] of rows) {
      const t = convexTest(schema, modules);
      const { as, playerId, saveId } = await newSave(t);
      await t.run(write(playerId, saveId));
      expect({ label, hasProgress: (await as.query(api.players.getTitleStatus, {}))?.hasProgress }).toEqual({ label, hasProgress: true });
    }
  });

  test("development test coins alone are not progress", async () => {
    const t = convexTest(schema, modules);
    const { as, saveId } = await newSave(t);
    await t.run((ctx) => ctx.db.patch("gameSaves", saveId, { coinsEarned: 100, coinsGranted: 100 }));
    expect((await as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(false);
  });

  test("a saved avatar is detected (and counts as progress)", async () => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    await as.mutation(api.profile.saveMyAvatar, { hairstyle: "bob" });
    expect(await as.query(api.players.getTitleStatus, {})).toMatchObject({ hasAvatar: true, hasProgress: true });
  });

  test("lastPlayedAt is the later of the player's last visit and the save's last write", async () => {
    const t = convexTest(schema, modules);
    const { as, playerId, saveId } = await newSave(t);
    await t.run(async (ctx) => {
      await ctx.db.patch("players", playerId, { lastPlayedAt: 1_000 });
      await ctx.db.patch("gameSaves", saveId, { lastSavedAt: 5_000 });
    });
    expect((await as.query(api.players.getTitleStatus, {}))?.lastPlayedAt).toBe(5_000);
  });

  test("read-only: the query changes no rows, not even lastPlayedAt", async () => {
    const t = convexTest(schema, modules);
    const { as } = await newSave(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "completeStep", step: "ring-the-bell" }] });
    const before = await dump(t);
    await as.query(api.players.getTitleStatus, {});
    await as.query(api.players.getTitleStatus, {});
    expect(await dump(t)).toEqual(before);
  });

  test("isolation: each identity sees only its own status", async () => {
    const t = convexTest(schema, modules);
    const alice = await newSave(t);
    const bob = await signedInAs(t);
    await alice.as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "skip" }] });
    expect(await bob.as.query(api.players.getTitleStatus, {})).toBeNull();
    await bob.as.mutation(api.players.ensureMySave, {});
    expect((await bob.as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(false);
    expect((await alice.as.query(api.players.getTitleStatus, {}))?.hasProgress).toBe(true);
  });

  test("takes no id arguments from the client", async () => {
    const t = convexTest(schema, modules);
    const { as, playerId } = await newSave(t);
    await expect(as.query(api.players.getTitleStatus, { playerId } as never)).rejects.toThrow();
  });
});
