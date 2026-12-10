# Pre-merge inventory: pearl-glade → convex-phase-1 → experiments

Captured 2026-12-09 (inventories time-stamped 2026-12-10 06:0x UTC). Everything here was read-only, and no merge was run.

Files in this folder:
- `pearl-glade.json`, `convex-phase-1.json`, `experiments.json`: full inventories of each branch. Each covers code-file SHA-256 hashes, pages, every node (id, parent, path, type, property hash), components (variants and variables), CMS collections (fields and every item value), tokens, text styles, override and code-component assignments, lineage, and publishing URLs.
- `diff-convex-phase-1-to-pearl.json`: what merge 1 brings into convex-phase-1.
- `diff-experiments-to-convex-phase-1.json`: what convex-phase-1 already differs by from experiments.
- `diff-experiments-to-pearl.json`: what experiments will gain or lose after both merges.
- `APPENDIX-pearl-glade-inventory.md`: the target inventory. It lists every code file, CMS collection and field, component, Component Library anchor, Design showcase, page, and override assignment.

## 1. Branch state

| Branch | ID | Base | Downstream branches | Code files | Nodes | CMS collections |
|---|---|---|---|---|---|---|
| experiments | ww8aowgon | frosted-meadow f1uph0oz2 | convex-phase-1 only | 44 | 1343 | 6 |
| convex-phase-1 | ziv5e9w5c | experiments | pearl-glade only | 67 | 1485 | 8 |
| pearl-glade | d6143lp1n | convex-phase-1 | none | 68 | 1666 | 8 |

- All branches: main, indigo-slope (qciag7mjg), frosted-meadow, experiments, convex-phase-1, do-not-merge (co2mf42bt), pearl-glade. The three merge-test branches are deleted. No other branch sits under experiments, convex-phase-1 or pearl-glade, so **nothing blocks either merge**.
- experiments preview: https://forgiving-humor-022450--experiments-ww8aowgon.framer.app. Publishing reports 26 unpublished changes on experiments. Nothing was published.
- convex-phase-1 and pearl-glade have no branch preview URL.

## 2. New edits on the target branches since the previous audit

- **experiments: no new edits.** Compared with this morning's export (`../experiments/inventory.json`, 05:48 UTC), the following are identical:
  - all 44 code-file hashes;
  - every CMS field and item value;
  - all 8 components (variants and variables);
  - all 329 override and instance assignments;
  - pages, tokens and text styles.
- **convex-phase-1: no new code edits.** All 67 code-file hashes match the Phase 0 baseline in `framer-code/`. Its canvas differences from experiments are the known Convex work (section 4).
- **pearl-glade:** code is identical to this morning's export. The only canvas changes since then are the two restored Design showcases.

## 3. Merge 1: pearl-glade → convex-phase-1

Run from convex-phase-1 with `tree.mergeBranch("d6143lp1n")`. Afterwards, pearl-glade is deleted and convex-phase-1 has no downstream branch.

**Additions**
- Code: `Overrides/AvatarOverrides.tsx` (withConvexAvatarSave).
- Avatar Creator section ARAF9sklw (instance ijyfTeaRK, AvatarCreator qh4kmJc + withConvexAvatarSave) on /avatar-customization.
- Outcome Card component PZg0kdHyX:
  - variants: Accepted Ck4hS5qiy, Rejected IMsElgEmj, Saving GexPO3q9k, Failed zufGsGhBP;
  - 13 properties, including the On Primary Click and On Secondary Click events;
  - Component Library section fky8y0Z7r.
- Supply Card:
  - new variants Locked GdfbtbmOS, Not Enough Currency nTG4iKLia and Coming Soon pHPwmlBMx;
  - Status Note property and State Pill IuFpK_or0;
  - 3 new Component Library examples (ViFbnbIY2, DiJpXp_bQ, frE2w78yu).
- Pill Muted variant rKOS01ApO.
- Click events: Button hUnhLXbjn, Hotspot Zn3StDBsB.
- Customer Scenarios fields:
  - Minimum Intensity yDZppLd_8;
  - Wrong Product Message eJpZZcS9R;
  - Too Intense Message c0ZCLqpDT;
  - Too Subtle Message MVOqcw4Zh;
  - values for all 3 scenarios (12 values).
- Design page: Pixel Window (original) K7m0axDR_ and Title Menu (original) wpRnad_38, which holds the wide and stacked/phone examples.

**Modifications**
- `Game/PlayerProfile.tsx`: avatar adapter with headwear. It falls back to the 4-field save on the current server.
- Supply Card variant "Supply Card" renamed "Available". The id sOJlKhZnT is unchanged, so existing instances are unaffected.
- Button and Hotspot variants: Click event wiring. The Disabled Button has its tap cleared.

