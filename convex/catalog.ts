import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { MAX_CATALOG_SCENARIOS, scenarioProblems } from "./model/catalog";
import { isSlug } from "./model/players";
import { MAX_CATALOG_ROOMS, MAX_CATALOG_SUPPLIES, SHOP_ROOM } from "./model/shop";
import { GARDEN_ROOM, MAX_CATALOG_INGREDIENTS } from "./model/garden";
import { HEX_COLOR, MAX_CATALOG_FORMULAS, MAX_INGREDIENT_QUANTITY } from "./model/formulation";

/**
 * Trusted Customer Scenarios catalog. Both functions are INTERNAL: browsers
 * can't call them. Import from the terminal (dev deployment):
 *
 *   see catalog/README.md (compact JSON argument; works on Windows too)
 *
 * The whole file is validated first; any problem rejects the import and
 * changes nothing. Scenarios missing from the file are reported, not deleted.
 */

const scenarioValidator = v.object({
  slug: v.string(),
  name: v.string(),
  customer: v.string(),
  reward: v.number(),
  maxIntensity: v.number(),
  minIntensity: v.optional(v.number()),
  matchProducts: v.array(v.string()),
});

export const importScenarios = internalMutation({
  args: { source: v.string(), scenarios: v.array(scenarioValidator) },
  returns: v.object({
    inserted: v.array(v.string()),
    updated: v.array(v.string()),
    unchanged: v.array(v.string()),
    notInImport: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    if (args.scenarios.length === 0 || args.scenarios.length > MAX_CATALOG_SCENARIOS) throw new Error("Import must contain 1-200 scenarios");
    const problems = args.scenarios.flatMap(scenarioProblems);
    const slugs = args.scenarios.map((s) => s.slug);
    if (new Set(slugs).size !== slugs.length) problems.push("duplicate Scenario Identifier in import");
    if (problems.length > 0) throw new Error("Catalog import rejected:\n" + problems.join("\n"));

    const now = Date.now();
    const result = { inserted: [] as string[], updated: [] as string[], unchanged: [] as string[], notInImport: [] as string[] };
    const existing = await ctx.db.query("catalogScenarios").take(MAX_CATALOG_SCENARIOS + 1);
    const bySlug = new Map(existing.map((row) => [row.slug, row]));

    for (const s of args.scenarios) {
      const row = bySlug.get(s.slug);
      const data = { ...s, name: s.name.trim() };
      if (!row) {
        await ctx.db.insert("catalogScenarios", { ...data, importedAt: now, source: args.source });
        result.inserted.push(s.slug);
      } else if (
        row.name === data.name &&
        row.customer === data.customer &&
        row.reward === data.reward &&
        row.maxIntensity === data.maxIntensity &&
        row.minIntensity === data.minIntensity &&
        JSON.stringify(row.matchProducts) === JSON.stringify(data.matchProducts)
      ) {
        result.unchanged.push(s.slug);
      } else {
        await ctx.db.patch("catalogScenarios", row._id, { ...data, importedAt: now, source: args.source });
        result.updated.push(s.slug);
      }
    }
    for (const row of existing) if (!slugs.includes(row.slug)) result.notInImport.push(row.slug);
    return result;
  },
});

/** For verifying the import against the CMS (terminal only). */
export const listScenarios = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      slug: v.string(),
      name: v.string(),
      customer: v.string(),
      reward: v.number(),
      maxIntensity: v.number(),
      minIntensity: v.optional(v.number()),
      matchProducts: v.array(v.string()),
      importedAt: v.number(),
      source: v.string(),
    }),
  ),
  handler: async (ctx) => {
    const rows = await ctx.db.query("catalogScenarios").take(MAX_CATALOG_SCENARIOS);
    return rows.map(({ _id, _creationTime, ...row }) => row);
  },
});

// ---------- Phase 4: Supplies and Rooms ----------

const CATEGORIES = ["Gardening", "Formulation Recipes", "Merchandise Design"];

const roomValidator = v.object({
  slug: v.string(),
  name: v.string(),
  pagePath: v.string(),
  unlockRequirement: v.string(),
  requiredScenarios: v.array(v.string()),
});

const supplyValidator = v.object({
  slug: v.string(),
  name: v.string(),
  category: v.string(),
  price: v.number(),
  availability: v.union(v.literal("available"), v.literal("coming-soon")),
  unlockRequirement: v.string(),
  requiredScenarios: v.array(v.string()),
  relatedRoom: v.string(),
  gardenRole: v.optional(v.union(v.literal("seed"), v.literal("pot"), v.literal("watering-can"))),
});

const changesValidator = v.object({
  inserted: v.array(v.string()),
  updated: v.array(v.string()),
  unchanged: v.array(v.string()),
  notInImport: v.array(v.string()),
});

