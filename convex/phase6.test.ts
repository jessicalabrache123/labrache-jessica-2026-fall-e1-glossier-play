/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import scenariosFile from "../catalog/customer-scenarios.json";
import suppliesFile from "../catalog/supplies.json";
import ingredientsFile from "../catalog/ingredients.json";

const modules = import.meta.glob("./**/*.ts");
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;
const SEED = "starter-seed-packet";
const POT = "starter-pot";
const PIGMENT = "botanical-pigment";

async function setup(withIngredients = true) {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, scenariosFile);
  await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
  if (withIngredients) await t.mutation(internal.catalog.importIngredients, ingredientsFile);
  return t;
}
async function player(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return t.withIdentity({ subject: `${userId}|test-session` });
}
async function unlocked(t: ReturnType<typeof convexTest>) {
  const as = await player(t);
  await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
  await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: Date.UTC(2026, 10, 21) });
  return as;
}
let n = 0;
const rid = () => `req-${Date.now()}-${++n}`;
type P = Awaited<ReturnType<typeof player>>;
const ledger = (as: P) => as.query(api.recommendations.getMyLedger, {});
const harvest = (as: P, planting: Id<"gardenPlantings">) => as.mutation(api.garden.harvestPlant, { planting });
const pigments = async (as: P) => (await ledger(as))?.ingredients.find((i) => i.ingredient === PIGMENT)?.quantity ?? 0;
const seeds = async (as: P) => (await ledger(as))?.inventory.find((i) => i.supply === SEED)?.quantity ?? 0;

/** Buys `count` seeds, plants one and waters it to `waterings` (3 = bloom). */
async function grow(as: P, waterings = 3, count = 1) {
  for (let i = 0; i < count; i++) await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
  const { planting } = await as.mutation(api.garden.plantSeed, { seed: SEED, plot: POT, plantRequestId: rid() });
  const stages = ["planted", "sprout", "bud"] as const;
  for (let i = 0; i < waterings; i++) await as.mutation(api.garden.waterPlant, { planting: planting!.id, fromStage: stages[i] });
  return planting!.id;
}

describe("ingredient catalog", () => {
  test("imports Botanical Pigment from the Starter Seed Packet; re-import is unchanged", async () => {
    const t = await setup(false);
    expect(await t.mutation(internal.catalog.importIngredients, ingredientsFile)).toMatchObject({ inserted: [PIGMENT] });
    expect(await t.mutation(internal.catalog.importIngredients, ingredientsFile)).toMatchObject({ unchanged: [PIGMENT] });
    expect(await t.query(internal.catalog.listIngredients, {})).toMatchObject([{ slug: PIGMENT, name: "Botanical Pigment", grownFrom: SEED }]);
  });

  test("rejects bad rows and changes nothing", async () => {
    const t = await setup(false);
    const bad = (ingredients: any[]) => t.mutation(internal.catalog.importIngredients, { source: "test", ingredients });
    await expect(bad([{ slug: "x", name: "X", grownFrom: "watering-can" }])).rejects.toThrow("is not a seed");
    await expect(bad([{ slug: "x", name: "X", grownFrom: "gold-seed" }])).rejects.toThrow("not in the Supplies catalog");
    await expect(bad([{ slug: "botanical-extract", name: "X", grownFrom: SEED }])).rejects.toThrow("already used by a supply");
    await expect(
      bad([
        { slug: "a", name: "A", grownFrom: SEED },
        { slug: "b", name: "B", grownFrom: SEED },
      ]),
    ).rejects.toThrow("only one ingredient");
    expect(await t.query(internal.catalog.listIngredients, {})).toEqual([]);
  });
});

