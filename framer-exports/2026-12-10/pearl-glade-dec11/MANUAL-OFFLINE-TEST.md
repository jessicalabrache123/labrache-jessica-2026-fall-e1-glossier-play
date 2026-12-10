# Manual test: offline submission, Failed state and Try Saving Again

**Where:** the Framer editor Preview of pearl-glade, in Chrome, against Convex dev `enchanted-fennec-695`.
**Time:** about 10 minutes.
**What it proves:**
- A network failure shows **Failed**, not **Rejected**.
- No unconfirmed customer reaction or reward is shown.
- The recommendation is kept.
- **Try Saving Again** re-sends the same recommendation, with the same attempt key.
- No duplicate currency is paid, and the ledger stays accurate.

Write down each result as you go: Pass or Fail, plus anything odd.

---

## Step 0. Prepare (online)

1. In a terminal in the project folder, record the current state of the server:
   ```
   npx convex data customerAttempts --limit 3 --order desc
   npx convex data currencyTransactions --limit 3 --order desc
   ```
   Note the newest `attemptKey` in each list. Any rows above it later are new.
2. Open the Preview in Chrome:
   https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=augiA20Il&branch=d6143lp1n&view=preview
3. **Recommended: start a fresh game.** On a new game, Sophie's reward (25) has not been paid yet, so the test proves it is paid **once**.
   - Click **New Game**, save an avatar, then **Enter the Store**.
   - (Continuing the existing test player also works, but there the reward is already paid, so you'll only see "0 coins · already rewarded".)
4. Open the **Store Ledger** and note the **balance**. On a fresh game this is 0.
5. Open DevTools with **F12** (or Ctrl+Shift+I) and click the **Network** tab.
   - Find the throttling dropdown in the Network toolbar. It usually reads **No throttling**.
   - Leave it on No throttling for now.

## Step 1. Build a recommendation (still online)

1. Flagship Store → click the **Customer Service Bell** → **Accept** Sophie's request.
2. **Products** → **Cloud Paint** → **Select for Try-On**.
3. On Makeup Try-On, set the intensity to about **40**. That is inside Sophie's 15–66 range, so it would be accepted.
4. **Stop here. Do not click Submit yet.**

## Step 2. Go offline, then submit

1. In DevTools → Network, change **No throttling** to **Offline**.
2. Click **Submit Look** (or Finish, then Submit Look).
3. On /customer-outcome, watch the Outcome Card for about 5 seconds.

**Expected:**

| Check | Expected | Pass/Fail |
|---|---|---|
| Card state | Briefly **Saving** ("Saving your recommendation…"), then **Failed** | |
| Heading | "Couldn't save yet" | |
| Message | "Network error: couldn't reach Convex. Your recommendation is kept in this tab…" | |
| Look of the card | Dashed Taupe frame, **NOT SAVED** pill | |
| Rejected? | **No.** There is no reason pill and no "Too intense / Wrong product" text. | |
| Customer reaction | **None.** No Sophie dialogue, no "Sophie loves it!" | |
| Reward | **None shown.** No "coins saved to your ledger". | |
| Success / failure sections below | Hidden | |
| Buttons | **Try Saving Again** and **Choose Another Product** | |

**If the card goes straight to Accepted:** the Offline setting didn't apply to the Preview frame (Chrome sometimes treats the Preview as a separate frame).
- Go back to Try-On and click **Back to Try-On** / Try Again.
- Repeat Step 2, but turn off **Wi-Fi** (or unplug the network) instead of using DevTools.
- Note which method you used.

## Step 3. Stay offline for 30 seconds

Leave it offline and wait about **30 seconds**. RewardSync retries automatically after 2, 5, 10 and 30 seconds. Each retry fails.

| Check | Expected | Pass/Fail |
|---|---|---|
| Card | Stays **Failed**. It never turns into Rejected, and no reward appears. | |

Optional: click **Try Saving Again** while still offline. The card should briefly show Saving, then return to Failed. This is not a duplicate: nothing reached the server.

## Step 4. Reconnect and retry

1. In DevTools → Network, switch **Offline** back to **No throttling** (or turn Wi-Fi back on).
2. **Immediately** click **Try Saving Again**. Clicking within a few seconds makes your click the one that sends it, before the automatic retry does.

**Expected:**

| Check | Expected | Pass/Fail |
|---|---|---|
| Card | **Saving**, then **Accepted**: "Sophie loves it!" plus the Success dialogue | |
| Reward on a fresh game | "**25** coins saved to your ledger" | |
| Reward on the existing player | "0 coins · this request was already rewarded" | |

## Step 5. Check the recommendation was the same one, sent once

1. In the terminal, run the same commands as in Step 0:
   ```
   npx convex data customerAttempts --limit 3 --order desc
   npx convex data currencyTransactions --limit 3 --order desc
   ```

| Check | Expected | Pass/Fail |
|---|---|---|
| New `customerAttempts` rows | Exactly **one** row above the one you noted, with scenario `everyday-essentials`, product `cloud-paint`, `peakIntensity` ≈ 40, result `success` | |
| Same recommendation | The new row's `attemptKey` is `<submittedAt>:everyday-essentials:cloud-paint`, and its `submittedAt` equals the number at the start of the key. The time is when you clicked Submit (offline), **not** when you clicked Try Saving Again. That proves the original recommendation was re-sent rather than a new one. | |
| `currencyTransactions`, fresh game | Exactly **one** new `recommendationReward` row, amount **25** | |
| `currencyTransactions`, existing player | **No** new row | |

## Step 6. Check there's no duplicate on refresh, and the ledger is right

1. Reload the Preview. Use the ↻ in the Preview bar, which returns to the start page.
2. Go to the **Store Ledger**.
3. Re-run the two terminal commands.

| Check | Expected | Pass/Fail |
|---|---|---|
| Ledger balance, fresh game | Your Step 0 balance + **25**, exactly once | |
| Ledger balance, existing player | Unchanged from Step 0 | |
| Ledger history | Everyday Essentials listed **once** as rewarded | |
| Terminal | Still exactly one new attempt and at most one new reward row | |

## Optional Step 7. Reload while offline (the queue survives)

1. Repeat Steps 1 and 2 with a **new** look, for example Cloud Paint at 30.
2. While the card shows Failed and you're still offline, reload only the page:
   - right-click inside the Preview → Reload frame;
   - or navigate back to /customer-outcome.
3. Go online and wait up to 30 seconds without clicking anything.

**Expected:** the queued look is saved automatically, the card shows the verdict, and the server has exactly one new attempt for it. Because this is a second look for an already rewarded request, it pays 0 ("already-rewarded").

## Notes

- **Screenshots** show the test player's name. Save them outside the repository, the same as the earlier ones.
- **Leaving the dev data in place:** these rows are test data in the dev deployment. Nothing needs cleaning up.
- **If any check fails:** write down the step, what the card showed, and the terminal rows (redact the playerId if sharing), then stop.
