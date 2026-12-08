// Shows which keys from .env.example are set in .env. Never prints a value.
// Usage: pnpm secrets:check
import { existsSync, readFileSync } from "node:fs";

const names = (file, needsValue) =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line) => line.match(needsValue ? /^([A-Z0-9_]+)=./ : /^([A-Z0-9_]+)=/)?.[1])
        .filter(Boolean)
    : [];

const known = names(".env.example", false);
const set = new Set(names(".env", true));
const missing = known.filter((k) => !set.has(k));

for (const k of known) console.log(`${set.has(k) ? "[set]    " : "[missing]"} ${k}`);
console.log(`\n${known.length - missing.length} of ${known.length} keys set.`);
