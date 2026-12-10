// Phase 3 checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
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
const submit = (token, extra = {}) =>
  call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [30, 55], submittedAt: T, ...extra }, token);
const ledger = async (token) => (await call("query", "recommendations:getMyLedger", {}, token)).value;
const T = Date.now() - 60_000;

// Catalog is internal only.
const pub = await call("mutation", "catalog:importScenarios", { source: "x", scenarios: [] });
ok(pub.status === "error" && /Could not find public function/.test(pub.errorMessage), "catalog import is not callable from a browser");

const a = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "acceptRequest", scenario: "everyday-essentials", customer: "sophie-chen", scenarioName: "Everyday Essentials" }] }, a.token);

const fail = await submit(a.token, { product: "futuredew", submittedAt: T - 5000 });
ok(fail.value?.attempt.result === "failure" && fail.value.attempt.rewardAmount === 0, "failed recommendation recorded without coins");
const tooStrong = await submit(a.token, { intensities: [90], submittedAt: T - 4000 });
ok(tooStrong.value?.attempt.result === "failure", "over the catalog's maximum intensity (66) fails on the server");

const forged = await call("mutation", "recommendations:submitRecommendation", { scenario: "everyday-essentials", product: "cloud-paint", intensities: [30], submittedAt: T - 3000, result: "success", rewardAmount: 9999 }, a.token);
ok(forged.status === "error", "client-sent result/reward fields are refused");

const s1 = await submit(a.token);
ok(s1.value?.attempt.rewardStatus === "rewarded" && s1.value.attempt.rewardAmount === 25, "successful recommendation pays the catalog reward (25)");

// Network retry: the response was lost and the browser sends the same submission again (twice, concurrently).
const [r1, r2] = await Promise.all([submit(a.token), submit(a.token)]);
ok(r1.value?.duplicate && r2.value?.duplicate && r1.value.attempt.rewardStatus === "rewarded", "retried submissions return the original result");
const s2 = await submit(a.token, { submittedAt: T + 1000 });
ok(s2.value?.attempt.rewardStatus === "already-rewarded" && s2.value.attempt.rewardAmount === 0, "second success for the same request: no second reward");

const l1 = await ledger(a.token);
ok(l1.earned === 25 && l1.transactions.length === 1 && l1.attempts.length === 4, "ledger: 25 earned, 1 transaction, 4 attempts");
ok(l1.completedRequests.some((c) => c.scenario === "everyday-essentials"), "accepted request marked completed");

// "Refresh" / "new tab": same identity via its refresh token, then read again.
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const l2 = await ledger(a2.token);
ok(l2.earned === 25 && l2.attempts.length === 4, "refresh / new tab: same saved rewards, balance unchanged");

// Concurrency race on two different submissions for the same scenario: only one may pay.
const c = await signIn();
await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "acceptRequest", scenario: "colorful-confidence", customer: "avery-brooks", scenarioName: "Colorful Confidence" }] }, c.token);
await Promise.all([1, 2, 3].map((i) => call("mutation", "recommendations:submitRecommendation", { scenario: "colorful-confidence", product: "ultralip", intensities: [100], submittedAt: T + i }, c.token)));
const lc = await ledger(c.token);
ok(lc.earned === 35 && lc.transactions.length === 1 && lc.attempts.length === 3, "3 simultaneous successes: exactly one 35-coin reward");

const b = await signIn();
const lb = await ledger(b.token);
ok(lb === null, "a different player sees no ledger (no rows of player A)");
const bSub = await submit(b.token);
ok(bSub.value?.attempt.rewardStatus === "not-accepted" && bSub.value.duplicate === false, "same look from another player: separate record, no coins without an accepted request");
ok((await ledger(b.token)).earned === 0 && (await ledger(a2.token)).earned === 25, "players' balances stay separate");
const anon = await call("query", "recommendations:getMyLedger", {});
ok(anon.value === null, "signed-out caller gets nothing");
