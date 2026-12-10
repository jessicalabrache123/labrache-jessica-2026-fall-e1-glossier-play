// Phase 4 checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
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
const buy = (token, supply, purchaseRequestId = crypto.randomUUID(), extra = {}) =>
  call("mutation", "shop:purchaseSupply", { supply, purchaseRequestId, ...extra }, token);
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" };
async function rewardedPlayer() {
  const p = await signIn();
  await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, p.token);
  const r = await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 }, p.token);
  if (r.value?.attempt.rewardStatus !== "rewarded") throw new Error("setup: reward failed " + JSON.stringify(r));
  return p;
}

const pub = await call("mutation", "catalog:importSupplies", { source: "x", rooms: [], supplies: [] });
ok(pub.status === "error" && /Could not find public function/.test(pub.errorMessage), "supplies import is not callable from a browser");

// Locked before Everyday Essentials (no client toggle can change this).
const fresh = await signIn();
const closed = await buy(fresh.token, "starter-seed-packet");
ok(closed.value?.status === "shop-closed", "new player: shop closed, purchase refused");

const a = await rewardedPlayer();
const l0 = await ledger(a.token);
ok(l0.balance === 25 && l0.shopOpen && l0.supplies.filter((s) => s.status === "available").length === 3 && l0.supplies.filter((s) => s.status === "coming-soon").length === 6, "after Everyday Essentials: 25 coins, shop open, 3 available, 6 coming soon");

const forged = await buy(a.token, "starter-seed-packet", crypto.randomUUID(), { price: 0 });
ok(forged.status === "error", "client-sent price is refused");
const future = await buy(a.token, "color-pigment-kit");
ok(future.value?.status === "coming-soon", "future supply unavailable");

const p1 = await buy(a.token, "starter-seed-packet");
ok(p1.value?.status === "purchased" && p1.value.price === 10 && p1.value.quantity === 1 && p1.value.balance === 15, "buy seed packet with 25 coins: −10, quantity 1, 15 left");

// Lost reply: the browser retries with the same request ID (twice, concurrently).
const id = crypto.randomUUID();
const first = await buy(a.token, "ceramic-planting-pot", id);
const [r1, r2] = await Promise.all([buy(a.token, "ceramic-planting-pot", id), buy(a.token, "ceramic-planting-pot", id)]);
ok(first.value?.status === "purchased" && r1.value?.status === "already-processed" && r2.value?.status === "already-processed" && r2.value.balance === 7, "network retries with the same request ID charge once");

const p2 = await buy(a.token, "starter-seed-packet");
ok(p2.value?.status === "insufficient-funds" && p2.value.balance === 7, "insufficient funds (7 < 10) blocked");
const p3 = await buy(a.token, "ceramic-planting-pot");
ok(p3.value?.status === "insufficient-funds", "7 < 8: pot blocked too");

// Refresh / new tab: same identity via refresh token.
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const l1 = await ledger(a2.token);
const inv = Object.fromEntries(l1.inventory.map((i) => [i.supply, i.quantity]));
ok(l1.earned === 25 && l1.spent === 18 && l1.balance === 7 && inv["starter-seed-packet"] === 1 && inv["ceramic-planting-pot"] === 1 && l1.purchases.length === 2, "refresh / new tab: balance 7, spent 18, inventory and 2 purchases kept");

// Concurrency: 5 simultaneous 8-coin buys with 25 coins → exactly 3 succeed.
const c = await rewardedPlayer();
const rs = await Promise.all([1, 2, 3, 4, 5].map(() => buy(c.token, "ceramic-planting-pot")));
const lc = await ledger(c.token);
ok(rs.filter((r) => r.value?.status === "purchased").length === 3 && lc.balance === 1 && lc.inventory[0].quantity === 3, "5 simultaneous purchases: exactly 3 go through, balance 1, never negative");

// Isolation
const b = await signIn();
const bTry = await buy(b.token, "ceramic-planting-pot", id);
ok(bTry.value?.status === "shop-closed", "another player reusing A's request ID gets their own (refused) result");
const lbB = await ledger(b.token);
ok((lbB === null || (lbB.balance === 0 && lbB.inventory.length === 0 && lbB.purchases.length === 0)) && (await ledger(a2.token)).balance === 7, "another player can't see or spend A's coins");
const anon = await buy(undefined, "starter-seed-packet");
ok(anon.status === "error" && /Not signed in/.test(anon.errorMessage), "signed-out purchase refused");
