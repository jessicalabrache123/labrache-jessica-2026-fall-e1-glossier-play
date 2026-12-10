/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import scenariosFile from "../catalog/customer-scenarios.json";
import suppliesFile from "../catalog/supplies.json";
import ingredientsFile from "../catalog/ingredients.json";

const modules = import.meta.glob("./**/*.ts");
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;
const SEED = "starter-seed-packet";
const POT = "starter-pot";

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, scenariosFile);
  await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
  await t.mutation(internal.catalog.importIngredients, ingredientsFile);
  return t;
}
async function player(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return t.withIdentity({ subject: `${userId}|test-session` });
}
/** Completed Everyday Essentials (25 coins, rooms unlocked). */
async function unlocked(t: ReturnType<typeof convexTest>) {
  const as = await player(t);
  await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
  await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: Date.UTC(2026, 10, 21) });
  return as;
}
let n = 0;
const rid = () => `req-${Date.now()}-${++n}`;
type P = Awaited<ReturnType<typeof player>>;
const buySeed = (as: P) => as.mutation(api.shop.purchaseSupply, { supply: SEED, purchaseRequestId: rid() });
const plant = (as: P, id = rid(), seed = SEED) => as.mutation(api.garden.plantSeed, { seed, plot: POT, plantRequestId: id });
const ledger = (as: P) => as.query(api.recommendations.getMyLedger, {});
const seedsOnHand = async (as: P) => (await ledger(as))?.inventory.find((i) => i.supply === SEED)?.quantity ?? 0;

describe("Garden Studio unlock", () => {
  test("locked before a validated Everyday Essentials success; open after", async () => {
    const t = await setup();
    const as = await player(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
    let l = await ledger(as);
    expect(l?.garden.open).toBe(false);
    expect(l?.rooms.find((r) => r.slug === "garden-studio")).toMatchObject({ open: false, unlockRequirement: expect.stringContaining("Everyday Essentials") });
    expect(l?.rooms.find((r) => r.slug === "flagship-store")?.open).toBe(true);
    // A failed recommendation doesn't unlock it.
    await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "futuredew", intensities: [50], submittedAt: Date.UTC(2026, 10, 21, 1) });
    expect((await ledger(as))?.garden.open).toBe(false);
    await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: Date.UTC(2026, 10, 21, 2) });
    l = await ledger(as);
    expect(l?.garden.open).toBe(true);
    expect(l?.rooms.filter((r) => r.open).map((r) => r.slug).sort()).toEqual(["flagship-store", "garden-studio", "supplies-shop"]);
  });

  test("planting is refused while the garden is locked, even with a seed in the database", async () => {
    const t = await setup();
    const as = await player(t);
    expect((await plant(as)).status).toBe("garden-closed"); // also creates the player's save
    await t.run(async (ctx) => {
      const p = (await ctx.db.query("players").take(1))[0];
      await ctx.db.insert("inventoryItems", { playerId: p._id, itemId: SEED, itemType: "supply", quantity: 3 });
    });
    const r = await plant(as);
    expect(r.status).toBe("garden-closed");
    expect(await seedsOnHand(as)).toBe(3);
  });
});

describe("planting", () => {
  test("no seeds: refused; after buying one it plants and uses exactly one, without touching coins", async () => {
    const t = await setup();
    const as = await unlocked(t);
    expect((await plant(as)).status).toBe("no-seeds");
    await buySeed(as);
    await buySeed(as);
    const before = await ledger(as);
    expect(before).toMatchObject({ balance: 5, spent: 20 });
    const r = await plant(as);
    expect(r).toMatchObject({ status: "planted", seedsLeft: 1, planting: { seed: SEED, stage: "planted", status: "growing", plot: POT } });
    const after = await ledger(as);
    expect(after).toMatchObject({ balance: 5, spent: 20, earned: 25 });
    expect(after?.purchases).toHaveLength(2); // purchase history kept, no new currency row
    expect(after?.garden.planting).toMatchObject({ stage: "planted" });
    expect(await seedsOnHand(as)).toBe(1);
    // The Shop's per-supply status comes from the same ledger, so both pages show 1.
  });

  test("the same plant request ID never uses a second seed; the pot holds one plant", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await buySeed(as);
    await buySeed(as);
    const id = rid();
    const first = await plant(as, id);
    const again = await plant(as, id);
    expect(again).toMatchObject({ status: "already-processed", seedsLeft: 1 });
    expect(again.planting?.id).toBe(first.planting?.id);
    const other = await plant(as);
    expect(other.status).toBe("pot-in-use");
    expect(await seedsOnHand(as)).toBe(1);
  });

  test("concurrent planting requests use at most one seed", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await buySeed(as);
    await buySeed(as);
    const rs = await Promise.all([1, 2, 3, 4].map(() => plant(as)));
    expect(rs.filter((r) => r.status === "planted")).toHaveLength(1);
    expect(rs.filter((r) => r.status === "pot-in-use")).toHaveLength(3);
    expect(await seedsOnHand(as)).toBe(1);
    const rows = await t.run(async (ctx) => (await ctx.db.query("gardenPlantings").take(10)).length);
    expect(rows).toBe(1);
  });

  test("only Seed Packets can be planted; bad input refused", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await as.mutation(api.shop.purchaseSupply, { supply: "ceramic-planting-pot", purchaseRequestId: rid() });
    expect((await plant(as, rid(), "ceramic-planting-pot")).status).toBe("not-a-seed");
    expect((await plant(as, rid(), "mixing-bowl")).status).toBe("not-a-seed");
    expect((await plant(as, rid(), "gold-bar")).status).toBe("not-a-seed");
    await expect(as.mutation(api.garden.plantSeed, { seed: SEED, plot: "pot-99", plantRequestId: rid() })).rejects.toThrow("Unknown plot");
    await expect(plant(as, "x")).rejects.toThrow("request ID");
  });
});