/**
 * Imports the Supplies and Rooms catalog (catalog/supplies.json). Internal only.
 * Validates everything first (including that every required scenario is in the
 * imported Customer Scenarios catalog); any problem rejects the whole import.
 */
export const importSupplies = internalMutation({
  args: { source: v.string(), rooms: v.array(roomValidator), supplies: v.array(supplyValidator) },
  returns: v.object({ rooms: changesValidator, supplies: changesValidator }),
  handler: async (ctx, args) => {
    const problems: string[] = [];
    const scenarios = new Set((await ctx.db.query("catalogScenarios").take(MAX_CATALOG_SCENARIOS)).map((s) => s.slug));
    const roomSlugs = args.rooms.map((r) => r.slug);
    if (args.rooms.length === 0 || args.rooms.length > MAX_CATALOG_ROOMS) problems.push("rooms: 1-50 required");
    if (args.supplies.length === 0 || args.supplies.length > MAX_CATALOG_SUPPLIES) problems.push("supplies: 1-200 required");
    if (new Set(roomSlugs).size !== roomSlugs.length) problems.push("duplicate Room identifier");
    if (new Set(args.supplies.map((s) => s.slug)).size !== args.supplies.length) problems.push("duplicate Supply identifier");
    if (!roomSlugs.includes(SHOP_ROOM)) problems.push(`room "${SHOP_ROOM}" is missing`);
    for (const r of args.rooms) {
      if (!isSlug(r.slug)) problems.push(`room "${r.slug}": invalid Room identifier`);
      if (!r.name.trim()) problems.push(`room "${r.slug}": missing name`);
      if (!r.pagePath.startsWith("/")) problems.push(`room "${r.slug}": invalid Page path`);
      for (const s of r.requiredScenarios) if (!scenarios.has(s)) problems.push(`room "${r.slug}": scenario "${s}" is not in the catalog`);
    }
    for (const s of args.supplies) {
      const at = `supply "${s.slug}"`;
      if (!isSlug(s.slug)) problems.push(`${at}: invalid Supply identifier`);
      if (!s.name.trim() || s.name.length > 200) problems.push(`${at}: invalid Supply name`);
      if (!CATEGORIES.includes(s.category)) problems.push(`${at}: unknown Category "${s.category}"`);
      if (!Number.isInteger(s.price) || s.price < 1 || s.price > 100000) problems.push(`${at}: Price must be a whole number from 1 to 100000`);
      if (!roomSlugs.includes(s.relatedRoom)) problems.push(`${at}: Related room "${s.relatedRoom}" is not in the import`);
      const future = s.unlockRequirement.trim().toLowerCase().startsWith("future feature");
      if (future !== (s.availability === "coming-soon")) problems.push(`${at}: availability doesn't match its Unlock requirement`);
      if (s.availability === "available" && s.requiredScenarios.length === 0) problems.push(`${at}: an available supply needs a verifiable requirement`);
      for (const r of s.requiredScenarios) if (!scenarios.has(r)) problems.push(`${at}: scenario "${r}" is not in the catalog`);
      if (s.gardenRole !== undefined && s.category !== "Gardening") problems.push(`${at}: only Gardening supplies can have a garden role`);
    }
    if (!roomSlugs.includes(GARDEN_ROOM)) problems.push(`room "${GARDEN_ROOM}" is missing`);
    if (problems.length > 0) throw new Error("Supplies import rejected:\n" + problems.join("\n"));

    const now = Date.now();
    const same = (a: Record<string, unknown>, b: Record<string, unknown>, keys: string[]) => keys.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

    const roomResult = { inserted: [] as string[], updated: [] as string[], unchanged: [] as string[], notInImport: [] as string[] };
    const existingRooms = await ctx.db.query("catalogRooms").take(MAX_CATALOG_ROOMS + 1);
    for (const r of args.rooms) {
      const row = existingRooms.find((x) => x.slug === r.slug);
      if (!row) {
        await ctx.db.insert("catalogRooms", { ...r, importedAt: now, source: args.source });
        roomResult.inserted.push(r.slug);
      } else if (same(row, r, ["name", "pagePath", "unlockRequirement", "requiredScenarios"])) roomResult.unchanged.push(r.slug);
      else {
        await ctx.db.patch("catalogRooms", row._id, { ...r, importedAt: now, source: args.source });
        roomResult.updated.push(r.slug);
      }
    }
    for (const row of existingRooms) if (!roomSlugs.includes(row.slug)) roomResult.notInImport.push(row.slug);

    const supplyResult = { inserted: [] as string[], updated: [] as string[], unchanged: [] as string[], notInImport: [] as string[] };
    const existingSupplies = await ctx.db.query("catalogSupplies").take(MAX_CATALOG_SUPPLIES + 1);
    for (const s of args.supplies) {
      const row = existingSupplies.find((x) => x.slug === s.slug);
      if (!row) {
        await ctx.db.insert("catalogSupplies", { ...s, importedAt: now, source: args.source });
        supplyResult.inserted.push(s.slug);
      } else if (same(row, s, ["name", "category", "price", "availability", "unlockRequirement", "requiredScenarios", "relatedRoom", "gardenRole"])) supplyResult.unchanged.push(s.slug);
      else {
        await ctx.db.patch("catalogSupplies", row._id, { ...s, importedAt: now, source: args.source });
        supplyResult.updated.push(s.slug);
      }
    }
    for (const row of existingSupplies) if (!args.supplies.some((s) => s.slug === row.slug)) supplyResult.notInImport.push(row.slug);
    return { rooms: roomResult, supplies: supplyResult };
  },
});

