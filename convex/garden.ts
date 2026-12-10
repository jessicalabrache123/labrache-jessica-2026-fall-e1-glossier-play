import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { ensureMine, requireSlug } from "./model/players";
import { supplyBySlug } from "./model/shop";
import {
  GARDEN_PLOTS,
  HARVEST_QUANTITY,
  INGREDIENT_ITEM_TYPE,
  NEXT_STAGE,
  activePlanting,
  gardenOpen,
  ingredientBySlug,
  ingredientForSeed,
  ingredientItemId,
  plantingView,
} from "./model/garden";

/**
 * Phase 5: Garden Studio gameplay, validated on the server.
 *
 * The browser sends only what the player clicked (which seed, which pot) plus an
 * idempotency key. The server checks the room unlock (trusted completed requests),
 * the seed against the trusted catalog, the player's own Seed Packets and the pot,
 * then uses up one packet and creates the planting in one transaction. Watering
 * names the stage the page showed; the server advances exactly one stage from it,
 * so retries, double clicks and a second tab can never skip a stage. Coins are
 * never touched here.
 *
 * Phase 6: harvesting a bloomed plant gives exactly one of the ingredient its
 * seed grows into (trusted catalog), marks the plant harvested (kept as
 * history) and frees the pot, all in one transaction. A plant can be harvested
 * once: retries, double clicks and other tabs get "already-harvested".
 */

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;
const stageValidator = v.union(v.literal("planted"), v.literal("sprout"), v.literal("bud"), v.literal("bloom"));
const plantingValidator = v.object({
  id: v.id("gardenPlantings"),
  plot: v.string(),
  seed: v.string(),
  stage: stageValidator,
  status: v.union(v.literal("growing"), v.literal("complete"), v.literal("cleared"), v.literal("harvested")),
  plantedAt: v.number(),
  updatedAt: v.number(),
});

function requirePlot(plot: string): string {
  if (!(GARDEN_PLOTS as readonly string[]).includes(plot)) throw new Error("Unknown plot");
  return plot;
}

export const plantSeed = mutation({
  args: { seed: v.string(), plot: v.string(), plantRequestId: v.string() },
  returns: v.object({
    status: v.union(
      v.literal("planted"),
      v.literal("already-processed"),
      v.literal("garden-closed"),
      v.literal("not-a-seed"),
      v.literal("no-seeds"),
      v.literal("pot-in-use"),
    ),
    planting: v.union(v.null(), plantingValidator),
    // Packets of this seed the player has left.
    seedsLeft: v.number(),
  }),
  handler: async (ctx, args) => {
    const seed = requireSlug(args.seed, "seed");
    const plot = requirePlot(args.plot);
    if (!REQUEST_ID.test(args.plantRequestId)) throw new Error("Invalid plant request ID");
    const { player, save } = await ensureMine(ctx);

    const item = await ctx.db
      .query("inventoryItems")
      .withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", player._id).eq("itemId", seed))
      .unique();
    const onHand = item?.itemType === "supply" ? item.quantity : 0;

    const previous = await ctx.db
      .query("gardenPlantings")
      .withIndex("by_playerId_and_plantRequestId", (q) => q.eq("playerId", player._id).eq("plantRequestId", args.plantRequestId))
      .unique();
    if (previous) {
      if (previous.seed !== seed || previous.plot !== plot) throw new Error("Plant request ID was already used for another planting");
      return { status: "already-processed" as const, planting: plantingView(previous), seedsLeft: onHand };
    }

    const current = await activePlanting(ctx, player._id, plot);
    const refused = { planting: current ? plantingView(current) : null, seedsLeft: onHand };
    if (!(await gardenOpen(ctx, save))) return { status: "garden-closed" as const, ...refused };
    const supply = await supplyBySlug(ctx, seed);
    if (supply === null || supply.gardenRole !== "seed" || supply.availability !== "available") return { status: "not-a-seed" as const, ...refused };
    if (current) return { status: "pot-in-use" as const, ...refused };
    if (!item || onHand < 1) return { status: "no-seeds" as const, ...refused };

    const now = Date.now();
    await ctx.db.patch("inventoryItems", item._id, { quantity: onHand - 1, updatedAt: now });
    const id = await ctx.db.insert("gardenPlantings", {
      playerId: player._id,
      plot,
      seed,
      stage: "planted",
      status: "growing",
      plantRequestId: args.plantRequestId,
      plantedAt: now,
      updatedAt: now,
    });
    await ctx.db.patch("gameSaves", save._id, { lastSavedAt: now });
    const planting = await ctx.db.get("gardenPlantings", id);
    return { status: "planted" as const, planting: plantingView(planting!), seedsLeft: onHand - 1 };
  },
});

