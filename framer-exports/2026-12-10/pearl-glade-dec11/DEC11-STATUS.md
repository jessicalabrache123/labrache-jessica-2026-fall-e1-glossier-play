# December 11 requirements: status on pearl-glade (2026-12-10, after deploy and testing)

Everything below is on Framer branch **pearl-glade (d6143lp1n)**:
- No merges, no branch deletions, **nothing published**.
- experiments, convex-phase-1, main and do-not-merge were not modified.
- Every Framer write was checked: the active branch stayed pearl-glade, and no child branch was created.

## 1. What changed

### Code (hash-verified: each live Framer file equals the copy in `code/`)

| File | SHA-256 (first 16) | Change |
|---|---|---|
| `Game/RewardSync.tsx` | eb3c2fbda9656cee | Keeps the server's `reason`. `retryRecommendation()` re-sends with the same attempt key. |
| `Game/CustomerOutcome.tsx` | 5717580c067d2f42 | The client check matches the server: Minimum Intensity, order wrong → intense → subtle, peak rounded. |
| `Overrides/CustomerOutcomeOverrides.tsx` | 2dd5412b6f7c7f25 | `withOutcomeCard`, plus a click-capture fallback so each card button runs its tidy-up action exactly once. Success and failure sections follow the server result. |
| `Overrides/SuppliesShopOverrides.tsx` | ad58f608ce5425c8 | `withSupplyCard` picks the Supply Card variant and its Status Note. |
| `Components/OutcomeReport.tsx` | f2d863fd0886554f | New **Declined reasons** control (default on). It is off on /customer-outcome, so the reason appears only on the card. |
| `Components/PixelButton.tsx` | f76fcb4b241a1baf | Internal links navigate through Framer's router. This fixes the 404 on **New Game** in the editor Preview. Plain links stay as a fallback. |
| `Overrides/TryOnRoute.tsx` | 75489c0d68c46db5 | A fresh Select for Try-On wins over an old `?product=` left in the Preview address. This fixes Try-On keeping the previous product. |
| `Components/AvatarCreator.tsx` | 561fe0aff18ecdc4 | Optional `initialDraft` prop (starting name and look). No visual change. |
| `Overrides/AvatarOverrides.tsx` | d576274ac81e83cb | Loads the saved profile and opens the creator with the saved name and look. This fixes the creator showing defaults after Continue Game or a refresh. |

### Canvas, /customer-outcome

- **Outcome Card instance ALaCevXwx**, with override `withOutcomeCard`. The card is the primary source of:
  - the dialogue and the verdict (Accepted or Rejected);
  - the reason and the confirmed reward;
  - the saving and failure states;
  - the next actions.
- **Hidden data layers** in "Scenario Data", bound to CMS fields:
  - BGDI7f4A5;
  - qAK_2Kfvi;
  - AoN8qmnXA;
  - ANjvwR9s2;
  - NKJU8bz0Y;
  - gPEm4NfkB.
- **Hidden, not deleted.** Re-enable any of them with the eye icon.

  | Layer | Id |
  |---|---|
  | Customer Response | X5EadIj54 |
  | Success Badge | QL7j9bFRO |
  | Failure Badge | PYuZSkolR |
  | Reward Preview | dIop0rH7K |
  | Try Again | M0LOW7kOX |
  | Success Heading | TNG_bHeu0 |
  | Failure Heading | JCHfs2eK_ |

- **Outcome Report DBvLwJznx** stays visible as the secondary factual panel: the product, the intensity, and the request's range. Its **Declined reasons** control is off.
- The existing Outcome Card design was not changed.

## 2. Convex dev deployment (done 2026-12-10)

**Pre-deploy checks**
- Target confirmed: `dev:enchanted-fennec-695`. No `--prod`.
- Backup: `Desktop/glossier-play-backups/convex-dev-export-2026-12-10-predeploy.zip` (25 tables, outside the repo).
- `tsc` clean and 110/110 tests before the deploy.

**Deploy**
- `npx convex dev --once` printed "Convex functions ready".
- `catalog:importScenarios`: the three scenarios were updated, and `notInImport` was empty.

**Verified with `catalog:listScenarios`:**

| Scenario | Range | Reward |
|---|---|---|
| Everyday Essentials (Sophie) | 15–66 | 25 |
| Colorful Confidence (Avery) | 67–100 | 35 |
| Effortless Elegance (Camille) | 34–75 | 40 |

