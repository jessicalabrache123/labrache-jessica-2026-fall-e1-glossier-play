// Phase 2 checks against the Convex DEV deployment over the HTTP API (same calls Framer makes).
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

const a = await signIn();
const fresh = await call("query", "profile:getMyProfile", {}, a.token);
ok(fresh.value === null, "new player: no profile before first save");
await call("mutation", "profile:setMyDisplayName", { displayName: "  Glossier   Fan " }, a.token);
await call("mutation", "profile:saveMyAvatar", { skinTone: "tone-2", hairstyle: "long-waves" }, a.token);
await call("mutation", "profile:saveMyAvatar", { outfit: "cardigan" }, a.token);
// Returning player: refresh the session, read again.
const a2 = (await call("action", "auth:signIn", { refreshToken: a.refreshToken })).value.tokens;
const back = await call("query", "profile:getMyProfile", {}, a2.token);
ok(back.value?.displayName === "Glossier Fan", "returning player: display name saved (cleaned)");
ok(back.value?.avatar?.skinTone === "tone-2" && back.value.avatar.hairstyle === "long-waves" && back.value.avatar.outfit === "cardigan", "avatar save + reload (partial updates merged)");
const bad = await call("mutation", "profile:saveMyAvatar", { hairColor: "<img src=x>" }, a2.token);
ok(bad.status === "error", "avatar rejects non-identifier values");
const ev = await call("mutation", "progress:applyTutorialEvents", { events: [{ type: "completeStep", step: "welcome-to-the-store" }] }, a2.token);
ok(ev.status === "success" && ev.value.completedSteps[0] === "welcome-to-the-store", "tutorial event saved over HTTP");

const b = await signIn();
const bp = await call("query", "profile:getMyProfile", {}, b.token);
const bg = await call("query", "progress:getMyProgress", {}, b.token);
ok(bp.value === null && bg.value === null, "second identity sees no profile, avatar or progress");
const forged = await call("query", "profile:getMyProfile", { playerId: "anything" }, b.token);
ok(forged.status === "error", "functions refuse id arguments from the client");
const anon = await call("mutation", "profile:saveMyAvatar", { hairstyle: "bob" });
ok(anon.status === "error", "signed-out caller can't save an avatar");
