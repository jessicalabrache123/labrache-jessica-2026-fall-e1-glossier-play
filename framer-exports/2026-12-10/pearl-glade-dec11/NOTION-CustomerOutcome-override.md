# How the Customer Outcome override works

**File:** Framer code file `Overrides/CustomerOutcomeOverrides.tsx` on branch pearl-glade.
- SHA-256 (first 16): `2dd5412b6f7c7f25`.
- A byte-identical local copy is in `framer-exports/2026-12-10/pearl-glade-dec11/code/Overrides/`.

**Override:** `withOutcomeCard`, applied to the Outcome Card instance (ALaCevXwx) on `/customer-outcome`.

**Line numbers** refer to that exact file, checked against the source after the final edit on 2026-12-10. Supporting files:
- `Game/RewardSync.tsx`: `eb3c2fbda9656cee`;
- `convex/recommendations.ts`: as deployed to the dev deployment on 2026-12-10.

## 1. Who does what

| Part | Where it lives | What it decides |
|---|---|---|
| **Outcome Card** (canvas component) | Framer component `Outcome Card`, with variants Accepted, Rejected, Saving and Failed | All layout, pixel-art styling and text slots: heading, customer name, dialogue, reason pill, reward, status message, two buttons. **It contains no logic.** |
| **withOutcomeCard** (this override) | `CustomerOutcomeOverrides.tsx`, lines 414–543 | Which variant to show, plus the text, links and click actions that go into the card's properties. **It builds no layout.** |
| **RewardSync** | `Game/RewardSync.tsx` | Sends the submission to Convex, retries when offline, and remembers the server's answer per attempt key. |
| **Convex server** | `convex/recommendations.ts` and `convex/model/catalog.ts` | The trusted verdict: success or failure, the rejection reason, and whether a reward is paid (at most once per request). |

The card can't decide anything. The override can't change what the server said, and the browser can't pay itself coins.

The page's secondary **Outcome Report** panel stays factual: product, intensity and the request's range. Its "Why it was declined" box is switched off on this page with its **Declined reasons** control, so the reason appears only once, on the card. The old Customer Response block is hidden, not deleted.

## 2. The data flow, in order

1. The player submits a look on Makeup Try-On. The page stores the session: scenario, product, layer intensities and `submittedAt`.
2. On `/customer-outcome`, `withOutcomeGate` (lines 112–117) sends **only the submission** to Convex through `submitRecommendationToConvex`.
3. RewardSync turns the submission into an **attempt key**, `submittedAt:scenario:product`.
   - It queues the submission and calls `recommendations:submitRecommendation`.
   - It stores the reply in `results[attemptKey]`.
   - `withReason` (RewardSync line 43, used at line 355) keeps the server's `reason` on the way in.
4. The server re-checks the look against its own catalogue, in this order: **wrong product**, then **too intense**, then **too subtle**. Boundaries are inclusive, and the strongest layer counts.
   - It records the attempt once.
   - It pays the scenario's reward only if this is the accepted request and it hasn't been paid before.
5. `withOutcomeCard` re-renders whenever the outcome store or RewardSync changes. It looks up `results[attemptKey]` and picks the variant.

## 3. Line by line

### What it reads (lines 414–436)

- **Line 414.** `withOutcomeCard(Component)` is a Framer override: a function that receives the canvas component and returns a wrapped version.
  - **Line 415:** `forwardRef` passes Framer's ref through, so the canvas layer behaves normally.
- **Line 416.** `useLocalRef` keeps a handle to the card's DOM element. It's needed to find the surrounding CMS item.
- **Line 417.** `useOutcome()` reads the outcome store: whether the session is ready, which scenario and product were submitted, and the layers.
- **Line 418.** `useRewardSync()` reads the save state:
  - `phase`: saving, offline, error, local-only…;
  - `pendingKeys`: submissions not yet confirmed;
  - `results`: server answers by attempt key.
- **Line 419.** `dialogue` holds this scenario's CMS text once it has been read.
- **Line 420.** `lastAction` remembers when a card button last ran its action (see lines 511–517).
- **Lines 423–436** run once, after the card appears.
  - **Line 425:** finds the enclosing Customer Scenarios item (`data-framer-name="Outcome"`).
  - **Line 427:** finds the page's own Customer Name. It skips the card's internal "Customer Name" layer, which only holds sample text.
  - **Lines 430–434:** read the **hidden text layers** inside that item's "Scenario Data" frame. Each one is bound to a CMS field: Success Message, Failure Message, Wrong Product Message, Too Intense Message and Too Subtle Message.

  This is how CMS text reaches code in Framer: bind a hidden text layer, then read it by name.

### How it receives the server result and picks the variant

