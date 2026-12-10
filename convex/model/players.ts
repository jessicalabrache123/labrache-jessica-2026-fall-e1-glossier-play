import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Shared helpers: the caller's identity always comes from the verified access
 * token, never from an argument, so a player can only reach their own rows.
 */

export const SAVE_SCHEMA_VERSION = 2;
/** Avoid rewriting the player row on every request. */
const LAST_PLAYED_RESOLUTION_MS = 60_000;

/** Lowercase CMS-style identifier ("first-customer", "service-bell"). */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 120;

export function isSlug(value: string): boolean {
  return value.length > 0 && value.length <= MAX_SLUG_LENGTH && SLUG.test(value);
}

export function requireSlug(value: string, field: string): string {
  if (!isSlug(value)) throw new Error(`Invalid ${field}`);
  return value;
}

export async function playerForUser(ctx: QueryCtx, userId: Id<"users">): Promise<Doc<"players"> | null> {
  return await ctx.db
    .query("players")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

export async function saveForPlayer(ctx: QueryCtx, playerId: Id<"players">): Promise<Doc<"gameSaves"> | null> {
  return await ctx.db
    .query("gameSaves")
    .withIndex("by_playerId", (q) => q.eq("playerId", playerId))
    .unique();
}

export async function avatarForPlayer(ctx: QueryCtx, playerId: Id<"players">): Promise<Doc<"avatars"> | null> {
  return await ctx.db
    .query("avatars")
    .withIndex("by_playerId", (q) => q.eq("playerId", playerId))
    .unique();
}

/** The caller's player and save, or null when signed out or not created yet (queries). */
export async function findMine(
  ctx: QueryCtx,
): Promise<{ userId: Id<"users">; player: Doc<"players">; save: Doc<"gameSaves"> } | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  const player = await playerForUser(ctx, userId);
  if (player === null) return null;
  const save = await saveForPlayer(ctx, player._id);
  if (save === null) return null;
  return { userId, player, save };
}

/**
 * The caller's player and save, creating them on first use (mutations).
 * Convex mutations are serializable transactions, so two concurrent calls
 * can't both insert: one retries and finds the other's rows.
 */
export async function ensureMine(
  ctx: MutationCtx,
): Promise<{ userId: Id<"users">; player: Doc<"players">; save: Doc<"gameSaves">; created: boolean }> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Not signed in");
  const now = Date.now();
  let created = false;

  let player = await playerForUser(ctx, userId);
  if (player === null) {
    const playerId = await ctx.db.insert("players", { userId, createdAt: now, lastPlayedAt: now });
    player = (await ctx.db.get("players", playerId))!;
    created = true;
  } else if (now - player.lastPlayedAt > LAST_PLAYED_RESOLUTION_MS) {
    await ctx.db.patch("players", player._id, { lastPlayedAt: now });
    player = { ...player, lastPlayedAt: now };
  }

  let save = await saveForPlayer(ctx, player._id);
  if (save === null) {
    const saveId = await ctx.db.insert("gameSaves", {
      playerId: player._id,
      schemaVersion: SAVE_SCHEMA_VERSION,
      createdAt: now,
      lastSavedAt: now,
    });
    save = (await ctx.db.get("gameSaves", saveId))!;
    created = true;
  }
  return { userId, player, save, created };
}
