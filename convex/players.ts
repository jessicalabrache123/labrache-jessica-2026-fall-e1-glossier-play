import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { avatarForPlayer, ensureMine, findMine } from "./model/players";

/**
 * Phase 1: one player and one save per signed-in (anonymous) user.
 *
 * Neither function takes a player, save or user id. The caller is identified
 * only by the verified access token, so one identity can never read or create
 * another identity's save.
 */

const mySaveValidator = v.object({
  playerId: v.id("players"),
  saveId: v.id("gameSaves"),
  isAnonymous: v.boolean(),
  playerCreatedAt: v.number(),
  saveCreatedAt: v.number(),
  lastPlayedAt: v.number(),
  schemaVersion: v.number(),
});

type MySave = typeof mySaveValidator.type;

async function describe(
  ctx: QueryCtx,
  userId: Id<"users">,
  player: Doc<"players">,
  save: Doc<"gameSaves">,
): Promise<MySave> {
  const user = await ctx.db.get("users", userId);
  return {
    playerId: player._id,
    saveId: save._id,
    isAnonymous: user?.isAnonymous === true,
    playerCreatedAt: player.createdAt,
    saveCreatedAt: save.createdAt,
    lastPlayedAt: player.lastPlayedAt,
    schemaVersion: save.schemaVersion,
  };
}

/** The caller's save, or null when signed out or not created yet. */
export const getMySave = query({
  args: {},
  returns: v.union(v.null(), mySaveValidator),
  handler: async (ctx) => {
    const mine = await findMine(ctx);
    if (mine === null) return null;
    return await describe(ctx, mine.userId, mine.player, mine.save);
  },
});

/**
 * Creates the caller's player and save on first use, otherwise returns the
 * existing ones. Safe to call on every visit and from several tabs.
 */
export const ensureMySave = mutation({
  args: {},
  returns: v.object({ created: v.boolean(), save: mySaveValidator }),
  handler: async (ctx) => {
    const { userId, player, save, created } = await ensureMine(ctx);
    return { created, save: await describe(ctx, userId, player, save) };
  },
});

/**
 * Title screen: does the caller have a game worth continuing?
 *
 * Read-only. It never signs anyone in, creates a player or save, or touches
 * lastPlayedAt (unlike ensureMySave). Returns null when signed out or when this
 * identity has no player/save yet: both mean "new player" to the Home page.
 *
 * A save row alone isn't progress: any visit to a game page creates an empty
 * one. Progress = anything the player did: tutorial steps or a skip, an
 * accepted or completed customer request, a recommendation, coins spent,
 * inventory, a planting or a formulation, or a saved avatar. Development test
 * coins alone don't count.
 */
const titleStatusValidator = v.object({
  hasSave: v.boolean(),
  hasProgress: v.boolean(),
  hasAvatar: v.boolean(),
  lastPlayedAt: v.union(v.null(), v.number()),
});

export const getTitleStatus = query({
  args: {},
  returns: v.union(v.null(), titleStatusValidator),
  handler: async (ctx) => {
    const mine = await findMine(ctx);
    if (mine === null) return null;
    const { player, save } = mine;
    const playerId = player._id;

    const hasAvatar = (await avatarForPlayer(ctx, playerId)) !== null;

    const savedProgress =
      (save.tutorialCompletedSteps?.length ?? 0) > 0 ||
      save.tutorialSkipped === true ||
      save.acceptedRequest !== undefined ||
      save.firstRequestAcceptedAt !== undefined ||
      (save.completedRequests?.length ?? 0) > 0 ||
      (save.coinsSpent ?? 0) > 0;

    const hasProgress =
      hasAvatar ||
      savedProgress ||
      (await ctx.db.query("customerAttempts").withIndex("by_playerId_and_attemptedAt", (q) => q.eq("playerId", playerId)).first()) !== null ||
      (await ctx.db.query("inventoryItems").withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", playerId)).first()) !== null ||
      (await ctx.db.query("gardenPlantings").withIndex("by_playerId_and_plantRequestId", (q) => q.eq("playerId", playerId)).first()) !== null ||
      (await ctx.db.query("formulations").withIndex("by_playerId_and_createdAt", (q) => q.eq("playerId", playerId)).first()) !== null;

    return {
      hasSave: true,
      hasProgress,
      hasAvatar,
      lastPlayedAt: Math.max(player.lastPlayedAt, save.lastSavedAt),
    };
  },
});