describe("growth", () => {
  test("watering advances one stage at a time to bloom; retries and stale tabs never skip", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await buySeed(as);
    const { planting } = await plant(as);
    const id = planting!.id;
    const water = (fromStage: "planted" | "sprout" | "bud" | "bloom") => as.mutation(api.garden.waterPlant, { planting: id, fromStage });

    expect((await water("planted")).planting?.stage).toBe("sprout");
    // Retry of the same watering (reply lost) and a second tab that still shows "planted":
    const [r1, r2] = await Promise.all([water("planted"), water("planted")]);
    expect([r1.status, r2.status]).toEqual(["already-processed", "already-processed"]);
    expect((await ledger(as))?.garden.planting?.stage).toBe("sprout");
    // Concurrent waterings from the same stage: exactly one advances.
    const rs = await Promise.all([water("sprout"), water("sprout"), water("sprout")]);
    expect(rs.filter((r) => r.status === "watered")).toHaveLength(1);
    expect((await ledger(as))?.garden.planting?.stage).toBe("bud");
    // A tab two stages behind changes nothing.
    expect((await water("planted")).status).toBe("stale");
    const bloom = await water("bud");
    expect(bloom.planting).toMatchObject({ stage: "bloom", status: "complete" });
    expect((await water("bloom")).status).toBe("grown");
    expect((await ledger(as))?.garden.planting).toMatchObject({ stage: "bloom", status: "complete" });
  });

  test("watering before planting is refused; the pot is freed (Phase 6: by harvesting) only after bloom; then a new seed can be planted", async () => {
    const t = await setup();
    const as = await unlocked(t);
    await buySeed(as);
    await buySeed(as);
    const { planting } = await plant(as);
    const id = planting!.id;
    expect((await as.mutation(api.garden.harvestPlant, { planting: id })).status).toBe("not-grown");
    for (const s of ["planted", "sprout", "bud"] as const) await as.mutation(api.garden.waterPlant, { planting: id, fromStage: s });
    expect((await as.mutation(api.garden.harvestPlant, { planting: id })).status).toBe("harvested");
    expect((await as.mutation(api.garden.harvestPlant, { planting: id })).status).toBe("already-harvested");
    expect((await ledger(as))?.garden.planting).toBeNull();
    expect((await as.mutation(api.garden.waterPlant, { planting: id, fromStage: "bloom" })).status).toBe("not-planted");
    const second = await plant(as);
    expect(second).toMatchObject({ status: "planted", seedsLeft: 0 });
  });
});

describe("isolation", () => {
  test("another player can't see, water or harvest someone else's plant; signed-out callers refused", async () => {
    const t = await setup();
    const a = await unlocked(t);
    await buySeed(a);
    const { planting } = await plant(a);
    const b = await unlocked(t);
    expect((await ledger(b))?.garden.planting).toBeNull();
    expect((await b.mutation(api.garden.waterPlant, { planting: planting!.id, fromStage: "planted" })).status).toBe("not-planted");
    expect((await b.mutation(api.garden.harvestPlant, { planting: planting!.id })).status).toBe("not-planted");
    expect((await ledger(a))?.garden.planting?.stage).toBe("planted");
    await expect(t.mutation(api.garden.waterPlant, { planting: planting!.id, fromStage: "planted" })).rejects.toThrow("Not signed in");
  });
});
