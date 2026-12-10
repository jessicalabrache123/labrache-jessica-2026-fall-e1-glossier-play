import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { ensureMine, requireSlug } from "./model/players";
import { INGREDIENT_ITEM_TYPE, gardenOpen, ingredientBySlug, ingredientItemId } from "./model/garden";
import { MAX_FORMULATIONS, cleanCreationName, creationValidator, creationView, formulaBySlug } from "./model/formulation";

/**
 * Phase 7: the Pigment Bench in the Garden Studio.
 *
 * The browser sends only which formula the player picked (an identifier from the
 * Formulas CMS), an optional name and an idempotency key. The ingredient, its cost,
 * the product type, shade and colour all come from the trusted catalog; the
 * ingredient on hand comes from the player's own inventory. Using up the
 * ingredient and saving the creation happen in one transaction. A repeated
 * request ID returns "already-created" and changes nothing, and Convex runs
 * concurrent mutations one after another, so two tabs can't spend the same
 * pigment. Coins, supplies, plants and rewards are never touched here.
 */

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;

export const createFormulation = mutation({
  args: { formula: v.string(), name: v.optional(v.string()), formulationRequestId: v.string() },
  returns: v.object({
    status: v.union(
      v.literal("created"),
      v.literal("already-created"), // a retry, double click or other tab with the same request: nothing used twice
      v.literal("not-enough-ingredients"),
      v.literal("garden-closed"),
      v.literal("limit-reached"),
    ),
    creation: v.union(v.null(), creationValidator),
    // The formula's ingredient and how many the player has now.
    ingredient: v.object({ slug: v.string(), name: v.string(), needed: v.number(), onHand: v.number() }),
    creationCount: v.number(),
  }),
  handler: async (ctx, args) => {
    const slug = requireSlug(args.formula, "formula");
    if (!REQUEST_ID.test(args.formulationRequestId)) throw new Error("Invalid formulation request ID");
    if (args.name !== undefined && args.name.length > 200) throw new Error("Invalid name");
    const { player, save } = await ensureMine(ctx);

    const formula = await formulaBySlug(ctx, slug);
    if (formula === null) throw new Error("Unknown formula");
    const catalogIngredient = await ingredientBySlug(ctx, formula.ingredient);
    const item = await ctx.db
      .query("inventoryItems")
      .withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", player._id).eq("itemId", ingredientItemId(formula.ingredient)))
      .unique();
    const onHand = item?.itemType === INGREDIENT_ITEM_TYPE ? item.quantity : 0;
    const ingredient = { slug: formula.ingredient, name: catalogIngredient?.name ?? formula.ingredient, needed: formula.ingredientQuantity, onHand };
    const existing = await ctx.db
      .query("formulations")
      .withIndex("by_playerId_and_createdAt", (q) => q.eq("playerId", player._id))
      .take(MAX_FORMULATIONS);

    const previous = await ctx.db
      .query("formulations")
      .withIndex("by_playerId_and_formulationRequestId", (q) => q.eq("playerId", player._id).eq("formulationRequestId", args.formulationRequestId))
      .unique();
    if (previous) {
      if (previous.formula !== slug) throw new Error("Formulation request ID was already used for another formula");
      return { status: "already-created" as const, creation: creationView(previous), ingredient, creationCount: existing.length };
    }

    const refused = { creation: null, ingredient, creationCount: existing.length };
    if (!(await gardenOpen(ctx, save))) return { status: "garden-closed" as const, ...refused };
    const name = cleanCreationName(args.name, formula.name);
    if (name === null) throw new Error("Names can be 1-40 letters, numbers, spaces and simple punctuation");
    if (existing.length >= MAX_FORMULATIONS) return { status: "limit-reached" as const, ...refused };
    if (catalogIngredient === null || !item || item.itemType !== INGREDIENT_ITEM_TYPE || onHand < formula.ingredientQuantity)
      return { status: "not-enough-ingredients" as const, ...refused };

    const now = Date.now();
    const left = onHand - formula.ingredientQuantity;
    await ctx.db.patch("inventoryItems", item._id, { quantity: left, updatedAt: now });
    const id = await ctx.db.insert("formulations", {
      playerId: player._id,
      formula: formula.slug,
      name,
      productType: formula.productType,
      baseProduct: formula.baseProduct,
      shadeName: formula.shadeName,
      color: formula.color,
      ingredientsUsed: [{ ingredient: formula.ingredient, quantity: formula.ingredientQuantity }],
      formulationRequestId: args.formulationRequestId,
      createdAt: now,
    });
    await ctx.db.patch("gameSaves", save._id, { lastSavedAt: now });
    const creation = await ctx.db.get("formulations", id);
    return { status: "created" as const, creation: creationView(creation!), ingredient: { ...ingredient, onHand: left }, creationCount: existing.length + 1 };
  },
});
