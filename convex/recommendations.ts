import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { ensureMine, findMine, requireSlug } from "./model/players";
import { MAX_CATALOG_SCENARIOS, evaluateRecommendation, scenarioBySlug } from "./model/catalog";
import { walletTotals } from "./model/wallet";
import { MAX_CATALOG_ROOMS, MAX_CATALOG_SUPPLIES, SHOP_ROOM, completedScenarios, roomBySlug, roomOpen, shopOpen, supplyStatus } from "./model/shop";
import { CREATIONS_SHOWN, MAX_CATALOG_FORMULAS, MAX_FORMULATIONS, creationValidator, creationView, formulaViewValidator } from "./model/formulation";
import { GARDEN_PLOTS, GARDEN_ROOM, INGREDIENT_ITEM_PREFIX, INGREDIENT_ITEM_TYPE, MAX_CATALOG_INGREDIENTS, activePlanting, plantingView } from "./model/garden";

/**
 * Phase 3: customer recommendations and earned coins.
 *
 * The browser sends only WHAT was submitted (scenario, product, the applied
 * layer intensities, and when). The server decides success from the trusted
 * catalog, and pays the catalog Reward only when:
 *   - the result is a success,
 *   - the scenario is the player's accepted request saved in Convex, and
 *   - this player hasn't been rewarded for this scenario before.
 * The attempt, the reward transaction and the request completion are written in
 * one mutation (a Convex transaction), so they happen together or not at all.
 * The same submission (same attemptKey) is recorded once; repeats return the
 * original result, so refreshes and network retries can't pay twice.
 */

const MAX_LAYERS = 50;
const MAX_COMPLETED_REQUESTS = 200;
const HISTORY_LIMIT = 50;
/** Submissions can't be dated in the future (small allowance for clock skew) or before 2024. */
const CLOCK_SKEW_MS = 5 * 60_000;
const EARLIEST_SUBMISSION = Date.UTC(2024, 0, 1);

const resultValidator = v.union(v.literal("success"), v.literal("failure"));
/** null when accepted, and for failures saved before reasons were recorded. */
const reasonValidator = v.union(v.null(), v.literal("wrong_product"), v.literal("too_intense"), v.literal("too_subtle"));
const rewardStatusValidator = v.union(
  v.literal("rewarded"),
  v.literal("already-rewarded"),
  v.literal("not-accepted"),
  v.literal("failed"),
);

const attemptValidator = v.object({
  attemptKey: v.string(),
  scenario: v.string(),
  customer: v.string(),
  product: v.string(),
  peakIntensity: v.number(),
  result: resultValidator,
  reason: reasonValidator,
  rewardStatus: rewardStatusValidator,
  rewardAmount: v.number(),
  submittedAt: v.number(),
  attemptedAt: v.number(),
});

function publicAttempt(a: Doc<"customerAttempts">) {
  return {
    attemptKey: a.attemptKey,
    scenario: a.scenario,
    customer: a.customer,
    product: a.product,
    peakIntensity: a.peakIntensity,
    result: a.result,
    reason: a.reason ?? null,
    rewardStatus: a.rewardStatus,
    rewardAmount: a.rewardAmount,
    submittedAt: a.submittedAt,
    attemptedAt: a.attemptedAt,
  };
}

