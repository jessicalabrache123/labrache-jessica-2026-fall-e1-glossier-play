// Home / title screen: players:getTitleStatus over the HTTP API of the Convex DEV deployment.
// Creates throwaway anonymous identities only (never touches an existing player's save).
const URL_ = "https://enchanted-fennec-695.convex.cloud";
const ORIGIN = "https://framer.com";
async function call(kind, path, args = {}, token) {
  const r = await fetch(`${URL_}/api/${kind}`, { method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ path, args, format: "json" }) });
  const j = await r.json(); return { http: r.status, ...j };
}
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
const signIn = async () => (await call("action", "auth:signIn", { provider: "anonymous" })).value.tokens.token;

const anon = await call("query", "players:getTitleStatus", {});
ok(anon.status === "success" && anon.value === null, "signed-out caller gets null");

const tok = await signIn();
const s0 = await call("query", "players:getTitleStatus", {}, tok);
ok(s0.status === "success" && s0.value === null, "new identity without a save gets null");
const g0 = await call("query", "players:getMySave", {}, tok);
ok(g0.value === null, "getTitleStatus did not create a player or save");

const e = await call("mutation", "players:ensureMySave", {}, tok);
const s1 = await call("query", "players:getTitleStatus", {}, tok);
ok(s1.value?.hasSave === true && s1.value.hasProgress === false && s1.value.hasAvatar === false, "empty save: hasSave, no progress, no avatar");
ok(typeof s1.value?.lastPlayedAt === "number", "lastPlayedAt is returned");

const cur = await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "setCurrentStep", step: "ring-the-bell" }] }, tok);
const s2 = await call("query", "players:getTitleStatus", {}, tok);
ok(cur.status === "success" && s2.value?.hasProgress === false, "a shown (not completed) tutorial step is not progress");

const before = await call("query", "progress:getMyProgress", {}, tok);
const saveBefore = await call("query", "players:getMySave", {}, tok);
for (let i = 0; i < 3; i++) await call("query", "players:getTitleStatus", {}, tok);
const after = await call("query", "progress:getMyProgress", {}, tok);
const saveAfter = await call("query", "players:getMySave", {}, tok);
ok(after.value.lastSavedAt === before.value.lastSavedAt && saveAfter.value.lastPlayedAt === saveBefore.value.lastPlayedAt, "repeated status reads change neither lastSavedAt nor lastPlayedAt");

await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "completeStep", step: "ring-the-bell" }] }, tok);
const s3 = await call("query", "players:getTitleStatus", {}, tok);
ok(s3.value?.hasProgress === true, "a completed tutorial step is progress");
ok(s3.value.lastPlayedAt >= s1.value.lastPlayedAt, "lastPlayedAt moves forward with saved progress");

const tokB = await signIn();
const sb = await call("query", "players:getTitleStatus", {}, tokB);
ok(sb.value === null, "a second identity can't see the first identity's status");

const withId = await call("query", "players:getTitleStatus", { playerId: e.value.save.playerId }, tokB);
ok(withId.status === "error", "client cannot pass a playerId argument");

const p = tok.split("."); const body = JSON.parse(Buffer.from(p[1], "base64url")); body.sub = "forged|x";
const forged = [p[0], Buffer.from(JSON.stringify(body)).toString("base64url"), p[2]].join(".");
ok((await call("query", "players:getTitleStatus", {}, forged)).http === 401, "tampered token is rejected");
