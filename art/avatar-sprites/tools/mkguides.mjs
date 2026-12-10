// Builds the GUIDE-ONLY layer tracing guides in templates/ from "avatar sprites.png" (project root, read-only).
// The panel boxes and source rows below are measured from that exact 1536 x 1024 sheet; a different sheet needs
// new measurements. Output is reference only: never copy it into masters/.
//
//   node art/avatar-sprites/tools/mkguides.mjs              # writes into art/avatar-sprites/templates/
//   node art/avatar-sprites/tools/mkguides.mjs <outDir>     # writes somewhere else (e.g. to compare first)
//
// Version 2 (front-facing refinement):
//   body  - every row below the chin is re-centred on the centre line (smoothed); the head is made front-facing by
//           mirroring the sheet's near (right) half; the face area is left as plain skin.
//   face  - built at 12x: the near eye, brow and cheek (with freckles) mirrored so the eyes match, then the nose and
//           the mouth moved individually onto the centre line and the guide rows (not mirrored, so the smile keeps
//           its shape).
//   hair  - the face opening is widened just enough to clear the eye and brow boxes; back and front hair get the
//           same horizontal adjustment so they stay registered. Silhouette, crown and bangs are otherwise unchanged.
import path from "node:path"
import { fileURLToPath } from "node:url"
import { readPng, writePng, GUIDES as G } from "./avatar-sprites.mjs"
const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUT = path.resolve(process.argv[2] || path.join(KIT, "templates"))
const im = readPng(path.resolve(KIT, "..", "..", "avatar sprites.png")), SW = im.width
if (im.width !== 1536 || im.height !== 1024) throw new Error("avatar sprites.png is not the measured 1536 x 1024 sheet")
const W = 96, H = 144, AX = G.axis[1] // continuous x of the centre line (between columns 47 and 48)
const at = (x, y) => (y * SW + x) * 4
const isBgLike = (i) => { const r = im.rgba[i], g = im.rgba[i + 1], b = im.rgba[i + 2]; return Math.max(r, g, b) - Math.min(r, g, b) < 26 && Math.min(r, g, b) > 195 }

// ---------- 1. foreground masks: flood-fill the painted checkerboard inward from each panel's inner edge ----------
const panels = { body: [481, 106, 700, 805], face: [723, 106, 941, 805], hairBack: [963, 106, 1222, 805], hairFront: [1244, 106, 1505, 805] }
const fg = new Uint8Array(SW * im.height)
for (const [x0, y0, x1, y1] of Object.values(panels)) {
    const bg = new Uint8Array(SW * im.height), st = []
    for (let x = x0; x <= x1; x++) st.push([x, y0], [x, y1])
    for (let y = y0; y <= y1; y++) st.push([x0, y], [x1, y])
    while (st.length) {
        const [x, y] = st.pop()
        if (x < x0 || x > x1 || y < y0 || y > y1) continue
        const k = y * SW + x
        if (bg[k] || !isBgLike(k * 4)) continue
        bg[k] = 1
        st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!bg[y * SW + x]) fg[y * SW + x] = 1
}
// checker squares enclosed between curls (hair) or between arm and waist (body) escape the flood fill. The checker
// is near-grey (saturation <= 9); hair, skin and the off-white tank top (saturation >= 18) are not.
for (const k of ["hairBack", "hairFront", "body"]) {
    const [x0, y0, x1, y1] = panels[k]
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = at(x, y), r = im.rgba[i], g = im.rgba[i + 1], b = im.rgba[i + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) < (k === "body" ? 10 : 12) && Math.min(r, g, b) > 195) fg[y * SW + x] = 0 }
}

