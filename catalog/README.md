# Trusted catalog (Phase 3)

`customer-scenarios.json` is the trusted copy of the Framer **Customer Scenarios** CMS used by Convex to
validate recommendations and rewards (product match, Maximum Intensity, Reward). The CMS remains the place to edit content.

After changing a Reward, Maximum Intensity or product match in the CMS, re-export this file and re-import it (dev):

    J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/customer-scenarios.json')))")
    npx convex run catalog:importScenarios "$J"

The import is internal-only (not callable from browsers), validates the whole file first (any problem = nothing changes),
reports inserted / updated / unchanged, and reports (never deletes) scenarios missing from the file.
Until it is re-imported, the server keeps applying the previous values.

## Supplies + Rooms (Phase 4)

`supplies.json` is a manual export of the Framer **Supplies** (`o5VOFTTJI`) and **Rooms** (`vb3YdJccI`) CMS collections:
identifier, name, category, price, unlock requirement, related room, page path. Two fields are **derived** at export time
with the same rules the Framer shop already uses (`Game/SuppliesShop.tsx`):

- `availability`: `coming-soon` when the Unlock requirement starts with "Future feature", otherwise `available`.
- `requiredScenarios`: the scenarios named in the requirement, or (when it names a room) that room's scenarios.

Artwork and descriptions stay in the CMS. Import (internal function, dev only; re-running is safe and reports `unchanged`):

    J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/supplies.json')))"); npx convex run catalog:importSupplies "$J"

Import `customer-scenarios.json` first: every required scenario must exist. Re-export and re-import after editing prices,
requirements or supplies in the CMS. The server charges the imported price, not what the CMS page shows.

## Ingredients (Phase 6)

`ingredients.json` is a trusted copy of the Framer Ingredients CMS collection (Name, Identifier, Grown from). Artwork and
Description stay in Framer. Each seed supply grows at most one ingredient, and an ingredient identifier can't match a
supply identifier. Import supplies first, because every `grownFrom` must be a seed supply:

    J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/ingredients.json')))"); npx convex run catalog:importIngredients "$J"

The server decides what a harvest gives from this table (always 1 unit, `HARVEST_QUANTITY` in convex/model/garden.ts).
Re-export and re-import after adding an ingredient or changing its seed in the CMS.

## Formulas (Phase 7)

`formulas.json` is a trusted copy of the Framer **Formulas** CMS collection (`DhPlkRRiZ`): Name, Identifier, Product type
(`Cheek Tint` → `cheek-tint`, `Lip Tint` → `lip-tint`), Base product (Products identifier), Shade name, Color, Ingredient
(Ingredients identifier) and Ingredient quantity. These are the Pigment Bench recipes. Import ingredients first, because every
formula's ingredient must be in the Ingredients catalog:

    J=$(node -e "process.stdout.write(JSON.stringify(require('./catalog/formulas.json')))"); npx convex run catalog:importFormulas "$J"

The server takes the ingredient, cost, product type, shade and colour from this table, never from the browser. A creation
copies its formula's details when it's made, so later CMS edits (after a re-import) only affect new creations. Player
creations live in the Convex `formulations` table and are never written to the CMS.
