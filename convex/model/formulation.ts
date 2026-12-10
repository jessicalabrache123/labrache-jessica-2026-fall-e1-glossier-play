import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** Phase 7: Pigment Bench formulation rules (server-side; the browser never decides these). */

export const MAX_CATALOG_FORMULAS = 50;
/** Saved formulations per player. */
export const MAX_FORMULATIONS = 100;
/** Newest creations returned in the saved snapshot. */
export const CREATIONS_SHOWN = 100;
export const NAME_MAX_LENGTH = 40;
export const MAX_INGREDIENT_QUANTITY = 10;

export const PRODUCT_TYPES = ["cheek-tint", "lip-tint"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export const PRODUCT_TYPE_LABEL: Record<ProductType, string> = { "cheek-tint": "Cheek Tint", "lip-tint": "Lip Tint" };

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Letters (any language), digits, spaces and a little punctuation. */
const NAME_CHARS = /^[\p{L}\p{N} '’\-&.,!?()]+$/u;

/**
 * A creation's name: optional (blank = the formula's own name), trimmed, inner
 * whitespace collapsed, 1-40 characters. Returns null when it isn't allowed.
 */
export function cleanCreationName(raw: string | undefined, fallback: string): string | null {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  if (name === "") return fallback;
  if ([...name].length > NAME_MAX_LENGTH || !NAME_CHARS.test(name)) return null;
  return name;
}

export const productTypeValidator = v.union(v.literal("cheek-tint"), v.literal("lip-tint"));

export const creationValidator = v.object({
  id: v.id("formulations"),
  formula: v.string(),
  name: v.string(),
  productType: productTypeValidator,
  baseProduct: v.string(),
  shadeName: v.string(),
  color: v.string(),
  ingredientsUsed: v.array(v.object({ ingredient: v.string(), quantity: v.number() })),
  createdAt: v.number(),
});

/** What the Pigment Bench shows for each formula (from the trusted catalog). */
export const formulaViewValidator = v.object({
  slug: v.string(),
  name: v.string(),
  productType: productTypeValidator,
  baseProduct: v.string(),
  shadeName: v.string(),
  color: v.string(),
  ingredient: v.string(),
  ingredientQuantity: v.number(),
});

export async function formulaBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"catalogFormulas"> | null> {
  return await ctx.db
    .query("catalogFormulas")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

export function creationView(f: Doc<"formulations">) {
  return {
    id: f._id,
    formula: f.formula,
    name: f.name,
    productType: f.productType,
    baseProduct: f.baseProduct,
    shadeName: f.shadeName,
    color: f.color,
    ingredientsUsed: f.ingredientsUsed,
    createdAt: f.createdAt,
  };
}
