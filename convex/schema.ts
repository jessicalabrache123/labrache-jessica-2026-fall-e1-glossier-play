import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

export default defineSchema({
  // Convex Auth tables (users, authSessions, authAccounts, refresh tokens, ...).
  // Players sign in anonymously; their identity is the `users` row.
  ...authTables,

  // Player profiles: exactly one per signed-in user (created by players.ensureMySave).
  players: defineTable({
    userId: v.id("users"),
    // Optional label only. Never used for identity or authorization.
    displayName: v.optional(v.string()),
    createdAt: v.number(),
    lastPlayedAt: v.number(),
  }).index("by_userId", ["userId"]),

  // Avatar customization
  // At most one avatar per player (upserted by profile.saveMyAvatar).
  // The Avatar Customization page has no options yet, so each field holds an
  // option identifier chosen later; none are required.
  avatars: defineTable({
    playerId: v.id("players"),
    skinTone: v.optional(v.string()),
    hairstyle: v.optional(v.string()),
    hairColor: v.optional(v.string()),
    outfit: v.optional(v.string()),
    // "none" | "headscarf"; the hairstyle is kept separately while it's worn.
    headwear: v.optional(v.string()),
    headwearColor: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_playerId", ["playerId"]),

  // One save per player. Written only by server mutations.
  // Phase 2 adds tutorial progress (CMS Tutorial Steps / Customer Scenarios /
  // Customers identifiers). Phase 3 adds completed requests; earned coins live in
  // currencyTransactions. Shop spending, inventory and unlocks stay local for now.
  gameSaves: defineTable({
    playerId: v.id("players"),
    schemaVersion: v.number(),
    createdAt: v.number(),
    lastSavedAt: v.number(),
    // Tutorial Steps "Step identifier" values, in completion order (bounded).
    tutorialCompletedSteps: v.optional(v.array(v.string())),
    tutorialSkipped: v.optional(v.boolean()),
    // The step the player was last shown (as computed by the page from the CMS).
    currentTutorialStep: v.optional(v.string()),
    // The customer request currently accepted (the current customer task).
    acceptedRequest: v.optional(
      v.object({
        scenario: v.string(),
        customer: v.string(),
        scenarioName: v.string(),
      }),
    ),
    // Milestone: set once, the first time any customer request is accepted.
    firstRequestAcceptedAt: v.optional(v.number()),
    firstRequestScenario: v.optional(v.string()),
    // Phase 3: customer requests completed with a rewarded recommendation
    // (Customer Scenarios identifiers, bounded). Kept across tutorial restarts.
    completedRequests: v.optional(
      v.array(v.object({ scenario: v.string(), completedAt: v.number() })),
    ),
    // Phase 4: running totals of currencyTransactions (the authoritative balance
    // is coinsEarned - coinsSpent). Updated in the same mutation as each
    // transaction. Missing on older saves: backfilled from their reward rows.
    coinsEarned: v.optional(v.number()),
    coinsSpent: v.optional(v.number()),
    // Development testing tools: test coins granted so far (included in
    // coinsEarned, capped per player, reset by Start Fresh). Dev deployment only.
    coinsGranted: v.optional(v.number()),
  }).index("by_playerId", ["playerId"]),

  // Phase 3: trusted copy of the Customer Scenarios CMS rules used to validate
  // recommendations and rewards. Written only by the internal function
  // catalog.importScenarios (run from the terminal); no public function writes it.
  catalogScenarios: defineTable({
    slug: v.string(), // "Scenario Identifier"
    name: v.string(),
    customer: v.string(), // Customers "Customer Identifier"
    reward: v.number(), // whole coins, 1-100000
    maxIntensity: v.number(), // 1-100
    // Customer Scenarios "Minimum Intensity", 0-100 and <= maxIntensity. Optional
    // while older catalog rows are migrated (missing = no lower bound).
    minIntensity: v.optional(v.number()),
    matchProducts: v.array(v.string()), // Products "Product Identifier"
    importedAt: v.number(),
    source: v.string(),
  }).index("by_slug", ["slug"]),

  // Phase 4: trusted copies of the Supplies and Rooms CMS fields needed to
  // validate purchases (artwork and descriptions stay in Framer). Written only
  // by the internal function catalog.importSupplies.
  catalogSupplies: defineTable({
    slug: v.string(), // "Supply identifier"
    name: v.string(),
    category: v.string(), // Category option name
    price: v.number(), // whole coins, 1-100000
    // Derived from the CMS Unlock requirement: "Future feature: ..." = coming-soon.
    availability: v.union(v.literal("available"), v.literal("coming-soon")),
    unlockRequirement: v.string(), // CMS text, for reference
    // Customer Scenarios identifiers that must be completed (derived from the
    // requirement text and the rooms it names, the same way the shop page reads it).
    requiredScenarios: v.array(v.string()),
    relatedRoom: v.string(), // Rooms "Room identifier"
    // Phase 5: role in the Garden Studio, derived at export with the page's own rule
    // (Gardening supplies whose identifier or name mentions seed / pot / water).
    // Only "seed" supplies can be planted.
    gardenRole: v.optional(v.union(v.literal("seed"), v.literal("pot"), v.literal("watering-can"))),
    importedAt: v.number(),
    source: v.string(),
  }).index("by_slug", ["slug"]),

  catalogRooms: defineTable({
    slug: v.string(), // "Room identifier"
    name: v.string(),
    pagePath: v.string(),
    unlockRequirement: v.string(),
    requiredScenarios: v.array(v.string()),
    importedAt: v.number(),
    source: v.string(),
  }).index("by_slug", ["slug"]),

  // Phase 6: trusted copy of the Ingredients CMS (artwork and description stay in
  // Framer). Each ingredient is grown from one seed supply. Written only by the
  // internal function catalog.importIngredients.
  catalogIngredients: defineTable({
    slug: v.string(), // "Identifier"
    name: v.string(),
    grownFrom: v.string(), // Supplies "Supply identifier" of a seed
    importedAt: v.number(),
    source: v.string(),
  })
    .index("by_slug", ["slug"])
    .index("by_grownFrom", ["grownFrom"]),

  // Phase 7: trusted copy of the Formulas CMS (Pigment Bench recipes). Each formula
  // is one product type + shade and costs a fixed amount of one ingredient. Written
  // only by the internal function catalog.importFormulas.
  catalogFormulas: defineTable({
    slug: v.string(), // "Identifier"
    name: v.string(),
    productType: v.union(v.literal("cheek-tint"), v.literal("lip-tint")),
    baseProduct: v.string(), // Products "Product Identifier"
    shadeName: v.string(),
    color: v.string(), // #RRGGBB
    ingredient: v.string(), // Ingredients "Identifier"
    ingredientQuantity: v.number(), // whole number >= 1
    importedAt: v.number(),
    source: v.string(),
  }).index("by_slug", ["slug"]),

  // Phase 7: a player's saved formulations (player data; never written to the CMS).
  // Created only by formulation.createFormulation, in the same mutation that uses up
  // the ingredient (inventoryItems). The formula's details are copied in, so a later
  // CMS edit doesn't change an existing creation. At most one per formulation request ID.
  formulations: defineTable({
    playerId: v.id("players"),
    formula: v.string(), // Formulas "Identifier"
    name: v.string(),
    productType: v.union(v.literal("cheek-tint"), v.literal("lip-tint")),
    baseProduct: v.string(),
    shadeName: v.string(),
    color: v.string(),
    ingredientsUsed: v.array(v.object({ ingredient: v.string(), quantity: v.number() })),
    formulationRequestId: v.string(),
    createdAt: v.number(),
  })
    .index("by_playerId_and_formulationRequestId", ["playerId", "formulationRequestId"])
    .index("by_playerId_and_createdAt", ["playerId", "createdAt"]),

  // Unlocked rooms and features
  unlocks: defineTable({
    playerId: v.id("players"),
    unlockType: v.string(),
    unlockId: v.string(),
    unlockedAt: v.number(),
  }).index("by_player", ["playerId"]),

  // Phase 5: Garden Studio plantings. One row per planted seed. A plot holds at
  // most one row that is "growing" or "complete". Stages match the page: planted →
  // sprout → bud → bloom (one watering each). Created only together with the Seed
  // Packet it used up (inventoryItems), in the same mutation.
  // Phase 6: harvesting a complete plant marks it "harvested" (kept as history,
  // frees the pot) in the same mutation that adds its ingredient to inventoryItems.
  // "cleared" rows are Phase 5 plants cleared without a harvest; left as they are.
  gardenPlantings: defineTable({
    playerId: v.id("players"),
    plot: v.string(), // "starter-pot" (the page has one pot)
    seed: v.string(), // Supply identifier
    stage: v.union(v.literal("planted"), v.literal("sprout"), v.literal("bud"), v.literal("bloom")),
    status: v.union(v.literal("growing"), v.literal("complete"), v.literal("cleared"), v.literal("harvested")),
    plantRequestId: v.string(), // idempotency key from the browser
    plantedAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
    clearedAt: v.optional(v.number()),
    // Phase 6: set once, when harvested.
    harvestedAt: v.optional(v.number()),
    ingredient: v.optional(v.string()), // Ingredients "Identifier"
    ingredientQuantity: v.optional(v.number()),
  })
    .index("by_playerId_and_plantRequestId", ["playerId", "plantRequestId"])
    .index("by_playerId_and_plot_and_status", ["playerId", "plot", "status"])
    .index("by_playerId_and_status_and_harvestedAt", ["playerId", "status", "harvestedAt"]),

  // Player inventory: one row per player and item. Phase 4: Supplies Shop
  // purchases (itemType "supply", itemId = Supply identifier). Phase 6: harvested
  // ingredients (itemType "ingredient", itemId = "ingredient:" + Identifier), so
  // an ingredient never shares a row with a supply of the same identifier. quantity = units on
  // hand: +1 in the same mutation as a purchase transaction, −1 in the same
  // mutation as a Garden Studio planting (Phase 5).
  inventoryItems: defineTable({
    playerId: v.id("players"),
    itemId: v.string(),
    itemType: v.string(),
    quantity: v.number(),
    updatedAt: v.optional(v.number()),
  }).index("by_playerId_and_itemId", ["playerId", "itemId"]),

  // Customer recommendations (Customer Outcome). One row per submitted look; the
  // result is computed on the server from catalogScenarios, never sent by the browser.
  customerAttempts: defineTable({
    playerId: v.id("players"),
    // `${submittedAt}:${scenario}:${product}`: the same submission is recorded once.
    attemptKey: v.string(),
    scenario: v.string(),
    customer: v.string(),
    product: v.string(),
    peakIntensity: v.number(),
    result: v.union(v.literal("success"), v.literal("failure")),
    // Why a failure was declined. Missing on successes and on attempts saved
    // before the reason existed.
    reason: v.optional(v.union(v.literal("wrong_product"), v.literal("too_intense"), v.literal("too_subtle"))),
    rewardStatus: v.union(
      v.literal("rewarded"),
      v.literal("already-rewarded"),
      v.literal("not-accepted"),
      v.literal("failed"),
    ),
    rewardAmount: v.number(),
    submittedAt: v.number(),
    attemptedAt: v.number(),
  })
    .index("by_playerId_and_attemptKey", ["playerId", "attemptKey"])
    .index("by_playerId_and_attemptedAt", ["playerId", "attemptedAt"]),

  // Currency ledger. Rewards (amount > 0) are inserted with their attempt, at most
  // once per player and scenario. Phase 4 purchases (amount < 0) are inserted with
  // their inventory change, at most once per purchase request ID. Development test
  // coin grants (kind "devGrant", amount > 0) are inserted only by convex/devTools.ts
  // on the development deployment, at most once per grant request ID.
  currencyTransactions: defineTable({
    playerId: v.id("players"),
    kind: v.union(v.literal("recommendationReward"), v.literal("supplyPurchase"), v.literal("devGrant")),
    amount: v.number(),
    // recommendationReward
    scenario: v.optional(v.string()),
    attemptId: v.optional(v.id("customerAttempts")),
    // supplyPurchase
    supply: v.optional(v.string()),
    purchaseRequestId: v.optional(v.string()),
    balanceAfter: v.optional(v.number()),
    // devGrant
    grantRequestId: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_playerId_and_scenario", ["playerId", "scenario"])
    .index("by_playerId_and_purchaseRequestId", ["playerId", "purchaseRequestId"])
    .index("by_playerId_and_kind_and_createdAt", ["playerId", "kind", "createdAt"])
    .index("by_playerId_and_grantRequestId", ["playerId", "grantRequestId"]),

  // Makeup try-on activity
  tryOnSessions: defineTable({
    playerId: v.id("players"),
    productId: v.string(),
    shadeId: v.string(),
    createdAt: v.number(),
  }).index("by_player", ["playerId"]),

  // Optional AI-generated feedback
  aiGenerations: defineTable({
    playerId: v.id("players"),
    promptType: v.string(),
    generatedText: v.string(),
    status: v.string(),
    createdAt: v.number(),
  }).index("by_player", ["playerId"]),

  // Feedback on AI responses
  aiFeedback: defineTable({
    playerId: v.id("players"),
    generationId: v.id("aiGenerations"),
    rating: v.optional(v.number()),
    comment: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_player", ["playerId"]),
});

