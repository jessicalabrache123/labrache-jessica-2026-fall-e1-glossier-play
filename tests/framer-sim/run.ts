// Simulated browser: one localStorage shared across "page loads" (fresh module instances).
const store = new Map<string, string>();
let blocked = false;
(globalThis as any).window = {
  location: { origin: "https://sim.framer.website", hostname: "sim.framer.website" },
  addEventListener() {},
  localStorage: {
    getItem: (k: string) => { if (blocked) throw new Error("SecurityError"); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (blocked) throw new Error("SecurityError"); store.set(k, v); },
    removeItem: (k: string) => { if (blocked) throw new Error("SecurityError"); store.delete(k); },
  },
};
let n = 0;
async function load() { return await import(`./conn.ts?load=${++n}`) /* conn.ts = ConvexConnection.framer.tsx with the react import stubbed (see README) */; }
const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
const snap = async (m: any) => { let s: any; const un = m.useConvexConnection; s = un(); return s; };

const p1 = await load(); await p1.connect(); const s1 = await snap(p1);
ok(s1.phase === "connected" && s1.identitySource === "new" && s1.saveCreated === true && s1.storage === "local", "first load: anonymous identity created, save created, tokens in localStorage");
const p2 = await load(); await p2.connect(); const s2 = await snap(p2);
ok(s2.userId === s1.userId && s2.save.saveId === s1.save.saveId && s2.identitySource === "stored" && s2.saveCreated === false, "reload: same user and same save (stored token)");
// Expire the access token locally to force a refresh on the next load.
const key = "glossier-play:convex-auth:v1"; const t = JSON.parse(store.get(key)!);
const [h, , sig] = t.token.split("."); const body = JSON.parse(Buffer.from(t.token.split(".")[1], "base64url").toString()); body.exp = Math.floor(Date.now() / 1000) - 5;
store.set(key, JSON.stringify({ ...t, token: [h, Buffer.from(JSON.stringify(body)).toString("base64url"), sig].join(".") }));
const p3 = await load(); await p3.connect(); const s3 = await snap(p3);
ok(s3.userId === s1.userId && s3.save.saveId === s1.save.saveId && s3.identitySource === "refreshed", "reload after token expiry: refresh token restores same user and save");
await p3.runIsolationCheck(); const s4 = await snap(p3);
ok(s4.isolation?.passed === true, "in-page isolation check: " + s4.isolation?.detail);
const p5 = await load(); await p5.connect(); const s5 = await snap(p5);
ok(s5.save.saveId === s1.save.saveId, "isolation check did not replace this browser's identity");
blocked = true; const p6 = await load(); await p6.connect(); const s6 = await snap(p6);
ok(s6.phase === "connected" && s6.storage === "memory" && s6.save.saveId !== s1.save.saveId, "blocked storage: still connects, memory-only (new identity, lost on reload)");
blocked = false; const p7 = await load(); await p7.forgetIdentity(); await p7.connect(); const s7 = await snap(p7);
ok(s7.identitySource === "new" && s7.save.saveId !== s1.save.saveId, "forget identity: next connect starts a new anonymous player");
