import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { completedScenarios, roomBySlug, roomOpen } from "./shop";

export const GARDEN_ROOM = "garden-studio";
/** The Garden Studio page has one planting pot. */
export const GARDEN_PLOTS = ["starter-pot"] as const;

export type GrowthStage = Doc<"gardenPlantings">["stage"];

/** One watering moves a plant exactly one stage (the page's existing sequence). */
export const NEXT_STAGE: Record<GrowthStage, GrowthStage | null> = { planted: "sprout", sprout: "bud", bud: "bloom", bloom: null };

/** Phase 6: every harvest yields exactly this many of its ingredient (decided here, never by the browser). */
export const HARVEST_QUANTITY = 1;
export const MAX_CATALOG_INGREDIENTS = 100;
/** inventoryItems key prefix for ingredients, so they never share a row with a supply. */
export const INGREDIENT_ITEM_PREFIX = "ingredient:";
export const INGREDIENT_ITEM_TYPE = "ingredient";

export function ingredientItemId(slug: string): string {
  return INGREDIENT_ITEM_PREFIX + slug;
}

/** Open when the Rooms requirement (Everyday Essentials) is completed in the player's trusted save. */
export async function gardenOpen(ctx: QueryCtx, save: Doc<"gameSaves">): Promise<boolean> {
  return roomOpen(await roomBySlug(ctx, GARDEN_ROOM), completedScenarios(save));
}

/** The plant currently in a plot (growing or fully grown, not yet harvested or cleared), or null. */
export async function activePlanting(ctx: QueryCtx, playerId: Id<"players">, plot: string): Promise<Doc<"gardenPlantings"> | null> {
  for (const status of ["growing", "complete"] as const) {
    const row = await ctx.db
      .query("gardenPlantings")
      .withIndex("by_playerId_and_plot_and_status", (q) => q.eq("playerId", playerId).eq("plot", plot).eq("status", status))
      .first();
    if (row) return row;
  }
  return null;
}

/** The trusted ingredient a seed grows into (Ingredients CMS "Grown from"), or null. */
export async function ingredientForSeed(ctx: QueryCtx, seed: string): Promise<Doc<"catalogIngredients"> | null> {
  return await ctx.db
    .query("catalogIngredients")
    .withIndex("by_grownFrom", (q) => q.eq("grownFrom", seed))
    .first();
}

export async function ingredientBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"catalogIngredients"> | null> {
  return await ctx.db
    .query("catalogIngredients")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

export function plantingView(p: Doc<"gardenPlantings">) {
  return { id: p._id, plot: p.plot, seed: p.seed, stage: p.stage, status: p.status, plantedAt: p.plantedAt, updatedAt: p.updatedAt };
}