describe("harvesting", () => {
  test("a bloomed plant gives exactly one ingredient, frees the pot, keeps history, costs nothing", async () => {
    const t = await setup();
    const as = await unlocked(t);
    const id = await grow(as, 3, 2);
    const before = await ledger(as);
    const r = await harvest(as, id);
    expect(r).toMatchObject({ status: "harvested", ingredient: { slug: PIGMENT, name: "Botanical Pigment", quantity: 1, onHand: 1 }, planting: { status: "harvested", stage: "bloom" } });
    const after = await ledger(as);
    expect(after?.ingredients).toEqual([{ ingredient: PIGMENT, name: "Botanical Pigment", quantity: 1 }]);
    expect(after?.garden.planting).toBeNull();
    expect(after?.harvests).toMatchObject([{ seed: SEED, seedName: "Starter Seed Packet", ingredient: PIGMENT, ingredientName: "Botanical Pigment", quantity: 1 }]);
    // Currency, purchases and seeds unchanged; ingredients aren't supplies.
    expect({ earned: after?.earned, spent: after?.spent, balance: after?.balance }).toEqual({ earned: before?.earned, spent: before?.spent, balance: before?.balance });
    expect(after?.purchases).toHaveLength(2);
    expect(after?.inventory).toEqual(before?.inventory);
    expect(after?.inventory.some((i) => i.supply.includes(PIGMENT))).toBe(false);
    // The pot takes another seed; a second harvest adds a second pigment.
    const second = await as.mutation(api.garden.plantSeed, { seed: SEED, plot: POT, plantRequestId: rid() });
    expect(second.status).toBe("planted");
    for (const s of ["planted", "sprout", "bud"] as const) await as.mutation(api.garden.waterPlant, { planting: second.planting!.id, fromStage: s });
    expect((await harvest(as, second.planting!.id)).ingredient?.onHand).toBe(2);
    expect((await ledger(as))?.harvests).toHaveLength(2);
  });

  test("refused before bloom; never twice; concurrent harvests give one", async () => {
    const t = await setup();
    const as = await unlocked(t);
    const id = await grow(as, 2);
    expect((await harvest(as, id)).status).toBe("not-grown");
    await as.mutation(api.garden.waterPlant, { planting: id, fromStage: "bud" });
    const rs = await Promise.all([harvest(as, id), harvest(as, id), harvest(as, id)]);
    expect(rs.filter((r) => r.status === "harvested")).toHaveLength(1);
    expect(rs.filter((r) => r.status === "already-harvested")).toHaveLength(2);
    expect(rs.every((r) => r.ingredient?.slug === PIGMENT)).toBe(true);
    const again = await harvest(as, id);
    expect(again).toMatchObject({ status: "already-harvested", ingredient: { quantity: 1, onHand: 1 } });
    expect(await pigments(as)).toBe(1);
    // A harvested plant can't be watered.
    expect((await as.mutation(api.garden.waterPlant, { planting: id, fromStage: "bloom" })).status).toBe("not-planted");
  });

  test("no ingredient in the catalog: nothing changes", async () => {
    const t = await setup(false);
    const as = await unlocked(t);
    const id = await grow(as);
    expect((await harvest(as, id)).status).toBe("no-ingredient");
    const l = await ledger(as);
    expect(l?.garden.planting).toMatchObject({ status: "complete" });
    expect(l?.ingredients).toEqual([]);
  });

  test("Phase 5 cleared plants stay cleared and give nothing", async () => {
    const t = await setup();
    const as = await unlocked(t);
    const id = await grow(as);
    await t.run((ctx) => ctx.db.patch("gardenPlantings", id, { status: "cleared", clearedAt: Date.now() }));
    expect((await harvest(as, id)).status).toBe("not-planted");
    expect(await pigments(as)).toBe(0);
    expect((await ledger(as))?.harvests).toEqual([]);
  });

  test("a purchase never touches an ingredient row (and vice versa)", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await harvest(as, await grow(as, 3, 1)); // 25 earned, 10 spent
    const seedsBefore = await seeds(as);
    expect((await as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() })).status).toBe("purchased");
    expect(await seeds(as)).toBe(seedsBefore + 1);
    expect(await pigments(as)).toBe(1);
    const rows = await t.run((ctx) => ctx.db.query("inventoryItems").take(10));
    expect(rows.map((r) => [r.itemType, r.itemId]).sort()).toEqual([
      ["ingredient", "ingredient:" + PIGMENT],
      ["supply", SEED],
    ]);
  });
});

describe("isolation", () => {
  test("another player can't harvest someone else's plant; signed-out callers refused", async () => {
    const t = await setup();
    const a = await unlocked(t);
    const id = await grow(a);
    const b = await unlocked(t);
    expect(await harvest(b, id)).toMatchObject({ status: "not-planted", ingredient: null });
    expect(await pigments(b)).toBe(0);
    expect((await ledger(a))?.garden.planting).toMatchObject({ status: "complete" });
    await expect(t.mutation(api.garden.harvestPlant, { planting: id })).rejects.toThrow("Not signed in");
    expect((await harvest(a, id)).status).toBe("harvested");
    expect(await harvest(b, id)).toMatchObject({ status: "not-planted", ingredient: null });
  });

  test("a locked garden can't harvest (save rewound for the test)", async () => {
    const t = await setup();
    const as = await unlocked(t);
    const id = await grow(as);
    await t.run(async (ctx) => {
      const save = (await ctx.db.query("gameSaves").take(1))[0];
      await ctx.db.patch("gameSaves", save._id, { completedRequests: [] });
    });
    expect((await harvest(as, id)).status).toBe("garden-closed");
    expect(await pigments(as)).toBe(0);
  });
});