Product lists match the CMS exactly, and every reason message is filled in.

### Previews affected by the shared dev deployment (not modified, as instructed)

| Preview | Status for the walkthrough |
|---|---|
| **convex-phase-1** (editor Preview only) | **Do not use.** It runs the old client: no minimum check and no reasons. Too-subtle looks show "accepted" on the page while the server pays 0. |
| experiments (forgiving-humor-022450--experiments-ww8aowgon.framer.app) | Unaffected: it has no Convex code. |
| Production site (forgiving-humor-022450.framer.app) | Unaffected: no Convex code. |
| main, do-not-merge, indigo-slope, frosted-meadow | Unaffected: no Convex code. |
| Local harnesses (`tests/framer-sim*`, `tests/e2e`) | Also use dev. |

## 3. Test results

### In the browser: the Framer editor Preview of pearl-glade, against the deployed dev server

| # | Test | Result |
|---|---|---|
| 1 | New Game → Avatar Customization | **Pass**, after the PixelButton fix (it was a 404). |
| 1 | Anonymous sign-in. Avatar: Medium skin, Headscarf, Lavender, a test name. Save. | **Pass.** "Avatar saved". The server row has the name, `headwear: headscarf` and `headwearColor: lavender`. |
| 1 | Enter the Store → Flagship → Customer Service Bell **Hotspot** → Customer Request → accept Sophie → Products → Cloud Paint → Try-On at 50 → Submit | **Pass.** The card shows **Saving**, then **Accepted**: "Sophie loves it!", the Success dialogue, "25 coins saved to your ledger". |
| 2 | View Store Ledger | **Pass.** Balance 25, Everyday Essentials +25, tutorial complete, Garden Studio and Supplies Shop unlocked. |
| 4 | Wrong product (Futuredew at 50) | **Pass.** **Rejected**: "Wrong product", the Wrong Product Message, 0 coins. |
| 5 | Too intense (Cloud Paint at **67**) | **Pass.** Rejected, "Too intense", the Too Intense Message. |
| 6 | Too subtle (Cloud Paint at **14**) | **Pass.** Rejected, "Too subtle", the Too Subtle Message. |
| 6 | Boundaries **15** and **66** | **Pass.** Both Accepted: "0 coins · this request was already rewarded". |
| 7 | Rejected → Try Again / Choose Another Product | **Pass.** Try Again: Try-On with the same product, fresh look, slider reset. Choose Another Product: Products. |
| 3 | Reopen /customer-outcome after a submission (page reload) | **Pass.** Still Accepted, and the server gained **no** extra attempt row. |
| 11 | Ledger accuracy after everything | **Pass.** On the server: 6 attempts (1 rewarded at 25, 2 already-rewarded at 0, 3 failed with reasons). Earned 25 − spent 18 = balance **7**. |
| 12 | Continue Game | **Pass.** It opens the Flagship Store with the saved rooms unlocked. |
| 12 | Reopen Avatar Customization | **Pass after the fix.** It was failing (defaults shown); now the saved name, skin, headscarf, colour, hair and outfit are restored. |
| 13 | Supply Card: Available and Coming Soon | **Pass.** Gardening items Available; Formulation and Merchandise items Coming Soon. |
| 13 | Supply Card: Not Enough Currency | **Pass.** After buying the seed packet (10) and the pot (8), the balance is 7. The cards show "Need 3 / 1 / 5 more coins" and NOT ENOUGH COINS. |
| 13 | Supply Card: Locked | **Not reachable with live data.** No current supply is locked for a player who finished the tutorial. Verified on the canvas (variant GdfbtbmOS) and by the local variant-picker tests. |
| 14 | Buttons and Hotspots on the path | **Pass.** Title buttons, Enter the Store, Bell Hotspot, shelf Hotspot → Supplies Shop, card buttons, Back links, Around-the-store buttons. |
| 8–10 | Offline: Failed, then Try Saving Again; reload while offline | **Manual.** The Chrome extension can't switch DevTools to Offline. See §4. |

### Local checks

- `npx tsc --noEmit -p convex` is clean. `npx vitest run convex`: **110/110**, including:
  - "same submission repeated (refresh / retry) is recorded and paid once";
  - the per-customer boundary tests.
- **Client rule against server rule:** 27,027 cases, **0 mismatches**.
- **Variant pickers:** 19/19. These cover:
  - Outcome Card: saving, offline, refused, unlinked, success, already-rewarded, each reason, an old server, and a saved result after offline;
  - Supply Card: enough coins, exact amount, too expensive, locked, coming soon, loading, canvas.
