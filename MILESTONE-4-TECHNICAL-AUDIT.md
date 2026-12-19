# Glossier Play: Milestone 4 technical audit (Convex + Framer)

*Read-only audit, 18 December 2026. Written for the Notion page "Milestone 4 Submission [FINAL]".*

> **Update, 19 December 2026.** The findings below are the original 18 December audit and are unchanged. Later facts appear only in notes marked "Update, 19 Dec". What changed since 18 December:
>
> - **Repository.** The project is now on GitHub: `https://github.com/jessicalabrache123/labrache-jessica-2026-fall-e1-glossier-play`, branch `main`.
> - **Framer code.** `framer-code/` was refreshed from the current pearl-glade editor branch: 70 files, commit `900cc05`. Its `EXPORT-NOTES.md` and `MANIFEST.sha256` show it matches the live branch file for file.
> - **Unchanged.** No Convex code, deployment, Framer page, publish or gameplay data changed. No tests were re-run.
>
> **Editor or published version?** Two versions of the Framer site exist:
>
> - **Current editor branch:** pearl-glade, last edited 17 December 2026. Its code is in `framer-code/`.
> - **Published prototype:** branch-preview version `bf09e2ed8`, from 10 December 2026, at the link in §4.5. It doesn't include the 17 December layout edits listed in §4.4, item 10.
>
> Every Convex call site this audit describes is the same in both versions.
>
> **AI:** as in §3, the prototype makes no player-facing AI model calls. That was a deliberate design decision; AI was used only as a development tool.

## How this audit was done

- **Convex source:** every file in `convex/` was read from the local repository (branch `final-prototype`; the last Convex change is commit `d5a11c6`). The December 10 status record says this code was deployed to the Convex **development** deployment that the prototype uses (`DEC11-STATUS.md` §2).
- **Framer source:** the live Framer branch **pearl-glade** (`d6143lp1n`) was read through the Framer API. Only reads were made: no file, page or branch was changed, and no branch was created (every read reported `changedNodeCount: 0`). The reads covered:
  - all 70 code files, searched for Convex calls, network calls and AI services;
  - which overrides and code components each page uses.
- **Tests:** only `npx vitest run` was run. It uses `convex-test`, an in-memory backend, so it never touches live player data. Result: **9 files, 110 of 110 tests passed**. The end-to-end scripts in `tests/e2e` were **not** run, because they write to the live development deployment.
- **Line numbers:**
  - `convex/…` line numbers come from the local repository.
  - Framer line numbers come from the live pearl-glade code where shown as *(live)*. The rest come from the hash-verified December 10 export in `framer-exports/2026-12-10/pearl-glade-dec11/code/`.
  - *Update, 19 Dec:* the *(live)* line numbers can now be checked in `framer-code/`, the 19 December copy of the live branch. Spot checks matched, for example `ConvexConnection.tsx` lines 24, 159, 184 and 301, `RewardSync.tsx` 295 and 340, and `CustomerOutcomeOverrides.tsx` 414.

### The architecture in one paragraph

Framer code files can't import the Convex client library. Instead, `Game/ConvexConnection.tsx` calls Convex's HTTP API (`POST {deployment}/api/query|mutation|action`) with `fetch`, attaching the player's access token. Every gameplay call goes through two helpers:
- `callAuthed()`: signs the player in anonymously on first use;
- `peekQuery()`: read-only; never signs anyone in. Used only by the Home screen.

Four Framer modules wrap the Convex functions:

| Module | What it handles |
|---|---|
| `Game/ProgressSync.tsx` | Tutorial |
| `Game/PlayerProfile.tsx` | Profile and avatar |
| `Game/RewardSync.tsx` | Recommendations, ledger, shop, garden |
| `Game/Formulation.tsx` | Pigment Bench |

Overrides and code components call those wrappers. They never call Convex directly.

---

## 1. Authenticating users

### 1.1 How the system knows who is making a request

1. **Anonymous sign-in.** On the first visit to a game page, the browser calls the Convex Auth action `auth:signIn` with `{ provider: "anonymous" }`:
   - Source: `ConvexConnection.tsx` line 184 *(live)*. Provider configuration: `convex/auth.ts` lines 16–18.
   - Convex Auth creates a `users` row with `isAnonymous: true`.
   - It returns an access token (a signed JWT, valid for 1 hour) and a refresh token.
2. **Where tokens live.** Both tokens are stored in the browser's `localStorage` under `glossier-play:convex-auth:v1` (line 27). If storage is blocked, they are kept in memory instead (lines 92–128).
3. **Refreshing tokens.**
   - An access token with less than 60 seconds left is swapped for a new pair: `auth:signIn({ refreshToken })`, line 212.
   - A cross-tab lock (`navigator.locks`, lines 191–195) stops two tabs from refreshing at the same time.
   - If the server answers 401, the call is retried once with a refreshed token (`authedCall`, lines 231–241).
   - Library defaults (confirmed in `node_modules/@convex-dev/auth` 0.0.98): access token 1 hour; session 30 days in total and 30 days of inactivity.
4. **Ended sessions.** If the refresh token has expired or is invalid, the client discards it and signs in a **new** anonymous identity (lines 218–226). The old save stays on the server, but nobody can reach it any more.
5. **On the server.**
   - Every public function finds the caller with `getAuthUserId(ctx)`. That user ID comes from the verified token.
   - It then looks up that user's `players` row and `gameSaves` row: `findMine` for queries and `ensureMine` for mutations (`convex/model/players.ts` lines 49–96).
   - **No public function accepts a user, player or save ID as an argument.** `players.test.ts` checks this ("functions take no id arguments from the client").
   - Convex accepts tokens issued by its own deployment (`convex/auth.config.ts`; public signing keys served by `convex/http.ts`).

### 1.2 What a player may read or change

| Rule | Where it is enforced |
|---|---|
| A signed-out caller gets `null` from every read. Every write throws `"Not signed in"`. | `findMine` / `ensureMine` (`model/players.ts` lines 52–53, 69–70) |
| A player can read and write **only their own** rows. Every query uses an index starting with `playerId`. | All modules |
| A planting ID that belongs to someone else is treated as missing (`"not-planted"`), so it reveals nothing. | `garden.ts` lines 129–131 (`waterPlant`) and lines 177–179 (`harvestPlant`) |
| Prices, rewards, intensity ranges, unlock rules, ingredients and recipes come from **trusted catalog tables**. Only terminal-run internal functions write those tables. The browser can never send them. | `catalog.ts`; `submitRecommendation`, `purchaseSupply`, `plantSeed`, `createFormulation` |
| The display name is only a label. It is never used for identity or authorization. | `schema.ts` line 13, `profile.ts` comments |
| The development testing tools refuse unless **both** are true: the code runs on the development deployment URL, and `DEV_TEST_TOOLS=enabled`. | `model/devTools.ts` lines 21–37 |

### 1.3 Authentication and save functions

#### `auth:signIn`, `auth:signOut`, `auth:isAuthenticated`, `auth:store` (Convex Auth library)

