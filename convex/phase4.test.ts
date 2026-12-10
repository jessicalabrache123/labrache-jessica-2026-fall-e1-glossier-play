/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import scenariosFile from "../catalog/customer-scenarios.json";
import suppliesFile from "../catalog/supplies.json";

const modules = import.meta.glob("./**/*.ts");
const T0 = Date.UTC(2026, 10, 20, 12);
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" } as const;

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.catalog.importScenarios, scenariosFile);
  await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
  return t;
}

async function player(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return t.withIdentity({ subject: `${userId}|test-session` });
}

/** A player who completed Everyday Essentials (25 coins, shop unlocked). */
async function rewardedPlayer(t: ReturnType<typeof convexTest>) {
  const as = await player(t);
  await as.mutation(api.progress.applyTutorialEvents, { events: [ACCEPT] });
  const r = await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: T0 });
  expect(r.attempt.rewardStatus).toBe("rewarded");
  return as;
}

let n = 0;
const rid = () => `req-${Date.now()}-${++n}`;

describe("supplies catalog import", () => {
  test("rejects a file that doesn't match the rules, changing nothing", async () => {
    const t = await setup();
    const bad = structuredClone(suppliesFile) as any;
    bad.supplies[0].price = 0;
    bad.supplies[3].availability = "available"; // a "Future feature" supply can't be available
    bad.supplies[1].requiredScenarios = ["not-a-scenario"];
    await expect(t.mutation(internal.catalog.importSupplies, bad)).rejects.toThrow(/Price[\s\S]*availability[\s\S]*not-a-scenario|Price/);
    const list = await t.query(internal.catalog.listSupplies, {});
    expect(list.supplies.find((s: any) => s.slug === "starter-seed-packet")?.price).toBe(10);
    const again = await t.mutation(internal.catalog.importSupplies, suppliesFile as any);
    expect(again.supplies.unchanged).toHaveLength(9);
  });
});