**Deletions**
- "Coming Soon (temporary placeholder)" HtwdiF_ks on /avatar-customization, including its Pixel Window and Back to Title instances.

**Conflicts:** none expected. convex-phase-1 has no edits of its own that pearl-glade does not also carry.

## 4. Merge 2: convex-phase-1 (now containing pearl-glade) → experiments

Run from experiments with `tree.mergeBranch("ziv5e9w5c")`. Afterwards, convex-phase-1 is deleted and experiments keeps id ww8aowgon. In total, experiments gains or loses:
- code files: +24 new, 16 replaced;
- nodes: +355, −32, 42 property changes;
- assignments: +102, −10.

**Additions**
- 24 code files:
  - the Convex layer: ConvexConnection, PlayerProfile, ProgressSync, RewardSync, TitleStatus, GameSettings;
  - TitleMenu.tsx Q8hQo0Y, TitleOverrides, PixelWindow.tsx;
  - formulation and ingredients: Formulation, Ingredients, FormulationStation, IngredientInventory, CreationCollection, ShadeSwatch;
  - status and tools: ConvexStatus, ProgressStatus, StatusCard, TestingTools, DevTools;
  - ChoiceTile, ConfirmPrompt, InventoryRow, AvatarOverrides.
- Page /convex-check DQcCM95gn.
- CMS collections Ingredients KEcwIPeB_ (1 item) and Formulas DhPlkRRiZ (8 items).
- The Convex Home: Title Screen A3kYjnjao, Tablet KXp2Gw5MX, Phone pqwvdFqKt. It keeps the visual design, logo float, New Game, Continue Game and the confirm dialog.
- Restored Avatar Creator ARAF9sklw.
- Existing convex-phase-1 sections:
  - Store Ledger: Ingredients, Your Creations, Saved Recommendations;
  - Garden Studio: Pigment Floor, Ingredients sidebar, Ingredients and Formulas data lists.
- Design showcases:
  - Convex Status, Progress Status, Inventory Row, Ingredient Inventory, Status Card, Testing Tools, Shade Swatch, Choice Tile, Confirm Prompt, Formulation Station, Creation Collection;
  - Pixel Window PLJZhnWXL and Title Menu mgknn00M_ (Convex versions);
  - Pixel Window (original) K7m0axDR_ and Title Menu (original) wpRnad_38.
- Everything from merge 1 (Outcome Card, Supply Card variants, Pill Muted, Click events, Customer Scenarios fields).

**Modifications**
- 16 code files get their newer convex-phase-1 versions. experiments has no newer code changes of its own (verified in the earlier audit, and nothing changed since):
  - GardenGuide, GardenPlot, GardenSupplies, LedgerBalance;
  - ProgressPreview, RecommendationHistory, ShopPurse, SupplyInventory, SupplyPurchase;
  - GardenStudio, StoreProgress, SuppliesShop;
  - CustomerOutcome, CustomerRequest, Flagship and GardenStudio overrides.
- 15 canvas nodes that convex-phase-1 edited for Convex: Data Source badges, notes, room entrances, Recommendation History instances and the Saved To Account value.

**Deletions (approved replacements)**
- The experiments Home title screen: xWNcxvVfQ, Tablet a9JhXxru7 and Phone Pv8XXI7BJ, with the TitleMenu_1 instances and withTitleLogoFloat overrides. The Convex Home replaces them.
- Avatar Creator (Stage 1) MEfpKSNAo (instance RiA_ePxtC). ARAF9sklw replaces it, using the same AvatarCreator code plus the Convex save.
- The Design showcases LRfZDCOVq (Pixel Window) and y6NMp9Sju (Title Menu). They were restored as K7m0axDR_ and wpRnad_38, which have **new node ids**. Any Notion link that points at the old node ids will need updating.

**Points for your review (incoming always wins, with no prompt)**
1. **Rooms → Garden Studio, "What players can do there"** (item JqDgfMnDP). The experiments sentence "A makeup formulation station is planned for future gameplay…" becomes the existing convex-phase-1 text: "At the Pigment Bench, players use harvested Botanical Pigment to formulate their own cheek and lip tints and save them to their collection." This is existing convex-phase-1 content, not new Garden Studio work. If you prefer the experiments wording, it can be set back after the merge.
2. The Garden Studio Pigment Floor and the Formulas and Ingredients collections come along as they are on convex-phase-1. Nothing is expanded.
3. The four `_1` duplicate code files (PixelWindow_1, TitleMenu_1, GameSettings_1, TitleOverrides_1) remain, as instructed. TitleMenu_1 and PixelWindow_1 are still used by the restored Design showcases.

## 5. Merge-day order and checks (not executed)