| Field | Detail |
|---|---|
| Source | `convex/auth.ts` lines 16–18. The implementation is in `@convex-dev/auth` 0.0.98 (pinned, because version 2.x has no public anonymous provider). |
| Type | `signIn`: action. `signOut`: action. `isAuthenticated`: query. `store`: internal mutation (library-only). |
| Purpose | Anonymous sign-in, token refresh and sign-out. |
| Inputs | Used by the prototype: `signIn({ provider: "anonymous" })` and `signIn({ refreshToken: string })`; `signOut({})`. |
| Outputs | `signIn` returns `{ tokens: { token, refreshToken } }`. The client treats a missing `tokens` as "Sign-in returned no tokens". |
| Tables | Convex Auth tables (`users`, `authSessions`, `authAccounts`, `authRefreshTokens`, …) via `...authTables` (`schema.ts` line 8). |
| Framer | `Game/ConvexConnection.tsx`: `signInAnonymously` (line 183), `obtainToken` (201), `peekToken` (407). `signOut` is called only by `forgetIdentity` and the isolation check, which only the draft `/convex-check` page uses. |
| Authorization | Signing keys live only in Convex environment variables. The client only *decodes* the token to read its expiry and user ID; the server verifies it. |
| Failure | Network failure or timeout (15 s, `REQUEST_TIMEOUT_MS`, line 31) gives `"Network error: couldn't reach Convex"` or `"Request timed out"`. A rejected refresh starts a new identity. |
| Status | **Connected** (every game page). |
| Evidence | `players.test.ts`, `phase2.test.ts` ("signed-out callers can't read or write"). Fresh Incognito players were created in the Dec 10 walkthrough (`DEC11-STATUS.md`). |

#### `players:ensureMySave`

| Field | Detail |
|---|---|
| Source | `convex/players.ts` lines 59–66, using `ensureMine` (`model/players.ts` lines 66–96) |
| Type | Mutation |
| Purpose | Creates the caller's `players` and `gameSaves` rows on first use; otherwise returns the existing ones. Updates `lastPlayedAt` at most once a minute. |
| Inputs | `{}` (none) |
| Outputs | `{ created: boolean, save: { playerId, saveId, isAnonymous: boolean, playerCreatedAt: number, saveCreatedAt: number, lastPlayedAt: number, schemaVersion: number } }` |
| Tables | Reads `users`. Reads and writes `players` and `gameSaves`. |
| Framer | `ConvexConnection.connect()` line 301 *(live)*. `ProgressSync` and `RewardSync` call `connect()` when any game page loads (Flagship Store, Customer Request, Try-On, Outcome, Ledger, Shop, Garden). |
| Authorization | Uses the token's user ID only. |
| Edge cases | Safe to call on every visit and from several tabs. Convex mutations are serializable transactions, so two concurrent first calls cannot create two players. A signed-out caller gets the error `"Not signed in"`. |
| Status | **Connected** |
| Evidence | `players.test.ts` ("ensureMySave creates one player and one save, then is idempotent"; "a different identity cannot read or reuse another identity's save"). |

#### `players:getMySave`

| Field | Detail |
|---|---|
| Source | `convex/players.ts` lines 45–53 |
| Type | Query |
| Purpose | Returns the caller's save summary without creating anything. |
| Inputs | `{}` |
| Outputs | `null` (signed out, or no save yet) or the same save object as `ensureMySave`. |
| Tables | `users`, `players`, `gameSaves` (read only) |
| Framer | `ConvexConnection.recheck()` and `runIsolationCheck()` (lines 325 and 343). Only `Components/ConvexStatus.tsx` uses them, on `/convex-check`, which is a **draft page** (it returns 404 when published). |
| Authorization | Token only. |
| Status | **Implemented, used only on the developer page** (not in the published prototype). |
| Evidence | `players.test.ts` ("signed-out callers get null and cannot create a save"). |

#### `players:getTitleStatus`

| Field | Detail |
|---|---|
| Source | `convex/players.ts` lines 81–122 |
| Type | Query (read-only) |
| Purpose | Tells the Home screen whether this browser has a game worth continuing. |
| Inputs | `{}` |
| Outputs | `null` (signed out or no save), or `{ hasSave: boolean, hasProgress: boolean, hasAvatar: boolean, lastPlayedAt: number \| null }`. |
| What counts as progress | Any of: tutorial steps or a skip; an accepted, first or completed request; coins spent; a recommendation attempt; inventory; a planting; a formulation; a saved avatar. Development test coins alone do not count. |
| Tables | Reads `players`, `gameSaves`, `avatars`, `customerAttempts`, `inventoryItems`, `gardenPlantings`, `formulations`. |
| Framer | `Game/TitleStatus.tsx` `loadTitleStatus()` line 82 *(live)*, through **`peekQuery`**. That helper never signs anyone in: with no stored token it sends nothing. Used by `Components/TitleMenu.tsx` on **Home `/`**. |
| Authorization | Token only. |
| Edge cases | **New Game** with an existing save opens "Saved Game Found" (Continue / Cancel) and never overwrites the save. If Convex can't be reached, the menu shows "Couldn't check for a saved game…" and keeps Continue enabled (`titleMenuState`). On the canvas and in the screenshot renderer, network calls are skipped (`isLive()`). |
| Status | **Connected** |
| Evidence | `titleStatus.test.ts`, 12 tests (including "read-only: the query changes no rows, not even lastPlayedAt"). `tests/framer-sim-title` (27 at the time of the November build). |

#### `profile:getMyProfile`, `profile:setMyDisplayName`, `profile:saveMyAvatar`

These are listed here because they belong to player identity. They are documented in §2 under Avatar customization.

### 1.4 Session persistence

| What persists | Where | How long |
|---|---|---|
| Identity (access and refresh tokens) | `localStorage` `glossier-play:convex-auth:v1` | Until the session ends (30 days in total or 30 days of inactivity), the browser data is cleared, or a private window closes. |
| Saved game (all gameplay in §2 marked "Convex") | Convex tables, keyed by `playerId` | Permanent on the deployment. |
| One save per browser profile | n/a | To start a separate game, open a different browser profile or an Incognito window. There is no multi-save and no "start over" button in the published build. |

---

## 2. Capturing user interactions

### 2.1 Where each interaction is stored