// ---------- 2. body and hair: one scale (skull top row 139 -> skullTop, soles row 800 -> soles) ----------
const s = (G.soles - G.skullTop + 1) / (800 - 139 + 1)
const centres = { body: 591, hairBack: 1092.5, hairFront: 1374.5 }
function sampleBox(sx0, sy0, sx1, sy1) {
    let r = 0, g = 0, b = 0, n = 0, t = 0
    for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++) for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
        t++
        if (!fg[y * SW + x]) continue
        const i = at(x, y); r += im.rgba[i]; g += im.rgba[i + 1]; b += im.rgba[i + 2]; n++
    }
    return n && n * 2 >= t ? [r / n, g / n, b / n] : null // keep a sprite pixel only if at least half of it is figure
}
// xmap(x) -> continuous sprite x to read from (lets a layer be re-centred per row or widened around the centre)
function layer(panel, xmap = (x) => x, rowShift = () => 0) {
    const o = Buffer.alloc(W * H * 4), cx = centres[panel], [px0, , px1] = panels[panel]
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u0 = xmap(x) + rowShift(y), u1 = xmap(x + 1) + rowShift(y)
        const sx0 = cx + (u0 - AX) / s, sx1 = cx + (u1 - AX) / s, sy0 = 139 + (y - G.skullTop) / s
        if (sx0 < px0 || sx1 > px1 || sy0 < 106 || sy0 + 1 / s > 805) continue
        const c = sampleBox(sx0, sy0, sx1, sy0 + 1 / s)
        if (!c) continue
        const i = (y * W + x) * 4; o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; o[i + 3] = 255
    }
    return o
}
function despeckle(o) { // drop connected groups under 6 pixels (panel-border corners, stray halo)
    const seen = new Uint8Array(W * H)
    for (let p = 0; p < W * H; p++) {
        if (seen[p] || !o[p * 4 + 3]) continue
        const grp = [], st = [p]; seen[p] = 1
        while (st.length) {
            const q = st.pop(); grp.push(q)
            const x = q % W, y = (q / W) | 0
            for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
                const n = ny * W + nx
                if (!seen[n] && o[n * 4 + 3]) { seen[n] = 1; st.push(n) }
            }
        }
        if (grp.length < 6) for (const q of grp) o.fill(0, q * 4, q * 4 + 4)
    }
    return o
}
const span = (o, y) => { let a = -1, b = -1; for (let x = 0; x < W; x++) if (o[(y * W + x) * 4 + 3]) { if (a < 0) a = x; b = x } return a < 0 ? null : (a + b + 1) / 2 }

// ---------- 3. body: re-centre each row below the chin, then make the head front-facing ----------
const raw = layer("body")
const off = new Float64Array(H)
for (let y = G.chin + 1; y < H; y++) { const c = span(raw, y); off[y] = c === null ? 0 : c - AX }
const smooth = new Float64Array(H)
for (let y = G.chin + 1; y < H; y++) { let t = 0, n = 0; for (let k = -3; k <= 3; k++) { const z = y + k; if (z > G.chin && z < H && span(raw, z) !== null) { t += off[z]; n++ } } smooth[y] = n ? t / n : 0 }
const body = despeckle(layer("body", (x) => x, (y) => smooth[y]))
for (let y = G.skullTop - 1; y <= G.chin + 1; y++) for (let x = 0; x < AX; x++) { // mirror the near half of the head
    const m = 2 * AX - 1 - x
    body.copy(body, (y * W + x) * 4, (y * W + m) * 4, (y * W + m) * 4 + 4)
}
const skin = []
for (let y = 28; y <= 31; y++) for (const x of [52, 53, 54, 55]) { const i = (y * W + x) * 4; if (body[i + 3]) skin.push([body[i], body[i + 1], body[i + 2]]) }
const med = [0, 1, 2].map((k) => skin.map((c) => c[k]).sort((a, b) => a - b)[skin.length >> 1])
for (let y = G.brows.y0 - 1; y <= G.mouth.y + 1; y++) for (let x = G.eyes.left[0] - 1; x <= G.eyes.right[1] + 1; x++) {
    const i = (y * W + x) * 4
    if (body[i + 3]) { body[i] = med[0]; body[i + 1] = med[1]; body[i + 2] = med[2] }
}

