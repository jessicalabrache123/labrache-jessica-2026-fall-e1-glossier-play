# framer-code/: Framer code snapshot

This folder holds a copy of every code file (code components, game logic and code overrides) in the Glossier Play Framer project. It is a **reference copy**. The Framer project is still the working source: editing these files doesn't change the game.

## This snapshot

| Item | Value |
|---|---|
| Export date | 2026-12-19 |
| Source project | Framer project `gh0gLE8NBPwQGP1exl7K` ("Glossier Play") |
| Source branch | **pearl-glade** (`d6143lp1n`). Its upstream chain: convex-phase-1 → experiments → frosted-meadow → main. |
| Branch last edited | 2026-12-17 10:23 UTC |
| File count | **70** `.tsx` files: 38 in `Components/`, 18 in `Game/`, 14 in `Overrides/` |
| Method | Read-only. Every file's SHA-256 was read through the Framer API and compared with the local copies. 68 files matched byte-for-byte a file already in this repository; the other 2 were read from Framer (marked ★ below). Every file in this folder matches the live branch; check with `sha256sum -c MANIFEST.sha256` from inside `framer-code/`. Nothing in the Framer project was changed. |
| Sensitive-data check | No API keys, tokens, passwords, private keys, email addresses, player IDs or player names. The only URLs are the public Convex development URL (`Game/ConvexConnection.tsx`) and a `https://example.framer.app` placeholder. The title-screen credit "Created and designed by Jessica Wu" (`Components/TitleMenu.tsx`, `TitleMenu_1.tsx`) is intended public text. Browser storage keys appear by name only; no stored values are included. |

### Editor version or published version?

This snapshot is the **current editor state of pearl-glade**. The **published** branch preview (version `bf09e2ed8`, 2026-12-10, https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app) is older. It doesn't include these December 17 edits:

| Dec 17 change | In code? |
|---|---|
| Full-screen Flagship Store artwork that scales to "cover" the window | Partly. The sizing rule is ★ `Overrides/FlagshipCoverStage.tsx` (`withCoverStage`). The stage, artwork and hotspot positions are canvas layout. |
| Customer Request layout fit | **No.** Canvas layout only. |
| Hairstyle outlines in the temporary avatar preview | Yes: ★ `Components/AvatarPreview.tsx` (`HAIR_BLOCKS`, `silhouette`). |

The Convex calls didn't change on December 17. Every file that talks to Convex is identical to the December 10 version.

## Changes since the previous snapshot

The previous `framer-code/` (commit `e9d34bf`, 2026-12-09) was the Phase 0 baseline of the **convex-phase-1** branch: 67 files. Compared with it:

- **3 files added**
- **10 files changed**
- **57 files unchanged**
- **0 files removed**

In all: +670 / −58 lines.

| File | Change | When and why | Copied from |
|---|---|---|---|
| `Overrides/FlagshipCoverStage.tsx` ★ | Added | Dec 17. Cover sizing for the Flagship Store artwork stage. | Read from Framer 2026-12-19 |
| `Overrides/AvatarOverrides.tsx` | Added | Dec 10. `withConvexAvatarSave`: saves the name and look to Convex, and reloads the saved profile. | `framer-exports/2026-12-10/pearl-glade-dec11/code/` |
| `Overrides/LibraryShowcaseOverrides.tsx` | Added | Dec 10. Fixes each Component Library Supply Card example to a single state. | same |
| `Components/AvatarPreview.tsx` ★ | Changed | Dec 17. One block outline per hairstyle (`HAIR_BLOCKS`, `silhouette`) in the temporary preview. | Read from Framer 2026-12-19 |
| `Components/AvatarCreator.tsx` | Changed | Dec 10. Accepts a saved draft when it opens. | Dec 10 snapshot |
| `Components/OutcomeReport.tsx` | Changed | Dec 10. New "Declined reasons" setting (`showReasons`) hides its reason box where the Outcome Card already shows the server's reason. | Dec 10 snapshot |
| `Components/PixelButton.tsx` | Changed | Dec 10. Internal links use Framer's router (fixes the New Game 404). | Dec 10 snapshot |
| `Game/CustomerOutcome.tsx` | Changed | Dec 10. Client check now matches the server: minimum intensity; order wrong → intense → subtle. | Dec 10 snapshot |
| `Game/PlayerProfile.tsx` | Changed | Dec 9. Optional headwear fields. | `framer-exports/2026-12-09/pearl-glade/code/` |
| `Game/RewardSync.tsx` | Changed | Dec 10. Keeps the server's rejection reason (`wrong_product` / `too_intense` / `too_subtle`) on each saved attempt. Older servers that send no reason are treated as unknown. | Dec 10 snapshot |
| `Overrides/CustomerOutcomeOverrides.tsx` | Changed | Dec 10. `withOutcomeCard`: Accepted / Rejected / Saving / Failed, plus "Try Saving Again". | Dec 10 snapshot |
| `Overrides/SuppliesShopOverrides.tsx` | Changed | Dec 10. Supply Card variants (Available / Locked / Not Enough Currency / Coming Soon); Supply Details affordability. | Dec 10 snapshot |
| `Overrides/TryOnRoute.tsx` | Changed | Dec 10. A fresh product choice wins over an old `?product=`. | Dec 10 snapshot |

