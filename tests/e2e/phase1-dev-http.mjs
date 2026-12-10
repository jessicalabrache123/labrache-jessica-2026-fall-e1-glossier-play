const URL_ = "https://enchanted-fennec-695.convex.cloud";
const ORIGIN = "https://framer.com";
async function call(kind, path, args = {}, token) {
  const r = await fetch(`${URL_}/api/${kind}`, { method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ path, args, format: "json" }) });
  const j = await r.json(); return { http: r.status, acao: r.headers.get("access-control-allow-origin"), ...j };
}
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
const a = await call("action", "auth:signIn", { provider: "anonymous" });
ok(a.status === "success" && a.value.tokens?.token && a.value.tokens?.refreshToken, "anonymous sign-in returns access + refresh token, no form fields");
ok(a.acao === ORIGIN, "CORS allows Framer origin");
const tokA = a.value.tokens.token, rtA = a.value.tokens.refreshToken;
const none = await call("query", "players:getMySave", {}, tokA);
ok(none.value === null, "new identity has no save yet");
const e1 = await call("mutation", "players:ensureMySave", {}, tokA);
ok(e1.status === "success" && e1.value.created === true && e1.value.save.isAnonymous === true, "ensureMySave creates save for anonymous user");
const e2 = await call("mutation", "players:ensureMySave", {}, tokA);
ok(e2.value.created === false && e2.value.save.saveId === e1.value.save.saveId, "ensureMySave is idempotent (same save)");
// simulate reload: refresh token -> new access token -> same save
const r = await call("action", "auth:signIn", { refreshToken: rtA });
ok(r.status === "success" && r.value.tokens?.token && r.value.tokens.refreshToken !== rtA, "refresh rotates tokens");
const g = await call("query", "players:getMySave", {}, r.value.tokens.token);
ok(g.value?.saveId === e1.value.save.saveId && g.value.playerId === e1.value.save.playerId, "after refresh, same player and save");
// second identity
const b = await call("action", "auth:signIn", { provider: "anonymous" });
const tokB = b.value.tokens.token;
const gb0 = await call("query", "players:getMySave", {}, tokB);
ok(gb0.value === null, "second identity cannot see first identity's save");
const eb = await call("mutation", "players:ensureMySave", {}, tokB);
ok(eb.value.save.saveId !== e1.value.save.saveId && eb.value.save.playerId !== e1.value.save.playerId, "second identity gets its own separate save");
const ga = await call("query", "players:getMySave", {}, r.value.tokens.token);
ok(ga.value.saveId === e1.value.save.saveId, "first identity's save unchanged");
// unauthenticated / forged
const un = await call("mutation", "players:ensureMySave", {});
ok(un.status === "error", "ensureMySave rejects unauthenticated calls");
const p = tokA.split("."); const body = JSON.parse(Buffer.from(p[1], "base64url")); body.sub = "forged|x";
const forged = [p[0], Buffer.from(JSON.stringify(body)).toString("base64url"), p[2]].join(".");
const fg = await call("query", "players:getMySave", {}, forged);
ok(fg.http === 401, "tampered token is rejected (HTTP 401, signature check)");
const ar = await call("query", "players:getMySave", { playerId: e1.value.save.playerId }, tokB);
ok(ar.status === "error", "client cannot pass a playerId argument");
const old = await call("action", "auth:signIn", { refreshToken: "garbage" });
ok(old.status === "error" || old.value?.tokens == null, "invalid refresh token gives no tokens");
