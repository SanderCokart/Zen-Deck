import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const appDir = join(rootDir, "apps", "chrome-deck");
const unpackedSrc = join(appDir, ".output", "chrome-mv3");
const destDir = join(rootDir, "chrome-deck");
const destZip = join(rootDir, "chrome-deck.zip");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args) {
  const bin = process.platform === "win32" && command === "pnpm" ? "pnpm.cmd" : command;
  const result = spawnSync(bin, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: false,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function findChromeZip() {
  const outputDir = join(appDir, ".output");
  if (!existsSync(outputDir)) return undefined;
  return readdirSync(outputDir)
    .filter((name) => name.endsWith(".zip") && name.includes("chrome"))
    .map((name) => join(outputDir, name))
    .at(0);
}

run("pnpm", ["--filter", "chrome-deck", "build"]);
run("pnpm", ["--filter", "chrome-deck", "zip"]);

if (!existsSync(join(unpackedSrc, "manifest.json"))) {
  fail(`Chrome Deck build missing at ${unpackedSrc}`);
}

rmSync(destDir, { recursive: true, force: true });
cpSync(unpackedSrc, destDir, { recursive: true });

const manifestPath = join(destDir, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.name = "Chrome Deck (Beta)";
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const zipSrc = findChromeZip();
if (!zipSrc) {
  fail("Chrome Deck zip was not written to apps/chrome-deck/.output");
}
cpSync(zipSrc, destZip);

console.log(`Unpacked beta: ${destDir}`);
console.log(`Zip:           ${destZip}`);
console.log("Load unpacked: chrome://extensions → Developer mode → Load unpacked → chrome-deck/");
