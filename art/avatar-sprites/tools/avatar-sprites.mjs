#!/usr/bin/env node
// Glossier Play avatar sprite kit: templates, manifest, colour variants, validation, review sheets.
// No dependencies (Node 18+). Run from anywhere:
//   node art/avatar-sprites/tools/avatar-sprites.mjs templates   # canvas, guides, palette files, reference underlay
//   node art/avatar-sprites/tools/avatar-sprites.mjs manifest    # writes manifest.json (full set + proof of concept)
//   node art/avatar-sprites/tools/avatar-sprites.mjs generate    # masters/ -> build/ (exact palette swaps, no filters)
//   node art/avatar-sprites/tools/avatar-sprites.mjs validate [--poc] [--masters]
//   node art/avatar-sprites/tools/avatar-sprites.mjs sheet [--poc] # build/ -> review/ contact sheets at 4x
//   node art/avatar-sprites/tools/avatar-sprites.mjs sheet-colors [--hairstyle=long-waves] [--outfit=everyday-pink] [--scale=3]
import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const P = (...a) => path.join(KIT, ...a)
const PALETTE = JSON.parse(fs.readFileSync(P("palette", "avatar-palette.json"), "utf8"))
const W = PALETTE.canvas.width
const H = PALETTE.canvas.height

// ---------- catalogue (must match Game/AvatarOptions.tsx once Stage 2 lands) ----------
export const SKIN_TONES = Object.keys(PALETTE.skin.ramps)
export const HAIR_COLORS = Object.keys(PALETTE.hair.ramps)
export const HEADSCARF_COLORS = Object.keys(PALETTE.headscarf.ramps)
export const OUTFITS = Object.keys(PALETTE.outfits)
export const HAIRSTYLES = ["bob", "long-waves", "curls", "bun", "braids"]

// ---------- guide geometry (rows/columns on the 96 x 144 canvas) ----------
// Every left/right pair mirrors around the axis: x + x' = 95 (e.g. eyes 40-45 <-> 50-55).
export const GUIDES = {
    safe: { x0: 1, x1: 94, y0: 1, y1: 142 },
    axis: [47, 48], // the figure is mirrored around the line between these columns
    hairTop: 6, // highest point of Long Waves; Bun / Curls may rise to the safe top
    skullTop: 9,
    hairline: 14, // every body pixel on rows <= hairline must be covered by each hair-front and by headscarf-front
    head: { x0: 36, x1: 59, y0: 9, y1: 33 },
    brows: { y0: 19, y1: 20 },
    eyes: { y0: 22, y1: 27, left: [40, 45], right: [50, 55] },
    mouth: { y: 30, x0: 45, x1: 50 },
    chin: 33,
    shoulders: 42,
    waist: 64,
    hips: 76,
    knees: 102,
    ankles: 126,
    soles: 137, // last row of the shoes
    shadow: { y0: 134, y1: 140, x0: 30, x1: 65 },
}

// ---------- tiny PNG codec ----------
const CRC = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
        let c = n
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        t[n] = c >>> 0
    }
    return (buf) => {
        let c = 0xffffffff
        for (const b of buf) c = t[(c ^ b) & 255] ^ (c >>> 8)
        return (c ^ 0xffffffff) >>> 0
    }
})()

