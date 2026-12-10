/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import scenariosFile from "../catalog/customer-scenarios.json";
import suppliesFile from "../catalog/supplies.json";
import ingredientsFile from "../catalog/ingredients.json";
import formulasFile from "../catalog/formulas.json";
import { DEV_DEPLOYMENT_URL } from "./model/devTools";

const modules = import.meta.glob("./**/*.ts");
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;
const SEED = "starter-seed-packet";
const POT = "starter-pot";
const PIGMENT = "botanical-pigment";
const ROSE_CHEEK = "rose-cheek-tint";

async function setup(withFormulas = true) {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, scenariosFile);
  await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
  await t.mutation(internal.catalog.importIngredients, ingredientsFile);
  if (withFormulas) await t.mutation(internal.catalog.importFormulas, formulasFile as any);
  return t;
}
type T = Awaited<ReturnType<typeof setup>>;
async function player(t: T) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  const as = t.withIdentity({ subject: `${userId}|test-session` });
  return Object.assign(as, { userId });
}
type P = Awaited<ReturnType<typeof player>>;
async function unlocked(t: T) {
  const as = await player(t);
  await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
  await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: Date.UTC(2026, 10, 21) });
  return as;
}
let n = 0;
const rid = () => `form-${Date.now()}-${++n}`;
const ledger = async (as: P) => (await as.query(api.recommendations.getMyLedger, {}))!;
const pigments = async (as: P) => (await ledger(as)).ingredients.find((i) => i.ingredient === PIGMENT)?.quantity ?? 0;
const formulate = (as: P, formula = ROSE_CHEEK, extra: { name?: string; formulationRequestId?: string } = {}) =>
  as.mutation(api.formulation.createFormulation, { formula, formulationRequestId: rid(), ...extra });

/** The real game path: buy a seed, plant, water to bloom, harvest. */
async function harvestOne(as: P) {
  await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
  const { planting } = await as.mutation(api.garden.plantSeed, { seed: SEED, plot: POT, plantRequestId: rid() });
  for (const fromStage of ["planted", "sprout", "bud"] as const) await as.mutation(api.garden.waterPlant, { planting: planting!.id, fromStage });
  await as.mutation(api.garden.harvestPlant, { planting: planting!.id });
}
/** Test shortcut: sets the player's pigment count directly. */
async function setPigments(t: T, as: P, quantity: number) {
  await t.run(async (ctx) => {
    const p = await ctx.db.query("players").withIndex("by_userId", (q) => q.eq("userId", as.userId as Id<"users">)).unique();
    const row = await ctx.db.query("inventoryItems").withIndex("by_playerId_and_itemId", (q) => q.eq("playerId", p!._id).eq("itemId", "ingredient:" + PIGMENT)).unique();
    if (row) await ctx.db.patch("inventoryItems", row._id, { quantity });
    else await ctx.db.insert("inventoryItems", { playerId: p!._id, itemId: "ingredient:" + PIGMENT, itemType: "ingredient", quantity });
  });
}

describe("formulas catalog", () => {
  test("imports the 8 CMS formulas; re-import is unchanged", async () => {
    const t = await setup(false);
    const first = await t.mutation(internal.catalog.importFormulas, formulasFile as any);
    expect(first.inserted).toHaveLength(8);
    expect((await t.mutation(internal.catalog.importFormulas, formulasFile as any)).unchanged).toHaveLength(8);
    const rows = await t.query(internal.catalog.listFormulas, {});
    expect(rows.find((r) => r.slug === ROSE_CHEEK)).toMatchObject({ productType: "cheek-tint", baseProduct: "cloud-paint", shadeName: "Rose", color: "#C9566A", ingredient: PIGMENT, ingredientQuantity: 1 });
    expect(rows.filter((r) => r.productType === "lip-tint").every((r) => r.baseProduct === "ultralip")).toBe(true);
  });

  test("rejects bad rows and changes nothing", async () => {
    const t = await setup(false);
    const good = formulasFile.formulas[0];
    const bad = (patch: Record<string, unknown>) => t.mutation(internal.catalog.importFormulas, { source: "test", formulas: [{ ...good, ...patch }] as any });
    await expect(bad({ ingredient: "gold-dust" })).rejects.toThrow("not in the Ingredients catalog");
    await expect(bad({ color: "pink" })).rejects.toThrow("#RRGGBB");
    await expect(bad({ ingredientQuantity: 0 })).rejects.toThrow("Ingredient quantity");
    await expect(bad({ ingredientQuantity: 1.5 })).rejects.toThrow("Ingredient quantity");
    await expect(bad({ productType: "eyeshadow" })).rejects.toThrow();
    await expect(t.mutation(internal.catalog.importFormulas, { source: "test", formulas: [good, { ...good, slug: "other" }] as any })).rejects.toThrow("each shade only once");
    expect(await t.query(internal.catalog.listFormulas, {})).toEqual([]);
  });
});

