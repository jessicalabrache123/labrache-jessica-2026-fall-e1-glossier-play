# Glossier Play avatar sprites: production spec (Stage 2)

Approved art reference: `avatar art.png` (project root). It is a painted illustration in a pixel style, not a sprite
sheet. It sets the look (face, proportions, shading, outfits); every layer below is drawn fresh as true pixel art.

## 1. Canvas

| | |
|---|---|
| Logical size | **96 × 144 px**, one figure, front-facing, full body (approved 2026-11-22; replaces 64 × 96) |
| Format | PNG, 8-bit **RGBA**, non-interlaced, no colour profile needed |
| Transparency | Background fully transparent. Every pixel is **alpha 0 or 255**: no anti-aliasing, soft brushes, glow or semi-transparent shading |
| Safe area | x 1–94, y 1–142 (keep a 1 px empty border) |
| Display | Whole-number scales only (×2 phone = 192 × 288, ×3 tablet/desktop = 288 × 432, ×4 large = 384 × 576), `image-rendering: pixelated`. Never resize the PNGs themselves |
| Start from | `templates/canvas-96x144.png`; put `templates/guides-96x144.png` and `templates/reference-underlay-96x144.GUIDE-ONLY.png` on hidden reference layers |

The underlay is the approved front pose box-filtered onto the grid. It is a **tracing guide only**: soft, off-palette,
never shipped.

### Layer tracing guides (from `avatar sprites.png`)

All are **GUIDE-ONLY**: soft, off-palette references on the 96 × 144 grid. Never copy them into `masters/`.

