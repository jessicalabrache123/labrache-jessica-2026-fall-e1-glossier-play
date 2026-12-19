# Glossier Play

**A cozy pixel-art beauty game prototype**

Harvard Extension School · DGMD E-1: Interactive Prototyping and Creative AI · Fall 2026
Created and designed by Jessica LaBrache

> **Unofficial coursework.** Glossier Play is a non-commercial educational prototype. It is not a Glossier product and has no affiliation with, sponsorship from, or endorsement by Glossier, Inc. Brand names and product imagery appear only for coursework. See [Credits](#credits).

---

## Contents

**Part I: Developer handoff specification**

1. [Project overview and design intent](#1-project-overview-and-design-intent)
2. [Project links and implementation status](#2-project-links-and-implementation-status)
3. [Core gameplay loop and navigation](#3-core-gameplay-loop-and-navigation)
4. [Technology stack and system architecture](#4-technology-stack-and-system-architecture)
5. [Repository structure and developer setup](#5-repository-structure-and-developer-setup)
6. [Design system and component specifications](#6-design-system-and-component-specifications)
7. [Component states and failure handling](#7-component-states-and-failure-handling)
8. [CMS and Convex data architecture](#8-cms-and-convex-data-architecture)
9. [Backend functions and gameplay rules](#9-backend-functions-and-gameplay-rules)
10. [Authentication and data persistence](#10-authentication-and-data-persistence)
11. [Testing and verification](#11-testing-and-verification)
12. [Known limitations and future development](#12-known-limitations-and-future-development)

**Part II: Account of AI-assisted development**

13. [My AI-assisted development workflow](#13-my-ai-assisted-development-workflow)
14. [What I asked AI to build](#14-what-i-asked-ai-to-build)
15. [What came back wrong](#15-what-came-back-wrong)
16. [Edge cases and resolutions](#16-edge-cases-and-resolutions)
17. [What I chose not to delegate to AI](#17-what-i-chose-not-to-delegate-to-ai)

[Credits](#credits)

---

# Part I: Developer handoff specification

## 1. Project overview and design intent

Glossier Play is a cozy pixel-art beauty game. The player runs a small beauty shop:
1. Customers arrive with requests.
2. The player chooses a product and builds a makeup look by applying and adjusting layers.
3. The customer accepts or declines the recommendation.
4. Accepted recommendations earn coins, which open new rooms and supplies.

The game is about creative exploration, makeup, customer interaction and personal expression. It aims to feel like a game, not a shopping website: chunky pixel type, outlined windows, soft pinks, and dialogue-driven customers.

The prototype was built for a course on interactive prototyping. It is an educational exercise in turning a design concept into a working, data-backed interactive system. It is not a commercial product and doesn't sell anything.

## 2. Project links and implementation status

### Links

| Resource | Link | Notes |
|---|---|---|
| GitHub repository | https://github.com/jessicalabrache123/labrache-jessica-2026-fall-e1-glossier-play | Branch `main` |
| Published Framer prototype | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app | Branch preview, version `bf09e2ed8` (10 December 2026) |
| Published Component Library | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library | For example `#outcome-card`, `#supply-card` |
| Framer editor, pearl-glade branch | https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=augiA20Il&branch=d6143lp1n | Needs project access from the owner |
| Technical audit (function contracts) | [MILESTONE-4-TECHNICAL-AUDIT.md](MILESTONE-4-TECHNICAL-AUDIT.md) | 18 December 2026, with dated 19 December updates |
| Framer code snapshot notes | [framer-code/EXPORT-NOTES.md](framer-code/EXPORT-NOTES.md) · [framer-code/MANIFEST.sha256](framer-code/MANIFEST.sha256) | 19 December 2026 export |
| Catalogue import guide | [catalog/README.md](catalog/README.md) | |
| Status and references | [DEC19-READINESS.md](framer-exports/2026-12-10/DEC19-READINESS.md) · [SUBMISSION-REFERENCES.md](framer-exports/2026-12-10/SUBMISSION-REFERENCES.md) · [DEC11-STATUS.md](framer-exports/2026-12-10/pearl-glade-dec11/DEC11-STATUS.md) · [MANUAL-OFFLINE-TEST.md](framer-exports/2026-12-10/pearl-glade-dec11/MANUAL-OFFLINE-TEST.md) | December 10 records |

The Milestone 4 write-up is on my Notion page, "Milestone 4 Submission [FINAL]". That link is not in this repository.

### Three versions, and how they differ

| Version | What it is | Contains the 17 December edits? |
|---|---|---|
| **Current editor branch:** Framer `pearl-glade` (`d6143lp1n`), last edited 17 December 2026 | The latest work in the Framer editor | Yes |
| **Verified code export:** [`framer-code/`](framer-code/), 19 December 2026 | A copy of all 70 code files on pearl-glade, checked file by file against the live branch ([`MANIFEST.sha256`](framer-code/MANIFEST.sha256)). No new tests were run for the export. | Yes, the parts that are code |
| **Last recorded published version:** `bf09e2ed8`, 10 December 2026 | What the public link serves, as far as my records show. Publish status was not re-checked after 10 December. | **No** |

The 17 December edits:
- the Flagship Store artwork fills the window (`framer-code/Overrides/FlagshipCoverStage.tsx`, plus canvas layout);
- a canvas-only layout fit on Customer Request;
- one block outline per hairstyle in the temporary avatar preview (`framer-code/Components/AvatarPreview.tsx`).

None of them changed how the game talks to the backend.

## 3. Core gameplay loop and navigation

### The player's journey

| Step | Page | What the player does | Status |
|---|---|---|---|
| 1 | Home `/` | New Game, or Continue. A saved game is detected, and New Game won't overwrite it ("Saved Game Found"). | Implemented |
| 2 | Avatar Customization `/avatar-customization` | Choose a display name, skin tone, hairstyle, hair colour, outfit and optional headscarf; save. | Implemented; the preview art is a temporary placeholder |
| 3 | Flagship Store `/flagship-store` | The main hub. Ring the service bell to meet a customer, follow tutorial steps, and see which rooms are locked or open. | Implemented |
| 4 | Customer Request `/customer-request` | Read the customer's dialogue and request, then accept it. | Implemented |
| 5 | Products `/products` and Product Details `/products/:id` | Browse products and choose one to try on. | Implemented (from the CMS) |
| 6 | Makeup Try-On `/makeup-try-on` | Apply the product in layers, adjust intensity, undo or reset, then submit the look. | Implemented. Submitting saves the recommendation attempt and its evaluation data, not the visual composition or individual layers (§9). |
| 7 | Customer Outcome `/customer-outcome` | The server decides whether the customer accepts. The Outcome Card shows the result, the reason and any coins. | Implemented |
| 8 | Store Ledger `/store-ledger` | Balance, reward history, recommendation history, tutorial status and room unlocks. | Implemented |
| 9 | Supplies Shop `/supplies-shop` | Spend coins on supplies such as seeds and tools. | **Early preview** (outside the main demo path) |
| 10 | Garden Studio `/garden-studio` | Plant a seed, water it through four stages, harvest a pigment, and mix tints at the Pigment Bench. | **Early preview** |

**Future concepts, not built:** new customers and environments beyond the current three rooms, pixel-art avatar sprites (the kit is in [`art/avatar-sprites/`](art/avatar-sprites/README.md); the artwork is unfinished), and tablet and phone layouts beyond Home.

### Page reference

| Path | Purpose | Main code (in `framer-code/`) |
|---|---|---|
| `/` | Title menu | `Components/TitleMenu.tsx`, `Game/TitleStatus.tsx` |
| `/avatar-customization` | Avatar Creator | `Components/AvatarCreator.tsx`, `Overrides/AvatarOverrides.tsx` |
| `/flagship-store` | Hub | `Overrides/FlagshipOverrides.tsx`, `Overrides/FlagshipCoverStage.tsx` |
| `/customer-request` | Request dialogue | `Overrides/CustomerRequestOverrides.tsx` |
| `/products`, `/products/:id` | Product list and details | `Overrides/TryOnOverrides.tsx` (`withTryOnLink`) |
| `/makeup-try-on` | Try-on | `Overrides/TryOnGameOverrides.tsx`, `Components/IntensitySlider.tsx`, `Components/MakeupOverlay.tsx` |
| `/customer-outcome` | Outcome | `Overrides/CustomerOutcomeOverrides.tsx`, `Components/OutcomeReport.tsx` |
| `/store-ledger` | Ledger | `Overrides/StoreLedgerOverrides.tsx`, `Components/LedgerBalance.tsx`, `Components/RecommendationHistory.tsx` |
| `/supplies-shop` | Shop (preview) | `Overrides/SuppliesShopOverrides.tsx`, `Components/SupplyPurchase.tsx` |
| `/garden-studio` | Garden and Pigment Bench (preview) | `Overrides/GardenStudioOverrides.tsx`, `Components/GardenPlot.tsx`, `Components/FormulationStation.tsx` |
| `/component-library` | Living pattern library | `Overrides/LibraryShowcaseOverrides.tsx` |
| `/convex-check` | Developer status and testing page. **Draft:** not published. | `Components/ConvexStatus.tsx`, `Components/TestingTools.tsx` |
| `/customer-scenarios/:id`, `/customers/:id`, `/tutorial-steps/:id` | CMS detail pages used as reference; not part of the walkthrough | none |

Main path: **Home → Avatar Customization → Flagship Store → Customer Request → Products → Makeup Try-On → Customer Outcome → Store Ledger.**

## 4. Technology stack and system architecture

| Part | Role |
|---|---|
| **Framer** | Pages, canvas layout, CMS content, canvas components and variants, code components (React), and code overrides that attach behaviour to canvas layers. It also hosts the published prototype. |
| **Convex** | Backend: database, queries and mutations, anonymous authentication (`@convex-dev/auth` 0.0.98), and the trusted rules catalogue. The prototype uses the **development** deployment `enchanted-fennec-695`. |
| **HTTP connection layer** | `framer-code/Game/ConvexConnection.tsx`. Framer code files can't bundle the Convex client library, so the game calls Convex's HTTP API (`POST /api/query`, `/api/mutation`, `/api/action`) with `fetch`. This layer handles anonymous sign-in, refreshing tokens, one retry after a 401, and a 15-second timeout. |
| **GitHub** | Holds the backend source, tests, the catalogue, the Framer code snapshot and documentation. It does **not** deploy anything. |

```
┌──────────────────────── Framer (editor + hosting) ───────────────────────┐
│  Pages · canvas layout · CMS · canvas components and variants · assets   │
│        │ overrides & code components (framer-code/ is a copy)            │
│        ▼                                                                 │
│  Game/ProgressSync · PlayerProfile · RewardSync · Formulation            │
│        │                                                                 │
│        ▼                                                                 │
│  Game/ConvexConnection.tsx: anonymous tokens in localStorage, fetch()   │
└────────┼─────────────────────────────────────────────────────────────────┘
         │ HTTPS: /api/query · /api/mutation · /api/action
         ▼
┌──────────────────────── Convex (development deployment) ─────────────────┐
│  auth (Anonymous) → players / gameSaves (one save per identity)          │
│  queries & mutations: profile · progress · recommendations · shop ·      │
│                       garden · formulation · devTools (guarded)          │
│  trusted catalogue tables ← catalog/*.json (imported from the terminal)  │
└──────────────────────────────────────────────────────────────────────────┘
```

### What the server controls

The server is the authority for the parts of the game that keep score:
- **Reward eligibility.** It decides whether a recommendation succeeds, which reason applies, and whether coins are paid, using its own catalogue.
- **Prices.** Prices come from the catalogue, never from the browser.
- **Inventory transactions.** Purchases, seeds, harvests and formulations are each checked and written in one transaction.
- **Progression.** Unlocks are worked out from the requests the server has recorded as completed.

The server does **receive** some values from the browser and accepts them after basic checks: the player's **product choice** and the **intensity of each makeup layer**. It checks that they are valid, but it can't confirm how they were produced on the Try-On page. The browser has a copy of the matching rule, but it's used only for canvas previews. In Preview and on the published site, the Outcome Card shows the server's decision.

There is also a known gap. On the development backend the testing tools are turned on, and any signed-in player could call them directly to give themselves test coins or reset their own game. See [§9](#9-backend-functions-and-gameplay-rules) and [§12](#12-known-limitations-and-future-development). This is a working prototype, not a hardened production system.

## 5. Repository structure and developer setup

### Repository layout

| Path | Contents |
|---|---|
| [`convex/`](convex/) | Backend: `schema.ts`, function modules (`players`, `profile`, `progress`, `recommendations`, `shop`, `garden`, `formulation`, `catalog`, `devTools`), `model/` shared rules, `auth.ts` / `auth.config.ts` / `http.ts`, and `*.test.ts` unit tests |
| [`catalog/`](catalog/) | Trusted copies of the gameplay rules from the CMS (`customer-scenarios.json`, `supplies.json`, `ingredients.json`, `formulas.json`), plus the [import guide](catalog/README.md) |
| [`framer-code/`](framer-code/) | Verified copy of all 70 Framer code files (`Components/`, `Game/`, `Overrides/`). See [EXPORT-NOTES.md](framer-code/EXPORT-NOTES.md). |
| [`framer-exports/`](framer-exports/) | Dated historical exports, inventories and status documents (9 and 10 December) |
| [`tests/e2e/`](tests/e2e/) | End-to-end HTTP scripts against the development deployment (**they write data**) |
| `tests/framer-sim*/` | Node harnesses that run selected Framer code files against Convex (**they write data**) |
| `art/`, `customers/`, `rooms/`, `Products Photos/`, root `.png` files | Artwork and reference images (see [Credits](#credits)) |
| `package.json`, `package-lock.json`, `vitest.config.mts` | Tooling |
| [`MILESTONE-4-TECHNICAL-AUDIT.md`](MILESTONE-4-TECHNICAL-AUDIT.md) | Detailed function contracts and Milestone 4 evidence |
| `AGENTS.md`, `CLAUDE.md` | Instructions for AI coding assistants working in this repository |

### `framer-code/` is a reference snapshot

`framer-code/` contains the behaviour code: overrides, code components and game logic. It is **not** a standalone app. The files import from `framer` and `framer-motion` and run only inside Framer. To continue building, you need access to the **Framer project, branch pearl-glade**. Only the editor holds:
- page layouts and breakpoints;
- the eight CMS collections and their content;
- canvas components and their variants;
- uploaded artwork;
- colour and text styles;
- which override is assigned to which layer.

[EXPORT-NOTES.md](framer-code/EXPORT-NOTES.md) lists exactly what can't be rebuilt from code. [MANIFEST.sha256](framer-code/MANIFEST.sha256) lets you check the snapshot against future exports.

### Environment used during development

- Node.js **v24.22.0**, npm **11.19.1** (Windows, Git Bash)
- Dependencies are pinned in `package-lock.json`, including `convex` ^1.46, `@convex-dev/auth` **0.0.98** (pinned on purpose: newer versions don't offer the anonymous provider used here), `vitest`, and `convex-test`.

### Commands

**Legend:**
- ✅ run and verified, with the date;
- 🟡 used during development but not re-verified for this README;
- ⚪ **not tested:** a standard procedure to confirm against the Convex documentation.

**⚠️** marks commands that write to or deploy a backend.

```bash
# 1. Get the code and install            🟡
git clone https://github.com/jessicalabrache123/labrache-jessica-2026-fall-e1-glossier-play.git
cd labrache-jessica-2026-fall-e1-glossier-play
npm install

# 2. Backend unit tests: in-memory (convex-test), touch no deployment   ✅ 110/110 on 2026-12-18
npx vitest run          # same as: npm test
```

**Use your own Convex deployment.** The published prototype uses the development deployment `enchanted-fennec-695`, and so does any copy of the Framer site. Pushing code to it, or running the end-to-end or simulation tests against it, changes the backend the live prototype uses. For new work, create your own development deployment.

```bash
# 3. ⚠️ Connect to Convex and push the backend   🟡 (used on the original deployment)
npx convex dev          # log in; with no .env.local, choose to create a new project.
                        # It writes .env.local (gitignored), then watches convex/ and DEPLOYS
                        # every change to the selected development deployment.

# 4. ⚠️ Only on a NEW deployment: create the Convex Auth signing keys   ⚪ not tested here
npx @convex-dev/auth    # Convex Auth setup; creates JWT_PRIVATE_KEY and JWKS on the deployment.
                        # Unverified: check the steps for @convex-dev/auth 0.0.98 in its documentation.

# 5. ⚠️ Import the trusted catalogue, in this order (bash syntax; use Git Bash on Windows)   🟡
J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/customer-scenarios.json')))"); npx convex run catalog:importScenarios "$J"
J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/supplies.json')))");           npx convex run catalog:importSupplies "$J"
J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/ingredients.json')))");        npx convex run catalog:importIngredients "$J"
J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/formulas.json')))");           npx convex run catalog:importFormulas "$J"
npx convex run catalog:listScenarios      # check; also listSupplies / listIngredients / listFormulas

# 6. ⚠️ Optional, on your own deployment only: turn on the testing tools   🟡
npx convex env set DEV_TEST_TOOLS enabled   # also set DEV_DEPLOYMENT_URL in convex/model/devTools.ts (step 7)
```

**Step 7: replace every hard-coded deployment URL before running the end-to-end or simulation tests.** The original development URL is written into the code in several places. If you run the tests without replacing it, they create players and rows **on the backend the live prototype uses**, not on your deployment. Find every copy:

```bash
grep -rn "enchanted-fennec-695" --exclude-dir=node_modules convex tests framer-code
```

Replace each one with your deployment's URL (from your `.env.local`), and check the result. The copies are in:
- `convex/model/devTools.ts`: `DEV_DEPLOYMENT_URL`, the testing-tools guard;
- the nine `tests/e2e/*.mjs` scripts;
- the `ConvexConnection` copies inside `tests/framer-sim*/`, including the generated copies in their `loads/` folders;
- `framer-code/Game/ConvexConnection.tsx` line 24. In Framer, change the same line in `Game/ConvexConnection.tsx` only if a copy of the site should use your deployment.

```bash
# 8. ⚠️ End-to-end tests: create real test players and rows   🟡 last full run 135 passing on 2026-11-22
npm run test:dev-e2e

# 9. ⚠️ Framer simulation harness (example)   🟡
cd tests/framer-sim-title && npm install && node run.ts
```

Notes:
- **Imports are safe to repeat.** They are internal (not callable from browsers), check the whole file before changing anything, and report rows missing from the file without deleting them.
- **Windows:** `npx convex run` needs the compact JSON produced above. Pasting multi-line JSON fails.
- **Environment variable names** (never commit values):
  - `CONVEX_DEPLOYMENT`, `CONVEX_URL` and `CONVEX_SITE_URL` are in `.env.local`, which `npx convex dev` writes;
  - the Convex Auth keys are deployment environment variables;
  - `DEV_TEST_TOOLS` is a development-only deployment variable.
  - There is no `.env.example` yet.
- **Changing gameplay rules.** Edit the Framer CMS, then update the matching `catalog/*.json` file and re-import it. Until it's re-imported, the server keeps the old prices, ranges and rewards.

### Working in Framer

- Open the project and switch to **pearl-glade**. Don't merge Framer branches: merging deletes the source branch, and incoming edits replace conflicting ones without warning.
- Code files are under Assets → Code, in `Components/`, `Game/` and `Overrides/`. The four `_1` files (`PixelWindow_1`, `TitleMenu_1`, `GameSettings_1`, `TitleOverrides_1`) are duplicates from a branch path collision. Some live files import them, so check the imports before deleting any.
- Framer's TypeScript has no `strictNullChecks`. The screenshot renderer runs code live on `*.invalid` hostnames, so network code checks that it's running in a real browser first.

## 6. Design system and component specifications

### Visual language

The UI follows a cozy pixel-game direction rather than a store website:
- the **Pixelify Sans** typeface, with Inter also available in the project;
- 3px dark outlines;
- hard drop shadows (offset, no blur);
- windows with pink title bars and a pixel heart;
- speech-bubble tooltips on hotspots;
- red reserved for alerts.

**Colours.** The hex values are the most-used colours in the code files and are verified. The role names come from my development notes and are **unverified**: confirm the token names in Framer, which has 13 colour styles and 3 text styles.

| Hex (verified in code) | Role (unverified name from development notes) |
|---|---|
| `#FBF6F4` | "Milk": light surfaces and card backgrounds |
| `#F8E0E3` | "Pantone 705": main pink background for game surfaces |
| `#F2C9D0` | "Pantone 698": soft borders |
| `#EBA8B8` | Pink accent for dividers and outlines in code components |
| `#3E2430` | "Pixel Outline": 3px outlines and hard shadows |
| `#1B1718` | "Ink": primary text |
| `#6F5A57` | "Taupe": secondary text |
| `#B32436` | "Anthurium": accent and price text |
| `#E0283A` | "Lip Gloss Red": alerts (Highlight pill) |

### Canvas components (in Framer)

| Component | Variants | Key properties and events |
|---|---|---|
| **Outcome Card** | Accepted · Rejected · Saving · Failed | Events On Primary Click, On Secondary Click; text set by the Customer Outcome override ([§7](#7-component-states-and-failure-handling)) |
| **Supply Card** | Available · Locked · Not Enough Currency · Coming Soon | Status Note text property |
| **Button** | 10 | Click event; the Disabled variant doesn't respond to clicks |
| **Hotspot** | 8 | Click event; also fires in its Locked state, so the page can explain why |
| **Pill** | 3 | Includes Muted; used for status labels |
| **Scene** | 5 | Room and scene frames |
| **Tutorial Card**, **Product Card**, **Color Swatch** | 1 each | |

The variant counts were read from the Framer project. Variant names other than those of the Outcome Card and Supply Card are not listed because they weren't verified for this README. Each component has a section on the `/component-library` page.

### Code components (React, in `framer-code/Components/`)

These are self-drawn widgets that need runtime logic. Examples:
- `PixelWindow` and `PixelButton`: the shared window and button frames;
- `TitleMenu`;
- `AvatarCreator` and `AvatarPreview`;
- `IntensitySlider` and `MakeupOverlay`;
- `OutcomeReport` (a secondary panel on the Outcome page);
- `LedgerBalance` and `RecommendationHistory`;
- `ShopPurse`, `SupplyPurchase` and `SupplyInventory`;
- `GardenPlot`, `FormulationStation` and `CreationCollection`;
- `StatusCard` and `ConfirmPrompt`, which are reused across panels.

### How components, variants and overrides work together

- **Canvas components** define how each state *looks*, with one variant per state.
- **Overrides** (in `Overrides/`) are small functions attached to canvas layers in the editor. At runtime they read game state from the `Game/` modules and choose the variant, fill text, or handle clicks.
- **The `Game/` modules** hold state and talk to Convex.

So designers can restyle a variant on the canvas without touching code, and the override keeps choosing the right variant. Overrides choose variants **by name**: renaming "Not Enough Currency", for example, breaks the matching override. On the Component Library page, `LibraryShowcaseOverrides.tsx` fixes each example to a single state, so the examples don't change with the viewer's own coins.

## 7. Component states and failure handling

### Outcome Card (Customer Outcome page)

The override `withOutcomeCard` (`Overrides/CustomerOutcomeOverrides.tsx`) chooses the variant with `outcomeCardState`:

| State | When | What the player sees | Actions |
|---|---|---|---|
| **Saving** | The look was submitted, and the browser is waiting for the server's confirmation (or is saving the accepted request first) | "Saving your recommendation…" and "Checking with [customer] and saving to your account." | None while waiting |
| **Accepted** | The server confirmed a saved attempt with result `success` | The customer's success dialogue from the CMS; coins, e.g. "25 coins saved to your ledger" (or "0 coins · this request was already rewarded" / "not your accepted request"); "Saved to your account." | **View Store Ledger** · **Continue to Flagship Store** |
| **Rejected** | The server confirmed a saved attempt with result `failure` and a reason | Reason label (Wrong product / Too intense / Too subtle), the matching CMS message, "Saved. No coins this time; try again with no penalty." | **Try Again** · **Choose Another Product** |
| **Failed** | The browser has **not received confirmation** that the recommendation was saved: the network was unreachable, the request timed out, the server refused it, or the tab isn't linked to the saved game | "Couldn't save yet", the problem, and "Your look is kept in this tab." No customer dialogue, reason or coins are shown. | **Try Saving Again** (or **Back to Try-On** if a retry isn't possible) · **Choose Another Product** |

**Rejected and Failed are different things:**
- **Rejected** is a *game* outcome. The server checked the look, the customer said no, and the browser received the saved attempt.
- **Failed** is a *technical* outcome. The browser doesn't know whether the recommendation was saved.

A Failed card doesn't necessarily mean the request never reached the server. The server may have saved the attempt and the response may have been lost on the way back. That's why retries are safe:
- the unconfirmed submission stays queued in the tab's session storage (`glossier-play:convex-rewards:v1`);
- **Try Saving Again** resends it with the **same attempt key**;
- if the server already saved that attempt, it returns the original with `duplicate: true` instead of recording or paying it again.

A reward can therefore never be paid twice, even after a lost response. The one case where nothing was sent at all is a tab not linked to the saved game; there, retrying isn't offered.

**What the override does:**
- **Reads:** the submitted look from the Try-On page (`sessionStorage` `glossier-play:outcome-session`); the server result from `Game/RewardSync.tsx`; the customer's name and messages from hidden CMS-bound layers on the page.
- **Writes:** nothing directly. It submits through `RewardSync.submitRecommendationToConvex`, called by `withOutcomeGate`.
- **On the canvas:** the card stays in its designed state. A local preview uses the browser's copy of the rule.

What a submission saves is the attempt and its evaluation data, not the look itself (§9).

### Supply Card (Supplies Shop)

The variant is chosen by `supplyCardView` in `Overrides/SuppliesShopOverrides.tsx`. The status and price come from the server's ledger, and the server checks everything again at purchase.

| State | When | Visible feedback | Player action |
|---|---|---|---|
| **Available** | Unlocked, and the balance covers the price | Price | Select it, then buy in Supply Details |
| **Locked** | The supply's room isn't unlocked yet | The unlock requirement, e.g. complete a request | None until unlocked |
| **Not Enough Currency** | Unlocked, but the price is more than the saved balance | "Need N more coins"; Supply Details shows NOT ENOUGH COINS | Earn more coins |
| **Coming Soon** | Marked as a future feature in the catalogue | "Coming in a future update" | None |

Until the saved balance has loaded, the card keeps its designed state rather than guessing. Once the tutorial is finished, **Locked can't be reached with live data**; it was verified on the canvas and by the variant-picker tests.

## 8. CMS and Convex data architecture

### Framer CMS (editable content)

| Collection | Items | Responsibility |
|---|---|---|
| Customer Scenarios | 3 | Request text, accepted products, minimum and maximum intensity, reward, and the Success / Failure / Wrong Product / Too Intense / Too Subtle messages |
| Customers | 3 | Names, artwork, personality and dialogue (Sophie Chen, Avery Brooks, Camille Laurent) |
| Products | 12 | Product names, images, descriptions and try-on properties |
| Tutorial Steps | 8 | Tutorial text and order |
| Supplies | 9 | Shop items: price, category, unlock requirement, artwork |
| Rooms | 3 | Rooms, unlock requirements and artwork |
| Ingredients | 1 | Botanical Pigment, grown from the Starter Seed Packet |
| Formulas | 8 | Pigment Bench recipes: cheek and lip tints |

**The CMS and the trusted catalogue.** The CMS is where content is *edited*, but browsers can read it, so the server doesn't rely on it for anything that affects coins. The rules that matter are copied into `catalog/*.json` and imported into Convex's `catalog*` tables:
- products accepted per scenario, intensity ranges and rewards;
- prices and unlock requirements;
- what each seed grows;
- formula costs and colours.

Artwork, descriptions and dialogue stay only in the CMS.

### Convex tables

| Group | Tables |
|---|---|
| Authentication | Convex Auth tables (`users`, sessions, accounts, refresh tokens) |
| Player profile | `players` (display name), `avatars` |
| Save and progression | `gameSaves` (tutorial, accepted request, completed requests, coin totals) |
| Gameplay records | `customerAttempts`, `currencyTransactions` |
| Inventory and crafting | `inventoryItems`, `gardenPlantings`, `formulations` |
| Trusted catalogue | `catalogScenarios`, `catalogSupplies`, `catalogRooms`, `catalogIngredients`, `catalogFormulas` |
| **Unused placeholders** | `unlocks` and `tryOnSessions` (never written; unlocks are derived instead), and **`aiGenerations` and `aiFeedback`** (schema only: no function reads or writes them, and no screen uses them) |

The balance is never stored as one editable number: it is `coinsEarned − coinsSpent`, backed by individual transaction rows.

## 9. Backend functions and gameplay rules

Full contracts (arguments, return values, errors, tables and connected screens) are in [MILESTONE-4-TECHNICAL-AUDIT.md](MILESTONE-4-TECHNICAL-AUDIT.md). In summary:

| Area | Functions | Type |
|---|---|---|
| Authentication | `auth:signIn`, `auth:signOut` (Convex Auth library) | Actions |
| Saves | `players:ensureMySave` · `players:getMySave`, `players:getTitleStatus` | Mutation · queries |
| Profile | `profile:getMyProfile` · `profile:setMyDisplayName`, `profile:saveMyAvatar` | Query · mutations |
| Tutorial and requests | `progress:getMyProgress` · `progress:applyTutorialEvents` | Query · mutation |
| Recommendations, outcomes, rewards | `recommendations:submitRecommendation` · `recommendations:getMyLedger` | Mutation · query |
| Shop | `shop:purchaseSupply` | Mutation |
| Garden | `garden:plantSeed`, `garden:waterPlant`, `garden:harvestPlant` | Mutations |
| Pigment Bench | `formulation:createFormulation` | Mutation |
| Catalogue | `catalog:import*` / `catalog:list*` | Internal (terminal only) |
| Testing tools | `devTools:status`, `grantTestCoins`, `resetRecommendations`, `startFresh` | Guarded; development only |

The only actions are the library's authentication actions. **No function calls an external service or AI model.**

### Customer matching rule

`evaluateRecommendation` in `convex/model/catalog.ts` takes the look's **peak intensity**: its strongest layer, rounded. It returns the **first** check that fails:

1. The product isn't in the scenario's accepted list → `wrong_product`
2. The peak is above the maximum → `too_intense`
3. The peak is below the minimum → `too_subtle`

Otherwise the customer accepts. Both ends of each range count as inside it. Finish and keywords don't affect the result.

| Scenario | Customer | Accepted products | Range | Reward |
|---|---|---|---|---|
| `everyday-essentials` | Sophie Chen | cloud-paint, cloud-paint-plush-blush\*, ultralip, balm-dotcom | 15–66 | 25 |
| `colorful-confidence` | Avery Brooks | cloud-paint-plush-blush\*, lip-line-duo, cloud-paint, ultralip | 67–100 | 35 |
| `effortless-elegance` | Camille Laurent | futuredew, lip-line, boy-brow, ultralip | 34–75 | 40 |

\* `cloud-paint-plush-blush` is in the server catalogue but not in the Products CMS, so players can't choose it. It has no effect on play.

### Rewards, duplicates and transactions

- **Who gets a reward (decided on the server).** The catalogue reward is paid only when all three are true:
  - the server's result is a success;
  - the scenario is the request the player has accepted, as recorded in their save;
  - this scenario hasn't been rewarded for this player before.

  Otherwise the attempt is still recorded, with 0 coins and a status of `failed`, `not-accepted` or `already-rewarded`.
- **What the browser sends and what the server decides.** The browser sends the player's **product choice** and the **intensity of each layer**. The server accepts those values as submitted, within basic limits: known identifiers, 1–50 layers, each 0–100, and a plausible submission time. It doesn't check *how* the player built the look. The server decides the result, the reason, the reward amount and whether it's paid.
- **What a submission saves.** One `customerAttempts` row: scenario, customer, product, the **peak intensity** (one number taken from the layers), result, reason, reward status, reward amount and timestamps. The full makeup composition and the individual layers are **not** saved.
- **Duplicate submissions.** Each submission has an attempt key (`submittedAt:scenario:product`). If the same key arrives again, from a refresh, a retry or a second tab, the server returns the original attempt with `duplicate: true` and doesn't record or pay it again.
- **Purchases (`shop:purchaseSupply`).**
  - The browser sends a supply name and a request ID it generates.
  - The server looks up the price and availability in its catalogue and checks the player's balance.
  - In one transaction it records the charge, adds the item to the inventory and updates the totals.
  - A repeated request ID returns `already-processed` and charges nothing. Concurrent purchases can't overspend.
- **Planting (`garden:plantSeed`).** Uses one seed from the inventory. It needs the Garden Studio to be unlocked and the single pot to be empty. A repeated request ID never uses a second seed.
- **Watering (`garden:waterPlant`).** The browser sends the stage it is showing. The server moves the plant exactly one stage forward from that stage (planted → sprout → bud → bloom). A double click, a retry or an out-of-date tab can't skip a stage.
- **Harvesting (`garden:harvestPlant`).** Allowed once per bloomed plant. It always gives exactly 1 ingredient, chosen by the catalogue. The planting is kept as history.
- **Formulation (`formulation:createFormulation`).** The ingredient, cost, product type and colour come from the catalogue, never from the browser. Using the ingredient and creating the tint happen in one transaction. A repeated request ID returns `already-created`. Each player can have at most 100 creations.
- **Progression.** Room and supply unlocks aren't stored as separate records. The server works them out from the requests it has recorded as completed, using the room requirements in the catalogue.

**Limits of the server's authority.** The server controls reward eligibility, prices, inventory transactions and progression. It can't confirm that the product and intensities it receives came from real play on the Try-On page; it can only check that they are valid values. Also, while the testing tools are turned on for the development backend, any signed-in player can call them directly over HTTP to give themselves test coins or reset their own game ([§12](#12-known-limitations-and-future-development)).

## 10. Authentication and data persistence

### Identity

- On a player's first game page, `Game/ConvexConnection.tsx` signs in **anonymously** through Convex Auth. The browser receives an access token (valid for 1 hour) and a refresh token, and stores both in `localStorage` under `glossier-play:convex-auth:v1`. If storage is blocked, they're kept in memory only.
- Every server function works out who the player is from the verified token. **No public function accepts a user, player or save ID from the browser**, so a player can read and change only their own rows.
- `players:ensureMySave` creates one player record and one save the first time, and returns the same ones after that.
- The Home screen checks for a saved game without signing anyone in (`peekQuery`). New Game never overwrites an existing save.

### Session expiry, lost identity and recovery

- By library default, a session ends after **30 days of inactivity** (or 30 days in total). Expired access tokens are refreshed automatically before that.
- When a session ends, or the browser's storage is cleared, the game signs in as a **new** anonymous identity. **The player can no longer reach the previous save through the prototype.** The old save's data stays in the Convex database; the game just has no way to connect the new identity to it.
- There is **no account recovery, no account linking and no multi-save.** Each browser profile has one save. To start a separate game, use a different browser profile or a private window.

### Where data lives

| Data | Saved in Convex | Browser or page only |
|---|---|---|
| Display name and avatar | `players`, `avatars` | n/a |
| Tutorial progress, accepted request | `gameSaves` | A working copy in `sessionStorage` (`glossier-play:local-progress`); events not yet sent wait in `glossier-play:convex-sync:v1` |
| Recommendation attempts and outcomes | `customerAttempts`: product, peak intensity, result, reason, reward | Unconfirmed submissions wait in `glossier-play:convex-rewards:v1` |
| Coins | `currencyTransactions`, plus totals in `gameSaves` | n/a |
| Supplies, ingredients, plantings, creations | `inventoryItems`, `gardenPlantings`, `formulations` | Request IDs for retries (`glossier-play:convex-purchase:v1`, `-plant:v1`, `-formulation:v1`) |
| Room unlocks | Worked out from `gameSaves.completedRequests` | n/a |
| Selected product | **Not saved by itself.** It's sent only inside a submitted recommendation. | `glossier-play:try-on-product`, and the `?product=` address parameter |
| Makeup layers and the visual look | **Not saved.** Only the peak intensity is recorded at submission. | Page memory (`Game/TryOnGameStore.tsx`), and `glossier-play:outcome-session` to hand the look to the Outcome page |
| Reduce Motion setting | n/a | `localStorage` `glossier-play:settings:v1` |

`sessionStorage` belongs to one browser tab and disappears when the tab closes. A look that hasn't been submitted is lost if the tab is closed.

## 11. Testing and verification

| Kind | What | Result | Date | Notes |
|---|---|---|---|---|
| Automated, backend unit | `npx vitest run` (convex-test, in memory; touches no deployment) | **110/110 passed** | 18 Dec 2026 | Covers player isolation, paying once, check order and range ends, concurrency, request-ID idempotency, the read-only title check, and Start Fresh isolation |
| Automated, rule comparison | Browser copy of the matching rule against the server rule | **27,027 test cases, 0 mismatches** | 10 Dec 2026 | Covers those 27,027 documented cases only |
| Automated, variant pickers | Logic that chooses the Outcome Card and Supply Card states | **19/19** | 10 Dec 2026 | Run locally on the override logic |
| Automated, end-to-end | `npm run test:dev-e2e` over HTTP against the development deployment | **135 passing** | 22 Nov 2026 | **Not re-run** against the December backend or front end |
| Automated, Framer simulations | `tests/framer-sim*`: Framer code run in Node against Convex | Passed at the time (e.g. title 27, phase 5 20, phase 6 21, phase 7 21) | Nov 2026 | Historical; not re-run since, so they don't cover the December changes |
| Manual, browser | Walkthrough in the editor Preview against the development backend: main path, avatar save and reload, all three rejection reasons, ledger totals, Supply Card states, Supply Details affordability | Passed (some steps after fixes) | 10 Dec 2026 | [DEC11-STATUS.md](framer-exports/2026-12-10/pearl-glade-dec11/DEC11-STATUS.md) §3 |
| Canvas checks | Outcome Card Saving and Failed; Supply Card Locked | Checked visually | 10 Dec 2026 | These states weren't reached with live data |

**Outstanding:**
1. A real network-loss test of the Failed state and Try Saving Again: Wi-Fi off, new private window. Steps are in [MANUAL-OFFLINE-TEST.md](framer-exports/2026-12-10/pearl-glade-dec11/MANUAL-OFFLINE-TEST.md). An automated attempt was invalid ([§15](#15-what-came-back-wrong)).
2. A full walkthrough on the **published** URL rather than the editor Preview.
3. Re-running the end-to-end and simulation suites, on an isolated deployment after replacing the hard-coded URLs ([§5](#5-repository-structure-and-developer-setup)).
4. A manual check that two browsers or profiles keep separate saves.

The 19 December Framer code export only copied files and checked fingerprints. **No tests were run as part of it.**

## 12. Known limitations and future development

1. **Development backend.** The prototype runs on the Convex development deployment. There is no production deployment.
2. **The testing tools can be reached.** The testing page is a draft, but on the development backend (`DEV_TEST_TOOLS=enabled`) any signed-in player can call `devTools:grantTestCoins`, `resetRecommendations` or `startFresh` directly over HTTP. They affect only that player's own data, but they make coin totals on this backend untrustworthy as evidence.
3. **Values from the browser are trusted.** The server checks the product and intensities but can't confirm how they were produced ([§9](#9-backend-functions-and-gameplay-rules)).
4. **Offline and retry not verified with a real network failure** ([§11](#11-testing-and-verification)).
5. **No account recovery or multi-save.** After a lost identity, the previous save can't be reached through the prototype ([§10](#10-authentication-and-data-persistence)).
6. **Try-on layers aren't saved.** Only the attempt and its evaluation data are.
7. **Some states can't be reached with live data.** Supply Card Locked once the tutorial is finished, and "too intense" for Avery, whose range ends at 100.
8. **Placeholder avatar art.** The preview is a temporary block mannequin; pixel sprites aren't drawn yet.
9. **Desktop first.** Only Home has tablet and phone layouts. The browser tab title still reads "My Framer Site".
10. **Editor and published versions differ.** The 17 December edits aren't in the published version ([§2](#2-project-links-and-implementation-status)).
11. **Generated simulation files are tracked.** 75 generated copies under `tests/framer-sim-*` (`*.tsx.ts`, `loads/`) are in the repository because `.gitignore` covers only some phases. They contain no sensitive data and were left in place on purpose before submission.
12. **The deployment URL is hard-coded** in the testing-tools guard, the end-to-end scripts, the simulation harnesses and the Framer connection file ([§5](#5-repository-structure-and-developer-setup)).
13. **No player-facing AI model integration.** This was a deliberate decision ([§17](#17-what-i-chose-not-to-delegate-to-ai)). `aiGenerations` and `aiFeedback` are unused.

**Future maintenance (not done):**
- **Repository cleanup:** ignore rules for the remaining simulation phases, stop tracking the generated copies, add an `.env.example`.
- **Configuration:** one place to set the deployment URL instead of several hard-coded copies.
- **Production:** a production Convex deployment with the testing tools off.
- **Responsive layouts** beyond Home.
- **Verification:** the outstanding items in [§11](#11-testing-and-verification).
- **Art:** the pixel-art avatar sprites.
- **Publishing:** publish the current editor branch, then refresh the links and references.

---

# Part II: Account of AI-assisted development

## 13. My AI-assisted development workflow

My background is in illustration and visual design, and I approached Glossier Play the way I'd approach any visual project. I started with a feeling: a soft pink pixel world, customers with distinct personalities, and a try-on that felt like playing with makeup rather than filling in a form. What I didn't have was the engineering experience to turn that feeling into a system that remembers players, keeps score honestly and behaves the same way every time.

AI was my technical collaborator for that translation. I worked mainly with Claude Code, connected to my Framer project, the Convex command-line tools and this repository. It helped me turn creative intentions into a functional, data-driven prototype.

I worked in phases, and I reviewed and approved each one before the next began:
- **20–22 November:** anonymous sign-in and saves, the profile, tutorial sync, rewards, the shop, the garden, the Pigment Bench, the testing tools, and the Home screen;
- **9–10 December:** customer matching with rejection reasons, the Outcome Card and Supply Card states, the restored Avatar Creator, and a round of browser testing.

For each phase I described what the player should experience and made the design decisions myself. For example:
- a customer's reasons are checked in a fixed order;
- there's no shade matching;
- rewards are paid once per customer;
- starting a new game must never erase an existing one.

The AI turned those decisions into Convex functions, Framer overrides, code components, tests and documentation.

The problems in this account surfaced in four different ways, and I've tried to be accurate about which:
- through **automated tests** the AI wrote and ran;
- through **AI-assisted audits** and comparisons, such as checking the browser's rule against the server's;
- through the **10 December browser walkthrough** in Framer's Preview, recorded test by test in `DEC11-STATUS.md`;
- through **my own review** of each phase in Preview before I approved it.

What this process taught me is that "the tests pass" and "the experience is right" aren't the same thing. Several of the most important problems, like a button that led nowhere and an avatar that forgot its saved look, were invisible to the unit tests and only appeared when someone used the game as a player would.

I also set firm limits on what the AI could do on its own. Publishing, merging branches, deploying the backend and deleting anything all needed my explicit approval. Several of the problems below happened at exactly those boundaries.

## 14. What I asked AI to build

The creative direction is mine:
- the pixel-game look and the pink palette;
- the customers and their requests;
- the flow from the shop floor to the try-on to the customer's answer;
- the decision that a customer reacts to the player's choices, not to a score of the player's taste.

What I asked AI to build was the machinery underneath that design:

| What I wanted the player to experience | What the AI implemented |
|---|---|
| Keep progress without making an account | Anonymous sign-in, one save per identity, automatic token refresh, and the HTTP bridge between Framer and Convex |
| A name and avatar that stay the way you made them | Profile and avatar storage, plus saving and restoring in the Avatar Creator |
| A tutorial and accepted requests that survive a reload | Tutorial event sync, with retries and a safe local-only fallback |
| Customers who respond fairly and explain why | The server matching rule with three reasons, rewards paid once, and a browser copy kept in step with it |
| An Outcome Card with Accepted, Rejected, Saving and Failed states | The logic that picks the card's state, the dialogue and reward text, and the retry flow |
| Coins that add up and can't be created by refreshing | Server-side totals, a transaction record per change, and the Store Ledger |
| A shop where items can be locked or too expensive | Purchases that can be retried safely, Supply Card states, and affordability in Supply Details |
| A garden and Pigment Bench as early previews | Planting, watering, harvesting and formulation, each protected against double clicks |
| A title screen that respects an existing save | A read-only saved-game check and the "Saved Game Found" warning |
| Evidence I could rely on | Unit tests, end-to-end and simulation harnesses, the technical audit and this handoff |

## 15. What came back wrong

The implementation wasn't right first time, and I want to be specific about where it went wrong and how each problem came to light. These examples come from the development records ([DEC11-STATUS.md](framer-exports/2026-12-10/pearl-glade-dec11/DEC11-STATUS.md), [DEC19-READINESS.md](framer-exports/2026-12-10/DEC19-READINESS.md) §6–7) and the commit history.

| # | What I asked for | What went wrong | How it surfaced | How it was addressed | Verified? |
|---|---|---|---|---|---|
| 1 | A minimum intensity, so a look could be "too subtle" (commit `2403166`, 9 Dec) | The server gained the minimum check, but the browser's copy didn't. A too-subtle look could show success on screen while the server paid nothing. Avery's default intensity of 50 triggered it. | **AI-assisted audit**, comparing the two rules | The browser rule now matches the server: minimum check, check order, rounding | **Yes:** automated comparison of 27,027 test cases, 0 mismatches |
| 2 | A pixel-style button | **New Game led to a 404** in Preview, because the button didn't navigate through Framer's router | **Browser walkthrough**, test 1 | `PixelButton` now uses Framer's router | **Yes:** test 1 passed after the fix |
| 3 | Product hand-off from Products to Try-On | Try-On could **open the previous product**, because an old `?product=` stayed in the address | **Browser walkthrough** | A fresh choice now wins (`TryOnRoute.tsx`) | Fix recorded with the 10 Dec walkthrough results |
| 4 | The Avatar Creator connected to the saved profile | Saving worked on the server, but after Continue Game the creator **showed its defaults again** | **Browser walkthrough**, test 12 | The creator now loads the saved profile (`withConvexAvatarSave`, `initialDraft`) | **Yes:** test 12 passed after the fix |
| 5 | The new Outcome Card on the Outcome page | The customer's **dialogue appeared twice**: once in the card and once in the older report panel | Recorded in the 10 Dec QA corrections | `OutcomeReport` gained a setting (`showReasons`) to hide its reason box where the card already shows one | **No separate verification is recorded** for this fix |
| 6 | Supply Card examples in the Component Library | The examples **changed with the viewer's own coin balance** | **Browser walkthrough**, test 13 | `LibraryShowcaseOverrides.tsx` fixes each example to one state | **Yes:** test 13 passed after the change |
| 7 | Supply Details | The pill said **"Available" for an item the player couldn't afford** (balance 7, item 12) | **Browser walkthrough**, test 13 | It now shows NOT ENOUGH COINS and "you need 5 more" | **Yes:** passed after the fix |
| 8 | Navigation between pages | Products had **no way back** to the Flagship Store | A **navigation audit** recorded on 10 Dec | A back button was added; the audit found no other dead ends | Yes: Preview check recorded |
| 9 | CMS fields for the matching rule | The fields landed on an **automatically created Framer branch** (pearl-glade) instead of `convex-phase-1` | The Framer tool **reported the branch change** | I adopted pearl-glade as the working branch | n/a: a workflow change |
| 10 | The Home title screen, built on the `experiments` branch | **Edits leaked** into `convex-phase-1`, and creating files made **`_1` duplicates** | **AI-assisted review** of the downstream branch | Leaked nodes removed by hand; duplicates kept, because live files import some of them | Partly: the duplicates remain |
| 11 | New Outcome and Supply Card variants | **Old badge overrides hid parts** of the new variants on the canvas. Restored showcases got new IDs, **breaking links** in my Notion page. | **Canvas review** during the build | The old badges are hidden in the new variants | Partly |
| 12 | Reference links to components | The Outcome Card module URL points at an **older compile** | **AI-assisted reference check** | **Unresolved.** The Component Library anchor is used instead. | No |
| 13 | An automated offline test | Browser automation couldn't switch the Preview offline. In one run the "offline" submission **saved immediately**, so the test proved nothing. | **Checking the server record** after the run | Rewritten as a manual Wi-Fi-off procedure (`MANUAL-OFFLINE-TEST.md`) | **No: still outstanding** |
| 14 | A catalogue that matches the CMS | The catalogue accepts a product (`cloud-paint-plush-blush`) that isn't in the Products CMS | **AI-assisted audit** | **Unresolved**; no effect on play | n/a |

Some early setbacks weren't mistakes so much as the platform pushing back:
- The newest version of Convex's authentication library has no anonymous sign-in, so I stayed on version 0.0.98.
- Framer couldn't use the Convex client library at all, which is why the game talks to Convex through a hand-written HTTP connection.
- A test on throwaway branches showed that merging Framer branches deletes the source branch and silently replaces conflicting edits, so I stopped merging altogether.

Looking back, almost every visible bug lived in the space between systems: the browser and the server, one Framer branch and another, a saved record and the screen that should show it. Those are exactly the places a designer notices when walking through the experience, and where automated tests that check one piece at a time can miss problems.

## 16. Edge cases and resolutions

I want to separate three kinds of edge cases: bugs that were actually observed ([§15](#15-what-came-back-wrong)), cases tested ahead of time, and cases the code handles but no one has verified in a real browser.

**Tested ahead of time** (in the automated unit tests unless noted):

| Edge case | How it's handled | Evidence |
|---|---|---|
| The same recommendation submitted again (refresh, retry, second tab) | The attempt key returns the original attempt; it's paid once | Unit test, "recorded and paid once"; walkthrough test 3 (a reload added no extra attempt) |
| An accepted look for a request the player didn't take | Recorded with 0 coins, "not your accepted request" | Unit test |
| Two purchases at the same moment | Transactions run one at a time and can't overspend | Unit test |
| The same purchase request sent twice | `already-processed`, no second charge | Unit test |
| Not enough coins | Refused on the server; Not Enough Currency in the interface | Unit test; walkthrough test 13 |
| Two tabs planting at once | At most one seed is used | Unit test |
| Repeated or out-of-date watering | One stage per watering, from the stage the page showed | Unit test |
| Harvesting twice | Refused before bloom, never twice, concurrent harvests give one ingredient | Unit test |
| Repeated formulation (double click, retry, second tab) | Created once | Unit test |
| A browser trying to choose the cost, colour, ingredient or player | Ignored: the server uses its catalogue and the token | Unit test |
| One player reaching another player's data | No ID arguments; each player sees only their own rows; another player's plant looks missing | Unit tests |
| New Game when a save exists | "Saved Game Found"; the save is never overwritten | Simulation harness (historical) |
| Stale state across pages (an old product in the address; an avatar showing defaults) | A fresh selection wins; the saved profile is loaded | Observed in the walkthrough and fixed ([§15](#15-what-came-back-wrong), items 3 and 4) |

**Handled in code, not verified in a real browser:**
- **A network failure during a submission.** The card shows Failed when the browser hasn't received confirmation that the recommendation was saved. That doesn't necessarily mean the server never got it: the response might have been lost after the server saved the attempt. Try Saving Again sends the same attempt key, so the server returns the attempt it already has instead of creating or paying a new one.
- **A session ending after 30 days of inactivity.** The player gets a new identity and can no longer reach the old save through the prototype.
- **Browser storage blocked or cleared.**
- **A device clock more than 5 minutes fast.** The server would reject the submission time, and the player would see Failed.
- **The server limits:** 200 completed requests, 100 creations, 50 tutorial steps, 25 events per batch.

## 17. What I chose not to delegate to AI

I chose not to add AI-generated makeup recommendations, or any AI that judges the player's looks.

My background is in illustration and visual design. In this game, makeup is a way of playing with color and expression, and there's no single correct face. If a model evaluated a player's look and told them whether it was good, it would be quietly scoring their taste. I didn't want the game to do that. I wanted the creative choices to stay with the player.

So the customer's answer comes from a deterministic rule that anyone can read. It doesn't ask whether a look is beautiful. It asks whether the look meets **this customer's request**: a product she would use, at an intensity in the range she asked for. When Avery says a look is too subtle, she's describing what she wanted, not grading the player's creativity. Because the rule is fixed and visible, it behaves the same way every time, and it can be checked against documented test cases (27,027 so far, with no mismatches).

I also want to be direct about the cost of this decision. **The prototype doesn't meet the assignment's requirement for a live AI model integration.** Nothing in the game calls a model while it's being played. The `aiGenerations` and `aiFeedback` tables in the schema are unused placeholders. They aren't a feature waiting to be finished. I relied on AI heavily to build Glossier Play, but using AI to build a game isn't the same as giving players an AI feature, and I don't want to blur that line.

For me, the distinction is between AI that **supports** human creativity and AI that **performs or judges** it. I used AI in the first way, to help me build the systems, safeguards and documentation behind my design. Inside the game, the creative decisions belong to the player.

---

## Credits

**Author and designer:** Jessica LaBrache

**Course:** Harvard Extension School, DGMD E-1: Interactive Prototyping and Creative AI, Fall 2026

**Original design work:** the game concept, visual direction, interface design, customers, gameplay and the Framer prototype's design are by Jessica LaBrache.

**AI-assisted work:**
- Code, tests and documentation were developed with AI assistance (see Part II).
- In `art/avatar-sprites/`, the sprite templates, guides and palette previews are produced by the project's sprite tooling (`art/avatar-sprites/tools/`), which was developed with AI assistance. The final avatar sprites haven't been drawn yet.

**Third-party brand assets:** Glossier brand names, product names and the product photographs in `Products Photos/` belong to Glossier, Inc. They are used only in this unofficial, non-commercial educational prototype. No licence or permission from Glossier has been obtained.

**Other artwork:** the repository doesn't document where some artwork came from: the storefront artwork, the room and customer images, the garden-supply and pigment images, the logo, and the avatar art reference (`avatar art.png`). Their attribution is unconfirmed, and they should not be reused without checking their source.

**Fonts:** Pixelify Sans and Inter

**Tools:**
- Framer: design, CMS and hosting;
- Convex and Convex Auth: backend;
- Vitest and convex-test: testing;
- Node.js and npm;
- GitHub;
- Claude Code by Anthropic: AI-assisted development.
