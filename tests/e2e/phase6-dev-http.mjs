// Phase 6 checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
const URL_ = "https://enchanted-fennec-695.convex.cloud";
async function call(kind, path, args = {}, token) {
  const r = await fetch(`${URL_}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ path, args, format: "json" }),
  });
  return { http: r.status, ...(await r.json()) };
}
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
const signIn = async () => (await call("action", "auth:signIn", { provider: "anonymous" })).value.tokens;
const ledger = async (token) => (await call("query", "recommendations:getMyLedger", {}, token)).value;
const SEED = "starter-seed-packet";
const PIGMENT = "botanical-pigment";
const buy = (token) => call("mutation", "shop:purchaseSupply", { supply: SEED, purchaseRequestId: crypto.randomUUID() }, token);
const plant = (token) => call("mutation", "garden:plantSeed", { seed: SEED, plot: "starter-pot", plantRequestId: crypto.randomUUID() }, token);
const water = (token, planting, fromStage) => call("mutation", "garden:waterPlant", { planting, fromStage }, token);
const harvest = (token, planting) => call("mutation", "garden:harvestPlant", { planting }, token);
const pigments = (l) => l?.ingredients.find((i) => i.ingredient === PIGMENT)?.quantity ?? 0;
const seeds = (l) => l?.inventory.find((i) => i.supply === SEED)?.quantity ?? 0;
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" };

const a = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, a.token);
await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 }, a.token);
await buy(a.token);
await buy(a.token);
const pid = (await plant(a.token)).value.planting.id;

ok((await harvest(a.token, pid)).value?.status === "not-grown", "harvest refused right after planting");
await water(a.token, pid, "planted");
await water(a.token, pid, "sprout");
ok((await harvest(a.token, pid)).value?.status === "not-grown", "harvest refused at bud");
await water(a.token, pid, "bud");
const before = await ledger(a.token);
ok(before.garden.planting?.status === "complete" && pigments(before) === 0, "plant in bloom, no ingredients yet");

// Double click / retry / second tab, all at once.
const rs = await Promise.all([harvest(a.token, pid), harvest(a.token, pid), harvest(a.token, pid)]);
const statuses = rs.map((r) => r.value?.status).sort();
ok(statuses.filter((s) => s === "harvested").length === 1 && statuses.filter((s) => s === "already-harvested").length === 2, "3 simultaneous harvests: exactly one harvested (" + statuses.join(",") + ")");
const after = await ledger(a.token);
ok(pigments(after) === 1, "exactly one Botanical Pigment");
ok(after.garden.planting === null, "the pot is free");
ok(after.harvests.length === 1 && after.harvests[0].ingredientName === "Botanical Pigment" && after.harvests[0].seedName === "Starter Seed Packet", "harvest kept in history");
ok(after.balance === before.balance && after.spent === before.spent && after.earned === before.earned && after.purchases.length === before.purchases.length, "no currency change, purchases intact");
ok(seeds(after) === seeds(before) && !after.inventory.some((i) => i.supply.includes(PIGMENT)), "seed quantity unchanged; ingredient not in supplies inventory");
ok((await harvest(a.token, pid)).value?.status === "already-harvested", "a later retry: already harvested");
ok((await water(a.token, pid, "bloom")).value?.status === "not-planted", "a harvested plant can't be watered");

// Refresh / new tab
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const l3 = await ledger(a2.token);
ok(pigments(l3) === 1 && l3.garden.planting === null && l3.harvests.length === 1, "refresh / new tab: ingredient, empty pot and history restored");

// Replant in the freed pot.
const p2 = await plant(a2.token);
ok(p2.value?.status === "planted" && p2.value.seedsLeft === 0, "the freed pot takes the next seed");

// Isolation
const b = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, b.token);
await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 }, b.token);
const bh = await harvest(b.token, pid);
const bh2 = await harvest(b.token, p2.value.planting.id);
ok(bh.value?.status === "not-planted" && bh2.value?.status === "not-planted" && bh.value.ingredient === null, "another player can't harvest A's plants");
const bl = await ledger(b.token);
ok(pigments(bl) === 0 && bl.harvests.length === 0, "another player sees none of A's ingredients or history");
const anon = await call("mutation", "garden:harvestPlant", { planting: pid });
ok(anon.status === "error" && /Not signed in/.test(anon.errorMessage), "signed-out harvest refused");
const forged = await call("mutation", "garden:harvestPlant", { planting: pid, ingredient: PIGMENT, quantity: 5 }, a2.token);
ok(forged.status === "error" && pigments(await ledger(a2.token)) === 1, "extra arguments (ingredient, quantity) are rejected");