| File | Shows |
|---|---|
| `guide-body-96x144.GUIDE-ONLY.png` | Front-facing bald head (the sheet's near half mirrored; face area left as plain skin), ears, neck, arms, legs, tank and shorts. Every row below the chin is re-centred on the centre line |
| `guide-hair-back__long-waves-96x144.GUIDE-ONLY.png` | Hair behind the head and body, with the dark fill behind the shoulders (same widening as the front hair) |
| `guide-hair-front__long-waves-96x144.GUIDE-ONLY.png` | Crown, side-swept bangs, side curtains and the strands over the shoulders. The face opening is widened on the right so both eye boxes and the brows stay clear; it still covers every scalp pixel on rows ≤ 14 |
| `guide-face-96x144.GUIDE-ONLY.png` | Front-facing face: the near eye, brow and freckled cheek mirrored so both eyes match, with the nose and mouth each moved onto the centre line (nose tip row 28, mouth on row 30) |
| `guide-face-detail-12x.GUIDE-ONLY.png` | The same face at 12× with the sprite-pixel grid, eye, brow and mouth boxes and the centre line: draw the 6 × 6 eyes from this |
| `guides-composite-preview-8x.GUIDE-ONLY.png` | All four stacked, without and with the alignment guides |

The body and hair guides share one scale (5.13 source px per sprite px) and line up on the centre line and the skull
top/soles rows. The sheet itself is three-quarter; these guides are corrected to front-facing (version 2, see
`tools/mkguides.mjs`). The nose keeps the sheet's single-side shading line and the smile stays slightly
asymmetric: that is style, not misalignment. Where a guide and the alignment table disagree, follow the table.
Freckles shown on the face reference go into the **body** master in the `blush` slot (section 4).

**Rebuilding them:** `node art/avatar-sprites/tools/mkguides.mjs` regenerates these six files into `templates/`
from `avatar sprites.png` (read-only), and `node art/avatar-sprites/tools/mkguides.mjs <folder>` writes them elsewhere
for comparison. It is tied to that exact 1536 × 1024 sheet: its panel positions were measured by hand, so a new or
edited sheet needs new measurements. It only writes guides; it never touches `masters/`, the manifest or the palette.

**Using them in a pixel editor**
- *Aseprite / LibreSprite:* open `canvas-96x144.png`; load `palette/avatar-palette.gpl` (Palette › Load). Add the guide
  with Layer › New Reference Layer from File (Aseprite 1.3), or open the guide, Select All, Copy, and Paste into a new
  layer. Set that layer's opacity to about 40 %, lock it, and draw on a new layer above it. Before saving, hide every
  layer except the one master, then File › Save Copy As… PNG at 100 %.
- *Pixelorama:* open `canvas-96x144.png`, File › Import the guide as a new layer, lower its opacity and lock it, then
  export only the drawing layer.
- Also useful: `guides-96x144.png` on a top layer, hidden on export. Every guide is 96 × 144 with the same origin, so
  no moving or scaling is ever needed (paste in place at 0, 0).

## 2. Guides (rows and columns on the canvas)

| Guide | Value | Notes |
|---|---|---|
| Centre axis | between x 47 and 48 | The figure mirrors around this line: every left/right pair adds up to 95 (x 40↔55, 45↔50 …). The underlay's face sits 1–2 px right of the axis (uneven hair): centre on the axis, not the underlay |
| Hair top | y 6 | Long Waves crown. Bun and Curls volume may rise to y 1 |
| Skull top | y 9 | Top of the head in the body layer |
| Hairline | y 14 | Body pixels on rows ≤ 14 must be hidden by every hair-front and by headscarf-front (checked) |
| Head | x 36–59, y 9–33 | 24 × 25, chin at y 33 (≈ 5 heads tall, matching the reference) |
| Brows | rows 19–20, over each eye's columns | Face layer |
| Eyes | rows 22–27; left x 40–45, right x 50–55 | 6 × 6 per eye |
| Nose · mouth | nose about y 28; mouth y 30, x 45–50 | Body layer |
| Ears | about y 22–29, just outside the cheeks | Body layer |
| Neck | y 34–40 | |
| Shoulders · waist · hips · knees · ankles | y 42 · 64 · 76 · 102 · 126 | Hands rest by the hips, about y 76–81 |
| Soles | y 137 | Last row of every shoe |
| Shadow | y 134–140, x 30–65 | Shadow layer only |

## 3. Layers and stacking (back to front)

| # | Layer | Drawn as | Contains | Must not contain |
|---|---|---|---|---|
| 1 | `shadow` | 1 master | Floor ellipse in `shared.shadow` | Anything outside rows 134–140 |
| 2 | `hair-back` | per hairstyle | Hair that sits behind the head and body (lengths behind the shoulders) | Fringe or strands over the face or chest |
| 3 | `headscarf-back` | 1 master | Scarf behind the head, neck and back | Hair colours |
| 4 | `body` | 1 master (Fair) | Full bald skull, ears, neck, arms, hands, legs and feet in skin; nose, blush and lips; a neutral **base garment** (tank and shorts) | Eyes, brows, hair, clothes |
| 5 | `face` | 1 master (auburn brows) | Eyes (white, blue iris, catchlight, lash line), brows in the hair ramp | Skin colours (the validator rejects them) |
| 6 | `outfit` | per outfit | Top, bottom, socks/tights and shoes; it must hide the whole base garment (checked) | Skin; hair |
| 7 | `hair-front` | per hairstyle | Fringe, side strands over the shoulders and chest, braid cuffs | Anything behind the body |
| 8 | `headscarf-front` | 1 master | The wrap around the face and the drape over the chest; covers ears and hairline (checked) | Hair colours |

**Headscarf rule:** with the headscarf on, layers 3 and 8 are drawn and layers 2 and 7 are skipped. The player's
hairstyle and hair colour stay saved; brows still follow the hair colour. Design the scarf so it hides every hairstyle
completely, because no hair is drawn under it.

## 4. Palette and shading

- **Only the colours in `palette/avatar-palette.json`** (import `palette/avatar-palette.gpl` into Aseprite/GIMP).
  `palette/palette-preview-16x.png` shows every ramp.
- **Masters use only the master ramp of their family.** Skin: `tone-1` (Fair). Hair and brows: `auburn`.
  Headscarf: `rose`. The generator swaps each slot (highlight, light, base, shade, deep, line, plus blush and lip for
  skin) into the other five or six ramps, so the slot matters, not the hex. Outfits, eyes, gold cuffs and the base
  garment are fixed colours and are never swapped.
- **Light** comes from the front top-left. Highlights shift warm (toward peach and gold), shadows shift toward red
  and plum, never grey. This matches the reference.
- **Outlines:** the outer silhouette uses `shared.outline` (#4A1420, deep wine), never black. Inner lines use each
  material's own `line` or `deep` step. Selective outlining (lighter inner lines on lit edges) is welcome.
- **Deep skin tones:** the swap gives tone-6 a full warm ramp with golden highlights. Check that blush, lips and lid
  shadows still read on tone-5 and tone-6 in the review sheet, and adjust that tone's ramp entries if needed (not the
  master).
- **Eyes** (large, blue, expressive): 6 × 6 per eye. Lash line `lash` across the top (row 22–23), white, a 3 × 3 blue
  iris (`iris-dark` at the top, `iris`, `iris-light` below) and one `catchlight` pixel upper left. Keep both eyes mirrored.
- **Braids:** draw the box-braid pattern in the auburn ramp only so it recolours. Cuffs use `shared.gold` (unchanged in
  every colour).
- **Dithering:** sparingly, for knit texture or denim only, never for shading skin or hair.
- **Freckles** (approved for Stage 2): subtle, across the nose bridge and upper cheeks (about rows 26–29, x 39–56),
  drawn in the **body** layer with the skin `blush` slot so they recolour per skin tone. Single pixels or pairs,
  spaced out, mirrored loosely. Put them on base or light skin, not on top of the cheek blush (same colour, they
  would vanish). Not in the face layer: it may not use skin colours, and fixed colours would not follow the skin tone.
  Check them on every tone in `sheet-colors`; blush is lowest-contrast on tone-4 and tone-5.

## 5. Names and folders

```
masters/   what you draw (19 files)            build/   generated, then uploaded (76 files)
  shadow.png                                      shadow.png
  body.png                                        body__{skinTone}.png               6
  face.png                                        face__{hairColor}.png              5
  outfit__{outfit}.png                     4      outfit__{outfit}.png               4
  hair-back__{hairstyle}.png               5      hair-back__{hairstyle}__{hairColor}.png  25
  hair-front__{hairstyle}.png              5      hair-front__{hairstyle}__{hairColor}.png 25
  headscarf-back.png                              headscarf-back__{headscarfColor}.png  5
  headscarf-front.png                             headscarf-front__{headscarfColor}.png 5
```

IDs are the catalogue slugs: skin `tone-1`…`tone-6`; hair `black`, `dark-brown`, `auburn`, `golden-blonde`,
`bubblegum-pink`; hairstyles `bob`, `long-waves`, `curls`, `bun`, `braids`; headscarf colours `cream`, `rose`,
`lavender`, `periwinkle`, `plum`; outfits `everyday-pink`, `store-uniform`, `cozy-knit`, `classic-layer`.
`hair-back` for Bob and Bun may be empty but must still exist. `manifest.json` lists every file.

## 6. Outfits

| Outfit | Top | Bottom | Shoes |
|---|---|---|---|
| Everyday Pink | pink collared jacket over a white shirt | cream wide-leg trousers | pink sneakers |
| Store Uniform | pink pinafore with a small "G" emblem, white turtleneck | cream tights | pink flats |
| Cozy Knit | cream cable-knit sweater | dusty rose pleated skirt | brown ankle boots |
| Classic Layer | blue denim jacket over a white shirt | straight-leg jeans | white sneakers |

All four keep the arms relaxed at the sides; sleeves end above the hands.

## 7. Proof of concept (first delivery)

Draw **9 masters**: `shadow`, `body`, `face`, `outfit__everyday-pink`, `outfit__store-uniform`,
`hair-back__long-waves`, `hair-front__long-waves`, `headscarf-back`, `headscarf-front`.
`generate` turns them into **15 files**: Fair + Rich Deep skin, Auburn + Black hair, Rose + Plum headscarf.
`sheet --poc` renders the **16 looks** they make.

Accepted when:
1. `validate --poc --masters` and `validate --poc` report 0 errors, 0 missing.
2. In `review/poc-sheet.png`, the default look (Fair, Long Waves, Auburn, Everyday Pink) reads as the reference
   character: face, eyes, proportions, warm shading.
3. Rich Deep skin keeps visible blush, lips, ear and hand shading; Black hair keeps visible highlights.
4. Both outfits line up with the body at every edge (no gaps at the neck, wrists or ankles).
5. The Rose and Plum headscarves hide all hair and read as fabric, with the face unchanged.
6. Nothing shifts between looks when flipping cells (same canvas, same anchor).

## 8. Drawing checklist: first milestone (body, face, Long Waves back and front)

Draw these four first; the outfits, headscarf and other hairstyles come later. Do not put unapproved drafts in
`masters/`.

**All four files**
- [ ] 96 × 144, 8-bit RGBA PNG, non-interlaced, saved at 100 %, started from `templates/canvas-96x144.png`.
- [ ] Background transparent; every pixel alpha 0 or 255 (no anti-aliasing, soft brushes, or semi-transparent pixels).
- [ ] Nothing in the 1 px border (x 1–94, y 1–142 only).
- [ ] Mirrored around the line between x 47 and 48 (pairs add up to 95).
- [ ] Only the colours that layer allows (below); outer silhouette `#4A1420`, never black; light from the top left.
- [ ] Clusters of 2 px or more for shading; no stray single pixels except eye catchlights and deliberate highlights.
- [ ] Guide and underlay layers hidden on export.

**`masters/body.png`** (skin `tone-1` slots, including blush and lip; `baseGarment`; outline)
- [ ] Bald head x 36–59, rows 9–33 (chin row 33); ears about rows 22–29 just outside the cheeks.
- [ ] Nose 1–2 px about row 28; lips in the lip slot on row 30 (x 45–50); blush 2–3 px per cheek, rows about 27–28.
- [ ] Freckles: a few `blush`-slot pixels across the nose bridge and upper cheeks (rows about 26–29), on base or light
      skin, not on the blush patches.
- [ ] Neck rows 34–40; shoulders 42; waist 64; hips 76; hands relaxed at the sides about rows 76–81; knees 102;
      ankles 126; feet end on row 137.
- [ ] Base garment: tank top shoulders → waist, shorts to about row 84. Arms, legs and feet bare skin.
- [ ] No eyes, brows, hair or clothes. Skin on rows ≤ 14 is scalp that every hair-front and the headscarf must hide.

**`masters/face.png`** (eye colours, `lash`, `catchlight`, outline, and the auburn ramp for brows; no skin)
- [ ] Left eye x 40–45, right eye x 50–55, rows 22–27, exact mirror images.
- [ ] Each eye: lash line across the top, eye-white, 3 × 3 iris (dark at the top, lighter below), one catchlight upper left.
- [ ] Brows rows 19–20 over each eye, in the auburn `deep`/`line` slots (they recolour with the hair).
- [ ] No skin colours anywhere (the validator rejects them).

**`masters/hair-back__long-waves.png`** (auburn ramp + outline)
- [ ] Only hair behind the head and body: volume behind the skull and the lengths behind neck, shoulders and back,
      ending about rows 66–72 as in the reference.
- [ ] Solid behind the shoulders (the body covers it); no holes where the reference shows the jacket.
- [ ] Nothing that should sit over the face, cheeks or chest.

**`masters/hair-front__long-waves.png`** (auburn ramp + outline)
- [ ] Crown at row 6; covers **every body pixel on rows ≤ 14** (checked by `validate`).
- [ ] Fringe and parting across the forehead, stopping above the brows (about row 18); side curtains framing the
      cheeks; strands over the shoulders and down the chest ending about rows 66–72.
- [ ] Face, eyes and mouth clear; ears may be partly covered.
- [ ] Highlights along the wave crests, deepest tones in the hollows, wine outline on the outer edge.

**Check:** `validate --masters` (the outfit, headscarf and other hairstyle masters will show as missing until drawn),
then `generate` and `sheet-colors` to see the four layers across all skin tones and hair colours.

## 9. Workflow

```
node art/avatar-sprites/tools/avatar-sprites.mjs validate --poc --masters   # check your masters
node art/avatar-sprites/tools/avatar-sprites.mjs generate                   # masters/ -> build/
node art/avatar-sprites/tools/avatar-sprites.mjs validate --poc             # check generated files + coverage
node art/avatar-sprites/tools/avatar-sprites.mjs sheet --poc                # review/poc-sheet.png (+ .txt index)
```
Colour comparison (review only; does not change the manifest or validation):
`sheet-colors [--hairstyle=long-waves] [--outfit=everyday-pink] [--scale=3]` writes
`review/colors-sheet__{hairstyle}__{outfit}.png`, with one row per skin tone and columns for the 5 hair colours, then
the 5 headscarf colours. Missing layers are listed in the matching `.txt`.

Drop `--poc` for the full set (`sheet` then renders every hairstyle × hair colour and headscarf colour, per skin tone
and outfit). `templates` and `manifest` rebuild the templates and `manifest.json` if the palette or catalogue change.

Aseprite export: File › Export Sprite Sheet is not needed. Use File › Save Copy As… PNG at **100 %**, one file per
layer master, with the reference layers hidden.