- **Line 439.** On the canvas, in thumbnails, or before a session exists, it returns the card **unchanged**, so designers see the designed default.
- **Lines 441–446.** In Preview and on the live site (`savedMode()` is true), `outcomeCardState` decides. With Convex switched off, the page's own evaluation is the fallback.
- **`outcomeCardState`, lines 357–367.** This is the core decision, and the order matters.
  1. **Line 358:** `savedAttemptFor` (lines 334–337) rebuilds the **same attempt key** the gate sent (`submissionOf`, lines 327–331) and looks it up in `sync.results`.
  2. **Line 359:** if the server has answered, its answer wins. `success` gives **Accepted**, and `failure` gives **Rejected** with the server's `reason`. A saved answer beats any later network problem.
  3. **Line 363:** `local-only` gives **Failed** with no retry. This is a tab with older progress that isn't linked to the account; sending would mean an unverified reward.
  4. **Line 364:** offline while **this** look is still queued gives **Failed**, with a retry.
  5. **Line 365:** the server refused the request (`error`, such as an auth problem or a full queue) gives **Failed**, with a retry.
  6. **Line 366:** anything else (just sent, or waiting for progress to save first) gives **Saving**.

**Rejected versus Failed.**
- Rejected: the customer said no, and the server recorded it.
- Failed: a technical problem. Nothing was confirmed, so no verdict is shown.

### How it passes dialogue and reward

- **Lines 448–450.** The customer's name and first name come from the CMS. `reasonMessage` is the CMS message for the server's reason, for example Too Subtle Message when `reason === "too_subtle"`.
- **Lines 452–460.** The reward amount and wording come **only** from the server attempt (`rewardAmount`, `rewardStatus`). The page never calculates a reward.
  - `rewarded`: "coins saved to your ledger".
  - `already-rewarded`: 0, "this request was already rewarded".
  - `not-accepted`: 0, "not your accepted request".
- **Lines 463–508.** One property set per variant, using the card's own property names (`heading`, `customerDialogue`, `reasonLabel`, `rewardAmount`…).
  - **Accepted (464–476):** the Success Message as dialogue and the server's reward. Buttons: View Store Ledger and Continue to Flagship Store.
  - **Rejected (477–490):**
    - The reason label: line 480, using `REASON_LABEL` at line 392.
    - The reason's CMS message (line 479). If that is empty, the general Failure Message is used.
    - Buttons: Try Again (same product, fresh face, no penalty) and Choose Another Product.
  - **Saving (491–494):** a status line only. The designed Saving variant has no buttons.
  - **Failed (495–507):** the technical problem, plus "Try Saving Again", or "Back to Try-On" for an unlinked tab.
- **Links (lines 370–375).** These are Framer page ids (`{ webPageId }`), so navigation works like any canvas link.

### How the clicks reach the override (lines 510–541)

- **Line 510.** Separates the two click actions from the card properties.
- **Lines 511–519.** `once` wraps each action so a single click runs it **once**, even if both routes below catch the same click (800 ms guard, using `lastAction` from line 420).
- **Lines 521–526.** Render the **same canvas component** with `variant={card.variant}`, the customer name and the variant's properties.
- **Lines 528–531.** The card's own events, **On Primary Click** and **On Secondary Click**. They are passed under both their readable names and their variable ids (`gOQ2mawId`, `A6SZAPvGN`). Inside the card, each Button's Click event triggers them, so the override never edits the buttons.
- **Lines 533–539.** A safety net. If a click lands on the card's "Primary Action" or "Secondary Action" layer, the same action runs before the button's link navigates. This keeps the tidy-up working even if Framer passes the event under a different name.
- **Tidy-up actions** (lines 257–288):
  - `prepareRetryLook`: same product, clean face;
  - `prepareChooseAnotherProduct`;
  - `prepareLeaveOutcome`.

  Each clears the finished look, so the next visit starts fresh.

### Saving, failure, and how retrying avoids a duplicate reward

- **Saving** is shown from submission until the server's answer is stored under this attempt key.
- **Failure:** when offline, RewardSync retries automatically after 2, 5, 10 and 30 seconds (`RETRY_MS`, RewardSync line 27). The queue survives a reload, because it is kept in sessionStorage.
- **Try Saving Again** (line 501) calls `retryRecommendation` (RewardSync line 376).
  - It does nothing if the answer has already arrived.
  - If the look is still queued, it sends now.
  - Otherwise it submits again with the **same** scenario, product, intensities and `submittedAt`, so the **attempt key is identical**.
- **No double payment.** The server looks up `(player, attemptKey)` before doing anything (`convex/recommendations.ts`, lines 93–98).
  - A repeat returns the **original** attempt, with `duplicate: true`, and pays nothing.
  - A reward lost in transit is still safe. If the server paid but the reply never arrived, the retry gets back the original "rewarded" attempt instead of a second payment.
  - This is covered by the server test "same submission repeated (refresh / retry) is recorded and paid once". On 2026-12-10, reopening the outcome page in Preview also added no new attempt row.
- A **new** look (Try Again, then submit) has a new `submittedAt`, so it gets a new key. Even so, the server pays each request at most once (`already-rewarded`).

## 4. Supporting change: success and failure sections follow the server

`withShowOnSuccess` and `withShowOnFailure` (lines 139–158) show their sections based on the **server's** saved result in Preview, not the page's own calculation. While the result is saving or has failed, both are hidden and the Outcome Card explains why.