describe("formulating", () => {
  test("uses exactly one harvested pigment and saves the creation together; nothing else changes", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await harvestOne(as);
    const before = await ledger(as);
    expect(before.formulas).toHaveLength(8);
    expect(before.creations).toEqual([]);
    expect(before.creationLimit).toBe(100);

    const r = await formulate(as, ROSE_CHEEK, { name: "  Sunday   Flush " });
    expect(r).toMatchObject({
      status: "created",
      creationCount: 1,
      ingredient: { slug: PIGMENT, name: "Botanical Pigment", needed: 1, onHand: 0 },
      creation: { formula: ROSE_CHEEK, name: "Sunday Flush", productType: "cheek-tint", baseProduct: "cloud-paint", shadeName: "Rose", color: "#C9566A", ingredientsUsed: [{ ingredient: PIGMENT, quantity: 1 }] },
    });
    const after = await ledger(as);
    expect(after.ingredients).toEqual([]); // 0 left: not listed
    expect(after.creations).toMatchObject([{ name: "Sunday Flush", shadeName: "Rose" }]);
    // Currency, purchases, supplies, harvests and the garden are untouched.
    for (const k of ["earned", "spent", "balance", "purchases", "inventory", "harvests", "transactions", "completedRequests", "supplies", "garden"] as const) expect(after[k]).toEqual(before[k]);
  });

  test("optional names: blank or missing uses the formula name; bad names are refused and use nothing", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 3);
    expect((await formulate(as, "berry-lip-tint")).creation?.name).toBe("Berry Lip Tint");
    expect((await formulate(as, "peach-lip-tint", { name: "   " })).creation?.name).toBe("Peach Lip Tint");
    await expect(formulate(as, ROSE_CHEEK, { name: "x".repeat(41) })).rejects.toThrow("1-40");
    await expect(formulate(as, ROSE_CHEEK, { name: "<b>hi</b>" })).rejects.toThrow("1-40");
    expect((await formulate(as, ROSE_CHEEK, { name: "Café Rosé (No. 2)!" })).creation?.name).toBe("Café Rosé (No. 2)!");
    expect(await pigments(as)).toBe(0);
    expect((await ledger(as)).creations.map((c) => c.name)).toEqual(["Café Rosé (No. 2)!", "Peach Lip Tint", "Berry Lip Tint"]);
  });

  test("no pigment: refused, nothing saved; the station works again after a harvest", async () => {
    const t = await setup();
    const as = await unlocked(t);
    const r = await formulate(as);
    expect(r).toMatchObject({ status: "not-enough-ingredients", creation: null, ingredient: { onHand: 0, needed: 1 } });
    expect((await ledger(as)).creations).toEqual([]);
    await harvestOne(as);
    expect((await formulate(as)).status).toBe("created");
  });

  test("a locked Garden Studio refuses (no new unlock requirement beyond the room)", async () => {
    const t = await setup();
    const as = await player(t);
    await as.mutation(api.players.ensureMySave, {});
    await setPigments(t, as, 1);
    expect((await formulate(as)).status).toBe("garden-closed");
    expect(await pigments(as)).toBe(1);
  });

  test("double click / retry / second tab with the same request: created once", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 5);
    const id = rid();
    const rs = await Promise.all([1, 2, 3].map(() => formulate(as, ROSE_CHEEK, { formulationRequestId: id })));
    expect(rs.map((r) => r.status).sort()).toEqual(["already-created", "already-created", "created"]);
    expect(new Set(rs.map((r) => r.creation?.id)).size).toBe(1);
    expect(await pigments(as)).toBe(4);
    expect((await formulate(as, ROSE_CHEEK, { formulationRequestId: id })).status).toBe("already-created");
    await expect(formulate(as, "berry-cheek-tint", { formulationRequestId: id })).rejects.toThrow("another formula");
    expect((await ledger(as)).creations).toHaveLength(1);
  });

  test("two tabs, different requests, one pigment: exactly one succeeds; inventory never negative", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 1);
    const rs = await Promise.all([formulate(as, ROSE_CHEEK), formulate(as, "peach-lip-tint"), formulate(as, "berry-cheek-tint")]);
    expect(rs.map((r) => r.status).sort()).toEqual(["created", "not-enough-ingredients", "not-enough-ingredients"]);
    expect(await pigments(as)).toBe(0);
    const row = await t.run((ctx) => ctx.db.query("inventoryItems").collect());
    expect(row.every((r) => r.quantity >= 0)).toBe(true);
    expect((await ledger(as)).creations).toHaveLength(1);
  });

  test("the browser can't choose the cost, colour, ingredient or player; unknown formulas refused", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 2);
    const base = { formula: ROSE_CHEEK, formulationRequestId: rid() };
    for (const extra of [{ ingredientQuantity: 0 }, { color: "#000000" }, { ingredient: "x" }, { playerId: "x" }, { productType: "lip-tint" }])
      await expect(as.mutation(api.formulation.createFormulation, { ...base, ...extra } as any)).rejects.toThrow();
    await expect(formulate(as, "gold-glitter")).rejects.toThrow("Unknown formula");
    await expect(formulate(as, "Rose Cheek Tint")).rejects.toThrow("Invalid formula");
    await expect(formulate(as, ROSE_CHEEK, { formulationRequestId: "short" })).rejects.toThrow("request ID");
    expect(await pigments(as)).toBe(2);
  });

  test("100 creations per player, then refused with nothing used", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 101);
    for (let i = 0; i < 100; i++) expect((await formulate(as, i % 2 ? ROSE_CHEEK : "peach-lip-tint")).status).toBe("created");
    const r = await formulate(as);
    expect(r).toMatchObject({ status: "limit-reached", creationCount: 100 });
    expect(await pigments(as)).toBe(1);
    expect((await ledger(as)).creations).toHaveLength(100);
  });

  test("a later CMS edit doesn't change an existing creation", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await setPigments(t, as, 1);
    await formulate(as);
    const edited = formulasFile.formulas.map((f) => (f.slug === ROSE_CHEEK ? { ...f, color: "#111111", shadeName: "Deep Rose" } : f));
    expect((await t.mutation(internal.catalog.importFormulas, { source: "edit", formulas: edited as any })).updated).toEqual([ROSE_CHEEK]);
    const l = await ledger(as);
    expect(l.creations[0]).toMatchObject({ color: "#C9566A", shadeName: "Rose" });
    expect(l.formulas.find((f) => f.slug === ROSE_CHEEK)).toMatchObject({ color: "#111111" });
  });
});

