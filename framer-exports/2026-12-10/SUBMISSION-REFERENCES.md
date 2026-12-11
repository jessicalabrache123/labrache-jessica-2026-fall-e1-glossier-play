# Glossier Play: submission references (December 11 classmate-review version)

- Published 2026-12-10 from Framer branch **pearl-glade** (`d6143lp1n`), version `bf09e2ed8` (status: ready).
- Verified the same evening in a fresh browser with no Framer sign-in: walkthrough and anchors below.

## Main links

| What | URL |
|---|---|
| **Play the prototype** (published preview, public) | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app |
| Framer editor (pearl-glade branch; needs project access) | https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=augiA20Il&branch=d6143lp1n |
| Component Library (published) | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library |
| Component Library (editor) | https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=j8f1oseG5&branch=d6143lp1n |

## Gameplay pages (walkthrough order)

Base URL: `https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app`

| Step | Page | URL |
|---|---|---|
| 1 | Home / New Game | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/ |
| 2 | Avatar Customization | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/avatar-customization |
| 3 | Flagship Store (hub) | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/flagship-store |
| 4 | Customer Request | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/customer-request |
| 5 | Products | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/products |
| 5a | Product Details (example) | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/products/cloud-paint |
| 6 | Makeup Try-On | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/makeup-try-on |
| 7 | Customer Outcome | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/customer-outcome |
| 8 | Store Ledger | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/store-ledger |
| Extra (early preview) | Supplies Shop | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/supplies-shop |
| Extra (early preview) | Garden Studio + Pigment Bench | https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/garden-studio |

Opening a mid-game page directly (for example Try-On or Outcome) shows that page's empty state. For the real flow, start from Home.

## Component Library anchors (all 31 verified on the published page)

Prefix every anchor with `https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library`.

**Canvas components**
- `#pill`
- `#button`
- `#hotspot`
- `#tutorial-card`
- `#color-swatch`
- `#product-card`
- `#supply-card`
- `#outcome-card`
- `#scene`

**Code components**
- `#intensity-slider`
- `#outcome-report`
- `#outcome-notice`
- `#ledger-balance`
- `#recommendation-history`
- `#coin-icon`
- `#shop-purse`
- `#supply-purchase`
- `#supply-inventory`
- `#pixel-button`
- `#garden-plant`
- `#garden-plot`
- `#garden-guide`
- `#garden-supplies`
- `#pixel-window`
- `#title-menu`
- `#category-tabs`
- `#swatch-picker`
- `#option-tile`
- `#name-field`
- `#avatar-preview`
- `#avatar-creator`

**December 11 requirement anchors (full links)**
- Outcome Card: https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#outcome-card
- Supply Card: https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#supply-card
- Button: https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#button
- Hotspot: https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#hotspot
- Pill: https://forgiving-humor-022450--pearl-glade-d6143lp1n.framer.app/component-library#pill

The library's index has links to 30 of the 31 sections. There is no index entry for Outcome Card, but its `#outcome-card` anchor works.

## Versioned module URLs (read after publishing, 2026-12-10)

| Component | Module URL | Changed since the Notion links? |
|---|---|---|
| Outcome Card | https://framer.com/m/Outcome-Card-b4BrdogMCB6T.js@beTRnuevCmLcn6bJ5u6I | Same URL as before publishing. See the note below. |
| Supply Card | https://framer.com/m/Supply-Card-HPzOVnEuCr8C.js@bLi9cpoJSkyPWHci9loQ | **New version.** Replace the old `@y27yN8A5…` link. |
| Button | https://framer.com/m/Button-88UT2J.js@oKH9CaSyaBP6md8Jzp2i | Unchanged |
| Hotspot | https://framer.com/m/Hotspot-5EttcW.js@nO7rXFscjMjF2EiplnHd | Unchanged |
| Pill | https://framer.com/m/Pill-Tsbm6K.js@cP6HtUyXm4uQQaNLBUB8 | Unchanged |
| Pixel Window (code) | https://framer.com/m/PixelWindow-niCoZqWPkEnv.js@4yU759HyabsSATdIpe4F | Current |
| Pixel Dialog (same file) | https://framer.com/m/PixelWindow-niCoZqWPkEnv.js@4yU759HyabsSATdIpe4F#PixelDialog | Current |
| Title Menu (code) | https://framer.com/m/TitleMenu-r3w9NfLyiOYO.js@ueZbDQRfW5vekImL9DEe | Current |

**Outcome Card note:** the version was expected to refresh on publish, but it didn't change. The published game and the Component Library both show all four states and both click events, so this concerns only the standalone module link. Prefer the Component Library anchor for the Outcome Card in Notion.

**Pixel Window and Title Menu on the Design page** were recreated on 2026-12-09, so Notion links to their old canvas nodes are broken. The new editor links:
- Pixel Window (original): https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=K7m0axDR_&branch=d6143lp1n
- Title Menu (original): https://framer.com/projects/L-Jessica-Glossier-Play--gh0gLE8NBPwQGP1exl7K-jhH4d?node=wpRnad_38&branch=d6143lp1n
- Published library sections: `/component-library#pixel-window` and `/component-library#title-menu`.

## Notion: replace or keep

| Replace | Keep |
|---|---|
| Any experiments or convex-phase-1 preview link used for the walkthrough → the published pearl-glade URL above | Button, Hotspot and Pill module URLs |
| Component Library link → the published `/component-library` | Products, Customers and Customer Scenarios CMS references |
| Supply Card module URL → the new `@bLi9cpoJ…` | Code-file references (`Overrides/CustomerOutcomeOverrides.tsx`, `Game/RewardSync.tsx`, `convex/recommendations.ts → submitRecommendation`) |
| Old Pixel Window / Title Menu canvas node links → the links above | |

## Known limitations (classmate-review version)

1. **Work in progress.** The core loop is complete: New Game → avatar → store → one customer → products → try-on → outcome → ledger. Supplies Shop, Garden Studio and the Pigment Bench are early previews.
2. **One save per browser.** New Game won't overwrite an existing save; use a private window to start over.
3. **Placeholder avatar.** The avatar preview is temporary until the pixel art is finished.
4. **Development backend.** Live data runs on a development Convex backend, and saves may be reset before the final version.
5. **No AI feature yet.** It's planned for the final version (December 19).
6. **Untested network failure.** What happens when the connection drops mid-submission has not been fully tested yet.
7. **Desktop first.** Designed for a desktop browser; only the Home screen has tablet and phone layouts.
8. **Browser tab title.** The tab still reads "My Framer Site" on most pages.
