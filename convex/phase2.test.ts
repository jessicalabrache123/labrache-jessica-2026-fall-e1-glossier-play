/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { applyEvents, type TutorialState } from "./progress";

const modules = import.meta.glob("./**/*.ts");

async function signedInAs(t: ReturnType<typeof convexTest>) {
  const userId = await t.run((ctx) => ctx.db.insert("users", { isAnonymous: true }));
  return { userId, as: t.withIdentity({ subject: `${userId}|test-session` }) };
}

const ACCEPT = { type: "acceptRequest", scenario: "dewy-first-date", customer: "mila", scenarioName: "Dewy first date" } as const;

describe("profile", () => {
  test("display name is a cleaned profile field", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    expect(await as.mutation(api.profile.setMyDisplayName, { displayName: "  Jess   L  " })).toBe("Jess L");
    expect((await as.query(api.profile.getMyProfile, {}))?.displayName).toBe("Jess L");
    await expect(as.mutation(api.profile.setMyDisplayName, { displayName: "   " })).rejects.toThrow();
    await expect(as.mutation(api.profile.setMyDisplayName, { displayName: "x".repeat(25) })).rejects.toThrow();
    await expect(as.mutation(api.profile.setMyDisplayName, { displayName: "bad\u0000name" })).rejects.toThrow();
    expect(await as.mutation(api.profile.setMyDisplayName, { displayName: null })).toBeNull();
    expect((await as.query(api.profile.getMyProfile, {}))?.displayName).toBeNull();
  });

  test("avatar saves, reloads, partially updates and never duplicates", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await as.mutation(api.profile.saveMyAvatar, { skinTone: "tone-3", outfit: "denim-jacket" });
    await as.mutation(api.profile.saveMyAvatar, { hairstyle: "bob", outfit: null });
    const avatar = (await as.query(api.profile.getMyProfile, {}))?.avatar;
    expect(avatar).toMatchObject({ skinTone: "tone-3", hairstyle: "bob", hairColor: null, outfit: null });
    expect(await t.run(async (ctx) => (await ctx.db.query("avatars").take(5)).length)).toBe(1);
    expect(await t.run(async (ctx) => (await ctx.db.query("players").take(5)).length)).toBe(1);
  });

  test("avatar keeps headwear apart from the hairstyle", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await as.mutation(api.profile.saveMyAvatar, {
      skinTone: "tone-4",
      hairstyle: "curls",
      hairColor: "auburn",
      outfit: "studio-apron",
      headwear: "headscarf",
      headwearColor: "sage",
    });
    expect((await as.query(api.profile.getMyProfile, {}))?.avatar).toMatchObject({
      hairstyle: "curls",
      hairColor: "auburn",
      headwear: "headscarf",
      headwearColor: "sage",
    });
    await as.mutation(api.profile.saveMyAvatar, { headwear: "none" });
    expect((await as.query(api.profile.getMyProfile, {}))?.avatar).toMatchObject({ hairstyle: "curls", headwear: "none", headwearColor: "sage" });
    await expect(as.mutation(api.profile.saveMyAvatar, { headwear: "crown" })).rejects.toThrow("Invalid headwear");
    expect(await t.run(async (ctx) => (await ctx.db.query("avatars").take(5)).length)).toBe(1);
  });

  test("older avatars without headwear still load", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await as.mutation(api.profile.saveMyAvatar, { skinTone: "tone-3", hairstyle: "bob" });
    expect((await as.query(api.profile.getMyProfile, {}))?.avatar).toMatchObject({ headwear: null, headwearColor: null });
  });

  test("avatar values must be option identifiers", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await expect(as.mutation(api.profile.saveMyAvatar, { skinTone: "<script>" })).rejects.toThrow();
    await expect(as.mutation(api.profile.saveMyAvatar, {})).rejects.toThrow("Nothing to save");
  });

  test("signed-out callers can't read or write", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.profile.getMyProfile, {})).toBeNull();
    expect(await t.query(api.progress.getMyProgress, {})).toBeNull();
    await expect(t.mutation(api.profile.saveMyAvatar, { hairstyle: "bob" })).rejects.toThrow("Not signed in");
    await expect(t.mutation(api.progress.applyTutorialEvents, { events: [{ type: "skip" }] })).rejects.toThrow("Not signed in");
  });
});

describe("tutorial progress", () => {
  test("events persist and reload", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, {
      events: [
        { type: "completeStep", step: "ring-the-bell" },
        { type: "setCurrentStep", step: "browse-the-shelf" },
        ACCEPT,
      ],
    });
    const p = await as.query(api.progress.getMyProgress, {});
    expect(p).toMatchObject({
      completedSteps: ["ring-the-bell"],
      currentStep: "browse-the-shelf",
      acceptedRequest: { scenario: "dewy-first-date", customer: "mila" },
      firstRequestAccepted: true,
      firstRequestScenario: "dewy-first-date",
      skipped: false,
    });
  });

  test("restart clears the tutorial but keeps the first-request milestone", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "completeStep", step: "a" }, ACCEPT, { type: "skip" }] });
    const p = await as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "restart" }] });
    expect(p).toMatchObject({ completedSteps: [], skipped: false, acceptedRequest: null, firstRequestAccepted: true });
  });

  test("a malformed batch changes nothing", async () => {
    const t = convexTest(schema, modules);
    const { as } = await signedInAs(t);
    await expect(
      as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "completeStep", step: "ok-step" }, { type: "completeStep", step: "Not A Slug" }] }),
    ).rejects.toThrow();
    expect((await as.query(api.progress.getMyProgress, {}))?.completedSteps ?? []).toEqual([]);
  });

  test("players are isolated", async () => {
    const t = convexTest(schema, modules);
    const a = await signedInAs(t);
    const b = await signedInAs(t);
    await a.as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "completeStep", step: "a-step" }, ACCEPT] });
    await a.as.mutation(api.profile.saveMyAvatar, { hairstyle: "bob" });
    await a.as.mutation(api.profile.setMyDisplayName, { displayName: "Alice" });
    expect(await b.as.query(api.progress.getMyProgress, {})).toBeNull();
    expect(await b.as.query(api.profile.getMyProfile, {})).toBeNull();
    await b.as.mutation(api.progress.applyTutorialEvents, { events: [{ type: "skip" }] });
    expect((await a.as.query(api.progress.getMyProgress, {}))?.skipped).toBe(false);
    expect((await b.as.query(api.profile.getMyProfile, {}))).toEqual({ displayName: null, avatar: null });
  });
});

describe("applyEvents", () => {
  const empty: TutorialState = {
    completedSteps: [], skipped: false, currentStep: null, acceptedRequest: null,
    firstRequestAccepted: false, firstRequestScenario: null, firstRequestAcceptedAt: null, lastSavedAt: 0,
  };
  const batches: Array<Parameters<typeof applyEvents>[1]> = [
    [{ type: "completeStep", step: "a" }, { type: "completeStep", step: "b" }],
    [{ type: "completeStep", step: "a" }, { type: "restart" }, { type: "completeStep", step: "c" }],
    [ACCEPT, { type: "clearRequest" }, { type: "skip" }],
    [{ type: "setCurrentStep", step: "x" }, { type: "setCurrentStep", step: null }],
  ];
  test.each(batches.map((b, i) => [i, b] as const))("batch %i is idempotent (safe to retry)", (_i, batch) => {
    const once = applyEvents(empty, batch, 1);
    expect(applyEvents(once, batch, 2)).toEqual(once);
  });
});
