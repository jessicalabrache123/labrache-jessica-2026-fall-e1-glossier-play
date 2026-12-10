import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    // "enabled" only on the development deployment: turns on convex/devTools.ts
    // (which also checks the deployment URL; see convex/model/devTools.ts).
    DEV_TEST_TOOLS: v.optional(v.string()),
  },
});

export default app;
