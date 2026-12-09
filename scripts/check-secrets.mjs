import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

let failed = false;
try {
  const tracked = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
  for (const f of tracked) {
    if (/(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example")) {
      console.error(`Tracked env file: ${f}`);
      failed = true;
    }
    if (/\.apk$/i.test(f)) {
      console.error(`APK should not be in git: ${f}`);
      failed = true;
    }
  }
} catch {}

const skip = new Set(["node_modules", ".git", "android", "ios", ".expo"]);
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) {
      const text = readFileSync(p, "utf8");
      if (/x-cg-pro-api-key:\s*["'][a-zA-Z0-9]{20,}/.test(text)) {
        console.error(`Possible hardcoded key in ${p}`);
        failed = true;
      }
      if (/COINGECKO_API_KEY\s*=\s*['"][a-zA-Z0-9]{16,}/.test(text)) {
        console.error(`Possible hardcoded key in ${p}`);
        failed = true;
      }
    }
  }
}
walk(process.cwd());
if (failed) process.exit(1);
console.log("check-secrets ok");