describe("purchases", () => {
  test("25 coins buys a seed packet at the server price; ledger and inventory agree", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    const r = await as.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: rid() });
    expect(r).toMatchObject({ status: "purchased", price: 10, quantity: 1, earned: 25, spent: 10, balance: 15 });
    const l = await as.query(api.recommendations.getMyLedger, {});
    expect(l).toMatchObject({ earned: 25, spent: 10, balance: 15, shopOpen: true });
    expect(l?.inventory).toEqual([{ supply: "starter-seed-packet", supplyName: "Starter Seed Packet", quantity: 1 }]);
    expect(l?.purchases[0]).toMatchObject({ supply: "starter-seed-packet", price: 10, balanceAfter: 15 });
  });

  test("buying again adds one more and charges again; the same request ID never charges twice", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    const id = rid();
    await as.mutation(api.shop.purchaseSupply, { supply: "ceramic-planting-pot", purchaseRequestId: id });
    const repeat = await as.mutation(api.shop.purchaseSupply, { supply: "ceramic-planting-pot", purchaseRequestId: id });
    expect(repeat).toMatchObject({ status: "already-processed", quantity: 1, balance: 17 });
    const second = await as.mutation(api.shop.purchaseSupply, { supply: "ceramic-planting-pot", purchaseRequestId: rid() });
    expect(second).toMatchObject({ status: "purchased", quantity: 2, balance: 9 });
    await expect(as.mutation(api.shop.purchaseSupply, { supply: "watering-can", purchaseRequestId: id })).rejects.toThrow("another supply");
    const rows = await t.run(async (ctx) => (await ctx.db.query("currencyTransactions").take(20)).filter((x) => x.kind === "supplyPurchase").length);
    expect(rows).toBe(2);
  });

  test("insufficient coins: refused, nothing recorded", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    await as.mutation(api.shop.purchaseSupply, { supply: "watering-can", purchaseRequestId: rid() }); // 25 -> 13
    await as.mutation(api.shop.purchaseSupply, { supply: "watering-can", purchaseRequestId: rid() }); // 13 -> 1
    const r = await as.mutation(api.shop.purchaseSupply, { supply: "ceramic-planting-pot", purchaseRequestId: rid() });
    expect(r).toMatchObject({ status: "insufficient-funds", balance: 1, quantity: 0 });
    expect((await as.query(api.recommendations.getMyLedger, {}))?.spent).toBe(24);
  });

  test("locked until Everyday Essentials is completed on the server; coming-soon never sells", async () => {
    const t = await setup();
    const as = await player(t);
    // Shop closed: no completed request (a client-side preview toggle has no effect here).
    const closed = await as.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: rid() });
    expect(closed.status).toBe("shop-closed");
    const l = await as.query(api.recommendations.getMyLedger, {});
    expect(l?.shopOpen).toBe(false);
    expect(l?.supplies.filter((s) => s.status === "locked")).toHaveLength(3);
    expect(l?.supplies.filter((s) => s.status === "coming-soon")).toHaveLength(6);

    const rich = await rewardedPlayer(t);
    for (const slug of ["botanical-extract", "color-pigment-kit", "mixing-bowl", "blank-tote-bag", "decorative-sticker-set", "packaging-ribbon-set"]) {
      const r = await rich.mutation(api.shop.purchaseSupply, { supply: slug, purchaseRequestId: rid() });
      expect(r.status).toBe("coming-soon");
    }
    const after = await rich.query(api.recommendations.getMyLedger, {});
    expect(after?.balance).toBe(25);
    expect(after?.supplies.filter((s) => s.status === "available").map((s) => s.slug).sort()).toEqual(["ceramic-planting-pot", "starter-seed-packet", "watering-can"]);
  });

  test("a success that isn't the accepted request doesn't unlock the shop", async () => {
    const t = await setup();
    const as = await player(t);
    await as.mutation(api.recommendations.submitRecommendation, { scenario: "everyday-essentials", product: "cloud-paint", intensities: [50], submittedAt: T0 });
    const r = await as.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: rid() });
    expect(r.status).toBe("shop-closed");
  });

  test("concurrent purchases can't overspend", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    const results = await Promise.all([1, 2, 3, 4].map(() => as.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: rid() })));
    expect(results.filter((r) => r.status === "purchased")).toHaveLength(2);
    expect(results.filter((r) => r.status === "insufficient-funds")).toHaveLength(2);
    const l = await as.query(api.recommendations.getMyLedger, {});
    expect(l).toMatchObject({ balance: 5, spent: 20 });
    expect(l?.inventory[0].quantity).toBe(2);
  });

  test("bad input is rejected; unknown supplies too", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    await expect(as.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: "x" })).rejects.toThrow("request ID");
    await expect(as.mutation(api.shop.purchaseSupply, { supply: "<b>", purchaseRequestId: rid() })).rejects.toThrow();
    await expect(as.mutation(api.shop.purchaseSupply, { supply: "gold-bar", purchaseRequestId: rid() })).rejects.toThrow("Unknown supply");
  });

  test("players can't see or spend each other's coins; signed-out callers are refused", async () => {
    const t = await setup();
    const a = await rewardedPlayer(t);
    const b = await player(t);
    const id = rid();
    await a.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: id });
    // B reusing A's request ID is a separate (refused) request for B, not a replay of A's.
    const bTry = await b.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: id });
    expect(bTry.status).toBe("shop-closed");
    const bl = await b.query(api.recommendations.getMyLedger, {});
    expect(bl).toMatchObject({ balance: 0, inventory: [], purchases: [] });
    expect((await a.query(api.recommendations.getMyLedger, {}))?.balance).toBe(15);
    await expect(t.mutation(api.shop.purchaseSupply, { supply: "starter-seed-packet", purchaseRequestId: rid() })).rejects.toThrow("Not signed in");
  });

  test("older saves without totals are backfilled from their reward rows", async () => {
    const t = await setup();
    const as = await rewardedPlayer(t);
    await t.run(async (ctx) => {
      const save = (await ctx.db.query("gameSaves").take(1))[0];
      await ctx.db.patch("gameSaves", save._id, { coinsEarned: undefined, coinsSpent: undefined });
    });
    expect((await as.query(api.recommendations.getMyLedger, {}))?.balance).toBe(25);
    const r = await as.mutation(api.shop.purchaseSupply, { supply: "watering-can", purchaseRequestId: rid() });
    expect(r).toMatchObject({ status: "purchased", balance: 13, earned: 25, spent: 12 });
  });
});