export const waterPlant = mutation({
  args: { planting: v.id("gardenPlantings"), fromStage: stageValidator },
  returns: v.object({
    status: v.union(
      v.literal("watered"),
      v.literal("already-processed"), // a retry: this stage was already reached
      v.literal("stale"), // the plant moved on in another tab; nothing changed
      v.literal("grown"),
      v.literal("not-planted"),
      v.literal("garden-closed"),
    ),
    planting: v.union(v.null(), plantingValidator),
  }),
  handler: async (ctx, args) => {
    const { player, save } = await ensureMine(ctx);
    const row = await ctx.db.get("gardenPlantings", args.planting);
    // Another player's planting looks exactly like a missing one.
    if (row === null || row.playerId !== player._id || row.status === "cleared" || row.status === "harvested") return { status: "not-planted" as const, planting: null };
    if (!(await gardenOpen(ctx, save))) return { status: "garden-closed" as const, planting: plantingView(row) };

    const next = NEXT_STAGE[args.fromStage];
    if (row.stage === args.fromStage) {
      if (next === null) return { status: "grown" as const, planting: plantingView(row) };
      const now = Date.now();
      await ctx.db.patch("gardenPlantings", row._id, {
        stage: next,
        updatedAt: now,
        ...(next === "bloom" ? { status: "complete" as const, completedAt: now } : {}),
      });
      await ctx.db.patch("gameSaves", save._id, { lastSavedAt: now });
      return { status: "watered" as const, planting: plantingView((await ctx.db.get("gardenPlantings", row._id))!) };
    }
    if (next !== null && row.stage === next) return { status: "already-processed" as const, planting: plantingView(row) };
    return { status: "stale" as const, planting: plantingView(row) };
  },
});

const ingredientResultValidator = v.object({
  slug: v.string(),
  name: v.string(),
  // How many this harvest gave (always HARVEST_QUANTITY).
  quantity: v.number(),
  // How many of this ingredient the player now has.
  onHand: v.number(),
});

/** Harvests a bloomed plant: one ingredient from the trusted catalog, the plant kept as history, the pot freed. */
export const harvestPlant = mutation({
  args: { planting: v.id("gardenPlantings") },
  returns: v.object({
    status: v.union(
      v.literal("harvested"),
      v.literal("already-harvested"), // a retry or another tab: nothing given twice
      v.literal("not-grown"),
      v.literal("not-planted"),
      v.literal("garden-closed"),
      v.literal("no-ingredient"), // the seed has no ingredient in the catalog: nothing changed
    ),
    planting: v.union(v.null(), plantingValidator),
    ingredient: v.union(v.null(), ingredientResultValidator),
  }),
  handler: async (ctx, args) => {
    const { player, save } = await ensureMine(ctx);
    const row = await ctx.db.get("gardenPlantings", args.planting);
    // Another player's planting looks exactly like a missing one. Phase 5 "cleared" plants are never harvested.
    if (row === null || row.playerId !== player._id || row.status === "cleared") return { status: "not-planted" as const, planting: null, ingredient: null };

    const onHandOf = async (slug: string) => {
      const item = await ctx.db
        .query("inventoryItems")
        .withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", player._id).eq("itemId", ingredientItemId(slug)))
        .unique();
      return { item, onHand: item?.itemType === INGREDIENT_ITEM_TYPE ? item.quantity : 0 };
    };

    if (row.status === "harvested") {
      const slug = row.ingredient ?? "";
      const catalog = slug ? await ingredientBySlug(ctx, slug) : null;
      const { onHand } = await onHandOf(slug);
      return {
        status: "already-harvested" as const,
        planting: plantingView(row),
        ingredient: { slug, name: catalog?.name ?? slug, quantity: row.ingredientQuantity ?? 0, onHand },
      };
    }
    if (!(await gardenOpen(ctx, save))) return { status: "garden-closed" as const, planting: plantingView(row), ingredient: null };
    if (row.status !== "complete" || row.stage !== "bloom") return { status: "not-grown" as const, planting: plantingView(row), ingredient: null };

    const ingredient = await ingredientForSeed(ctx, row.seed);
    if (ingredient === null) return { status: "no-ingredient" as const, planting: plantingView(row), ingredient: null };

    const now = Date.now();
    const { item, onHand } = await onHandOf(ingredient.slug);
    if (item && item.itemType !== INGREDIENT_ITEM_TYPE) throw new Error("Inventory conflict");
    const total = onHand + HARVEST_QUANTITY;
    if (item) await ctx.db.patch("inventoryItems", item._id, { quantity: total, updatedAt: now });
    else
      await ctx.db.insert("inventoryItems", {
        playerId: player._id,
        itemId: ingredientItemId(ingredient.slug),
        itemType: INGREDIENT_ITEM_TYPE,
        quantity: total,
        updatedAt: now,
      });
    await ctx.db.patch("gardenPlantings", row._id, {
      status: "harvested",
      harvestedAt: now,
      ingredient: ingredient.slug,
      ingredientQuantity: HARVEST_QUANTITY,
      updatedAt: now,
    });
    await ctx.db.patch("gameSaves", save._id, { lastSavedAt: now });
    return {
      status: "harvested" as const,
      planting: plantingView((await ctx.db.get("gardenPlantings", row._id))!),
      ingredient: { slug: ingredient.slug, name: ingredient.name, quantity: HARVEST_QUANTITY, onHand: total },
    };
  },
});
