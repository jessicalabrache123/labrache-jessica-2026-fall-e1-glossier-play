// Development testing tools against the Convex DEV deployment over the HTTP API (same calls Framer makes).
// Run with DEV_TEST_TOOLS=enabled on dev. Pass --toggle to also switch the setting off and back on
// (uses `npx convex env`, dev deployment only) and check the live refusal.
import { execSync } from "node:child_process";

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
const progress = async (token) => (await call("query", "progress:getMyProgress", {}, token)).value;
const grant = (token, amount, id = crypto.randomUUID()) => call("mutation", "devTools:grantTestCoins", { amount, grantRequestId: id }, token);
const SEED = "starter-seed-packet";
const ACCEPT = { type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" };
const recommend = (token) => call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [40], submittedAt: Date.now() - Math.floor(Math.random() * 100000) }, token);

ok((await call("query", "devTools:status", {})).value?.enabled === true, "tools enabled on the dev deployment");

const a = await signIn();
await call("mutation", "profile:setMyDisplayName", { displayName: "Dev Tester" }, a.token);
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT, { type: "completeStep", step: "welcome" }] }, a.token);
await recommend(a.token);

// Test coins
const id = crypto.randomUUID();
const gs = await Promise.all([grant(a.token, 100, id), grant(a.token, 100, id), grant(a.token, 100, id)]);
const st = gs.map((g) => g.value?.status).sort();
ok(st.filter((s) => s === "granted").length === 1 && st.filter((s) => s === "already-granted").length === 2, "3 simultaneous grants with one request ID: one granted (" + st.join(",") + ")");
let l = await ledger(a.token);
ok(l.balance === 125 && l.earned === 125 && l.testCoins === 100 && l.testCoinGrants.length === 1 && l.transactions.length === 1, "balance 125 (25 reward + 100 test coins), labeled separately from rewards");
ok((await grant(a.token, 1000)).status === "error", "amounts other than 25/100/500 rejected");
const buy = await call("mutation", "shop:purchaseSupply", { supply: SEED, purchaseRequestId: crypto.randomUUID() }, a.token);
ok(buy.value?.status === "purchased" && buy.value.balance === 115, "Supplies Shop purchase uses the granted balance (115 left)");

// Reset recommendations (replayable only)
await recommend(a.token);
const rr = await call("mutation", "devTools:resetRecommendations", {}, a.token);
l = await ledger(a.token);
const pr = await progress(a.token);
ok(rr.value?.status === "reset" && rr.value.attemptsRemoved === 1 && l.attempts.length === 1 && l.attempts[0].rewardStatus === "rewarded", "history cleared except the paid recommendation");
ok(pr.acceptedRequest === null && pr.completedSteps.includes("welcome") && l.completedRequests.length === 1 && l.shopOpen && l.garden.open && l.balance === 115, "accepted request cleared; tutorial, completion, unlocks and coins kept");
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, a.token);
const replay = await recommend(a.token);
ok(replay.value?.attempt.rewardStatus === "already-rewarded" && (await ledger(a.token)).earned === 125, "replayed request pays nothing");

// Start Fresh
const b = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [ACCEPT] }, b.token);
await recommend(b.token);
await grant(b.token, 500);
const bBefore = await ledger(b.token);
const bad = await call("mutation", "devTools:startFresh", { confirm: "yes" }, a.token);
ok(bad.status === "error" && (await ledger(a.token)).balance === 115, "Start Fresh without the exact confirmation is rejected");
const sf = await call("mutation", "devTools:startFresh", { confirm: "START FRESH" }, a.token);
l = await ledger(a.token);
ok(sf.value?.status === "reset", "Start Fresh: " + JSON.stringify(sf.value?.removed));
ok(l.balance === 0 && l.earned === 0 && l.testCoins === 0 && l.inventory.length === 0 && l.attempts.length === 0 && l.completedRequests.length === 0 && !l.shopOpen && !l.garden.open && l.ingredients.length === 0, "everything reset; shop and garden locked again");
const p2 = await progress(a.token);
ok(p2.completedSteps.length === 0 && p2.acceptedRequest === null && !p2.firstRequestAccepted, "tutorial reset");
const prof = (await call("query", "profile:getMyProfile", {}, a.token)).value;
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value?.tokens;
ok(prof?.displayName === "Dev Tester" && a2?.token, "same anonymous identity (refresh still works) and display name kept");
ok(JSON.stringify(await ledger(b.token)) === JSON.stringify(bBefore), "another player's data untouched");
const anon = await call("mutation", "devTools:grantTestCoins", { amount: 25, grantRequestId: crypto.randomUUID() });
ok(anon.status === "error" && /Not signed in/.test(anon.errorMessage), "signed-out caller refused");
const forged = await call("mutation", "devTools:grantTestCoins", { amount: 25, grantRequestId: crypto.randomUUID(), playerId: "x" }, a.token);
ok(forged.status === "error", "no way to name another player (extra arguments rejected)");

if (process.argv.includes("--toggle")) {
  execSync("npx convex env remove DEV_TEST_TOOLS", { stdio: "ignore" });
  try {
    const off = await grant(b.token, 25);
    const offStatus = (await call("query", "devTools:status", {})).value;
    ok(off.status === "error" && /turned off/.test(off.errorMessage) && offStatus.enabled === false, "setting removed: grants refused live (" + offStatus.reason + ")");
    ok((await ledger(b.token)).balance === bBefore.balance, "nothing changed while off");
  } finally {
    execSync("npx convex env set DEV_TEST_TOOLS enabled", { stdio: "ignore" });
  }
  ok((await call("query", "devTools:status", {})).value?.enabled === true, "setting restored");
}