- The changed Framer files type-check (against React and Framer stubs). The only errors come from the stubs themselves, in code that wasn't changed.

## 4. Manual tests: technical failure and retry

Use the editor Preview of pearl-glade in Chrome. Open DevTools (F12), go to the **Network** tab, and use the throttling menu ("No throttling" → **Offline**).

| Steps | Expected |
|---|---|
| a. Accept Sophie's request, pick Cloud Paint, apply at about 40, then Finish. **Set Offline**, then Submit Look. | The card shows **Saving** for a moment, then **Failed**: "Couldn't save yet", "You're offline… Your look is kept in this tab.", and buttons **Try Saving Again** and Choose Another Product. Not Rejected, no coins. |
| b. Set **No throttling** (online). Wait up to 30 s, or click **Try Saving Again**. | The card shows Saving, then the real verdict (Accepted, already rewarded, 0 coins). |
| c. Store Ledger, plus `npx convex data customerAttempts` | Exactly **one** new attempt for that look. The balance is unchanged (the request was already paid). |
| d. Repeat a, then **reload the Preview while still Offline**, then go online. | The queued look is sent automatically after reconnecting. There is still exactly one new attempt. |

## 5. Visual review (screenshots saved locally, not committed)

The screenshots show the test player's name, so they stay out of git. They are in `%TEMP%\claude-chrome-screenshots-ox1h67\`:
- Outcome Card **Accepted / Rejected / Saving / Failed** (Component Library canvas): `screenshot-1796897734829-25.png`.
- Live **Rejected**:
  - wrong product: `screenshot-1796896897433-8.jpg`;
  - too intense: `-1796897048661-10.jpg`;
  - too subtle: `-1796897078837-11.jpg`.
- Live **Accepted at the 66 boundary**: `screenshot-1796897402037-20.jpg`.
- Supply Card:
  - all four variants (canvas): `screenshot-1796897312716-16.png`;
  - live Available: `-1796897139341-12.jpg`;
  - live Coming Soon: `-1796897139342-13.jpg`;
  - live Not Enough Currency: `-1796897186310-15.jpg`.
- Complete **Avatar Creator** (restored saved look): `screenshot-1796897640626-21.jpg`, `-1796897640628-23.jpg`.
- Populated **Store Ledger**: `screenshot-1796897333938-17.jpg`, `-1796897333938-18.jpg`.

## 6. Known limitations

- The avatar preview is the "Temporary Preview" placeholder until the pixel art is drawn.
- In the editor **Preview** of /component-library, the Supply Card showcase renders all four instances as the base layout. The canvas shows them correctly, and so does the live Supplies Shop. This is most likely a stale compiled module in the Preview, like the Outcome Card module URL.
- In the Supplies Shop **Supply Details** panel, the status pill reads "AVAILABLE" when you can't afford the item. Its purchase button correctly says "Not enough coins". The panel is not part of this change.
- The Outcome Card module URL from `api.components.url` points at an older compile without the events. It refreshes when the project is published.
- Avery cannot be too intense: her range ends at 100.

## 7. Links for Notion

**Branch editor:** https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=augiA20Il&branch=d6143lp1n

**Component Library:** page `/component-library` (node j8f1oseG5).
- Outcome Card section: fky8y0Z7r.
- Supply Card examples: prxJV2Nfv.
- Direct link: https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=j8f1oseG5&branch=d6143lp1n

**Versioned component module URLs** (`api.components.url`, 2026-12-10). The `@…` version changes whenever a component is edited, so replace older links in Notion with these:

| Component | Module URL |
|---|---|
| Outcome Card | https://framer.com/m/Outcome-Card-b4BrdogMCB6T.js@beTRnuevCmLcn6bJ5u6I (older compile, see §6) |
| Supply Card | https://framer.com/m/Supply-Card-HPzOVnEuCr8C.js@y27yN8A5OXpMBF1wuXlv |
| Button | https://framer.com/m/Button-88UT2J.js@oKH9CaSyaBP6md8Jzp2i |
| Hotspot | https://framer.com/m/Hotspot-5EttcW.js@nO7rXFscjMjF2EiplnHd |
| Pill | https://framer.com/m/Pill-Tsbm6K.js@cP6HtUyXm4uQQaNLBUB8 |
