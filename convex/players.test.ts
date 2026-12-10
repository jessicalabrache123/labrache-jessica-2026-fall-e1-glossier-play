/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

// Convex Auth access tokens carry `subject = "<userId>|<sessionId>"`;
// getAuthUserId reads the user id from it.
async function signedInAs(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return { userId, as: t.withIdentity({ subject: `${userId}|test-session` }) };
}

describe("players (Phase 1)", () => {
  test("signed-out callers get null and cannot create a save", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.players.getMySave, {})).toBeNull();
    await expect(t.mutation(api.players.ensureMySave, {})).rejects.toThrow("Not signed in");
  });

  test("ensureMySave creates one player and one save, then is idempotent", async () => {
    const t = convexTest(schema, modules);
    const { userId, as } = await signedInAs(t);
    const first = await as.mutation(api.players.ensureMySave, {});
    expect(first.created).toBe(true);
    expect(first.save.isAnonymous).toBe(true);
    const second = await as.mutation(api.players.ensureMySave, {});
    expect(second.created).toBe(false);
    expect(second.save.saveId).toBe(first.save.saveId);
    const counts = await t.run(async (ctx) => ({
      players: (await ctx.db.query("players").withIndex("by_userId", (q) => q.eq("userId", userId)).take(5)).length,
      saves: (await ctx.db.query("gameSaves").take(5)).length,
    }));
    expect(counts).toEqual({ players: 1, saves: 1 });
    expect(await as.query(api.players.getMySave, {})).toEqual(first.save);
  });

  test("a different identity cannot read or reuse another identity's save", async () => {
    const t = convexTest(schema, modules);
    const alice = await signedInAs(t);
    const bob = await signedInAs(t);
    const a = await alice.as.mutation(api.players.ensureMySave, {});
    expect(await bob.as.query(api.players.getMySave, {})).toBeNull();
    const b = await bob.as.mutation(api.players.ensureMySave, {});
    expect(b.save.saveId).not.toBe(a.save.saveId);
    expect(b.save.playerId).not.toBe(a.save.playerId);
    expect((await alice.as.query(api.players.getMySave, {}))?.saveId).toBe(a.save.saveId);
  });

  test("functions take no id arguments from the client", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await expect(
      as.query(api.players.getMySave, { playerId: "x" } as never),
    ).rejects.toThrow();
  });
});
