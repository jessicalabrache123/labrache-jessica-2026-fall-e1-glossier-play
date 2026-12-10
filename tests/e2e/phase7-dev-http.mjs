// Phase 7 (Pigment Bench) checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
// Uses development test coins (DEV_TEST_TOOLS=enabled on dev) to afford a second seed.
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
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" };
const pigments = (l) => l?.ingredients.find((i) => i.ingredient === PIGMENT)?.quantity ?? 0;
const formulate = (token, formula, extra = {}) => call("mutation", "formulation:createFormulation", { formula, formulationRequestId: crypto.randomUUID(), ...extra }, token);
async function harvestOne(token) {
  await call("mutation", "shop:purchaseSupply", { supply: SEED, purchaseRequestId: crypto.randomUUID() }, token);
  const id = (await call("mutation", "garden:plantSeed", { seed: SEED, plot: "starter-pot", plantRequestId: crypto.randomUUID() }, token)).value.planting.id;
  for (const fromStage of ["planted", "sprout", "bud"]) await call("mutation", "garden:waterPlant", { planting: id, fromStage }, token);
  return (await call("mutation", "garden:harvestPlant", { planting: id }, token)).value?.status;
}

const a = await signIn();
const locked = await formulate(a.token, "rose-cheek-tint");
ok(locked.value?.status === "garden-closed", "before the Garden Studio opens: refused (garden-closed)");

await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, a.token);
await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 }, a.token);
let l = await ledger(a.token);
ok(l.formulas.length === 8 && l.creations.length === 0 && l.creationLimit === 100, "8 formulas from the trusted catalog; no creations yet; limit 100");
const none = await formulate(a.token, "rose-cheek-tint");
ok(none.value?.status === "not-enough-ingredients" && none.value.ingredient.onHand === 0, "0 pigment: not enough ingredients");

ok((await harvestOne(a.token)) === "harvested", "grew and harvested a Botanical Pigment");
const before = await ledger(a.token);
ok(pigments(before) === 1, "1 pigment on hand");

// Double click / retry / second tab with the same request.
const id = crypto.randomUUID();
const rs = await Promise.all([1, 2, 3].map(() => formulate(a.token, "rose-cheek-tint", { name: "Garden Flush", formulationRequestId: id })));
const st = rs.map((r) => r.value?.status).sort();
ok(st.join(",") === "already-created,already-created,created", "3 simultaneous requests with one ID: created once (" + st.join(",") + ")");
l = await ledger(a.token);
ok(pigments(l) === 0 && l.creations.length === 1 && l.creations[0].name === "Garden Flush" && l.creations[0].color === "#C9566A" && l.creations[0].baseProduct === "cloud-paint", "pigment used once; creation saved with catalog shade and base product");
ok(l.earned === before.earned && l.spent === before.spent && l.balance === before.balance && JSON.stringify(l.inventory) === JSON.stringify(before.inventory) && l.harvests.length === before.harvests.length, "coins, supplies and harvests unchanged");
ok(!l.inventory.some((i) => i.supply.includes(PIGMENT)) && l.ingredients.length === 0, "ingredients stay separate from supplies; 0 left is not listed");

// Two tabs, different requests, one pigment.
await call("mutation", "devTools:grantTestCoins", { amount: 25, grantRequestId: crypto.randomUUID() }, a.token);
ok((await harvestOne(a.token)) === "harvested", "second pigment (seed bought with test coins)");
const two = await Promise.all([formulate(a.token, "berry-lip-tint"), formulate(a.token, "peach-cheek-tint", { name: "Tab two" })]);
const st2 = two.map((r) => r.value?.status).sort();
ok(st2.join(",") === "created,not-enough-ingredients", "two tabs, one pigment: exactly one created (" + st2.join(",") + ")");
l = await ledger(a.token);
ok(pigments(l) === 0 && l.creations.length === 2, "never negative; 2 creations total");

// Validation
ok((await formulate(a.token, "rose-cheek-tint", { name: "x".repeat(41) })).status === "error", "41-character name refused");
ok((await formulate(a.token, "gold-glitter")).status === "error", "unknown formula refused");
ok((await formulate(a.token, "rose-cheek-tint", { ingredientQuantity: 0 })).status === "error", "client can't send a cost (extra arguments rejected)");
ok((await call("mutation", "formulation:createFormulation", { formula: "rose-cheek-tint", formulationRequestId: crypto.randomUUID() })).status === "error", "signed-out caller refused");

// Refresh / new tab; another player
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const l2 = await ledger(a2.token);
ok(l2.creations.length === 2 && l2.creations[1].name === "Garden Flush", "refresh / new tab: creations restored, newest first");
const b = await signIn();
await call("mutation", "players:ensureMySave", {}, b.token);
ok((await ledger(b.token)).creations.length === 0, "another player sees none of them");

// Start Fresh (dev only) removes this player's creations.
const sf = await call("mutation", "devTools:startFresh", { confirm: "START FRESH" }, a2.token);
ok(sf.value?.status === "reset" && sf.value.removed.formulations === 2 && (await ledger(a2.token)).creations.length === 0, "Start Fresh removes the player's creations");
