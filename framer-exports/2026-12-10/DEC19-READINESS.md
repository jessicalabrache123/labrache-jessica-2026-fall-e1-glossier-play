# December 19 final submission: readiness audit (2026-12-10)

This audit is built from existing sources. It points to them rather than repeating them:
- `framer-exports/2026-12-09/SUMMARY.md`: pages, components, CMS and override assignments for each branch.
- `framer-exports/2026-12-09/pre-merge/APPENDIX-pearl-glade-inventory.md`: 68 code files with hashes, 8 CMS collections with fields, 9 components, anchors, pages and override map.
- `framer-exports/2026-12-10/pearl-glade-dec11/DEC11-STATUS.md`: December 10–11 changes, test results and limitations.
- `framer-exports/2026-12-10/pearl-glade-dec11/NOTION-CustomerOutcome-override.md`: the override explanation.
- `catalog/README.md`: trusted catalog imports.
- Git history (6 commits since 2026-12-09) and the live pearl-glade read on 2026-12-10.

Status key: **Exists**, **Partial**, **Missing**.

## 1. The professor's requirements against the repository

| # | Requirement | Status | What exists | What is missing |
|---|---|---|---|---|
| 1 | Working Framer prototype on live Convex data | **Exists (Partial for "final")** | pearl-glade on Convex dev. Saves, avatar, tutorial, recommendations with server-side matching and once-only rewards, ledger, shop, garden, formulation. Walkthrough verified 2026-12-10. | A published URL. The offline Failed/retry test. A decision on dev vs production Convex for the final version. |
| 2 | At least one fully designed AI feature (waiting, failure, refusal states) | **Missing** | Only schema placeholders: `aiGenerations` (playerId, promptType, generatedText, status, createdAt) and `aiFeedback` (generationId, rating, comment) in `convex/schema.ts`. No functions, no UI, no prompt, no API key handling. The Outcome Card's Saving/Failed/Rejected pattern is a reusable model for waiting / failure / refusal. | The design (awaiting your approval), a Convex action, a Framer component with states, tests. |
| 3 | Documented pattern library including AI-behavior patterns | **Partial** | The /component-library page has **31 showcase sections, each with an anchor**: 9 canvas components and 22 code components, with 62 instances. That is the original 30 plus the Outcome Card section added on 2026-12-09. Five of them (Outcome Card, Supply Card, Button, Hotspot, Pill) were updated for December 11. There are also Design page showcases (Pixel Window, Title Menu). All 31 anchors were verified on the published preview on 2026-12-10. The index links to 30 sections; Outcome Card has no index entry. | Documentation text for each pattern (purpose, states, events, do/don't). **AI-behavior patterns**: waiting, streaming/thinking, failure, refusal, low-confidence, user correction/feedback. |
| 4 | GitHub README with development handoff specification | **Missing** | No root README. `convex/README.md` is the Convex boilerplate. **No git remote is configured.** The material for a spec exists in the status docs and this audit. | README.md: architecture, setup, env vars, deploy, data model, function contracts, Framer↔Convex bridge, tests, known issues. Creating the GitHub repo is your step (not done, as instructed). |
| 5 | Milestone 4 implementation account (what AI was asked to build, what came back wrong, edge cases) | **Partial (raw material only)** | §6 and §7 below, the status docs, and commit messages. | A written narrative in your own words. |
| 6 | 6–8 minute recorded walkthrough | **Missing** | The demo path is defined and verified (§9). | Script and recording, after publishing. |
| 7 | Complete Design Log and 1,000-word closing reflection | **Not in repo** | Probably in Notion; the repo has no design log. | Confirm what's in Notion. The reflection must be written by you. |

## 2. Components, variants, properties and events (live pearl-glade, 2026-12-10)

| Component | Id | Variants | Properties | Events |
|---|---|---|---|---|
| Outcome Card | PZg0kdHyX | Accepted, Rejected, Saving, Failed | Heading, Customer Name, Customer Dialogue, Reason Label, Reward Amount, Reward Status, Status Message, Primary/Secondary Label, Primary/Secondary Link | On Primary Click, On Secondary Click |
| Supply Card | kfpSTihpd | Available, Locked, Not Enough Currency, Coming Soon | Artwork, Name, Description, Price, Category, Identifier, Unlock requirement, Status Note, *Test string* (leftover, unused; clean up later) | none |
| Button | pKhCMcq6y | Primary, Secondary, Small, Disabled (+ Hover/Pressed for Primary, Secondary, Small) | Label, Link | Click |
| Hotspot | HonWmE8iR | Idle, Active, Guided, Locked, Locked Active (+ Hover) | Label, Detail, Link | Click (fires in Locked too) |
| Pill | XS5rojku7 | Neutral, Highlight, Muted | Label | none |
| Tutorial Card | zc2RhEsXo | one | Eyebrow, Step Name, Instructions, Hint | none |
| Product Card | raqUYkvB5 | Default | Artwork, Name, Category, Shade, Finish, Description, Keywords, Price, Stock | none |
| Color Swatch | BeggQxYWT | Default | Color, Name, Hex | none |
| Scene | uSDcewJOm | Key Frame 1–2, Variant 3–5 | none | none |

**Code components** (React, in Framer): about 40, including:
- TitleMenu, PixelWindow/PixelDialog, PixelButton;
- AvatarCreator, AvatarPreview;
- IntensitySlider, MakeupOverlay, TryOnStatus;
- OutcomeReport, OutcomeNotice;
- LedgerBalance, RecommendationHistory;
- ShopPurse, SupplyPurchase, SupplyInventory, InventoryRow;
- GardenPlot, GardenPlant, GardenGuide, GardenSupplies, IngredientInventory;
- FormulationStation, CreationCollection, ShadeSwatch, ChoiceTile;
- ConfirmPrompt, StatusCard, TestingTools, ProgressPreview, ProgressStatus, ConvexStatus.

The full list with hashes is in the APPENDIX.

## 3. CMS collections and fields (live pearl-glade)

| Collection | Id | Items | Fields |
|---|---|---|---|
| Customer Scenarios | aoDJhDXeB | 3 | Scenario name, Customer, Scenario Identifier, Customer Request, Desired finish, Matching keywords, product match, Reward, Hint, Success message, Failure Message, Maximum Intensity, **Minimum Intensity**, **Wrong Product Message**, **Too Intense Message**, **Too Subtle Message** (bold = added for December 11) |
| Customers | x8_FC9rz0 | 3 | Customer Name, Customer Identifier, Gameplay Role, Character Artwork, Personality, Dialogue, Preferred Aesthetic, Happy Dialogue, Unhappy Dialogue |
| Products | nMa68AQus | 12 | Product name, Product Identifier, Product artwork, Category, Shade, Finish, Product Description, Keyword tags, Item price, Stock quantity |
| Tutorial Steps | teNHtAl0_ | 8 | Step name, Step identifier, Step number, Instructions, Target object, Room, Completion condition, Recovery hint |
| Supplies | o5VOFTTJI | 9 | Supply name, Supply identifier, Supply artwork, Category, Description, Price, Unlock requirement, Related room |
| Rooms | vb3YdJccI | 3 | Room name, Room identifier, Room artwork, What players can do there, Unlock requirement, Page path |
| Ingredients | KEcwIPeB_ | 1 | Name, Identifier, Artwork, Description, Grown from |
| Formulas | DhPlkRRiZ | 8 | Name, Identifier, Product type, Base product, Shade name, Color, Ingredient, Ingredient quantity |

**CMS and the server:** the CMS is the editable source. The server's trusted copy is `catalog/*.json`, imported with the `catalog:import*` internal functions, so players can't tamper with prices, ranges or rewards.

## 4. Convex functions and data (deployed to dev `enchanted-fennec-695`)

| Module | Functions | Purpose |
|---|---|---|
| auth.ts / http.ts | signIn, signOut, store, isAuthenticated | Anonymous sign-in (@convex-dev/auth **0.0.98**, pinned) |
| players.ts | getMySave, ensureMySave, getTitleStatus | Save row; read-only title status (Continue / New Game) |
| profile.ts | getMyProfile, setMyDisplayName, saveMyAvatar | Name and avatar (+ optional headwear) |
| progress.ts | getMyProgress, applyTutorialEvents | Tutorial, batched events |
| recommendations.ts | **submitRecommendation**, getMyLedger | Matching rule, reason, once-only reward per scenario, idempotent by attemptKey; ledger, balance, rooms, garden, inventory |
| shop.ts | purchaseSupply | Request-ID idempotent purchase; balance = earned − spent |
| garden.ts | plantSeed, waterPlant, harvestPlant | One pot, stages, harvest → ingredient |
| formulation.ts | createFormulation | Pigment → formula, idempotent, max 100 |
| catalog.ts | import/list Scenarios, Supplies, Ingredients, Formulas | Trusted catalog |
| devTools.ts | status, grantTestCoins, resetRecommendations, startFresh | Dev only: guarded by the dev URL + `DEV_TEST_TOOLS=enabled` |

**Tables:**
- players: users, players, avatars, gameSaves;
- gameplay: customerAttempts, currencyTransactions, inventoryItems, unlocks, gardenPlantings, formulations, tryOnSessions;
- catalogue: catalogScenarios, catalogSupplies, catalogRooms, catalogIngredients, catalogFormulas;
- unused placeholders: **aiGenerations, aiFeedback**.

**Framer to Convex:** Framer can't import the Convex client, so `Game/ConvexConnection.tsx` calls the HTTP API with stored anonymous tokens.

## 5. Overrides and their responsibilities

There are 112 override assignments on pearl-glade; the full map is in the APPENDIX "Override and code-component assignments".

| File | Responsibility |
|---|---|
| CustomerOutcomeOverrides.tsx | **withOutcomeCard** (picks the Outcome Card variant from the server result; passes dialogue, reason, reward and actions), outcome gate, show-on-success/failure, retry/choose-another |
| RewardSync.tsx (Game) | Sends recommendations, keeps the server reason, queues on failure, retries with the same attemptKey (backoff 2/5/10/30 s) |
| CustomerOutcome.tsx (Game) | Client-side evaluation that mirrors the server (0 mismatches over 27,027 cases) |
| SuppliesShopOverrides.tsx | withSupplyCard (variant + Status Note), filters, sections, Supply Details badges |
| LibraryShowcaseOverrides.tsx | Fixes the Component Library Supply Card examples to one state each |
| FlagshipOverrides.tsx | Hotspots (bell, shelf, makeup station, room entrances), tutorial steps |
| CustomerRequestOverrides.tsx | Dialogue, accept, browse, request-not-accepted notes |
| TryOnOverrides / TryOnGameOverrides / TryOnRoute | Product hand-off, apply/undo/reset/finish/submit, intensity |
| StoreLedgerOverrides.tsx | Tutorial state, room badges, ledger CMS data |
| GardenStudioOverrides.tsx | Garden open/closed, supplies, ingredients, formulas |
| AvatarOverrides.tsx | withConvexAvatarSave; loads the saved profile |
| TitleOverrides.tsx | Logo float |

## 6. Known edge cases and technical limitations

**Gameplay and data**
- Reasons are checked in this order: wrong_product, too_intense, too_subtle. The first failure is returned.
- Boundaries are inclusive: Sophie 15–66, Avery 67–100, Camille 34–75.
- Avery can never be "too intense", because her range ends at 100.
- The reward is paid **once per scenario**. Later accepted looks show "0 coins · already rewarded".
- A repeated submission, refresh or retry with the same attemptKey is recorded and paid once (tested).
- Before 2026-12-10, the client evaluation had no minimum check: too-subtle looks showed "success" while the server paid 0. Fixed.
- The Supply Card Locked state can't be reached with live data once the tutorial is finished. It is verified on the canvas and by tests only.
- One save per browser (anonymous token in localStorage). New Game protects an existing save, and there is no multi-save.
- The Progress Preview "Reset local progress" clears tab-local progress only. Server data is unaffected.

**Platform (Framer, Convex, tooling)**
- Framer can't import the Convex client, so it uses the HTTP bridge.
- Framer TS has no strictNullChecks.
- The Framer screenshot renderer runs code live (hostname `*.invalid`), so network code is guarded.
- The Framer MCP creates a child branch automatically on the first edit. That's how **pearl-glade** was created.
- Upstream edits flow into child branches (experiments → convex-phase-1).
- `files.create` on an existing path makes `_1` duplicates (GameSettings_1, PixelWindow_1, TitleOverrides_1, TitleMenu_1, kept on purpose).
- Merging a Framer branch **deletes the source branch**, and incoming edits win silently.
- `api.components.url` can return an older compile until the project is published.
- The compiled component `getProps` prefers readable property names over ids.
- `npx convex run` on Windows needs compact JSON. Some files use CRLF line endings.
- @convex-dev/auth v2 has no public anonymous provider, hence the pin at 0.0.98.
- The convex-phase-1 editor Preview runs an older client against the shared dev backend. Don't use it for demos.

## 7. AI-assisted implementation history (raw material for Milestone 4)

| When | What AI was asked to build | What came back wrong / had to be corrected |
|---|---|---|
| 2026-11-20 | Phases 1–2: anonymous auth, saves, profile, tutorial sync | The current auth package lacked anonymous sign-in → pinned 0.0.98. Framer couldn't use the Convex client → an HTTP bridge was written. |
| 2026-11-20 | Phase 3: server-side recommendation rewards (pay once) | n/a (user-verified) |
| 2026-11-21 | Phases 4–7: shop, garden, ingredients, Pigment Bench, dev test tools | Room availability had to be derived from free-text CMS requirements. Garden planting was tab-local until Phase 5. |
| 2026-11-22 | Home title screen, settings, Pixel Window | Edits on experiments leaked into convex-phase-1 and had to be removed by hand. `_1` duplicate files appeared. |
| 2026-12-09 | Phase 0 backup; Phase 1 matching rule + reasons (commit 2403166) | The CMS fields landed on an **auto-created branch (pearl-glade)** instead of convex-phase-1. |
| 2026-12-09 | Phase 2 Outcome Card / Supply Card variants, Button/Hotspot events; Avatar Creator restored; headwear backend (d5a11c6) | Old badge overrides hid parts of the new variants on the canvas. Restored showcases got new ids, which broke Notion node links. |
| 2026-12-09 | Merge test on disposable branches | Found that merging deletes the source branch and that incoming edits win silently → merges paused. |
| 2026-12-10 | Override wiring, dev deploy, browser QA (6c5a251, ab49c4c) | New Game 404 in Preview (PixelButton not using Framer's router). Try-On kept a stale `?product=`. Avatar Creator showed defaults after Continue. Duplicate dialogue on the Outcome page. Supply Card examples changed with the player's coins. Supply Details pill said "Available" when unaffordable. The Outcome Card module URL pointed at an old compile. |
| 2026-12-10 | Navigation audit | Products page had no way back to the Flagship Store → button added. |
| 2026-12-10 | Offline test | Chrome automation can't toggle DevTools Offline, so it is a manual test. DevTools Offline apparently didn't reach the Preview frame → use Wi-Fi off. |

## 8. Tests

| Suite | Command / location | Last result |
|---|---|---|
| Convex unit tests (convex-test) | `npx vitest run` | **110/110**, 2026-12-10 evening |
| Client rule vs server rule | Run 2026-12-10 | 27,027 cases, 0 mismatches |
| Variant pickers (Outcome Card, Supply Card) | Run 2026-12-10 | 19/19 |
| Dev HTTP end-to-end | `npm run test:dev-e2e` (tests/e2e, 9 scripts) | 135 passing at the Home phase (2026-11-22). **Not re-run since the December deploy.** |
| Framer simulation harnesses | tests/framer-sim*/ | Phase-era results (sim5 20, sim6 21, sim7 21, title 27). Not re-run in December. |
| Browser Preview walkthrough | DEC11-STATUS §3 + evening check | Pass (editor Preview) |

**Outstanding**
1. **Offline failure / retry** (MANUAL-OFFLINE-TEST.md), using Wi-Fi off and a new Incognito player.
2. Walkthrough on the **published** URL rather than the editor Preview.
3. Re-run `npm run test:dev-e2e` against the December dev deployment.
4. Supply Card Locked with live data (not reachable now; document as canvas-verified).
5. Phone/tablet layouts beyond Home (not designed yet).
6. Every test for the AI feature, once designed.

## 9. Proposed plan, December 11 → 19 (each step waits for your approval)

| When | Step |
|---|---|
| Dec 11 | Publish pearl-glade (branch preview only); test the published URL; post the link plus the limitations list (DEC11-STATUS) on the course page. |
| Dec 12 | **AI feature design** for your approval: one feature, its states (idle, waiting, success, failure, refusal, feedback), its data (`aiGenerations` / `aiFeedback`), and where it sits in the walkthrough. A candidate is a "customer advisor" hint on Customer Request / Try-On, which fits the existing loop. |
| Dec 13–15 | Build the AI feature (Convex action, Framer component with variants, override), add AI-behavior patterns to the Component Library, and test. Redo the offline test. |
| Dec 15–16 | README handoff spec; GitHub repository (your step: creating the repo and its permissions); Milestone 4 account from §7. |
| Dec 17 | Re-run every suite, publish the final preview, write the walkthrough script. |
| Dec 18–19 | Record the 6–8 minute walkthrough; finish the Design Log and the reflection (yours). |
