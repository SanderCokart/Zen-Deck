// Renders icon.svg to public/icon/<size>.png, the sizes WXT puts in the manifest.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const source = path.join(root, "icon.svg");
const out = path.join(root, "public", "icon");
fs.mkdirSync(out, { recursive: true });
for (const size of [16, 32, 48, 96, 128]) {
  await sharp(source, { density: 384 })
    .resize(size, size)
    .png()
    .toFile(path.join(out, `${size}.png`));
}
await sharp(source, { density: 96 }).resize(1024, 1024).png().toFile(path.join(root, "icon.png"));
console.log("Generated public/icon and icon.png");