1. Wait for your confirmation that the backups are complete.
2. Check `listBranches()`: experiments → convex-phase-1 → pearl-glade must be the only chain under experiments. If any auto-created child branch has appeared, stop and report it before continuing.
3. Switch to convex-phase-1, then run `mergeBranch("d6143lp1n")`. Re-inventory convex-phase-1; it must equal `pearl-glade.json`.
4. Switch to experiments, then run `mergeBranch("ziv5e9w5c")`. Re-inventory experiments.
5. Diff the result against `pearl-glade.json` (section 7). Report before any further edit.

## 6. Duplicate-project checklist (for your backup)

Do not assume that duplicating the project copies every branch. In the duplicate, check the following.
- [ ] Which branches exist? The ones needed are **experiments**, **convex-phase-1** and **pearl-glade**; main, frosted-meadow, indigo-slope and do-not-merge are nice to have. If only the main branch was copied, the duplicate is **not** a backup of this work. In that case, rely on Framer version history and these exports.
- [ ] On each copied branch, open Assets → Code and count the files: experiments 44, convex-phase-1 67, pearl-glade 68.
- [ ] Count the CMS collections: experiments 6; convex-phase-1 and pearl-glade 8 (including Ingredients and Formulas). Open Customer Scenarios on pearl-glade: it should have 16 fields, including Minimum Intensity and the three rejection messages, with values filled for Sophie, Avery and Camille.
- [ ] Components on pearl-glade: Outcome Card (4 variants) and Supply Card (Available, Locked, Not Enough Currency, Coming Soon). Pill should have a Muted variant.
- [ ] Pages: 15 on pearl-glade, including /convex-check.
- [ ] /component-library on pearl-glade: 31 sections (the 30 original anchors plus Outcome Card).
- [ ] /avatar-customization on pearl-glade shows the Avatar Creator, not Coming Soon.
- [ ] Note the duplicate's own project URL. Its branch ids will differ, and so will its preview URL. The forgiving-humor-022450 preview addresses belong to the original project only.
- [ ] Spot-check one code file (e.g. `Game/ConvexConnection.tsx`) against `../pearl-glade/code/`.

Other backups already in place:
- local exports `../experiments/` and `../pearl-glade/` (hash-verified code);
- these inventories;
- Desktop/glossier-play-backups (zip, git bundle, Framer checkpoint notes);
- Framer version history.

## 7. Post-merge verification plan (experiments)

experiments must satisfy all of the following. Each is checked by re-running the inventory program and diffing it against `pearl-glade.json`. Expected result: no added or removed files, nodes, fields, items, variants, variables or assignments.
- [ ] Branch id is **ww8aowgon**, and the preview **https://forgiving-humor-022450--experiments-ww8aowgon.framer.app** is still listed in publishing.
- [ ] Original design system: tokens and text styles are unchanged (identical on all three branches today).
- [ ] Convex Home: A3kYjnjao, KXp2Gw5MX and pqwvdFqKt, with New Game, Continue Game and the confirm dialog. You check this in Preview.
- [ ] Complete Avatar Creator ARAF9sklw, with withConvexAvatarSave, and all gameplay pages: flagship-store, customer-request, products, makeup-try-on, customer-outcome, store-ledger, supplies-shop, garden-studio.
- [ ] All 8 CMS collections. Customer Scenarios has 16 fields, including the 4 new fields and their 12 values. Dialogue text matches the appendix.
- [ ] Outcome Card has 4 variants. Supply Card has 4 variants plus the Status Note property.
- [ ] Button Click and Hotspot Click events exist. Pill has the Muted variant.
- [ ] Design page:
  - the 3 restored showcase examples (Pixel Window; Title Menu wide; Title Menu stacked, phone);
  - all Convex showcases;
  - the Supply Card examples.
- [ ] /component-library has all 30 original anchors plus Outcome Card, with the Supply Card examples.
- [ ] 68 code files, hash-identical to `pearl-glade.json`. All override assignments are present (listed in the appendix).
- [ ] Convex integrations work in Preview: the anonymous session, Continue detection, avatar save and progress save.
- [ ] `listBranches()` shows no pearl-glade or convex-phase-1, and no unexpected new branch.

## 8. Convex avatar backend (kept local; check before the coordinated deployment)

These checks run against Convex dev once you approve the deployment. Nothing has been deployed.
- [ ] All six fields are stored: skinTone, hairstyle, hairColor, outfit, headwear and headwearColor. This is covered locally by the test "avatar keeps headwear apart from the hairstyle".
- [ ] Older avatars without headwear still load, returning headwear and headwearColor as null. Covered locally.
- [ ] Headwear persists after a page refresh and after Continue Game. Manual check in Preview after the deployment.
- [ ] Identity comes from anonymous sign-in. Calls from signed-out users are rejected (covered locally). The client never sends a player id.
- [ ] A failed save keeps the player's choices on screen, and the Failed state is shown. Manual check, with the network offline.