export function readPng(file) {
    const b = fs.readFileSync(file)
    if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(`${file}: not a PNG`)
    let o = 8, w, h, bd, ct, il
    const idat = []
    let plte = null, trns = null
    while (o < b.length) {
        const len = b.readUInt32BE(o), t = b.toString("ascii", o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len)
        if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12] }
        if (t === "PLTE") plte = d
        if (t === "tRNS") trns = d
        if (t === "IDAT") idat.push(d)
        o += 12 + len
    }
    const info = { width: w, height: h, bitDepth: bd, colorType: ct, interlaced: il === 1 }
    if (bd !== 8 || il) return { ...info, rgba: null }
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct]
    const raw = zlib.inflateSync(Buffer.concat(idat))
    const stride = w * ch
    const px = Buffer.alloc(w * h * ch)
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)]
        const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
        const cur = px.subarray(y * stride, (y + 1) * stride)
        const prev = y ? px.subarray((y - 1) * stride, y * stride) : null
        for (let x = 0; x < stride; x++) {
            const a = x >= ch ? cur[x - ch] : 0, up = prev ? prev[x] : 0, c = prev && x >= ch ? prev[x - ch] : 0
            let v = src[x]
            if (f === 1) v += a
            else if (f === 2) v += up
            else if (f === 3) v += (a + up) >> 1
            else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c }
            cur[x] = v & 255
        }
    }
    const rgba = Buffer.alloc(w * h * 4)
    for (let i = 0; i < w * h; i++) {
        if (ct === 6) px.copy(rgba, i * 4, i * 4, i * 4 + 4)
        else if (ct === 2) { px.copy(rgba, i * 4, i * 3, i * 3 + 3); rgba[i * 4 + 3] = 255 }
        else if (ct === 3) { const k = px[i]; plte.copy(rgba, i * 4, k * 3, k * 3 + 3); rgba[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255 }
        else if (ct === 0) { rgba.fill(px[i], i * 4, i * 4 + 3); rgba[i * 4 + 3] = 255 }
        else if (ct === 4) { rgba.fill(px[i * 2], i * 4, i * 4 + 3); rgba[i * 4 + 3] = px[i * 2 + 1] }
    }
    return { ...info, rgba }
}

export function writePng(file, w, h, rgba) {
    const raw = Buffer.alloc((w * 4 + 1) * h)
    for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
    const chunk = (t, d) => {
        const l = Buffer.alloc(4); l.writeUInt32BE(d.length)
        const td = Buffer.concat([Buffer.from(t, "ascii"), d])
        const c = Buffer.alloc(4); c.writeUInt32BE(CRC(td))
        return Buffer.concat([l, td, c])
    }
    const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]))
}

const hex = (r, g, b) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const blank = (w = W, h = H) => Buffer.alloc(w * h * 4)
const put = (img, w, x, y, h) => { const [r, g, b] = rgb(h); const i = (y * w + x) * 4; img[i] = r; img[i + 1] = g; img[i + 2] = b; img[i + 3] = 255 }
function scaleUp(src, w, h, s) {
    const out = Buffer.alloc(w * s * h * s * 4)
    for (let y = 0; y < h * s; y++) for (let x = 0; x < w * s; x++) src.copy(out, (y * w * s + x) * 4, (Math.floor(y / s) * w + Math.floor(x / s)) * 4, (Math.floor(y / s) * w + Math.floor(x / s)) * 4 + 4)
    return out
}
function over(dst, src) { for (let i = 0; i < dst.length; i += 4) if (src[i + 3] === 255) src.copy(dst, i, i, i + 4) }

// ---------- manifest ----------
const POC = { skin: ["tone-1", "tone-6"], hairstyles: ["long-waves"], hair: ["auburn", "black"], scarf: ["rose", "plum"], outfits: ["everyday-pink", "store-uniform"] }

function layerFiles(sel = { skin: SKIN_TONES, hairstyles: HAIRSTYLES, hair: HAIR_COLORS, scarf: HEADSCARF_COLORS, outfits: OUTFITS }) {
    const f = [{ file: "shadow.png", layer: "shadow", master: "shadow.png", family: null }]
    for (const t of sel.skin) f.push({ file: `body__${t}.png`, layer: "body", master: "body.png", family: "skin", variant: t })
    for (const c of sel.hair) f.push({ file: `face__${c}.png`, layer: "face", master: "face.png", family: "hair", variant: c })
    for (const o of sel.outfits) f.push({ file: `outfit__${o}.png`, layer: "outfit", master: `outfit__${o}.png`, family: null, variant: o })
    for (const s of sel.hairstyles) for (const part of ["hair-back", "hair-front"]) for (const c of sel.hair)
        f.push({ file: `${part}__${s}__${c}.png`, layer: part, master: `${part}__${s}.png`, family: "hair", variant: c })
    for (const part of ["headscarf-back", "headscarf-front"]) for (const c of sel.scarf)
        f.push({ file: `${part}__${c}.png`, layer: part, master: `${part}.png`, family: "headscarf", variant: c })
    return f
}

