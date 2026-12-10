import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { ensureMine, requireSlug } from "./model/players";
import { walletTotals } from "./model/wallet";
import { SHOP_ROOM, completedScenarios, roomBySlug, shopOpen, supplyBySlug, supplyStatus } from "./model/shop";

/**
 * Phase 4: Supplies Shop purchases.
 *
 * The browser sends only the Supply identifier and a purchase request ID it
 * generated. Price, availability, unlocks and balance all come from the server
 * (trusted catalog + this player's saved progress and totals). The purchase row,
 * the inventory change and the new totals are written in one mutation (a Convex
 * transaction): all or nothing. Concurrent purchases are serialized by Convex, so
 * they can't spend the same coins twice. A repeated request ID returns
 * "already-processed" and changes nothing.
 */

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;

const statusValidator = v.union(
  v.literal("purchased"),
  v.literal("already-processed"),
  v.literal("insufficient-funds"),
  v.literal("locked"),
  v.literal("coming-soon"),
  v.literal("shop-closed"),
);

export const purchaseSupply = mutation({
  args: { supply: v.string(), purchaseRequestId: v.string() },
  returns: v.object({
    status: statusValidator,
    supply: v.string(),
    price: v.number(),
    // Units of this supply the player now owns.
    quantity: v.number(),
    earned: v.number(),
    spent: v.number(),
    balance: v.number(),
  }),
  handler: async (ctx, args) => {
    const slug = requireSlug(args.supply, "supply");
    if (!REQUEST_ID.test(args.purchaseRequestId)) throw new Error("Invalid purchase request ID");
    const { player, save } = await ensureMine(ctx);

    const item = await ctx.db
      .query("inventoryItems")
      .withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", player._id).eq("itemId", slug))
      .unique();
    const owned = item?.itemType === "supply" ? item.quantity : 0;
    const totals = await walletTotals(ctx, player._id, save);

    const previous = await ctx.db
      .query("currencyTransactions")
      .withIndex("by_playerId_and_purchaseRequestId", (q) => q.eq("playerId", player._id).eq("purchaseRequestId", args.purchaseRequestId))
      .unique();
    if (previous) {
      if (previous.supply !== slug) throw new Error("Purchase request ID was already used for another supply");
      return { status: "already-processed" as const, supply: slug, price: -previous.amount, quantity: owned, ...totals };
    }

    const supply = await supplyBySlug(ctx, slug);
    if (supply === null) throw new Error("Unknown supply");
    const completed = completedScenarios(save);
    const open = shopOpen(await roomBySlug(ctx, SHOP_ROOM), completed);
    const status = supplyStatus(supply, open, completed);
    const refused = { supply: slug, price: supply.price, quantity: owned, ...totals };
    if (status === "coming-soon") return { status: "coming-soon" as const, ...refused };
    if (!open) return { status: "shop-closed" as const, ...refused };
    if (status === "locked") return { status: "locked" as const, ...refused };
    if (totals.balance < supply.price) return { status: "insufficient-funds" as const, ...refused };

    const now = Date.now();
    const spent = totals.spent + supply.price;
    const balance = totals.earned - spent;
    await ctx.db.insert("currencyTransactions", {
      playerId: player._id,
      kind: "supplyPurchase",
      amount: -supply.price,
      supply: slug,
      purchaseRequestId: args.purchaseRequestId,
      balanceAfter: balance,
      createdAt: now,
    });
    if (item) await ctx.db.patch("inventoryItems", item._id, { quantity: owned + 1, updatedAt: now });
    else await ctx.db.insert("inventoryItems", { playerId: player._id, itemId: slug, itemType: "supply", quantity: 1, updatedAt: now });
    await ctx.db.patch("gameSaves", save._id, { coinsEarned: totals.earned, coinsSpent: spent, lastSavedAt: now });

    return { status: "purchased" as const, supply: slug, price: supply.price, quantity: owned + 1, earned: totals.earned, spent, balance };
  },
});