| Interaction | Convex (saved, authoritative) | Browser storage | Framer CMS / frontend state |
|---|---|---|---|
| Avatar customization | `avatars`, `players.displayName` via `profile:*` | none ("Nothing is written locally", `AvatarOverrides.tsx` line 25) | Options come from `Game/AvatarOptions.tsx`; the draft lives in the Avatar Creator's state |
| Tutorial progression | `gameSaves` tutorial fields via `progress:applyTutorialEvents` | sessionStorage `glossier-play:local-progress` (in-tab copy) and `glossier-play:convex-sync:v1` (unsent events) | Steps, text and order come from the Tutorial Steps CMS |
| Customer requests (accepting) | `gameSaves.acceptedRequest` and first-request milestone, via `progress:applyTutorialEvents` (`acceptRequest` / `clearRequest` events) | Same as tutorial | Scenario, customer and dialogue come from the Customer Scenarios and Customers CMS |
| Product selection | **Not saved on its own.** The chosen product is sent only inside `submitRecommendation`. | sessionStorage `glossier-play:try-on-product` (`TryOnRoute.tsx`), `tryOnProduct` in local progress | Products CMS; `?product=` URL parameter |
| Makeup try-on | **Not saved on its own.** Only the layer intensities are sent, inside `submitRecommendation`. The `tryOnSessions` table is **unused**. | sessionStorage `glossier-play:outcome-session` (the finished look handed to the Outcome page) | `Game/TryOnGameStore.tsx`: page-local layers, undo and intensity ("Nothing here is persisted") |
| Customer recommendation | `customerAttempts` via `recommendations:submitRecommendation` | sessionStorage `glossier-play:convex-rewards:v1` (unsent submissions and their results, for retry) | n/a |
| Customer outcome (accepted / rejected and reason) | Decided **on the server** and stored on `customerAttempts.result` / `.reason` | Cached result in the same marker | The browser's `evaluate()` (`Game/CustomerOutcome.tsx` line 215) is used only on the canvas. In Preview and on the published site, the Outcome Card shows the **server's** result. |
| Currency and rewards | `currencyTransactions` plus `gameSaves.coinsEarned/coinsSpent`, via `submitRecommendation` (reward) and `purchaseSupply` (spend) | none | Reward amounts are edited in the CMS, but the server pays from its imported catalog |
| Store Ledger | Read with `recommendations:getMyLedger` | none | CMS names; tutorial state from local progress |
| Supply purchases | `currencyTransactions` (`supplyPurchase`) plus `inventoryItems` via `shop:purchaseSupply` | sessionStorage `glossier-play:convex-purchase:v1` (an unanswered request ID, for a safe retry) | Supplies CMS (artwork, descriptions) |
| Inventory | `inventoryItems` (supplies and `ingredient:` rows). Written by `purchaseSupply`, `plantSeed`, `harvestPlant`, `createFormulation`; read by `getMyLedger`. | none | n/a |
| Environment unlocks | **Derived, not stored.** A room is open when the player's `gameSaves.completedRequests` include the room's required scenarios (`model/shop.ts` `roomOpen`, lines 34–36). Returned by `getMyLedger.rooms`. The `unlocks` table is **unused**. | Old `previewUnlockAll` switch in local progress, ignored in Preview | Rooms CMS (requirement text, artwork) |
| Garden Studio | `gardenPlantings` plus inventory, via `garden:plantSeed` / `waterPlant` / `harvestPlant` | sessionStorage `glossier-play:convex-plant:v1` (an unanswered plant request ID) | The chosen seed before planting is a tab-only selection (`setPreparedSeed`) |
| Makeup formulation (Pigment Bench) | `formulations` plus inventory, via `formulation:createFormulation` | sessionStorage `glossier-play:convex-formulation:v1` (an unanswered request ID) | Formulas CMS (display); the server uses `catalogFormulas` |
| Game settings (Reduce Motion) | none | **localStorage** `glossier-play:settings:v1` | `Game/GameSettings.tsx` |

**Shared functions, not separate ones.**
- Customer requests use the tutorial event function.
- Recommendations, outcomes and rewards are a single function, `submitRecommendation`.
- The Store Ledger, the shop's balance, inventory, room unlocks, garden state and the formula list all come from one read, `getMyLedger`.

### 2.2 Function reference

#### Avatar customization

##### `profile:getMyProfile`

| Field | Detail |
|---|---|
| Source | `convex/profile.ts` lines 49–72 |
| Type | Query |
| Purpose | Returns the caller's display name and saved avatar. |
| Inputs | `{}` |
| Outputs | `null` (signed out or no save), or `{ displayName: string \| null, avatar: null \| { skinTone, hairstyle, hairColor, outfit, headwear, headwearColor: string \| null, updatedAt: number } }` |
| Tables | Reads `players`, `gameSaves`, `avatars`. |
| Framer | `Game/PlayerProfile.tsx` `loadMyProfile()` line 58 *(live)*. Called by `Overrides/AvatarOverrides.tsx` `withConvexAvatarSave` (line 70 *(live)*) on **/avatar-customization**, so Continue Game and a page refresh reopen the saved look. Also used by `ProgressStatus` on the draft `/convex-check`. |
| Authorization | Token only. |
| Edge cases | A saved value the creator no longer offers falls back to that field's default (`draftFromProfile`). The canvas keeps the designed default (`savedMode()`). |
| Status | **Connected** |
| Evidence | `phase2.test.ts` ("avatar saves, reloads, partially updates and never duplicates"; "older avatars without headwear still load"). Dec 10 browser test 12: "Reopen Avatar Customization: Pass after the fix". |

##### `profile:setMyDisplayName`

| Field | Detail |
|---|---|
| Source | `convex/profile.ts` lines 75–89. Cleaning: `cleanDisplayName`, lines 41–46. |
| Type | Mutation |
| Inputs | `{ displayName: string \| null }` (required; `null` clears the name) |
| Outputs | The saved name (`string`), or `null` |
| Validation | Text is NFC-normalised, whitespace collapsed and trimmed. Length must be 1–24 characters. Control, zero-width and bidi-override characters are rejected. Otherwise it throws `"Display name must be 1–24 characters"`. |
| Tables | Writes `players.displayName` (creates the player and save if needed). |
| Framer | `PlayerProfile.setMyDisplayName()` line 78 *(live)*. Called by `convexAvatarSave` (`AvatarOverrides.tsx` line 36) when the player presses Save in the Avatar Creator. |
| Failure | The creator shows "We couldn't save your name right now. Your look is still here, so you can try again." |
| Status | **Connected** |
| Evidence | `phase2.test.ts` ("display name is a cleaned profile field") |

##### `profile:saveMyAvatar`

| Field | Detail |
|---|---|
| Source | `convex/profile.ts` lines 96–130 |
| Type | Mutation |
| Inputs | All optional, each `string \| null`: `skinTone`, `hairstyle`, `hairColor`, `outfit`, `headwear`, `headwearColor`. A field left out keeps its saved value; `null` clears it. |
| Outputs | `null` |
| Validation | Every value must be a lowercase identifier (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, at most 120 characters). `headwear` must be `none` or `headscarf`. A call with no fields throws `"Nothing to save"`. |
| Tables | Inserts or patches the single `avatars` row (never a second one). |
| Framer | `PlayerProfile.saveMyAvatar()` line 70 *(live)*, from `convexAvatarSave` (`AvatarOverrides.tsx` lines 35–48). |
| Edge cases | **Older server fallback:** if a server without the headwear fields rejects them, a look without a headscarf is re-sent with the four original fields, and a headscarf look is refused with an explanation. (The deployed server accepts headwear; Dec 10 test 1 confirmed a saved `headwear: headscarf` row.) |
| Status | **Connected** |
| Evidence | `phase2.test.ts` ("avatar keeps headwear apart from the hairstyle"; "avatar values must be option identifiers") |