// ---------- 4. hair: widen the face opening around the centre line (same map for back and front) ----------
// forward map d(x): DL left of x 40, ramps to 0 at the centre, ramps to DR from the centre to x 56, DR beyond
const fwd = (x, DL, DR) => x + (x <= 40 ? DL : x < AX ? DL * (AX - x) / (AX - 40) : x < 56 ? DR * (x - AX) / (56 - AX) : DR)
const inv = (x, DL, DR) => { let lo = -20, hi = W + 20; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (fwd(m, DL, DR) < x) lo = m; else hi = m } return (lo + hi) / 2 }
// must stay visible: both eye boxes completely, and the brows except their outermost pixel (side-swept hair may
// touch a brow tip, as in the reference)
const keepClear = [[G.eyes.left[0], G.eyes.left[1], G.eyes.y0, G.eyes.y1], [G.eyes.right[0], G.eyes.right[1], G.eyes.y0, G.eyes.y1],
    [G.eyes.left[0] + 1, G.eyes.right[1] - 1, G.brows.y0, G.brows.y1]]
let best = null
for (let DL = 0; DL >= -3; DL--) for (let DR = 0; DR <= 6; DR++) {
    const hf = despeckle(layer("hairFront", (x) => inv(x, DL, DR)))
    let blocked = 0, scalp = 0
    for (const [x0, x1, y0, y1] of keepClear) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (hf[(y * W + x) * 4 + 3]) blocked++
    for (let y = 0; y <= G.hairline; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (body[i + 3] && !hf[i + 3]) scalp++ }
    const cost = blocked * 100 + scalp * 100 + Math.abs(DL) + Math.abs(DR)
    if (!best || cost < best.cost) best = { cost, DL, DR, blocked, scalp, hf }
}
const hairFront = best.hf
const hairBack = despeckle(layer("hairBack", (x) => inv(x, best.DL, best.DR)))

