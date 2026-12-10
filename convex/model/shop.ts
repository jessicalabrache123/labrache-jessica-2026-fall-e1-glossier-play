import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export const SHOP_ROOM = "supplies-shop";
export const MAX_CATALOG_SUPPLIES = 200;
export const MAX_CATALOG_ROOMS = 50;

export type SupplyStatus = "available" | "locked" | "coming-soon";

export async function supplyBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"catalogSupplies"> | null> {
  return await ctx.db
    .query("catalogSupplies")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

export async function roomBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"catalogRooms"> | null> {
  return await ctx.db
    .query("catalogRooms")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

/** Customer requests the player completed with a rewarded recommendation (trusted, server-written). */
export function completedScenarios(save: Doc<"gameSaves">): Set<string> {
  return new Set((save.completedRequests ?? []).map((c) => c.scenario));
}

function met(required: string[], completed: Set<string>): boolean {
  return required.every((s) => completed.has(s));
}

/** A room is open when its Rooms requirement is met. Missing from the catalog = closed. */
export function roomOpen(room: Doc<"catalogRooms"> | null, completed: Set<string>): boolean {
  return room !== null && met(room.requiredScenarios, completed);
}

/** The Supplies Shop is open when its Rooms requirement is met. Missing from the catalog = closed. */
export function shopOpen(shopRoom: Doc<"catalogRooms"> | null, completed: Set<string>): boolean {
  return roomOpen(shopRoom, completed);
}

/**
 * Same rules as the shop page: "Future feature" supplies are never available;
 * otherwise the shop must be open and the supply's own requirements met.
 * Uses only server-side progress, never the page's "Preview unlocked rooms" switch.
 */
export function supplyStatus(supply: Doc<"catalogSupplies">, open: boolean, completed: Set<string>): SupplyStatus {
  if (supply.availability === "coming-soon") return "coming-soon";
  if (!open || !met(supply.requiredScenarios, completed)) return "locked";
  return "available";
}