describe("isolation", () => {
  test("players only see their own creations; signed-out callers refused", async () => {
    const t = await setup();
    const a = await unlocked(t);
    const b = await unlocked(t);
    await setPigments(t, a, 1);
    await formulate(a, ROSE_CHEEK, { name: "Mine" });
    expect((await ledger(b)).creations).toEqual([]);
    expect((await ledger(a)).creations).toHaveLength(1);
    await expect(t.mutation(api.formulation.createFormulation, { formula: ROSE_CHEEK, formulationRequestId: rid() })).rejects.toThrow("Not signed in");
  });
});

describe("Start Fresh (development tools)", () => {
  const saved = { url: process.env.CONVEX_CLOUD_URL, flag: process.env.DEV_TEST_TOOLS };
  afterEach(() => {
    if (saved.url === undefined) delete process.env.CONVEX_CLOUD_URL;
    else process.env.CONVEX_CLOUD_URL = saved.url;
    if (saved.flag === undefined) delete process.env.DEV_TEST_TOOLS;
    else process.env.DEV_TEST_TOOLS = saved.flag;
  });

  test("removes this player's creations only", async () => {
    process.env.CONVEX_CLOUD_URL = DEV_DEPLOYMENT_URL;
    process.env.DEV_TEST_TOOLS = "enabled";
    const t = await setup();
    const a = await unlocked(t);
    const b = await unlocked(t);
    await setPigments(t, a, 2);
    await setPigments(t, b, 1);
    await formulate(a);
    await formulate(a, "berry-lip-tint");
    await formulate(b);
    const r = await a.mutation(api.devTools.startFresh, { confirm: "START FRESH" });
    expect(r).toMatchObject({ status: "reset", removed: { formulations: 2 } });
    expect((await ledger(a)).creations).toEqual([]);
    expect((await ledger(b)).creations).toHaveLength(1);
  });
});