/** For verifying the import against the CMS (terminal only). */
export const listSupplies = internalQuery({
  args: {},
  returns: v.object({ rooms: v.array(v.any()), supplies: v.array(v.any()) }),
  handler: async (ctx) => {
    const strip = <T extends { _id: unknown; _creationTime: unknown; importedAt: unknown; source: unknown }>({ _id, _creationTime, importedAt, source, ...row }: T) => row;
    return {
      rooms: (await ctx.db.query("catalogRooms").take(MAX_CATALOG_ROOMS)).map(strip),
      supplies: (await ctx.db.query("catalogSupplies").take(MAX_CATALOG_SUPPLIES)).map(strip),
    };
  },
});

// ---------- Phase 6: Ingredients ----------

const ingredientValidator = v.object({
  slug: v.string(),
  name: v.string(),
  grownFrom: v.string(),
});

/**
 * Imports the Ingredients catalog (catalog/ingredients.json). Internal only.
 * Every ingredient must be grown from a seed in the imported Supplies catalog,
 * and each seed grows at most one ingredient (so a harvest has exactly one
 * result). Any problem rejects the whole import; missing rows are reported, not deleted.
 */
export const importIngredients = internalMutation({
  args: { source: v.string(), ingredients: v.array(ingredientValidator) },
  returns: changesValidator,
  handler: async (ctx, args) => {
    const problems: string[] = [];
    if (args.ingredients.length === 0 || args.ingredients.length > MAX_CATALOG_INGREDIENTS) problems.push("ingredients: 1-100 required");
    const slugs = args.ingredients.map((i) => i.slug);
    if (new Set(slugs).size !== slugs.length) problems.push("duplicate ingredient Identifier");
    const seeds = args.ingredients.map((i) => i.grownFrom);
    if (new Set(seeds).size !== seeds.length) problems.push("a seed can grow only one ingredient");
    const supplies = new Map((await ctx.db.query("catalogSupplies").take(MAX_CATALOG_SUPPLIES)).map((s) => [s.slug, s]));
    for (const i of args.ingredients) {
      const at = `ingredient "${i.slug}"`;
      if (!isSlug(i.slug)) problems.push(`${at}: invalid Identifier`);
      if (!i.name.trim() || i.name.length > 200) problems.push(`${at}: invalid Name`);
      if (supplies.has(i.slug)) problems.push(`${at}: Identifier is already used by a supply`);
      const seed = supplies.get(i.grownFrom);
      if (!seed) problems.push(`${at}: Grown from "${i.grownFrom}" is not in the Supplies catalog`);
      else if (seed.gardenRole !== "seed") problems.push(`${at}: Grown from "${i.grownFrom}" is not a seed`);
    }
    if (problems.length > 0) throw new Error("Ingredients import rejected:\n" + problems.join("\n"));

    const now = Date.now();
    const result = { inserted: [] as string[], updated: [] as string[], unchanged: [] as string[], notInImport: [] as string[] };
    const existing = await ctx.db.query("catalogIngredients").take(MAX_CATALOG_INGREDIENTS + 1);
    for (const i of args.ingredients) {
      const data = { ...i, name: i.name.trim() };
      const row = existing.find((x) => x.slug === i.slug);
      if (!row) {
        await ctx.db.insert("catalogIngredients", { ...data, importedAt: now, source: args.source });
        result.inserted.push(i.slug);
      } else if (row.name === data.name && row.grownFrom === data.grownFrom) result.unchanged.push(i.slug);
      else {
        await ctx.db.patch("catalogIngredients", row._id, { ...data, importedAt: now, source: args.source });
        result.updated.push(i.slug);
      }
    }
    for (const row of existing) if (!slugs.includes(row.slug)) result.notInImport.push(row.slug);
    return result;
  },
});

