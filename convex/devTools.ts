import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { ensureMine } from "./model/players";
import { walletTotals } from "./model/wallet";
import { assertDevTools, devToolsStatus, MAX_RESET_ROWS, MAX_TEST_COINS, START_FRESH_CONFIRMATION } from "./model/devTools";

/**
 * Development testing tools for the /convex-check page. Every mutation:
 *  - refuses outside the development deployment (assertDevTools, server-side);
 *  - acts only on the signed-in caller's own player (there is no player argument);
 *  - leaves the reward, purchase and garden rules untouched.
 */

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;

/** Whether the tools work here (the page shows a notice instead of buttons when they don't). */
export const status = query({
  args: {},
  returns: v.object({ enabled: v.boolean(), reason: v.union(v.null(), v.literal("wrong-deployment"), v.literal("setting-off")) }),
  handler: async () => {
    const s = devToolsStatus();
    return s.enabled ? { enabled: true, reason: null } : { enabled: false, reason: s.reason };
  },
});

/**
 * Adds 25, 100 or 500 test coins. Counted in earned (so the one authoritative
 * balance and the unchanged purchase check see them) and recorded as a
 * "devGrant" transaction. A grant request ID is used once: a double click or
 * retry returns "already-granted". Capped at MAX_TEST_COINS per player.
 */
export const grantTestCoins = mutation({
  args: { amount: v.union(v.literal(25), v.literal(100), v.literal(500)), grantRequestId: v.string() },
  returns: v.object({
    status: v.union(v.literal("granted"), v.literal("already-granted"), v.literal("cap-reached")),
    amount: v.number(),
    balance: v.number(),
    testCoins: v.number(),
  }),
  handler: async (ctx, args) => {
    assertDevTools();
    if (!REQUEST_ID.test(args.grantRequestId)) throw new Error("Invalid grant request ID");
    const { player, save } = await ensureMine(ctx);
    const totals = await walletTotals(ctx, player._id, save);
    const granted = save.coinsGranted ?? 0;
    const previous = await ctx.db
      .query("currencyTransactions")
      .withIndex("by_playerId_and_grantRequestId", (q) => q.eq("playerId", player._id).eq("grantRequestId", args.grantRequestId))
      .unique();
    if (previous !== null) return { status: "already-granted" as const, amount: previous.amount, balance: totals.balance, testCoins: granted };
    if (granted + args.amount > MAX_TEST_COINS) return { status: "cap-reached" as const, amount: 0, balance: totals.balance, testCoins: granted };

    const now = Date.now();
    const earned = totals.earned + args.amount;
    const balance = earned - totals.spent;
    await ctx.db.insert("currencyTransactions", {
      playerId: player._id,
      kind: "devGrant",
      amount: args.amount,
      grantRequestId: args.grantRequestId,
      balanceAfter: balance,
      createdAt: now,
    });
    await ctx.db.patch("gameSaves", save._id, { coinsEarned: earned, coinsSpent: totals.spent, coinsGranted: granted + args.amount, lastSavedAt: now });
    return { status: "granted" as const, amount: args.amount, balance, testCoins: granted + args.amount };
  },
});

const GAMEPLAY_TABLES = ["customerAttempts", "currencyTransactions", "inventoryItems", "gardenPlantings", "formulations", "unlocks", "tryOnSessions"] as const;
type GameplayTable = (typeof GAMEPLAY_TABLES)[number];