#### Tutorial progression and customer requests

##### `progress:getMyProgress`

| Field | Detail |
|---|---|
| Source | `convex/progress.ts` lines 123–130 |
| Type | Query |
| Inputs | `{}` |
| Outputs | `null` or `{ completedSteps: string[], skipped: boolean, currentStep: string \| null, acceptedRequest: null \| { scenario, customer, scenarioName }, firstRequestAccepted: boolean, firstRequestScenario: string \| null, firstRequestAcceptedAt: number \| null, lastSavedAt: number }` |
| Tables | Reads `gameSaves`. |
| Framer | `Game/ProgressSync.tsx` `initialize()` line 196 *(live)*, started by `Game/StoreProgress.tsx` whenever a game page reads progress: the Flagship Store (`withTutorialStep`, `withServiceBell` …), Customer Request, Store Ledger, Try-On. |
| Edge cases | If this tab already had **different** unsaved local progress, it switches to "local-only": nothing is uploaded and nothing is overwritten (there is no migration). When offline, the tab keeps working locally and retries after 2, 5, 10 and then 30 seconds. |
| Status | **Connected** |

##### `progress:applyTutorialEvents`

| Field | Detail |
|---|---|
| Source | `convex/progress.ts` lines 133–152. Event rules: `applyEvents`, lines 77–120. Validator: lines 28–40. |
| Type | Mutation |
| Inputs | `{ events: Array<…> }`, at most 25 events per call, where each event is one of: `{type:"completeStep", step}`, `{type:"setCurrentStep", step: string\|null}`, `{type:"skip"}`, `{type:"restart"}`, `{type:"acceptRequest", scenario, customer, scenarioName}`, `{type:"clearRequest"}` |
| Outputs | The new tutorial state (same shape as `getMyProgress`) |
| Tables | Patches `gameSaves` (tutorial fields, `acceptedRequest`, first-request milestone, `lastSavedAt`). |
| Framer | `ProgressSync.flush()` line 261 *(live)*. Events come from `StoreProgress.tsx`: `acceptCustomerRequest` (line 371 *(live)*, called by `withAcceptRequest` in `CustomerRequestOverrides.tsx` line 251 on **/customer-request**), `clearCustomerRequest` (379), the tutorial-step overrides on **/flagship-store**, and `resetLocalProgress` (521, "restart"). |
| Edge cases | Applying a batch twice gives the same result as applying it once (steps are a set; a request overwrites the previous one), so a lost response can be retried safely. A malformed identifier throws, and **the whole batch changes nothing**. At most 50 steps are stored. "restart" keeps the first-request milestone. A batch the server refuses is dropped and reported ("Some progress couldn't be saved"), not retried forever. |
| Status | **Connected** |
| Evidence | `phase2.test.ts` ("events persist and reload"; "restart clears the tutorial but keeps the first-request milestone"; "a malformed batch changes nothing"; "players are isolated") |

#### Customer recommendation, outcome, currency and rewards: one shared mutation

##### `recommendations:submitRecommendation`

| Field | Detail |
|---|---|
| Source | `convex/recommendations.ts` lines 73–158. Matching rule: `evaluateRecommendation` in `convex/model/catalog.ts` lines 72–81. |
| Type | Mutation |
| Inputs (all required) | `scenario: string` (Scenario Identifier), `product: string` (Product Identifier), `intensities: number[]` (each layer 0–100, 1–50 layers), `submittedAt: number` (milliseconds) |
| Outputs | `{ attempt: { attemptKey, scenario, customer, product, peakIntensity, result: "success"\|"failure", reason: null\|"wrong_product"\|"too_intense"\|"too_subtle", rewardStatus: "rewarded"\|"already-rewarded"\|"not-accepted"\|"failed", rewardAmount, submittedAt, attemptedAt }, duplicate: boolean }` |
| Rule (decided on the server) | `peakIntensity` = the strongest layer, rounded. Checks run in this order, boundaries inclusive: (1) product not in the scenario's product list → `wrong_product`; (2) peak above Maximum Intensity → `too_intense`; (3) peak below Minimum Intensity → `too_subtle`; otherwise accepted. Finish and keywords don't affect the result. |
| Reward rule | The catalog Reward is paid only when **all** of these hold: the result is a success, the scenario is the player's saved `acceptedRequest`, and no reward row exists yet for this player and scenario. Otherwise `rewardStatus` is `failed`, `not-accepted` or `already-rewarded`, with 0 coins. |
| Tables | Reads `catalogScenarios`, `gameSaves`, `currencyTransactions`. Inserts `customerAttempts`. On a reward, also inserts `currencyTransactions` (`recommendationReward`) and patches `gameSaves` (`completedRequests`, `coinsEarned`, `coinsSpent`). All of this happens in one transaction. |
| Framer | `Game/RewardSync.tsx` `submitRecommendationToConvex()` (line 295 *(live)*; the call itself is at line 340). It is called from `withOutcomeGate` (`Overrides/CustomerOutcomeOverrides.tsx` lines 79–122) on **/customer-outcome**, using the look built by `withSubmitLook` on **/makeup-try-on** (`TryOnGameOverrides.tsx` line 166 → `saveSession`). The result drives `withOutcomeCard` (line 414) and `outcomeCardState` (line 357). "Try Saving Again" calls `retryRecommendation` (line 376). |
| Authorization | Token only. The browser never sends a result, reason or reward. |
| Duplicates | `attemptKey = submittedAt:scenario:product`. A repeat returns the original attempt with `duplicate: true` and **is never paid twice**: reloads, retries and revisits are all covered. |
| Invalid input | A bad identifier, intensity outside 0–100, wrong layer count, a time before 2024 or more than 5 minutes in the future, or an unknown scenario all **throw**, and nothing is recorded. The client drops a refused submission and shows **Failed** ("This recommendation couldn't be saved: …"). |
| Waiting and offline | The submission waits until the accepted request has been saved ("Waiting for your progress to save first…"). Offline, or with a 401 after a refresh attempt, it stays queued in sessionStorage and retries after 2, 5, 10 and then 30 seconds. The card shows **Failed** with "Try Saving Again". |
| Status | **Connected** (core demo path) |
| Evidence | `phase3.test.ts`, 21 tests, including: "same submission repeated (refresh / retry) is recorded and paid once"; "no coins unless the scenario is the accepted request"; "checks wrong product, then too intense, then too subtle; boundaries inclusive"; per-customer boundaries Sophie 15–66, Avery 67–100, Camille 34–75. The client rule was checked against the server rule on 27,027 cases with 0 mismatches (Dec 10). Browser tests 1, 3–7 and 11 passed in the editor Preview (`DEC11-STATUS.md` §3). |

#### Store Ledger, balance, inventory and unlocks: one shared read