/** For verifying the import against the CMS (terminal only). */
export const listIngredients = internalQuery({
  args: {},
  returns: v.array(v.object({ slug: v.string(), name: v.string(), grownFrom: v.string(), importedAt: v.number(), source: v.string() })),
  handler: async (ctx) => {
    const rows = await ctx.db.query("catalogIngredients").take(MAX_CATALOG_INGREDIENTS);
    return rows.map(({ _id, _creationTime, ...row }) => row);
  },
});

// ---------- Phase 7: Formulas (Pigment Bench) ----------

const formulaValidator = v.object({
  slug: v.string(),
  name: v.string(),
  productType: v.union(v.literal("cheek-tint"), v.literal("lip-tint")),
  baseProduct: v.string(),
  shadeName: v.string(),
  color: v.string(),
  ingredient: v.string(),
  ingredientQuantity: v.number(),
});

const FORMULA_FIELDS = ["name", "productType", "baseProduct", "shadeName", "color", "ingredient", "ingredientQuantity"] as const;

/**
 * Imports the Formulas catalog (catalog/formulas.json). Internal only. Every
 * formula must use an ingredient in the imported Ingredients catalog, cost a
 * whole number of it, and be the only formula for its product type + shade.
 * Any problem rejects the whole import; missing rows are reported, not deleted.
 */
export const importFormulas = internalMutation({
  args: { source: v.string(), formulas: v.array(formulaValidator) },
  returns: changesValidator,
  handler: async (ctx, args) => {
    const problems: string[] = [];
    if (args.formulas.length === 0 || args.formulas.length > MAX_CATALOG_FORMULAS) problems.push(`formulas: 1-${MAX_CATALOG_FORMULAS} required`);
    const slugs = args.formulas.map((f) => f.slug);
    if (new Set(slugs).size !== slugs.length) problems.push("duplicate formula Identifier");
    const combos = args.formulas.map((f) => `${f.productType}/${f.shadeName.trim().toLowerCase()}`);
    if (new Set(combos).size !== combos.length) problems.push("a product type can have each shade only once");
    const ingredients = new Set((await ctx.db.query("catalogIngredients").take(MAX_CATALOG_INGREDIENTS)).map((i) => i.slug));
    for (const f of args.formulas) {
      const at = `formula "${f.slug}"`;
      if (!isSlug(f.slug)) problems.push(`${at}: invalid Identifier`);
      if (!f.name.trim() || f.name.length > 200) problems.push(`${at}: invalid Name`);
      if (!f.shadeName.trim() || f.shadeName.length > 100) problems.push(`${at}: invalid Shade name`);
      if (!isSlug(f.baseProduct)) problems.push(`${at}: invalid Base product`);
      if (!HEX_COLOR.test(f.color)) problems.push(`${at}: Color must be #RRGGBB`);
      if (!ingredients.has(f.ingredient)) problems.push(`${at}: Ingredient "${f.ingredient}" is not in the Ingredients catalog`);
      if (!Number.isInteger(f.ingredientQuantity) || f.ingredientQuantity < 1 || f.ingredientQuantity > MAX_INGREDIENT_QUANTITY)
        problems.push(`${at}: Ingredient quantity must be a whole number from 1 to ${MAX_INGREDIENT_QUANTITY}`);
    }
    if (problems.length > 0) throw new Error("Formulas import rejected:\n" + problems.join("\n"));

    const now = Date.now();
    const result = { inserted: [] as string[], updated: [] as string[], unchanged: [] as string[], notInImport: [] as string[] };
    const existing = await ctx.db.query("catalogFormulas").take(MAX_CATALOG_FORMULAS + 1);
    for (const f of args.formulas) {
      const data = { ...f, name: f.name.trim(), shadeName: f.shadeName.trim(), color: f.color.toUpperCase() };
      const row = existing.find((x) => x.slug === f.slug);
      if (!row) {
        await ctx.db.insert("catalogFormulas", { ...data, importedAt: now, source: args.source });
        result.inserted.push(f.slug);
      } else if (FORMULA_FIELDS.every((k) => row[k] === data[k])) result.unchanged.push(f.slug);
      else {
        await ctx.db.patch("catalogFormulas", row._id, { ...data, importedAt: now, source: args.source });
        result.updated.push(f.slug);
      }
    }
    for (const row of existing) if (!slugs.includes(row.slug)) result.notInImport.push(row.slug);
    return result;
  },
});

/** For verifying the import against the CMS (terminal only). */
export const listFormulas = internalQuery({
  args: {},
  returns: v.array(v.object({ ...formulaValidator.fields, importedAt: v.number(), source: v.string() })),
  handler: async (ctx) => {
    const rows = await ctx.db.query("catalogFormulas").take(MAX_CATALOG_FORMULAS);
    return rows.map(({ _id, _creationTime, ...row }) => row);
  },
});
