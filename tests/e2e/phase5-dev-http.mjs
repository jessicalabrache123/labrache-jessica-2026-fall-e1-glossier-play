// Phase 5 checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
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
const buy = (token) => call("mutation", "shop:purchaseSupply", { supply: SEED, purchaseRequestId: crypto.randomUUID() }, token);
const plant = (token, id = crypto.randomUUID(), extra = {}) => call("mutation", "garden:plantSeed", { seed: SEED, plot: "starter-pot", plantRequestId: id, ...extra }, token);
const water = (token, planting, fromStage) => call("mutation", "garden:waterPlant", { planting, fromStage }, token);
const seeds = (l) => l?.inventory.find((i) => i.supply === SEED)?.quantity ?? 0;
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" };

// Locked before Everyday Essentials.
const a = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, a.token);
const l0 = await ledger(a.token);
ok(l0.garden.open === false && l0.rooms.find((r) => r.slug === "garden-studio")?.open === false, "Garden Studio locked before a successful Everyday Essentials");
ok((await plant(a.token)).value?.status === "garden-closed", "planting refused while locked");
const forged = await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "unlockRoom", room: "garden-studio" }] }, a.token);
ok(forged.status === "error" && (await ledger(a.token)).garden.open === false, "a client can't grant itself the unlock");

await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - 1000 }, a.token);
const l1 = await ledger(a.token);
ok(l1.garden.open && l1.rooms.find((r) => r.slug === "garden-studio")?.open, "unlocked after a validated successful recommendation");
ok((await plant(a.token)).value?.status === "no-seeds", "no seeds: can't plant");

await buy(a.token);
await buy(a.token);
const lBought = await ledger(a.token);
ok(seeds(lBought) === 2 && lBought.balance === 5, "two Seed Packets bought (balance 5)");

// Lost reply: same plant request ID sent again (twice, concurrently), plus a different request at the same time.
const id = crypto.randomUUID();
const [p1, p2, p3, other] = await Promise.all([plant(a.token, id), plant(a.token, id), plant(a.token, id), plant(a.token)]);
const statuses = [p1, p2, p3].map((r) => r.value?.status).sort();
const l2 = await ledger(a.token);
ok(seeds(l2) === 1 && l2.garden.planting?.stage === "planted", "concurrent / retried planting uses exactly one seed");
ok(statuses.filter((s) => s === "planted").length + (other.value?.status === "planted" ? 1 : 0) === 1, "exactly one planting created (" + statuses.join(",") + " / other " + other.value?.status + ")");
ok(l2.balance === 5 && l2.spent === 20 && l2.purchases.length === 2, "planting deducts no coins; purchase history unchanged");

const pid = l2.garden.planting.id;
ok((await water(a.token, pid, "planted")).value?.planting?.stage === "sprout", "watering: planted → sprout");
const [w1, w2] = await Promise.all([water(a.token, pid, "planted"), water(a.token, pid, "planted")]);
ok(w1.value?.status === "already-processed" && w2.value?.status === "already-processed" && (await ledger(a.token)).garden.planting.stage === "sprout", "retried watering doesn't skip a stage");
const ws = await Promise.all([water(a.token, pid, "sprout"), water(a.token, pid, "sprout"), water(a.token, pid, "sprout")]);
ok(ws.filter((r) => r.value?.status === "watered").length === 1 && (await ledger(a.token)).garden.planting.stage === "bud", "3 simultaneous waterings: one stage (bud)");

// Refresh / new tab
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const l3 = await ledger(a2.token);
ok(l3.garden.open && l3.garden.planting?.stage === "bud" && seeds(l3) === 1, "refresh / new tab: unlock, stage (bud) and seed count restored");

const bl = await water(a2.token, pid, "bud");
ok(bl.value?.planting?.stage === "bloom" && bl.value.planting.status === "complete", "bud → bloom: growth complete");
ok((await water(a2.token, pid, "bloom")).value?.status === "grown", "a grown plant can't be watered further");

// Isolation
const b = await signIn();
const bw = await water(b.token, pid, "bloom");
const bc = await call("mutation", "garden:harvestPlant", { planting: pid }, b.token);
ok(bw.value?.status === "not-planted" && bc.value?.status === "not-planted" && (await ledger(a2.token)).garden.planting?.status === "complete", "another player can't water or harvest A's plant");
const bl2 = await ledger(b.token);
ok(bl2.garden.planting === null && bl2.garden.open === false, "another player sees no garden of A's and is locked");
const anon = await plant(undefined);
ok(anon.status === "error" && /Not signed in/.test(anon.errorMessage), "signed-out planting refused");

// Harvest (Phase 6 replaces Clear the pot) and replant with the remaining seed.
ok((await call("mutation", "garden:harvestPlant", { planting: pid }, a2.token)).value?.status === "harvested", "harvest after bloom frees the pot");
const again = await plant(a2.token);
ok(again.value?.status === "planted" && again.value.seedsLeft === 0, "replant uses the last seed");