##### `recommendations:getMyLedger`

| Field | Detail |
|---|---|
| Source | `convex/recommendations.ts` lines 166–364 |
| Type | Query |
| Inputs | `{}` |
| Outputs | `null`, or an object with: `earned`, `spent`, `balance` (= earned − spent); `transactions[]` (rewards: scenario, scenarioName, amount, product, createdAt); `purchases[]` (newest 50); `inventory[]` (supplies); `attempts[]` (newest 50, with reason); `completedRequests[]`; `shopOpen`; `rooms[]` (slug, name, unlockRequirement, `open`); `garden: { open, planting }`; `testCoins`, `testCoinGrants[]`; `ingredients[]`; `harvests[]`; `formulas[]`; `creations[]`; `creationLimit`; `supplies[]` (slug, price, status `available`/`locked`/`coming-soon`). |
| Tables | Reads `gameSaves`, `currencyTransactions`, `customerAttempts`, `inventoryItems`, `gardenPlantings`, `formulations`, `catalogScenarios`, `catalogSupplies`, `catalogRooms`, `catalogIngredients`, `catalogFormulas`. |
| Framer | `RewardSync.refreshSavedLedger()` (line 406 *(live)*). Runs on load and after every successful write. Read by: `LedgerBalance` and `RecommendationHistory` (**/store-ledger**); `ShopPurse`, `SupplyPurchase`, `SupplyInventory` and `withSupplyCard`/`withSupplyAvailable` (**/supplies-shop**); `GardenPlot`, `GardenSupplies`, `IngredientInventory`, `FormulationStation`, `CreationCollection` (**/garden-studio**); room badges on **/flagship-store** and **/store-ledger** (through `StoreProgress.isRoomUnlocked`). |
| Edge cases | Old saves without totals get them backfilled from reward rows (`model/wallet.ts` lines 22–32). Offline on page load, it retries every 5 seconds. Before the ledger loads, the purse shows "not ready" rather than 0. |
| Status | **Connected** |
| Evidence | `phase4.test.ts` ("ledger and inventory agree"; "older saves without totals are backfilled"). Dec 10 browser test 2: balance 25, Garden Studio and Supplies Shop unlocked. Test 11: "earned 25 − spent 18 = balance 7". |

#### Supply purchases

##### `shop:purchaseSupply`

| Field | Detail |
|---|---|
| Source | `convex/shop.ts` lines 30–92. Status rules: `model/shop.ts` lines 48–52. |
| Type | Mutation |
| Inputs | `supply: string` (Supply identifier), `purchaseRequestId: string` (8–80 characters `[A-Za-z0-9_-]`, generated by the browser) |
| Outputs | `{ status: "purchased"\|"already-processed"\|"insufficient-funds"\|"locked"\|"coming-soon"\|"shop-closed", supply, price, quantity, earned, spent, balance }` |
| Tables | Reads `catalogSupplies`, `catalogRooms`, `gameSaves`, `inventoryItems`. On a purchase: inserts `currencyTransactions` (`supplyPurchase`, with `balanceAfter`), adds one to `inventoryItems`, and patches the `gameSaves` totals, all in one transaction. |
| Framer | `RewardSync.purchaseSupplyOnServer()` (line 501 *(live)*), via `Game/SuppliesShop.tsx` `purchaseSupply()` line 168, from `Components/SupplyPurchase.tsx` on **/supplies-shop**. |
| Edge cases | Price, availability and balance always come from the server. Concurrent purchases are serialized, so they can't overspend. A repeated request ID returns `already-processed` and charges nothing; reusing a request ID for a different supply throws. An unknown supply or bad ID throws. After a network failure, the same request ID is reused for the retry. A second click while one purchase is running returns `busy`. |
| Status | **Connected, early preview** (outside the graded demo path; the page is labelled as an early preview) |
| Evidence | `phase4.test.ts` ("the same request ID never charges twice"; "concurrent purchases can't overspend"; "players can't see or spend each other's coins"). Dec 10 browser test 13. |

#### Garden Studio

##### `garden:plantSeed`

| Field | Detail |
|---|---|
| Source | `convex/garden.ts` lines 52–112 |
| Type | Mutation |
| Inputs | `seed: string`, `plot: string` (only `"starter-pot"`), `plantRequestId: string` (8–80 characters) |
| Outputs | `{ status: "planted"\|"already-processed"\|"garden-closed"\|"not-a-seed"\|"no-seeds"\|"pot-in-use", planting: null\|{ id, plot, seed, stage, status, plantedAt, updatedAt }, seedsLeft: number }` |
| Tables | Reads `catalogSupplies`, `catalogRooms`, `gameSaves`. Takes one from `inventoryItems`, inserts `gardenPlantings`, patches `gameSaves.lastSavedAt`. |
| Framer | `RewardSync.plantSeedOnServer()` (line 625 *(live)*) via `GardenStudio.plantSeed()` (line 162). Button in `Components/GardenPlot.tsx` on **/garden-studio**. |
| Edge cases | The garden must be unlocked (Everyday Essentials completed on the server). A repeated request ID never uses a second seed. The pot holds one plant. |
| Status | **Connected, early preview** |
| Evidence | `phase5.test.ts` ("concurrent planting requests use at most one seed") |

##### `garden:waterPlant`

| Field | Detail |
|---|---|
| Source | `convex/garden.ts` lines 114–149 |
| Type | Mutation |
| Inputs | `planting: Id<"gardenPlantings">`, `fromStage: "planted"\|"sprout"\|"bud"\|"bloom"` |
| Outputs | `{ status: "watered"\|"already-processed"\|"stale"\|"grown"\|"not-planted"\|"garden-closed", planting }` |
| Tables | Patches `gardenPlantings` (stage; at bloom, `status: complete`) and `gameSaves`. |
| Framer | `waterPlantOnServer()` line 647 *(live)*, via `GardenStudio.waterPlant()` line 183. |
| Edge cases | Moves the plant exactly one stage from the stage the page showed, so double clicks and second tabs can't skip a stage. Another player's planting returns `not-planted`. |
| Status | **Connected, early preview** |
| Evidence | `phase5.test.ts` ("retries and stale tabs never skip") |

##### `garden:harvestPlant`

| Field | Detail |
|---|---|
| Source | `convex/garden.ts` lines 161–232 |
| Type | Mutation |
| Inputs | `planting: Id<"gardenPlantings">` |
| Outputs | `{ status: "harvested"\|"already-harvested"\|"not-grown"\|"not-planted"\|"garden-closed"\|"no-ingredient", planting, ingredient: null\|{ slug, name, quantity, onHand } }` |
| Tables | Reads `catalogIngredients`. Adds the ingredient to `inventoryItems` (`itemId "ingredient:<slug>"`), marks the planting `harvested` (kept as history), patches `gameSaves`. |
| Framer | `harvestPlantOnServer()` line 656 *(live)*, via `GardenStudio.harvestPlant()` line 200. |
| Edge cases | One harvest per plant, always exactly 1 ingredient. A seed with no catalog ingredient changes nothing. |
| Status | **Connected, early preview** |
| Evidence | `phase6.test.ts`, 8 tests |