The older snapshots in `framer-exports/` stay as they were, as historical records.

### Files to know about

- **`_1` duplicates** (`Components/PixelWindow_1.tsx`, `Components/TitleMenu_1.tsx`, `Game/GameSettings_1.tsx`, `Overrides/TitleOverrides_1.tsx`) exist in the Framer project. They came from a path collision between branches and are kept as they are. Some live files import them: `AvatarPreview.tsx` imports `PixelWindow_1` and `GameSettings_1`. Don't delete them without checking the imports in Framer.
- **Framer-only imports.** The files import from `"framer"` and `"framer-motion"`, and use `.tsx` relative paths. They run inside Framer and aren't a standalone app. `tests/framer-sim*/` hold Node shims for running selected files against Convex.
- **Convex URL.** `Game/ConvexConnection.tsx` line 24 points at the development deployment `enchanted-fennec-695`.

## What the code can't rebuild (still in the Framer editor)

The code files supply behaviour and a few self-drawn widgets. The game itself is assembled in the Framer editor. Without the Framer project, the following **can't** be rebuilt from this folder:

| Area | Lives only in Framer | Notes |
|---|---|---|
| **Pages and layout** | 16 pages: 12 static (Home, Avatar Customization, Flagship Store, Customer Request, Products, Makeup Try-On, Customer Outcome, Store Ledger, Supplies Shop, Garden Studio, Component Library, and the draft `/convex-check`) plus 4 CMS-driven (product, customer scenario, customer and tutorial step detail pages). Each page's frames, stacks, positions, sizes and text. | Only Home has Desktop, Tablet and Phone layouts; the other pages are Desktop only. The Dec 17 Flagship Store and Customer Request layouts are canvas work. |
| **Which override is on which layer** | The links between canvas layers and overrides (for example, `withOutcomeCard` on the Outcome Card instance on `/customer-outcome`). | The code defines the overrides; the editor decides where they apply. Page-by-page map: `MILESTONE-4-TECHNICAL-AUDIT.md` §4.2. |
| **Canvas components** | 9 components and their variants: Outcome Card (4: Accepted / Rejected / Saving / Failed), Supply Card (4), Button (10), Hotspot (8), Scene (5), Pill (3), Tutorial Card, Product Card, Color Swatch. Also their properties and Click events. | Overrides choose variants by name, so renaming a variant in Framer breaks the override. |
| **CMS content** | 8 collections: Customer Scenarios (3 items), Customers (3), Products (12), Tutorial Steps (8), Supplies (9), Rooms (3), Ingredients (1), Formulas (8). Also all customer dialogue, product descriptions, images and failure messages. | `catalog/*.json` holds only the **rules** the server trusts (products accepted, intensity ranges, rewards, prices, recipes). Artwork, descriptions and dialogue exist only in the CMS. |
| **Design tokens and styles** | 13 colour styles and 3 text styles; fonts Pixelify Sans and Inter. | The code uses its own colour constants for self-drawn widgets. |
| **Image assets** | Flagship Store and room artwork, customer portraits, product photos and supply art, uploaded to Framer. | Some source images are in the repository (`Products Photos/`, `customers/`, `rooms/`, `art/`), but the copies Framer serves exist only in Framer. |
| **Site settings** | Site title (still "My Framer Site"), page titles, publishing and branch history. | Changed in the Framer editor. |
| **Design canvas** | The "Design" page: working boards and component showcases. | Not part of the published site. |

To continue development, ask the project owner for access to the Framer project and open the **pearl-glade** branch. Use this folder to read, search and review the code, and to compare it with future exports.
