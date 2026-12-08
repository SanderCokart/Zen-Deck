// Builds icon.png from Zen Deck's icon.png with the Z swapped for a C.
// The plate, LED and texture stay Zen's pixels: the Z is painted over with
// mirrored plate from beside it, and the C is drawn with edge profiles and
// glyph texture sampled from the Z itself, so groove, bevel and grain match.
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const source = path.join(root, "../zen-deck/icon.png");
const target = path.join(root, "icon.png");

const { data: zen, info } = await sharp(source)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const at = (x, y) => (y * W + x) * 4;
const px = (buf, x, y) => [buf[at(x, y)], buf[at(x, y) + 1], buf[at(x, y) + 2]];

// Light glyph bounds of the Z, measured on the source: x 299-727, y 264-767.
const LEFT = 299;
const RIGHT = 728;
const TOP = 264;
const BOTTOM = 768;
const BAR = 74; // horizontal bar height, as the Z's
const STEM = 94; // vertical stem width, a touch wider so it reads as heavy as the bars

// 1. Erase the Z: mirror-tile a clean plate strip across the glyph area.
const plate = Buffer.from(zen);
const STRIP_X0 = 95;
const STRIP_W = 160;
const BOX = { x0: 262, x1: 800, y0: 228, y1: 810 };
const FEATHER = 16;
// The plate darkens left to right; match each column to the original using
// rows below the Z, where the plate is clean.
const REF_ROWS = [825, 880];
const colShift = (x, sx) => {
  const s = [0, 0, 0];
  for (let y = REF_ROWS[0]; y <= REF_ROWS[1]; y++)
    for (let c = 0; c < 3; c++) s[c] += zen[at(x, y) + c] - zen[at(sx, y) + c];
  return s.map((v) => v / (REF_ROWS[1] - REF_ROWS[0] + 1));
};
for (let x = BOX.x0; x <= BOX.x1; x++) {
  const t = (x - BOX.x0) % (2 * STRIP_W);
  const sx = STRIP_X0 + (t < STRIP_W ? STRIP_W - 1 - t : t - STRIP_W);
  const shift = colShift(x, sx);
  for (let y = BOX.y0; y <= BOX.y1; y++) {
    // Blend into the original near the box edges so no seam shows.
    const edge = Math.min(x - BOX.x0, BOX.x1 - x, y - BOX.y0, BOX.y1 - y);
    const w = Math.min(1, edge / FEATHER);
    for (let c = 0; c < 3; c++) {
      const fill = zen[at(sx, y) + c] + shift[c];
      plate[at(x, y) + c] = Math.round(w * fill + (1 - w) * zen[at(x, y) + c]);
    }
  }
}

// 2. Edge profiles from the Z, per side the outside faces. d >= 0 is inside.
const R = 34;
const BEVEL = 14;
const mean = (pts, buf) => {
  const s = [0, 0, 0];
  for (const [x, y] of pts) px(buf, x, y).forEach((v, i) => (s[i] += v));
  return s.map((v) => v / pts.length);
};
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const sampleAt = {
  top: (d) => span(330, 700).map((x) => [x, TOP + d]),
  bottom: (d) => span(450, 715).map((x) => [x, BOTTOM - 1 - d]),
  left: (d) => span(290, 322).map((y) => [LEFT + d, y]),
  right: (d) => span(290, 322).map((y) => [RIGHT - 1 - d, y]),
};
const profiles = {};
for (const [side, sample] of Object.entries(sampleAt)) {
  profiles[side] = {};
  for (let d = -R; d <= R; d++) {
    const pts = sample(d);
    const z = mean(pts, zen);
    const p = mean(pts, plate);
    profiles[side][d] = { z, delta: z.map((v, i) => v - p[i]) };
  }
}

// Glyph grain: a flat patch of the Z's bottom bar, minus its mean.
const G = { x0: 450, y0: 712, w: 260, h: 40 };
const gMean = mean(
  span(0, G.w * G.h - 1).map((i) => [G.x0 + (i % G.w), G.y0 + Math.floor(i / G.w)]),
  zen,
);
// High-pass: drop the patch's row and column means so tiling shows no bands.
const rowMean = span(0, G.h - 1).map((j) =>
  mean(
    span(0, G.w - 1).map((i) => [G.x0 + i, G.y0 + j]),
    zen,
  ),
);
const colMean = span(0, G.w - 1).map((i) =>
  mean(
    span(0, G.h - 1).map((j) => [G.x0 + i, G.y0 + j]),
    zen,
  ),
);
const grain = (x, y) => {
  const mirror = (v, n) => {
    const t = v % (2 * n);
    return t < n ? t : 2 * n - 1 - t;
  };
  const gx = mirror(x, G.w);
  const gy = mirror(y, G.h);
  return px(zen, G.x0 + gx, G.y0 + gy).map(
    (v, i) => v - rowMean[gy][i] - colMean[gx][i] + gMean[i],
  );
};

// 3. The C as rectangles of the light glyph, in half-open pixel coordinates.
const rects = [
  [LEFT, TOP, RIGHT, TOP + BAR], // top bar
  [LEFT, BOTTOM - BAR, RIGHT, BOTTOM], // bottom bar
  [LEFT, TOP, LEFT + STEM, BOTTOM], // stem
];
const inside = (x, y) => rects.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
// Boundary edges of the union: [x0, y0, x1, y1, side the outside faces].
const edges = [
  [LEFT, TOP, RIGHT, TOP, "top"],
  [RIGHT, TOP, RIGHT, TOP + BAR, "right"],
  [LEFT + STEM, TOP + BAR, RIGHT, TOP + BAR, "bottom"],
  [LEFT + STEM, TOP + BAR, LEFT + STEM, BOTTOM - BAR, "right"],
  [LEFT + STEM, BOTTOM - BAR, RIGHT, BOTTOM - BAR, "top"],
  [RIGHT, BOTTOM - BAR, RIGHT, BOTTOM, "right"],
  [LEFT, BOTTOM, RIGHT, BOTTOM, "bottom"],
  [LEFT, TOP, LEFT, BOTTOM, "left"],
];

const out = Buffer.from(plate);
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
for (let y = TOP - R; y < BOTTOM + R; y++) {
  for (let x = LEFT - R; x < RIGHT + R; x++) {
    const cx = x + 0.5;
    const cy = y + 0.5;
    let best = Infinity;
    let side = "top";
    for (const [x0, y0, x1, y1, s] of edges) {
      const qx = Math.max(x0, Math.min(x1, cx));
      const qy = Math.max(y0, Math.min(y1, cy));
      const dist = Math.hypot(cx - qx, cy - qy);
      if (dist < best) {
        best = dist;
        side = s;
      }
    }
    const isIn = inside(x, y);
    const d = isIn ? Math.floor(best) : -Math.ceil(best);
    let rgb;
    if (isIn) {
      // Past the bevel the glyph face is flat: no profile from the far edge.
      const prof = d < BEVEL ? profiles[side][d].z : gMean;
      const g = grain(x, y);
      rgb = prof.map((v, i) => v + g[i]);
    } else if (d >= -R) {
      rgb = px(plate, x, y).map((v, i) => v + profiles[side][d].delta[i]);
    } else continue;
    const i = at(x, y);
    out[i] = clamp(rgb[0]);
    out[i + 1] = clamp(rgb[1]);
    out[i + 2] = clamp(rgb[2]);
  }
}

await sharp(out, { raw: { width: W, height: H, channels: 4 } })
  .png()
  .toFile(target);
console.log(`Wrote ${path.relative(root, target)}`);