#### Makeup formulation (Pigment Bench)

##### `formulation:createFormulation`

| Field | Detail |
|---|---|
| Source | `convex/formulation.ts` lines 22–93. Name rules: `model/formulation.ts` lines 28–33. |
| Type | Mutation |
| Inputs | `formula: string` (required), `name?: string` (optional; blank means the formula's own name; 1–40 letters, numbers, spaces and simple punctuation), `formulationRequestId: string` (required, 8–80 characters) |
| Outputs | `{ status: "created"\|"already-created"\|"not-enough-ingredients"\|"garden-closed"\|"limit-reached", creation: null\|{ id, formula, name, productType, baseProduct, shadeName, color, ingredientsUsed[], createdAt }, ingredient: { slug, name, needed, onHand }, creationCount }` |
| Tables | Reads `catalogFormulas`, `catalogIngredients`, `catalogRooms`. Takes the cost from `inventoryItems` and inserts `formulations` in the same transaction. The formula details are copied in, so a later CMS edit doesn't change an existing creation. |
| Framer | `Game/Formulation.tsx` `formulateOnServer()` (line 219 *(live)*; call at 238), from `Components/FormulationStation.tsx` on **/garden-studio** (Pigment Floor). Results are listed by `CreationCollection`. |
| Edge cases | At most 100 creations per player. An unknown formula or bad name throws, and nothing is used. A repeated request ID returns `already-created`. Two tabs with one pigment: exactly one succeeds. |
| Status | **Connected, early preview** |
| Evidence | `phase7.test.ts`, 13 tests ("the browser can't choose the cost, colour, ingredient or player") |

### 2.3 Additional functions not on the professor's list

| Function | Type | Source | Purpose | Reached from the published prototype? |
|---|---|---|---|---|
| `devTools:status` | Query | `convex/devTools.ts` lines 18–25 | Reports whether the testing tools are enabled | Only on draft `/convex-check` (`TestingTools`) |
| `devTools:grantTestCoins` | Mutation | lines 33–68 | Args `{ amount: 25\|100\|500, grantRequestId }`. Adds test coins (kind `devGrant`); idempotent; capped at 10,000 per player | Draft page only |
| `devTools:resetRecommendations` | Mutation | lines 113–133 | Deletes the caller's unpaid attempts and clears the accepted request; payments are kept | Draft page only |
| `devTools:startFresh` | Mutation | lines 144–179 | Args `{ confirm: "START FRESH" }`. Resets the caller's gameplay rows (up to 4,000) all at once; keeps identity, profile and avatar | Draft page only |
| `catalog:importScenarios`, `importSupplies`, `importIngredients`, `importFormulas` | **Internal** mutations | `convex/catalog.ts` lines 29, 132, 229, 302 | Copy CMS rules from `catalog/*.json` into the trusted `catalog*` tables. They validate everything first and change nothing if any row is wrong. | No: run from the terminal only; browsers can't call them |
| `catalog:listScenarios`, `listSupplies`, `listIngredients`, `listFormulas` | **Internal** queries | lines 75, 203, 272, 347 | Check the imports against the CMS | No (terminal) |
| Internal helpers (not callable) | Helpers | `model/players.ts` (`findMine`, `ensureMine`, `requireSlug`), `model/wallet.ts` (`walletTotals`), `model/shop.ts` (`supplyStatus`, `roomOpen`), `model/garden.ts` (`gardenOpen`, `activePlanting`), `model/catalog.ts` (`evaluateRecommendation`), `model/devTools.ts` (`assertDevTools`) | Shared rules used by the public functions | n/a |

All devTools mutations act only on the caller's own player, and `assertDevTools()` runs first. Evidence: `devTools.test.ts`, 11 tests.

---

## 3. Calling AI models

### Finding: the final prototype has no AI model integration

- **Convex:** there is **no action that calls a model**. The only `process.env` use is `CONVEX_SITE_URL` in `auth.config.ts`. There is no `"use node"` file, no outgoing `fetch`, and no model SDK in `package.json`. The only dependencies are `convex`, `@convex-dev/auth` and `@auth/core`.
- **Framer (live pearl-glade, all 70 code files):**
  - A search for `anthropic|openai|gpt-|claude|gemini|aiGenerations|aiFeedback|/v1/messages|generative` found **0 results**.
  - The project has exactly **one** `fetch(` call: `ConvexConnection.tsx` line 159, to the Convex deployment.
- So there is no model, no prompt, no stored model response and no simulated AI response. There are also no AI waiting, failure, timeout or refusal states, because nothing calls a model.

**Not AI:** customer matching (`evaluateRecommendation`) is a fixed rule: product list, then maximum intensity, then minimum intensity. The customer's dialogue is fixed CMS text (Success, Wrong Product, Too Intense and Too Subtle messages) chosen by that rule's result.

### Unused AI-related tables and proposed work

| Item | Where | Status |
|---|---|---|
| `aiGenerations` table (`playerId`, `promptType`, `generatedText`, `status`, `createdAt`) | `convex/schema.ts` lines 283–289 | **Schema only.** No function reads or writes it. |
| `aiFeedback` table (`playerId`, `generationId`, `rating?`, `comment?`, `createdAt`) | `convex/schema.ts` lines 292–298 | **Schema only.** No function reads or writes it. |
| A possible "customer advisor" hint on Customer Request / Try-On | `framer-exports/2026-12-10/DEC19-READINESS.md` §9 | **Proposed only.** It was never designed or approved, and nothing was built. |

**Related reusable pattern (not AI):** the Outcome Card's **Saving / Failed / Rejected** variants handle waiting, technical failure and a "no" answer for the *server* call. They are the closest existing design pattern to AI waiting, failure and refusal states. They should be described as server-save states, not AI states.

---

## 4. Supporting information

### 4.1 Complete inventory of Convex functions

| # | Function | Type | Interaction area | Status |
|---|---|---|---|---|
| 1 | `auth:signIn` | Action (library) | Authentication | Connected |
| 2 | `auth:signOut` | Action (library) | Authentication | Dev page only |
| 3 | `auth:isAuthenticated` | Query (library) | Authentication | Implemented, not called |
| 4 | `auth:store` | Internal mutation (library) | Authentication | Library-internal |
| 5 | `players:ensureMySave` | Mutation | Saved game | Connected |
| 6 | `players:getMySave` | Query | Saved game | Dev page only |
| 7 | `players:getTitleStatus` | Query | Home: Continue / New Game | Connected |
| 8 | `profile:getMyProfile` | Query | Avatar | Connected |
| 9 | `profile:setMyDisplayName` | Mutation | Avatar (name) | Connected |
| 10 | `profile:saveMyAvatar` | Mutation | Avatar | Connected |
| 11 | `progress:getMyProgress` | Query | Tutorial and requests | Connected |
| 12 | `progress:applyTutorialEvents` | Mutation | Tutorial and requests | Connected |
| 13 | `recommendations:submitRecommendation` | Mutation | Recommendation, outcome, reward | Connected |
| 14 | `recommendations:getMyLedger` | Query | Ledger, balance, inventory, unlocks, garden, formulas | Connected |
| 15 | `shop:purchaseSupply` | Mutation | Purchases, inventory | Connected (early preview) |
| 16 | `garden:plantSeed` | Mutation | Garden | Connected (early preview) |
| 17 | `garden:waterPlant` | Mutation | Garden | Connected (early preview) |
| 18 | `garden:harvestPlant` | Mutation | Garden, inventory | Connected (early preview) |
| 19 | `formulation:createFormulation` | Mutation | Formulation, inventory | Connected (early preview) |
| 20 | `devTools:status` | Query | Testing | Dev page only |
| 21 | `devTools:grantTestCoins` | Mutation | Testing | Dev page only |
| 22 | `devTools:resetRecommendations` | Mutation | Testing | Dev page only |
| 23 | `devTools:startFresh` | Mutation | Testing | Dev page only |
| 24–27 | `catalog:import{Scenarios,Supplies,Ingredients,Formulas}` | Internal mutation | Trusted catalog | Terminal only |
| 28–31 | `catalog:list{Scenarios,Supplies,Ingredients,Formulas}` | Internal query | Trusted catalog | Terminal only |
| n/a | Any AI or model function | n/a | n/a | **Does not exist** |

### 4.2 Convex functions and the Framer screens that use them

Pages and overrides were read from live pearl-glade.

| Framer page | Overrides / code components involved | Convex functions |
|---|---|---|
| `/` Home | `TitleMenu` (code component) → `Game/TitleStatus.tsx` | `players:getTitleStatus` (through `peekQuery`; no sign-in) |
| `/avatar-customization` | `AvatarCreator` + `withConvexAvatarSave` (`AvatarOverrides.tsx`) | `auth:signIn`, `profile:getMyProfile`, `profile:setMyDisplayName`, `profile:saveMyAvatar` |
| `/flagship-store` | `FlagshipOverrides.tsx` (`withServiceBell`, `withTutorialStep`, `withRoomEntranceLocked/Unlocked`, `withProductShelf`, `withStoreLedger`, …), `withCoverStage` (layout only) | `players:ensureMySave`, `progress:getMyProgress`, `progress:applyTutorialEvents`, `recommendations:getMyLedger` (room unlocks) |
| `/customer-request` | `CustomerRequestOverrides.tsx` (`withAcceptRequest`, `withRequestTutorialStep`, …) | `progress:applyTutorialEvents` (`acceptRequest`, `completeStep`) |
| `/products`, `/products/:id` | No Convex override. Product Details uses `withTryOnLink` (`TryOnOverrides.tsx`). | none (CMS + sessionStorage) |
| `/makeup-try-on` | `TryOnGameOverrides.tsx` (`withSubmitLook`, `withApplyMakeup`, …), `TryOnOverrides.tsx`, `IntensitySlider`, `MakeupOverlay`, `TryOnStatus` | none directly. `withRequestNotAccepted` reads tutorial progress. |
| `/customer-outcome` | `CustomerOutcomeOverrides.tsx` (`withOutcomeGate`, `withOutcomeCard`, `withSavedRewardStatus`, `withShowOnSuccess/Failure`, …), `OutcomeReport`, `OutcomeNotice` | `recommendations:submitRecommendation`, `recommendations:getMyLedger` |
| `/store-ledger` | `StoreLedgerOverrides.tsx`, `LedgerBalance`, `RecommendationHistory`, `IngredientInventory`, `CreationCollection` | `recommendations:getMyLedger`, `progress:getMyProgress` |
| `/supplies-shop` *(early preview)* | `SuppliesShopOverrides.tsx` (`withSupplyCard`, `withSupplyAvailable`, …), `ShopPurse`, `SupplyPurchase`, `SupplyInventory` | `shop:purchaseSupply`, `recommendations:getMyLedger` |
| `/garden-studio` *(early preview)* | `GardenStudioOverrides.tsx`, `GardenPlot`, `GardenSupplies`, `GardenGuide`, `IngredientInventory`, `FormulationStation`, `CreationCollection` | `garden:plantSeed`, `garden:waterPlant`, `garden:harvestPlant`, `formulation:createFormulation`, `recommendations:getMyLedger` |
| `/component-library` | `withShowcase*` (`LibraryShowcaseOverrides.tsx`) fix each example to one state | none (showcase only) |
| `/convex-check` **(draft, 404 when published)** | `ConvexStatus`, `ProgressStatus`, `TestingTools` | `players:getMySave`, `auth:signOut`, `progress:getMyProgress`, `profile:getMyProfile`, all `devTools:*` |

### 4.3 Convex functions and database tables

R = reads, W = writes.

| Function | Tables |
|---|---|
| `auth:*` | Convex Auth tables (`users`, `authSessions`, `authAccounts`, `authRefreshTokens`, …) R/W |
| `players:ensureMySave` | `users` R, `players` R/W, `gameSaves` R/W |
| `players:getMySave` | `users`, `players`, `gameSaves` R |
| `players:getTitleStatus` | `players`, `gameSaves`, `avatars`, `customerAttempts`, `inventoryItems`, `gardenPlantings`, `formulations` R |
| `profile:getMyProfile` | `players`, `gameSaves`, `avatars` R |
| `profile:setMyDisplayName` | `players` W (+ `gameSaves` created if missing) |
| `profile:saveMyAvatar` | `avatars` R/W (+ player and save created if missing) |
| `progress:getMyProgress` | `gameSaves` R |
| `progress:applyTutorialEvents` | `gameSaves` R/W |
| `recommendations:submitRecommendation` | `catalogScenarios` R; `customerAttempts` R/W; `currencyTransactions` R/W; `gameSaves` R/W |
| `recommendations:getMyLedger` | `gameSaves`, `currencyTransactions`, `customerAttempts`, `inventoryItems`, `gardenPlantings`, `formulations`, `catalogScenarios`, `catalogSupplies`, `catalogRooms`, `catalogIngredients`, `catalogFormulas` R |
| `shop:purchaseSupply` | `catalogSupplies`, `catalogRooms` R; `currencyTransactions`, `inventoryItems`, `gameSaves` R/W |
| `garden:plantSeed` | `catalogSupplies`, `catalogRooms` R; `inventoryItems`, `gardenPlantings`, `gameSaves` R/W |
| `garden:waterPlant` | `catalogRooms` R; `gardenPlantings`, `gameSaves` R/W |
| `garden:harvestPlant` | `catalogIngredients`, `catalogRooms` R; `inventoryItems`, `gardenPlantings`, `gameSaves` R/W |
| `formulation:createFormulation` | `catalogFormulas`, `catalogIngredients`, `catalogRooms` R; `inventoryItems`, `formulations`, `gameSaves` R/W |
| `devTools:grantTestCoins` | `currencyTransactions`, `gameSaves` R/W |
| `devTools:resetRecommendations` | `customerAttempts` R/W (delete), `gameSaves` W |
| `devTools:startFresh` | Deletes the caller's rows in `customerAttempts`, `currencyTransactions`, `inventoryItems`, `gardenPlantings`, `formulations`, `unlocks`, `tryOnSessions`; resets `gameSaves` |
| `catalog:import*` / `list*` | `catalogScenarios`, `catalogSupplies`, `catalogRooms`, `catalogIngredients`, `catalogFormulas` |
| *(no function)* | **`unlocks`, `tryOnSessions`, `aiGenerations`, `aiFeedback`: never written by any function.** `startFresh` only deletes from the first two. |

### 4.4 Known limitations and unverified behaviour

1. **No AI feature.** The Dec 19 requirement for an AI feature with waiting, failure and refusal states is not met in code. `aiGenerations` and `aiFeedback` are unused placeholders. *Update, 19 Dec: leaving out AI-generated recommendations was a deliberate design decision, not unfinished work. This finding still stands: there is no AI model call in code.*
2. **Development backend.** The published prototype talks to the Convex **development** deployment (`ConvexConnection.tsx` line 24, `CONVEX_ENVIRONMENT = "development"`). No production Convex deployment exists.
3. **Testing tools are callable on that backend.** The UI for them is on a draft page. But because the published prototype uses the development deployment, where `DEV_TEST_TOOLS=enabled`, any signed-in player could call `devTools:grantTestCoins` or `devTools:startFresh` directly over HTTP. This affects only that player's own data; it is not a cross-player risk.
4. **Offline failure and retry have not been verified with a real network loss.** The Failed and Saving card states are verified on the canvas and by the 19 variant-picker checks (Dec 10). The manual Wi-Fi-off test in `MANUAL-OFFLINE-TEST.md` is still outstanding.
5. **End-to-end and simulation suites were not re-run after the December deploy.** Last results: `tests/e2e` 135 passing and `tests/framer-sim*` passing, both from November. Only `vitest` (110/110) was re-run, on 18 December 2026. *(Update, 19 Dec: still true; no suites were run on 19 December.)*
6. **One save per browser.** A cleared browser or expired session means a new identity, and the old save can no longer be reached. There is no account linking and no multi-save.
7. **The Supply Card Locked state can't be reached with live data** once the tutorial is finished. It is verified on the canvas and by tests only.
8. **Avery can never be "too intense"** (her range ends at 100). The reward is paid once per scenario, so later accepted looks show "0 coins · already rewarded".
9. **Product selection and try-on layers aren't saved by themselves.** Only the submitted result is. A tab closed before Submit loses the look.
10. **The published version is older than the branch.** On Dec 17, unpublished layout edits were made on pearl-glade: the full-screen Flagship Store with the `FlagshipCoverStage` override, the Customer Request layout fit, and the hairstyle placeholder outlines. These are **not** in published version `bf09e2ed8` (Dec 10), according to my records; publish status was not re-checked in this audit. None of these edits changed Convex calls: the live Convex call sites match the Dec 10 export. *Update, 19 Dec: two of the three edits are now in the repository: `framer-code/Overrides/FlagshipCoverStage.tsx` (new) and `framer-code/Components/AvatarPreview.tsx` (hairstyle outlines). The Customer Request layout fit is canvas-only, with no code. Publish status still wasn't re-checked, so the published prototype is still taken to be `bf09e2ed8`.*
11. **Placeholder avatar art.** The avatar shows a temporary preview until the pixel sprites are drawn.
12. **Desktop first.** Only Home has tablet and phone layouts. The tab title still reads "My Framer Site".

### 4.5 Links

| What | URL |
|---|---|
| Published prototype (pearl-glade branch preview, version `bf09e2ed8`) | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app |
| Published Component Library | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library |
| Outcome Card section | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#outcome-card |
| Supply Card section | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#supply-card |
| Framer editor, pearl-glade (needs project access) | https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=augiA20Il&branch=d6143lp1n |
| Component Library in the editor | https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=j8f1oseG5&branch=d6143lp1n |

| *Update, 19 Dec:* GitHub repository | https://github.com/jessicalabrache123/labrache-jessica-2026-fall-e1-glossier-play |
| *Update, 19 Dec:* Framer code snapshot (current editor branch) | `framer-code/`; see `framer-code/EXPORT-NOTES.md` |

Every page path and anchor is listed in `framer-exports/2026-12-10/SUBMISSION-REFERENCES.md`.

### 4.6 Suggested screenshots for Notion

**Use a fresh test player and a neutral display name. Crop out browser tabs, account avatars, and any player IDs or tokens shown in DevTools.**

1. **Authentication:**
   - DevTools → Application → Local Storage showing the key name `glossier-play:convex-auth:v1`, **with the value hidden or blurred** (it holds the tokens);
   - the Home screen's "Saved Game Found" dialog, which shows that a save can't be overwritten.
2. **Code evidence:**
   - `convex/model/players.ts` lines 49–96 (`findMine` / `ensureMine`), to show that identity comes from the token;
   - `convex/recommendations.ts` lines 73–158 and `convex/model/catalog.ts` lines 72–81 (the matching rule).
3. **The Convex dashboard (development deployment), Data tab:**
   - the table list, showing `customerAttempts`, `currencyTransactions`, `gameSaves`, and the empty `aiGenerations` / `aiFeedback`;
   - one `customerAttempts` row for your test player, showing `result`, `reason`, `rewardStatus`, with `playerId` cropped.
4. **The Convex dashboard, Functions tab:** the module list (players, profile, progress, recommendations, shop, garden, formulation, devTools). It shows there are no AI actions.
5. **Avatar Customization** before and after Save, with the "Avatar saved" confirmation; then the same look restored after a refresh.
6. **Customer Request** with the request accepted, and the Store Ledger tutorial status.
7. **Makeup Try-On** with a layer applied and the intensity slider, just before Submit.
8. **Outcome Card states, live:** Saving; Accepted with "25 coins saved to your ledger"; Rejected for each reason (wrong product, too intense, too subtle); and a repeat accepted look showing "0 coins · already rewarded".
9. **Outcome Card states in the Component Library** (`#outcome-card`): all four variants side by side, including **Failed**, because a live network failure isn't verified.
10. **Store Ledger:** balance, reward history, room unlock badges.
11. **Supplies Shop** *(early preview)*: Available, Not Enough Currency and Coming Soon cards, and the Supply Details "Not enough coins" state.
12. **Garden Studio** *(early preview)*: a plant at bloom, the harvested ingredient, and one Pigment Bench creation.
13. **Terminal:** `npx vitest run` showing "Tests 110 passed (110)".
14. **For Section 3:** a code search showing zero AI or model references, plus the `aiGenerations` / `aiFeedback` block in `convex/schema.ts` (lines 282–298) labelled "unused placeholder".