function buildManifest() {
    const all = layerFiles()
    const poc = new Set(layerFiles(POC).map((f) => f.file))
    const masters = [...new Set(all.map((f) => f.master))].map((m) => ({ file: m, poc: [...poc].some((p) => all.find((a) => a.file === p).master === m) }))
    return {
        version: 1,
        canvas: { width: W, height: H, format: "PNG, 8-bit RGBA, alpha 0 or 255 only" },
        layerOrder: ["shadow", "hair-back", "headscarf-back", "body", "face", "outfit", "hair-front", "headscarf-front"],
        headscarfRule: "When headwear = headscarf: draw headscarf-back and headscarf-front; skip hair-back and hair-front.",
        proofOfConcept: POC,
        masters,
        files: all.map((f) => ({ ...f, poc: poc.has(f.file) })),
        counts: { masters: masters.length, files: all.length, pocMasters: masters.filter((m) => m.poc).length, pocFiles: poc.size },
    }
}

// ---------- palette swaps ----------
function familyOf(name) { return name === "skin" ? PALETTE.skin : name === "hair" ? PALETTE.hair : name === "headscarf" ? PALETTE.headscarf : null }

function swap(rgba, family, target) {
    const fam = familyOf(family)
    const from = fam.ramps[fam.master].map((h) => h.toUpperCase())
    const to = fam.ramps[target]
    const out = Buffer.from(rgba)
    for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3] !== 255) continue
        const k = from.indexOf(hex(out[i], out[i + 1], out[i + 2]))
        if (k >= 0) { const [r, g, b] = rgb(to[k]); out[i] = r; out[i + 1] = g; out[i + 2] = b }
    }
    return out
}

function allowedColours(entry, useMaster) {
    const s = PALETTE.shared
    const base = [s.outline]
    const fam = entry.family ? familyOf(entry.family) : null
    const ramp = fam ? fam.ramps[useMaster ? fam.master : entry.variant] : []
    switch (entry.layer) {
        case "shadow": return [s.shadow]
        case "body": return [...base, ...ramp, ...PALETTE.baseGarment.ramp]
        case "face": return [...base, ...ramp, s["eye-white"], s["iris-light"], s.iris, s["iris-dark"], s.lash, s.catchlight]
        case "outfit": return [...base, ...Object.values(PALETTE.outfits[entry.variant]).flat(), ...s.gold]
        case "hair-back": case "hair-front": return [...base, ...ramp, ...s.gold]
        default: return [...base, ...ramp] // headscarf
    }
}

