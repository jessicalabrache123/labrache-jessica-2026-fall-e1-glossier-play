import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { avatarForPlayer, ensureMine, findMine, isSlug } from "./model/players";

/**
 * Phase 2: the player's profile (display name) and avatar.
 *
 * The display name is a profile label only. It's never used to identify or
 * authorize anyone; identity comes from the access token.
 *
 * The Avatar Customization page has no options yet, so avatar values can only
 * be checked for shape (option identifiers), not against a list of options.
 */

const DISPLAY_NAME_MAX = 24;
const AVATAR_FIELDS = ["skinTone", "hairstyle", "hairColor", "outfit", "headwear", "headwearColor"] as const;
const HEADWEAR_IDS = ["none", "headscarf"];

const avatarValidator = v.object({
  skinTone: v.union(v.null(), v.string()),
  hairstyle: v.union(v.null(), v.string()),
  hairColor: v.union(v.null(), v.string()),
  outfit: v.union(v.null(), v.string()),
  headwear: v.union(v.null(), v.string()),
  headwearColor: v.union(v.null(), v.string()),
  updatedAt: v.number(),
});

const profileValidator = v.object({
  displayName: v.union(v.null(), v.string()),
  avatar: v.union(v.null(), avatarValidator),
});

/** Control, zero-width and bidi-override characters (invisible or spoofable in a name). */
function isHiddenOrControl(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return c < 0x20 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || c === 0xfeff;
}

/** Trims, collapses spaces and rejects control characters. Returns null when invalid. */
export function cleanDisplayName(raw: string): string | null {
  const name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (name.length === 0 || [...name].length > DISPLAY_NAME_MAX) return null;
  if ([...name].some(isHiddenOrControl)) return null;
  return name;
}

/** The caller's display name and avatar, or null when signed out or not created yet. */
export const getMyProfile = query({
  args: {},
  returns: v.union(v.null(), profileValidator),
  handler: async (ctx) => {
    const mine = await findMine(ctx);
    if (mine === null) return null;
    const avatar = await avatarForPlayer(ctx, mine.player._id);
    return {
      displayName: mine.player.displayName ?? null,
      avatar:
        avatar === null
          ? null
          : {
              skinTone: avatar.skinTone ?? null,
              hairstyle: avatar.hairstyle ?? null,
              hairColor: avatar.hairColor ?? null,
              outfit: avatar.outfit ?? null,
              headwear: avatar.headwear ?? null,
              headwearColor: avatar.headwearColor ?? null,
              updatedAt: avatar.updatedAt,
            },
    };
  },
});

/** Sets (or clears, with null) the caller's display name. */
export const setMyDisplayName = mutation({
  args: { displayName: v.union(v.null(), v.string()) },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const { player } = await ensureMine(ctx);
    if (args.displayName === null) {
      await ctx.db.patch("players", player._id, { displayName: undefined });
      return null;
    }
    const name = cleanDisplayName(args.displayName);
    if (name === null) throw new Error(`Display name must be 1–${DISPLAY_NAME_MAX} characters`);
    await ctx.db.patch("players", player._id, { displayName: name });
    return name;
  },
});

/**
 * Saves the caller's avatar selections. Fields left out keep their current
 * value; null clears a field. Creates the player's single avatar row on first
 * save and updates it afterwards (never a second row).
 */
export const saveMyAvatar = mutation({
  args: {
    skinTone: v.optional(v.union(v.null(), v.string())),
    hairstyle: v.optional(v.union(v.null(), v.string())),
    hairColor: v.optional(v.union(v.null(), v.string())),
    outfit: v.optional(v.union(v.null(), v.string())),
    headwear: v.optional(v.union(v.null(), v.string())),
    headwearColor: v.optional(v.union(v.null(), v.string())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const patch: Partial<Record<(typeof AVATAR_FIELDS)[number], string | undefined>> = {};
    let touched = 0;
    for (const field of AVATAR_FIELDS) {
      const value = args[field];
      if (value === undefined) continue;
      touched++;
      if (value === null) patch[field] = undefined;
      else if (field === "headwear" && !HEADWEAR_IDS.includes(value)) throw new Error("Invalid headwear: use none or headscarf");
      else if (isSlug(value)) patch[field] = value;
      else throw new Error(`Invalid ${field}: use an option identifier`);
    }
    if (touched === 0) throw new Error("Nothing to save");

    const { player } = await ensureMine(ctx);
    const now = Date.now();
    const existing = await avatarForPlayer(ctx, player._id);
    if (existing === null) {
      await ctx.db.insert("avatars", { playerId: player._id, ...patch, updatedAt: now });
    } else {
      await ctx.db.patch("avatars", existing._id, { ...patch, updatedAt: now });
    }
    return null;
  },
});
