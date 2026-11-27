import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { generateAllAssets } from "./generate_assets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUILD_DIR = path.join(ROOT, "build");
const BUILD_BP = path.join(BUILD_DIR, "BP");
const DIST_DIR = path.join(ROOT, "dist");
const OUT_FILE = path.join(DIST_DIR, "EldenCraft.mcaddon");

async function main() {
  console.log("[build] 1/3: Generating BP/RP assets...");
  const { overRP, overBP } = generateAllAssets();
  console.log(`[build] Assets ready (overrides RP=${overRP}, BP=${overBP})`);

  console.log("[build] 2/3: Bundling Script API (TypeScript -> ESM)...");
  await esbuild.build({
    entryPoints: [path.join(ROOT, "src", "scripts", "main.ts")],
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "neutral",
    outfile: path.join(BUILD_BP, "scripts", "main.js"),
    external: ["@minecraft/server", "@minecraft/server-ui"],
    sourcemap: false,
    minify: false,
    logLevel: "info",
  });

  console.log("[build] 3/3: Packaging dist/EldenCraft.mcaddon...");
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.rmSync(OUT_FILE, { force: true });

  execFileSync("zip", ["-rq", OUT_FILE, "BP", "RP"], {
    cwd: BUILD_DIR,
    stdio: "inherit",
  });

  const stat = fs.statSync(OUT_FILE);
  console.log(`[build] Success! Output: ${OUT_FILE} (${(stat.size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error("[build] Failed:", err);
  process.exit(1);
});