// ---------- 5. face: composed at 12x from the face panel ----------
const blueAt = (i) => im.rgba[i + 2] > 150 && im.rgba[i + 2] - im.rgba[i] > 60 && im.rgba[i + 2] - im.rgba[i + 1] > 30
const eyeC = (xa, xb) => { let X = 0, Y = 0, n = 0; for (let y = 330; y < 410; y++) for (let x = xa; x <= xb; x++) if (blueAt(at(x, y))) { X += x; Y += y; n++ } return [X / n, Y / n] }
const L = eyeC(770, 830), R = eyeC(840, 900)
const ang = Math.atan2(R[1] - L[1], R[0] - L[0]), dist = Math.hypot(R[0] - L[0], R[1] - L[1])
const eyeY = (G.eyes.y0 + G.eyes.y1 + 1) / 2
const tL = (G.eyes.left[0] + G.eyes.left[1] + 1) / 2, tR = (G.eyes.right[0] + G.eyes.right[1] + 1) / 2
const fs_ = (tR - tL) / dist, mid = [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2], tmx = (tL + tR) / 2
const toSrc = (x, y) => { const dx = (x - tmx) / fs_, dy = (y - eyeY) / fs_; return [mid[0] + dx * Math.cos(ang) - dy * Math.sin(ang), mid[1] + dx * Math.sin(ang) + dy * Math.cos(ang)] }
const srcFace = (x, y) => { // the face panel, levelled and scaled so the irises sit on the eye-guide centres
    const [sx, sy] = toSrc(x, y), X = Math.floor(sx), Y = Math.floor(sy)
    if (X < 723 || X > 941 || Y < 106 || Y > 805 || !fg[Y * SW + X]) return null
    const i = at(X, Y); return [im.rgba[i], im.rgba[i + 1], im.rgba[i + 2]]
}
// feature boxes in that levelled mapping (measured): nose and mouth sit left of centre and low (three-quarter view)
const noseSrc = { x0: 42.5, x1: 48.2, y0: 25.6, y1: 30.2 }, mouthSrc = { x0: 41.5, x1: 51.5, y0: 30.3, y1: 34.2 }
const inBox = (b, x, y) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1
function bbox(b) { // tight bounds of the visible feature inside a box, sampled at 1/12 px
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
    for (let y = b.y0; y < b.y1; y += 1 / 12) for (let x = b.x0; x < b.x1; x += 1 / 12) {
        const c = srcFace(x, y); if (!c) continue
        if (b === noseSrc && c[0] + c[1] + c[2] > 690) continue // ignore the pale bridge highlight when measuring
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    return { x0, x1, y0, y1 }
}
const nb = bbox(noseSrc), mb = bbox(mouthSrc)
const noseTipRow = 28, mouthRow = G.mouth.y // targets: nose tip ends on row 28, mouth centred on the mouth row
const nShift = [AX - (nb.x0 + nb.x1) / 2, noseTipRow + 1 - nb.y1]
const mShift = [AX - (mb.x0 + mb.x1) / 2, mouthRow + 0.5 - (mb.y0 + mb.y1) / 2]
const noseDst = { x0: noseSrc.x0 + nShift[0], x1: noseSrc.x1 + nShift[0], y0: noseSrc.y0 + nShift[1], y1: noseSrc.y1 + nShift[1] }
const mouthDst = { x0: mouthSrc.x0 + mShift[0], x1: mouthSrc.x1 + mShift[0], y0: mouthSrc.y0 + mShift[1], y1: mouthSrc.y1 + mShift[1] }
// emptied before the nose and mouth go in: the strip between the eye boxes, then the lower face below the eyes
const clearZones = [{ x0: G.eyes.left[1] + 1, x1: G.eyes.right[0], y0: 25.5, y1: G.eyes.y1 + 1 }, { x0: 42, x1: 54, y0: G.eyes.y1 + 1, y1: 34.5 }]
function faceHi(x, y) {
    if (inBox(mouthDst, x, y)) { const c = srcFace(x - mShift[0], y - mShift[1]); if (c) return c }
    if (inBox(noseDst, x, y)) { const c = srcFace(x - nShift[0], y - nShift[1]); if (c) return c }
    if (clearZones.some((z) => inBox(z, x, y))) return null
    return x >= AX ? srcFace(x, y) : srcFace(2 * AX - x, y) // near half, mirrored for the far side
}
const face = Buffer.alloc(W * H * 4)
for (let y = 10; y < 40; y++) for (let x = 30; x < 66; x++) {
    let r = 0, g = 0, b = 0, n = 0
    for (let k = 0; k < 16; k++) { const c = faceHi(x + ((k % 4) + 0.5) / 4, y + ((k >> 2) + 0.5) / 4); if (c) { r += c[0]; g += c[1]; b += c[2]; n++ } }
    if (n >= 8) { const i = (y * W + x) * 4; face[i] = r / n; face[i + 1] = g / n; face[i + 2] = b / n; face[i + 3] = 255 }
}
despeckle(face)

// 12x detail: the composed face with the sprite-pixel grid, eye / brow / mouth boxes and the centre line
const DS = 12, dx0 = 34, dy0 = 16, dw = 28, dh = 20, det = Buffer.alloc(dw * DS * dh * DS * 4)
for (let y = 0; y < dh * DS; y++) for (let x = 0; x < dw * DS; x++) {
    const d = (y * dw * DS + x) * 4, c = faceHi(dx0 + (x + 0.5) / DS, dy0 + (y + 0.5) / DS)
    if (c) { det[d] = c[0]; det[d + 1] = c[1]; det[d + 2] = c[2] } else { const v = (((x / 6) | 0) + ((y / 6) | 0)) & 1 ? 236 : 250; det[d] = det[d + 1] = det[d + 2] = v }
    det[d + 3] = 255
    const gx = dx0 + Math.floor(x / DS), gy = dy0 + Math.floor(y / DS), fx = x % DS, fy = y % DS
    if (fx === 0 || fy === 0) for (let k = 0; k < 3; k++) det[d + k] = det[d + k] * 0.7 + 50
    const paint = (c) => { det[d] = c[0]; det[d + 1] = c[1]; det[d + 2] = c[2] }
    const edge = (a0, a1, b0, b1) => gx >= a0 && gx <= a1 && gy >= b0 && gy <= b1 && ((gx === a0 && fx < 2) || (gx === a1 && fx >= DS - 2) || (gy === b0 && fy < 2) || (gy === b1 && fy >= DS - 2))
    if (edge(G.eyes.left[0], G.eyes.left[1], G.eyes.y0, G.eyes.y1) || edge(G.eyes.right[0], G.eyes.right[1], G.eyes.y0, G.eyes.y1)) paint([47, 107, 255])
    if (edge(G.eyes.left[0], G.eyes.left[1], G.brows.y0, G.brows.y1) || edge(G.eyes.right[0], G.eyes.right[1], G.brows.y0, G.brows.y1)) paint([138, 90, 30])
    if (edge(G.mouth.x0, G.mouth.x1, G.mouth.y, G.mouth.y)) paint([255, 79, 163])
    if (((gx === AX - 1 && fx === DS - 1) || (gx === AX && fx === 0)) && (y >> 2) & 1) paint([0, 184, 217])
}

writePng(path.join(OUT, "guide-body-96x144.GUIDE-ONLY.png"), W, H, body)
writePng(path.join(OUT, "guide-hair-back__long-waves-96x144.GUIDE-ONLY.png"), W, H, hairBack)
writePng(path.join(OUT, "guide-hair-front__long-waves-96x144.GUIDE-ONLY.png"), W, H, hairFront)
writePng(path.join(OUT, "guide-face-96x144.GUIDE-ONLY.png"), W, H, face)
writePng(path.join(OUT, "guide-face-detail-12x.GUIDE-ONLY.png"), dw * DS, dh * DS, det)

// ---------- 6. composite preview at 8x: stacked guides, then the same with the alignment guides dotted on top ----------
const over = (dst, src) => { for (let i = 0; i < dst.length; i += 4) if (src[i + 3]) src.copy(dst, i, i, i + 4) }
const comp = Buffer.alloc(W * H * 4); over(comp, hairBack); over(comp, body); over(comp, face); over(comp, hairFront)
const guides = readPng(path.join(KIT, "templates", "guides-96x144.png")).rgba
const S = 8, sheetW = W * S * 2 + 24, out = Buffer.alloc(sheetW * H * S * 4)
for (let i = 0; i < out.length; i += 4) { out[i] = 248; out[i + 1] = 224; out[i + 2] = 227; out[i + 3] = 255 }
const blit = (img, ox, withGuides) => {
    for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) {
        const si = (Math.floor(y / S) * W + Math.floor(x / S)) * 4, d = (y * sheetW + ox + x) * 4
        if (img[si + 3]) img.copy(out, d, si, si + 3)
        if (withGuides && guides[si + 3] && (x + y) % 3 === 0) guides.copy(out, d, si, si + 3)
    }
}
blit(comp, 0, false); blit(comp, W * S + 24, true)
writePng(path.join(OUT, "guides-composite-preview-8x.GUIDE-ONLY.png"), sheetW, H * S, out)

// ---------- report ----------
const rowsOff = [36, 40, 46, 52, 64, 76, 86].map((y) => `${y}:${(span(body, y) - AX).toFixed(1)}`).join(" ")
console.log(`body: row offsets from the centre line after re-centring (row:px) ${rowsOff}`)
console.log(`hair: opening widened by ${-best.DL} px left / ${best.DR} px right; hair-front pixels in eye/brow boxes ${best.blocked}; uncovered scalp px (rows <= ${G.hairline}) ${best.scalp}`)
console.log(`face: tilt corrected ${(ang * 180 / Math.PI).toFixed(1)} deg; nose moved ${nShift.map((v) => v.toFixed(1)).join(", ")}; mouth moved ${mShift.map((v) => v.toFixed(1)).join(", ")} (x, y in sprite px)`)
