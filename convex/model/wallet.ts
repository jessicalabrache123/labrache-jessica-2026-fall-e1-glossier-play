import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * The player's authoritative coins: totals of their currencyTransactions,
 * kept on the save (coinsEarned / coinsSpent) and updated in the SAME mutation
 * that inserts each transaction, so balance = earned - spent is always exact
 * and never needs an unbounded sum.
 *
 * Saves from Phase 3 have no totals yet; they only hold reward rows (at most one
 * per catalog scenario), so the totals are backfilled from those.
 */

const MAX_BACKFILL_ROWS = 500;

export interface WalletTotals {
  earned: number;
  spent: number;
  balance: number;
}

export async function walletTotals(ctx: QueryCtx, playerId: Id<"players">, save: Doc<"gameSaves">): Promise<WalletTotals> {
  if (save.coinsEarned !== undefined && save.coinsSpent !== undefined) {
    return { earned: save.coinsEarned, spent: save.coinsSpent, balance: save.coinsEarned - save.coinsSpent };
  }
  const rewards = await ctx.db
    .query("currencyTransactions")
    .withIndex("by_playerId_and_kind_and_createdAt", (q) => q.eq("playerId", playerId).eq("kind", "recommendationReward"))
    .take(MAX_BACKFILL_ROWS);
  const earned = rewards.reduce((sum, t) => sum + t.amount, 0);
  return { earned, spent: 0, balance: earned };
}
