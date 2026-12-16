// Builds icon.png from Zen Deck's icon (make-icon.mjs), then the sizes WXT
// puts in the manifest under public/icon/.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import "./make-icon.mjs";

const root = process.cwd();
const out = path.join(root, "public", "icon");
fs.mkdirSync(out, { recursive: true });
for (const size of [16, 32, 48, 96, 128]) {
  await sharp(path.join(root, "icon.png"))
    .resize(size, size)
    .png()
    .toFile(path.join(out, `${size}.png`));
}
console.log("Generated public/icon");