/** The caller's row IDs in one table, or null when there are more than `limit` (so nothing is changed). */
async function ownRows(ctx: MutationCtx, table: GameplayTable, playerId: Id<"players">, limit: number): Promise<Array<Id<GameplayTable>> | null> {
  let rows: Array<{ _id: Id<GameplayTable> }>;
  switch (table) {
    case "customerAttempts":
      rows = await ctx.db.query("customerAttempts").withIndex("by_playerId_and_attemptKey", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "currencyTransactions":
      rows = await ctx.db.query("currencyTransactions").withIndex("by_playerId_and_scenario", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "inventoryItems":
      rows = await ctx.db.query("inventoryItems").withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "gardenPlantings":
      rows = await ctx.db.query("gardenPlantings").withIndex("by_playerId_and_plantRequestId", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "formulations":
      rows = await ctx.db.query("formulations").withIndex("by_playerId_and_createdAt", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "unlocks":
      rows = await ctx.db.query("unlocks").withIndex("by_player", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
    case "tryOnSessions":
      rows = await ctx.db.query("tryOnSessions").withIndex("by_player", (q) => q.eq("playerId", playerId)).take(limit + 1);
      break;
  }
  return rows.length > limit ? null : rows.map((r) => r._id);
}

const tooLarge = v.object({ status: v.literal("too-large"), table: v.string(), limit: v.number() });

/**
 * Option A: makes customer requests replayable. Deletes this player's
 * recommendation history (customerAttempts) and clears the accepted request.
 * The recommendations that earned a payment are kept with their payment (the
 * Store Ledger reward history reads the product from them).
 * Reward payments, completed requests, coins and room unlocks stay, so a
 * request that already paid answers "already rewarded" (0 coins) when replayed.
 * All or nothing: refuses (changing nothing) above MAX_RESET_ROWS attempts.
 */
export const resetRecommendations = mutation({
  args: {},
  returns: v.union(v.object({ status: v.literal("reset"), attemptsRemoved: v.number() }), tooLarge),
  handler: async (ctx) => {
    assertDevTools();
    const { player, save } = await ensureMine(ctx);
    const attempts = await ctx.db
      .query("customerAttempts")
      .withIndex("by_playerId_and_attemptKey", (q) => q.eq("playerId", player._id))
      .take(MAX_RESET_ROWS + 1);
    if (attempts.length > MAX_RESET_ROWS) return { status: "too-large" as const, table: "customerAttempts", limit: MAX_RESET_ROWS };
    let removed = 0;
    for (const attempt of attempts) {
      if (attempt.rewardStatus === "rewarded") continue;
      await ctx.db.delete("customerAttempts", attempt._id);
      removed++;
    }
    await ctx.db.patch("gameSaves", save._id, { acceptedRequest: undefined, lastSavedAt: Date.now() });
    return { status: "reset" as const, attemptsRemoved: removed };
  },
});

/**
 * Start Fresh: resets this player's gameplay in one transaction (all or
 * nothing). Keeps the anonymous identity, the player profile (display name)
 * and the avatar. Clears the save's tutorial, request, completions and coin
 * totals, and deletes this player's recommendations, transactions (rewards,
 * purchases, test coins), inventory (supplies and ingredients), plantings and
 * harvests, Pigment Bench creations, unlock rows and try-on sessions. Refuses before changing anything
 * when the player has more than MAX_RESET_ROWS such rows in total.
 */
export const startFresh = mutation({
  args: { confirm: v.literal(START_FRESH_CONFIRMATION) },
  returns: v.union(v.object({ status: v.literal("reset"), removed: v.record(v.string(), v.number()) }), tooLarge),
  handler: async (ctx) => {
    assertDevTools();
    const { player, save } = await ensureMine(ctx);
    // Collect everything first; delete only if the whole reset fits in this transaction.
    const found: Array<[GameplayTable, Array<Id<GameplayTable>>]> = [];
    let budget = MAX_RESET_ROWS;
    for (const table of GAMEPLAY_TABLES) {
      const ids = await ownRows(ctx, table, player._id, budget);
      if (ids === null) return { status: "too-large" as const, table, limit: MAX_RESET_ROWS };
      budget -= ids.length;
      found.push([table, ids]);
    }
    const removed: Record<string, number> = {};
    for (const [table, ids] of found) {
      for (const id of ids) await ctx.db.delete(table, id);
      removed[table] = ids.length;
    }
    await ctx.db.patch("gameSaves", save._id, {
      tutorialCompletedSteps: [],
      tutorialSkipped: false,
      currentTutorialStep: undefined,
      acceptedRequest: undefined,
      firstRequestAcceptedAt: undefined,
      firstRequestScenario: undefined,
      completedRequests: [],
      coinsEarned: 0,
      coinsSpent: 0,
      coinsGranted: 0,
      lastSavedAt: Date.now(),
    });
    return { status: "reset" as const, removed };
  },
});