function checkPalette() {
    const seen = new Map(), problems = []
    const walk = (v, where) => {
        if (typeof v === "string" && /^#[0-9A-F]{6}$/i.test(v)) { const k = v.toUpperCase(); if (seen.has(k)) problems.push(`${k} used twice (${seen.get(k)} and ${where})`); else seen.set(k, where) }
        else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`))
        else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "notes" && k !== "canvas") walk(x, where ? `${where}.${k}` : k)
    }
    walk(PALETTE, "")
    for (const fam of [PALETTE.skin, PALETTE.hair, PALETTE.headscarf]) for (const [k, r] of Object.entries(fam.ramps)) if (r.length !== fam.slots.length) problems.push(`${k}: ${r.length} colours, expected ${fam.slots.length}`)
    return problems
}

function validateImage(file, entry, useMaster) {
    const errs = [], warns = []
    const img = readPng(file)
    if (img.width !== W || img.height !== H) errs.push(`size ${img.width}x${img.height}, expected ${W}x${H}`)
    if (img.interlaced) errs.push("interlaced PNG (save non-interlaced)")
    if (img.bitDepth !== 8) errs.push(`bit depth ${img.bitDepth}, expected 8`)
    if (!img.rgba) return { errs, warns, opaque: 0 }
    if (img.colorType !== 6) warns.push("not saved as RGBA (colour type 6); re-export as 32-bit RGBA")
    const allowed = new Set(allowedColours(entry, useMaster).map((h) => h.toUpperCase()))
    const stray = new Map()
    let partial = 0, outside = 0, opaque = 0
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4, a = img.rgba[i + 3]
        if (a !== 0 && a !== 255) partial++
        if (a !== 255) continue
        opaque++
        const { x0, x1, y0, y1 } = GUIDES.safe
        if (x < x0 || x > x1 || y < y0 || y > y1) outside++
        const h = hex(img.rgba[i], img.rgba[i + 1], img.rgba[i + 2])
        if (!allowed.has(h)) stray.set(h, (stray.get(h) || 0) + 1)
    }
    if (partial) errs.push(`${partial} semi-transparent pixel(s): alpha must be 0 or 255 (turn off anti-aliasing and soft brushes)`)
    if (outside) errs.push(`${outside} pixel(s) outside the safe area (1px margin)`)
    if (stray.size) errs.push(`${stray.size} colour(s) not in this layer's palette: ` + [...stray].slice(0, 8).map(([h, n]) => `${h}x${n}`).join(", "))
    if (!opaque && !/^hair-back__(bob|bun)/.test(path.basename(file))) warns.push("layer is empty")
    if (entry.layer === "shadow" && opaque) {
        for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (img.rgba[(y * img.width + x) * 4 + 3] === 255 && (y < GUIDES.shadow.y0 || y > GUIDES.shadow.y1)) { errs.push("shadow pixels outside rows " + GUIDES.shadow.y0 + "-" + GUIDES.shadow.y1); return { errs, warns, opaque } }
    }
    return { errs, warns, opaque }
}

// ---------- commands ----------
function cmdManifest() {
    const m = buildManifest()
    fs.writeFileSync(P("manifest.json"), JSON.stringify(m, null, 2) + "\n")
    console.log(`manifest.json: ${m.counts.masters} masters -> ${m.counts.files} files (proof of concept: ${m.counts.pocMasters} masters -> ${m.counts.pocFiles} files)`)
}

function cmdGenerate() {
    const m = buildManifest()
    let made = 0, missing = new Set()
    for (const f of m.files) {
        const src = P("masters", f.master)
        if (!fs.existsSync(src)) { missing.add(f.master); continue }
        const img = readPng(src)
        if (!img.rgba || img.width !== W || img.height !== H) { console.error(`skip ${f.master}: must be ${W}x${H}, 8-bit, non-interlaced`); continue }
        writePng(P("build", f.file), W, H, f.family ? swap(img.rgba, f.family, f.variant) : img.rgba)
        made++
    }
    console.log(`generated ${made} file(s) into build/` + (missing.size ? `; masters not found yet: ${[...missing].join(", ")}` : ""))
}

function cmdValidate(flags) {
    const m = buildManifest()
    let bad = 0
    const pal = checkPalette()
    if (pal.length) { bad++; console.log("PALETTE"); pal.forEach((p) => console.log("  x " + p)) }
    const list = flags.has("--masters")
        ? m.masters.filter((x) => !flags.has("--poc") || x.poc).map((x) => ({ path: P("masters", x.file), entry: m.files.find((f) => f.master === x.file), master: true }))
        : m.files.filter((x) => !flags.has("--poc") || x.poc).map((x) => ({ path: P("build", x.file), entry: x, master: false }))
    let ok = 0, missing = 0
    for (const it of list) {
        const name = path.relative(KIT, it.path)
        if (!fs.existsSync(it.path)) { missing++; console.log(`  - missing ${name}`); continue }
        const { errs, warns } = validateImage(it.path, it.entry, it.master)
        if (errs.length) { bad++; console.log(`  x ${name}`); errs.forEach((e) => console.log("      " + e)) } else ok++
        warns.forEach((w) => console.log(`  ! ${name}: ${w}`))
    }
    // coverage: outfits hide the base garment; hair and headscarf hide the scalp (checked on whatever exists)
    const dir = flags.has("--masters") ? "masters" : "build"
    const bodyFile = flags.has("--masters") ? "body.png" : `body__${PALETTE.skin.master}.png`
    if (fs.existsSync(P(dir, bodyFile))) {
        const body = readPng(P(dir, bodyFile)).rgba
        const garment = new Set(PALETTE.baseGarment.ramp.map((h) => h.toUpperCase()))
        const uncovered = (top, test) => { let n = 0; for (let i = 0; i < body.length; i += 4) if (body[i + 3] === 255 && test(i) && !(top[i + 3] === 255)) n++; return n }
        const isGarment = (i) => garment.has(hex(body[i], body[i + 1], body[i + 2]))
        const isScalp = (i) => Math.floor(i / 4 / W) <= GUIDES.hairline
        const covers = flags.has("--masters")
            ? [...m.masters.filter((x) => !flags.has("--poc") || x.poc).map((x) => x.file)]
            : m.files.filter((x) => !flags.has("--poc") || x.poc).map((x) => x.file)
        for (const f of covers) {
            const p = P(dir, f)
            if (!fs.existsSync(p)) continue
            const top = readPng(p).rgba
            if (!top) continue
            if (f.startsWith("outfit__")) { const n = uncovered(top, isGarment); if (n) { bad++; console.log(`  x ${f}: leaves ${n} base-garment pixel(s) of the body visible`) } }
            if (f.startsWith("hair-front__") || f.startsWith("headscarf-front")) { const n = uncovered(top, isScalp); if (n) { bad++; console.log(`  x ${f}: leaves ${n} scalp pixel(s) (rows <= ${GUIDES.hairline}) uncovered`) } }
        }
    }
    console.log(`${ok} ok, ${bad} with errors, ${missing} missing (of ${list.length})`)
    process.exitCode = bad || missing ? 1 : 0
}

export function resolve(a) {
    const scarf = a.headwear === "headscarf"
    return [
        "shadow.png",
        scarf ? null : `hair-back__${a.hairstyle}__${a.hairColor}.png`,
        scarf ? `headscarf-back__${a.headwearColor}.png` : null,
        `body__${a.skinTone}.png`,
        `face__${a.hairColor}.png`,
        `outfit__${a.outfit}.png`,
        scarf ? null : `hair-front__${a.hairstyle}__${a.hairColor}.png`,
        scarf ? `headscarf-front__${a.headwearColor}.png` : null,
    ].filter(Boolean)
}

function cmdSheet(flags) {
    const sel = flags.has("--poc") ? POC : { skin: SKIN_TONES, hairstyles: HAIRSTYLES, hair: HAIR_COLORS, scarf: HEADSCARF_COLORS, outfits: OUTFITS }
    const looks = []
    for (const o of sel.outfits) for (const t of sel.skin) {
        for (const s of sel.hairstyles) for (const c of sel.hair) looks.push({ skinTone: t, hairstyle: s, hairColor: c, headwear: "none", headwearColor: sel.scarf[0], outfit: o })
        for (const sc of sel.scarf) looks.push({ skinTone: t, hairstyle: sel.hairstyles[0], hairColor: sel.hair[0], headwear: "headscarf", headwearColor: sc, outfit: o })
    }
    const S = 4, pad = 2, cols = Math.min(looks.length, 10), rows = Math.ceil(looks.length / cols)
    const cw = W * S + pad * 2, chh = H * S + pad * 2
    const sheet = Buffer.alloc(cols * cw * rows * chh * 4)
    const bg = rgb("#F8E0E3")
    for (let i = 0; i < sheet.length; i += 4) { sheet[i] = bg[0]; sheet[i + 1] = bg[1]; sheet[i + 2] = bg[2]; sheet[i + 3] = 255 }
    const index = []
    looks.forEach((a, n) => {
        const comp = blank()
        const missing = []
        for (const f of resolve(a)) { const p = P("build", f); if (fs.existsSync(p)) over(comp, readPng(p).rgba); else missing.push(f) }
        const big = scaleUp(comp, W, H, S)
        const cx = (n % cols) * cw + pad, cy = Math.floor(n / cols) * chh + pad
        for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) { const s = (y * W * S + x) * 4; if (big[s + 3] === 255) big.copy(sheet, ((cy + y) * cols * cw + cx + x) * 4, s, s + 4) }
        index.push(`${String(n + 1).padStart(3)}  row ${Math.floor(n / cols) + 1} col ${(n % cols) + 1}  ${a.skinTone} ${a.headwear === "headscarf" ? "headscarf/" + a.headwearColor : a.hairstyle + "/" + a.hairColor} ${a.outfit}` + (missing.length ? `  (missing: ${missing.join(", ")})` : ""))
    })
    const name = flags.has("--poc") ? "poc-sheet" : "full-sheet"
    writePng(P("review", name + ".png"), cols * cw, rows * chh, sheet)
    fs.writeFileSync(P("review", name + ".txt"), index.join("\n") + "\n")
    console.log(`review/${name}.png: ${looks.length} looks (${cols} x ${rows}), index in review/${name}.txt`)
}

// Colour comparison (review only; reads build/, never changes the manifest or validation).
// Rows: every skin tone. Columns: every hair colour (hair shown), then every headscarf colour (headscarf on).
//   sheet-colors [--hairstyle=long-waves] [--outfit=everyday-pink] [--scale=3]
function cmdColorSheet(args) {
    const opt = (k, d) => { const a = args.find((x) => x.startsWith("--" + k + "=")); return a ? a.split("=")[1] : d }
    const style = opt("hairstyle", "long-waves"), outfit = opt("outfit", "everyday-pink"), S = Math.max(1, parseInt(opt("scale", "3"), 10) || 3)
    if (!HAIRSTYLES.includes(style)) throw new Error("unknown hairstyle " + style)
    if (!OUTFITS.includes(outfit)) throw new Error("unknown outfit " + outfit)
    const under = PALETTE.hair.master
    const cols = [...HAIR_COLORS.map((c) => ({ hairColor: c, headwear: "none", headwearColor: PALETTE.headscarf.master })), ...HEADSCARF_COLORS.map((c) => ({ hairColor: under, headwear: "headscarf", headwearColor: c }))]
    const pad = 2, gap = 6 * S // wider gap between the hair group and the headscarf group
    const cw = W * S + pad * 2, ch = H * S + pad * 2
    const sw = cols.length * cw + gap, sh = SKIN_TONES.length * ch
    const sheet = Buffer.alloc(sw * sh * 4)
    const bg = rgb("#F8E0E3")
    for (let i = 0; i < sheet.length; i += 4) { sheet[i] = bg[0]; sheet[i + 1] = bg[1]; sheet[i + 2] = bg[2]; sheet[i + 3] = 255 }
    const index = [`colour sheet: hairstyle ${style}, outfit ${outfit}; columns 1-${HAIR_COLORS.length} hair colours, ${HAIR_COLORS.length + 1}-${cols.length} headscarf colours (hair underneath: ${under})`]
    let missingTotal = 0
    SKIN_TONES.forEach((tone, r) => cols.forEach((c, k) => {
        const a = { skinTone: tone, hairstyle: style, outfit, ...c }
        const comp = blank(), missing = []
        for (const f of resolve(a)) { const p = P("build", f); if (fs.existsSync(p)) over(comp, readPng(p).rgba); else missing.push(f) }
        missingTotal += missing.length
        const big = scaleUp(comp, W, H, S)
        const cx = k * cw + (k >= HAIR_COLORS.length ? gap : 0) + pad, cy = r * ch + pad
        for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) { const si = (y * W * S + x) * 4; if (big[si + 3] === 255) big.copy(sheet, ((cy + y) * sw + cx + x) * 4, si, si + 4) }
        index.push(`row ${r + 1} col ${String(k + 1).padStart(2)}  ${tone}  ${a.headwear === "headscarf" ? "headscarf/" + a.headwearColor : style + "/" + a.hairColor}` + (missing.length ? `  (missing: ${missing.join(", ")})` : ""))
    }))
    const name = `colors-sheet__${style}__${outfit}`
    writePng(P("review", name + ".png"), sw, sh, sheet)
    fs.writeFileSync(P("review", name + ".txt"), index.join("\n") + "\n")
    console.log(`review/${name}.png: ${SKIN_TONES.length} skin tones x ${cols.length} colours = ${SKIN_TONES.length * cols.length} looks` + (missingTotal ? `, ${missingTotal} missing layer file(s) listed in the .txt` : ""))
}