export const submitRecommendation = mutation({
  args: {
    scenario: v.string(),
    product: v.string(),
    // Intensity (0-100) of each applied layer, as shown on the Try-On page.
    intensities: v.array(v.number()),
    submittedAt: v.number(),
  },
  returns: v.object({ attempt: attemptValidator, duplicate: v.boolean() }),
  handler: async (ctx, args) => {
    const scenarioSlug = requireSlug(args.scenario, "scenario");
    const product = requireSlug(args.product, "product");
    if (args.intensities.length === 0 || args.intensities.length > MAX_LAYERS) throw new Error("Invalid layers");
    for (const i of args.intensities) if (!Number.isFinite(i) || i < 0 || i > 100) throw new Error("Invalid intensity");
    const now = Date.now();
    const submittedAt = Math.round(args.submittedAt);
    if (!Number.isFinite(submittedAt) || submittedAt < EARLIEST_SUBMISSION || submittedAt > now + CLOCK_SKEW_MS) throw new Error("Invalid submission time");

    const { player, save } = await ensureMine(ctx);
    // Same key format as the Framer Store Ledger's recommendation id.
    const attemptKey = `${submittedAt}:${scenarioSlug}:${product}`;
    const existing = await ctx.db
      .query("customerAttempts")
      .withIndex("by_playerId_and_attemptKey", (q) => q.eq("playerId", player._id).eq("attemptKey", attemptKey))
      .unique();
    if (existing) return { attempt: publicAttempt(existing), duplicate: true };

    const scenario = await scenarioBySlug(ctx, scenarioSlug);
    if (scenario === null) throw new Error("Unknown customer request");

    const peakIntensity = Math.round(Math.max(...args.intensities));
    const { result, reason } = evaluateRecommendation(scenario, product, peakIntensity);

    let rewardStatus: Doc<"customerAttempts">["rewardStatus"];
    if (result === "failure") rewardStatus = "failed";
    else if (save.acceptedRequest?.scenario !== scenarioSlug) rewardStatus = "not-accepted";
    else {
      const paid = await ctx.db
        .query("currencyTransactions")
        .withIndex("by_playerId_and_scenario", (q) => q.eq("playerId", player._id).eq("scenario", scenarioSlug))
        .first();
      rewardStatus = paid ? "already-rewarded" : "rewarded";
    }
    const rewardAmount = rewardStatus === "rewarded" ? scenario.reward : 0;
    // Read before inserting the reward row (the backfill for older saves sums reward rows).
    const totals = rewardStatus === "rewarded" ? await walletTotals(ctx, player._id, save) : null;

    const attemptId = await ctx.db.insert("customerAttempts", {
      playerId: player._id,
      attemptKey,
      scenario: scenarioSlug,
      customer: scenario.customer,
      product,
      peakIntensity,
      result,
      ...(reason === null ? {} : { reason }),
      rewardStatus,
      rewardAmount,
      submittedAt,
      attemptedAt: now,
    });

    if (rewardStatus === "rewarded") {
      await ctx.db.insert("currencyTransactions", {
        playerId: player._id,
        kind: "recommendationReward",
        amount: rewardAmount,
        scenario: scenarioSlug,
        attemptId,
        createdAt: now,
      });
      const completed = save.completedRequests ?? [];
      await ctx.db.patch("gameSaves", save._id, {
        ...(completed.some((c) => c.scenario === scenarioSlug)
          ? {}
          : { completedRequests: [...completed, { scenario: scenarioSlug, completedAt: now }].slice(-MAX_COMPLETED_REQUESTS) }),
        coinsEarned: totals!.earned + rewardAmount,
        coinsSpent: totals!.spent,
        lastSavedAt: now,
      });
    }

    const attempt = (await ctx.db.get("customerAttempts", attemptId))!;
    return { attempt: publicAttempt(attempt), duplicate: false };
  },
});

/**
 * The caller's saved economy, read by BOTH the Store Ledger and the Supplies Shop:
 * the authoritative balance (earned - spent), reward and purchase transactions,
 * inventory, recent recommendations, completed requests, and which supplies the
 * server will sell to this player right now.
 */