function cmdTemplates() {
    // 1. empty transparent canvas
    writePng(P("templates", `canvas-${W}x${H}.png`), W, H, blank())
    // 2. guide layer (reference only, never shipped)
    const g = blank()
    const G = GUIDES
    const line = (y, c, dotted = false, x0 = 0, x1 = W - 1) => { for (let x = x0; x <= x1; x++) if (!dotted || x % 2 === 0) put(g, W, x, y, c) }
    const col = (x, c, y0 = 0, y1 = H - 1) => { for (let y = y0; y <= y1; y++) if (y % 2 === 0) put(g, W, x, y, c) }
    for (let x = 0; x < W; x++) { put(g, W, x, 0, "#C8C8C8"); put(g, W, x, H - 1, "#C8C8C8") }
    for (let y = 0; y < H; y++) { put(g, W, 0, y, "#C8C8C8"); put(g, W, W - 1, y, "#C8C8C8") }
    G.axis.forEach((x) => col(x, "#00B8D9"))
    line(G.hairTop, "#E6B800", true)
    line(G.skullTop, "#FF8A00", true, G.head.x0 - 12, G.head.x1 + 12)
    for (let x = G.head.x0; x <= G.head.x1; x++) { put(g, W, x, G.head.y0, "#FF8A00"); put(g, W, x, G.head.y1, "#FF8A00") }
    for (let y = G.head.y0; y <= G.head.y1; y++) { put(g, W, G.head.x0, y, "#FF8A00"); put(g, W, G.head.x1, y, "#FF8A00") }
    for (const [a, b] of [G.eyes.left, G.eyes.right]) for (let x = a; x <= b; x++) { put(g, W, x, G.eyes.y0, "#2F6BFF"); put(g, W, x, G.eyes.y1, "#2F6BFF") }
    for (let y = G.brows.y0; y <= G.brows.y1; y++) { line(y, "#8A5A1E", true, G.eyes.left[0], G.eyes.left[1]); line(y, "#8A5A1E", true, G.eyes.right[0], G.eyes.right[1]) }
    line(G.mouth.y, "#FF4FA3", false, G.mouth.x0, G.mouth.x1)
    for (const [y, c] of [[G.shoulders, "#B04FFF"], [G.waist, "#B04FFF"], [G.hips, "#B04FFF"], [G.knees, "#B04FFF"], [G.ankles, "#B04FFF"]]) line(y, c, true, 3, W - 4)
    line(G.soles, "#18A957")
    for (let y = G.shadow.y0; y <= G.shadow.y1; y++) for (let x = G.shadow.x0; x <= G.shadow.x1; x += 2) put(g, W, x, y, "#7FD8A6")
    writePng(P("templates", `guides-${W}x${H}.png`), W, H, g)
    // 3. reference underlay (GUIDE ONLY): the approved front full-body pose, box-filtered onto the grid
    const ref = path.resolve(KIT, "..", "..", "avatar art.png")
    let under = null
    if (fs.existsSync(ref)) {
        const src = readPng(ref)
        const box = { x0: 71, y0: 649, x1: 184, y1: 969 } // measured front pose bounds in avatar art.png
        const s = (G.soles - G.hairTop + 1) / (box.y1 - box.y0 + 1)
        const outW = Math.round((box.x1 - box.x0 + 1) * s), ox = Math.round(G.axis[1] - outW / 2)
        under = blank()
        for (let y = G.hairTop; y <= G.soles; y++) for (let x = ox; x < ox + outW; x++) {
            const sx0 = box.x0 + (x - ox) / s, sy0 = box.y0 + (y - G.hairTop) / s
            let r = 0, gg = 0, b = 0, n = 0
            for (let yy = Math.floor(sy0); yy < Math.floor(sy0 + 1 / s); yy++) for (let xx = Math.floor(sx0); xx < Math.floor(sx0 + 1 / s); xx++) { const i = (yy * src.width + xx) * 4; r += src.rgba[i]; gg += src.rgba[i + 1]; b += src.rgba[i + 2]; n++ }
            r /= n; gg /= n; b /= n
            if (r > 238 && gg > 212 && b > 212) continue // sheet background
            const i = (y * W + x) * 4; under[i] = r; under[i + 1] = gg; under[i + 2] = b; under[i + 3] = 255
        }
        writePng(P("templates", `reference-underlay-${W}x${H}.GUIDE-ONLY.png`), W, H, under)
    }
    // 4. 8x previews: guides alone, and guides over the underlay
    writePng(P("templates", "guides-preview-8x.png"), W * 8, H * 8, scaleUp(g, W, H, 8))
    if (under) { const c = Buffer.from(under); over(c, g); writePng(P("templates", "underlay-with-guides-preview-8x.png"), W * 8, H * 8, scaleUp(c, W, H, 8)) }
    // 5. palette files: Aseprite/GIMP .gpl and a 16x swatch preview
    const groups = [
        ["skin", PALETTE.skin.ramps], ["hair", PALETTE.hair.ramps], ["headscarf", PALETTE.headscarf.ramps],
        ...Object.entries(PALETTE.outfits).map(([o, parts]) => ["outfit " + o, parts]),
        ["shared", { outline: [PALETTE.shared.outline], shadow: [PALETTE.shared.shadow], eyes: [PALETTE.shared["eye-white"], PALETTE.shared["iris-light"], PALETTE.shared.iris, PALETTE.shared["iris-dark"], PALETTE.shared.lash, PALETTE.shared.catchlight], gold: PALETTE.shared.gold, "base garment": PALETTE.baseGarment.ramp }],
    ]
    let gpl = "GIMP Palette\nName: Glossier Play Avatar\nColumns: 8\n#\n"
    const rowsOut = []
    for (const [gname, ramps] of groups) for (const [k, ramp] of Object.entries(ramps)) { rowsOut.push(ramp); ramp.forEach((h, i) => { const [r, gg, b] = rgb(h); gpl += `${String(r).padStart(3)} ${String(gg).padStart(3)} ${String(b).padStart(3)}\t${gname} ${k} ${i + 1}\n` }) }
    fs.writeFileSync(P("palette", "avatar-palette.gpl"), gpl)
    const SW = 16, cols = Math.max(...rowsOut.map((r) => r.length))
    const pv = blank(cols * SW, rowsOut.length * SW)
    rowsOut.forEach((ramp, ry) => ramp.forEach((h, cx) => { for (let y = 0; y < SW - 2; y++) for (let x = 0; x < SW - 2; x++) put(pv, cols * SW, cx * SW + x, ry * SW + y, h) }))
    writePng(P("palette", "palette-preview-16x.png"), cols * SW, rowsOut.length * SW, pv)
    for (const d of ["masters", "build", "review"]) fs.mkdirSync(P(d), { recursive: true })
    console.log("templates/, palette/avatar-palette.gpl and palette/palette-preview-16x.png written" + (under ? "" : " (avatar art.png not found: no underlay)"))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [cmd, ...rest] = process.argv.slice(2)
    const flags = new Set(rest)
    const run = { templates: cmdTemplates, manifest: cmdManifest, generate: cmdGenerate, validate: () => cmdValidate(flags), sheet: () => cmdSheet(flags), "sheet-colors": () => cmdColorSheet(rest) }[cmd]
    if (!run) { console.log("usage: avatar-sprites.mjs templates | manifest | generate | validate [--poc] [--masters] | sheet [--poc] | sheet-colors [--hairstyle=…] [--outfit=…] [--scale=…]"); process.exitCode = 1 } else run()
}