export const getMyLedger = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      earned: v.number(),
      spent: v.number(),
      balance: v.number(),
      transactions: v.array(
        v.object({
          scenario: v.string(),
          scenarioName: v.string(),
          amount: v.number(),
          product: v.string(),
          createdAt: v.number(),
        }),
      ),
      purchases: v.array(
        v.object({
          supply: v.string(),
          supplyName: v.string(),
          price: v.number(),
          balanceAfter: v.number(),
          createdAt: v.number(),
        }),
      ),
      inventory: v.array(v.object({ supply: v.string(), supplyName: v.string(), quantity: v.number() })),
      attempts: v.array(v.object({ ...attemptValidator.fields, scenarioName: v.string() })),
      completedRequests: v.array(v.object({ scenario: v.string(), completedAt: v.number() })),
      shopOpen: v.boolean(),
      // Phase 5: every room's unlock state for this player (decided by the server).
      rooms: v.array(v.object({ slug: v.string(), name: v.string(), unlockRequirement: v.string(), open: v.boolean() })),
      garden: v.object({
        open: v.boolean(),
        planting: v.union(
          v.null(),
          v.object({
            id: v.id("gardenPlantings"),
            plot: v.string(),
            seed: v.string(),
            stage: v.union(v.literal("planted"), v.literal("sprout"), v.literal("bud"), v.literal("bloom")),
            status: v.union(v.literal("growing"), v.literal("complete"), v.literal("cleared"), v.literal("harvested")),
            plantedAt: v.number(),
            updatedAt: v.number(),
          }),
        ),
      }),
      // Development testing tools: test coins included in earned and balance, and their grants (newest first, up to 50).
      testCoins: v.number(),
      testCoinGrants: v.array(v.object({ amount: v.number(), balanceAfter: v.number(), createdAt: v.number() })),
      // Phase 6: harvested ingredients on hand (separate from supplies; never sold).
      ingredients: v.array(v.object({ ingredient: v.string(), name: v.string(), quantity: v.number() })),
      // Phase 6: harvested plants, newest first (up to 50).
      harvests: v.array(
        v.object({
          seed: v.string(),
          seedName: v.string(),
          ingredient: v.string(),
          ingredientName: v.string(),
          quantity: v.number(),
          harvestedAt: v.number(),
        }),
      ),
      // Phase 7: the Pigment Bench formulas (trusted catalog), the player's saved
      // creations (newest first, all of them: at most MAX_FORMULATIONS) and the limit.
      formulas: v.array(formulaViewValidator),
      creations: v.array(creationValidator),
      creationLimit: v.number(),
      supplies: v.array(
        v.object({
          slug: v.string(),
          price: v.number(),
          status: v.union(v.literal("available"), v.literal("locked"), v.literal("coming-soon")),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    const mine = await findMine(ctx);
    if (mine === null) return null;
    const playerId = mine.player._id;
    const names = new Map((await ctx.db.query("catalogScenarios").take(MAX_CATALOG_SCENARIOS)).map((s) => [s.slug, s.name]));
    const catalog = await ctx.db.query("catalogSupplies").take(MAX_CATALOG_SUPPLIES);
    const supplyNames = new Map(catalog.map((s) => [s.slug, s.name]));

    // At most one reward per scenario, so this is bounded by the catalog size.
    const rewards = await ctx.db
      .query("currencyTransactions")
      .withIndex("by_playerId_and_kind_and_createdAt", (q) => q.eq("playerId", playerId).eq("kind", "recommendationReward"))
      .order("desc")
      .take(MAX_CATALOG_SCENARIOS);
    const transactions = [];
    for (const t of rewards) {
      const attempt = t.attemptId ? await ctx.db.get("customerAttempts", t.attemptId) : null;
      const scenario = t.scenario ?? "";
      transactions.push({ scenario, scenarioName: names.get(scenario) ?? scenario, amount: t.amount, product: attempt?.product ?? "", createdAt: t.createdAt });
    }

    const purchaseRows = await ctx.db
      .query("currencyTransactions")
      .withIndex("by_playerId_and_kind_and_createdAt", (q) => q.eq("playerId", playerId).eq("kind", "supplyPurchase"))
      .order("desc")
      .take(HISTORY_LIMIT);
    const purchases = purchaseRows.map((t) => {
      const supply = t.supply ?? "";
      return { supply, supplyName: supplyNames.get(supply) ?? supply, price: -t.amount, balanceAfter: t.balanceAfter ?? 0, createdAt: t.createdAt };
    });

    const items = await ctx.db
      .query("inventoryItems")
      .withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", playerId))
      .take(MAX_CATALOG_SUPPLIES + MAX_CATALOG_INGREDIENTS);
    const ingredientNames = new Map((await ctx.db.query("catalogIngredients").take(MAX_CATALOG_INGREDIENTS)).map((i) => [i.slug, i.name]));
    const ingredients = items
      .filter((i) => i.itemType === INGREDIENT_ITEM_TYPE && i.quantity > 0 && i.itemId.startsWith(INGREDIENT_ITEM_PREFIX))
      .map((i) => {
        const slug = i.itemId.slice(INGREDIENT_ITEM_PREFIX.length);
        return { ingredient: slug, name: ingredientNames.get(slug) ?? slug, quantity: i.quantity };
      });
    const harvestRows = await ctx.db
      .query("gardenPlantings")
      .withIndex("by_playerId_and_status_and_harvestedAt", (q) => q.eq("playerId", playerId).eq("status", "harvested"))
      .order("desc")
      .take(HISTORY_LIMIT);
    const harvests = harvestRows.map((h) => {
      const ingredient = h.ingredient ?? "";
      return {
        seed: h.seed,
        seedName: supplyNames.get(h.seed) ?? h.seed,
        ingredient,
        ingredientName: ingredientNames.get(ingredient) ?? ingredient,
        quantity: h.ingredientQuantity ?? 0,
        harvestedAt: h.harvestedAt ?? h.updatedAt,
      };
    });
    const inventory = items
      .filter((i) => i.itemType === "supply" && i.quantity > 0)
      .map((i) => ({ supply: i.itemId, supplyName: supplyNames.get(i.itemId) ?? i.itemId, quantity: i.quantity }));

    const grantRows = await ctx.db
      .query("currencyTransactions")
      .withIndex("by_playerId_and_kind_and_createdAt", (q) => q.eq("playerId", playerId).eq("kind", "devGrant"))
      .order("desc")
      .take(HISTORY_LIMIT);
    const testCoinGrants = grantRows.map((t) => ({ amount: t.amount, balanceAfter: t.balanceAfter ?? 0, createdAt: t.createdAt }));

    const attempts = await ctx.db
      .query("customerAttempts")
      .withIndex("by_playerId_and_attemptedAt", (q) => q.eq("playerId", playerId))
      .order("desc")
      .take(HISTORY_LIMIT);

    const completed = completedScenarios(mine.save);
    const open = shopOpen(await roomBySlug(ctx, SHOP_ROOM), completed);
    const totals = await walletTotals(ctx, playerId, mine.save);
    const rooms = (await ctx.db.query("catalogRooms").take(MAX_CATALOG_ROOMS)).map((r) => ({
      slug: r.slug,
      name: r.name,
      unlockRequirement: r.unlockRequirement,
      open: roomOpen(r, completed),
    }));
    const planting = await activePlanting(ctx, playerId, GARDEN_PLOTS[0]);
    const formulas = (await ctx.db.query("catalogFormulas").take(MAX_CATALOG_FORMULAS)).map((f) => ({
      slug: f.slug,
      name: f.name,
      productType: f.productType,
      baseProduct: f.baseProduct,
      shadeName: f.shadeName,
      color: f.color,
      ingredient: f.ingredient,
      ingredientQuantity: f.ingredientQuantity,
    }));
    const creations = await ctx.db
      .query("formulations")
      .withIndex("by_playerId_and_createdAt", (q) => q.eq("playerId", playerId))
      .order("desc")
      .take(CREATIONS_SHOWN);

    return {
      ...totals,
      transactions,
      purchases,
      inventory,
      attempts: attempts.map((a) => ({ ...publicAttempt(a), scenarioName: names.get(a.scenario) ?? a.scenario })),
      completedRequests: mine.save.completedRequests ?? [],
      shopOpen: open,
      rooms,
      garden: { open: rooms.some((r) => r.slug === GARDEN_ROOM && r.open), planting: planting ? plantingView(planting) : null },
      testCoins: mine.save.coinsGranted ?? 0,
      testCoinGrants,
      ingredients,
      harvests,
      formulas,
      creations: creations.map(creationView),
      creationLimit: MAX_FORMULATIONS,
      supplies: catalog.map((s) => ({ slug: s.slug, price: s.price, status: supplyStatus(s, open, completed) })),
    };
  },
});
