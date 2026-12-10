// Store secrets encrypted in .env without them ever appearing on screen, in shell history, or in chat.
// Usage: pnpm secrets:set            (asks which key, then the value with hidden input)
//        pnpm secrets:set CLERK_SECRET_KEY
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { set } from "@dotenvx/dotenvx";

const EXAMPLE = ".env.example";
const ENV = ".env";

const known = readFileSync(EXAMPLE, "utf8")
  .split(/\r?\n/)
  .map((line) => line.match(/^([A-Z0-9_]+)=/)?.[1])
  .filter(Boolean);

const alreadySet = new Set(
  existsSync(ENV)
    ? readFileSync(ENV, "utf8")
        .split(/\r?\n/)
        .map((line) => line.match(/^([A-Z0-9_]+)=./)?.[1])
        .filter(Boolean)
    : [],
);

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the prompt, then swallow every echoed character.
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(question);
      };
    }
    let answered = false;
    rl.question(question, (answer) => {
      answered = true;
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
    // Ctrl+C or a closed input ends the prompt with no answer instead of leaving the script hanging.
    rl.on("close", () => {
      if (!answered) {
        process.stdout.write("\n");
        resolve("");
      }
    });
  });
}

let key = process.argv[2];
if (!key) {
  console.log("\nKeys listed in .env.example:\n");
  for (const k of known) console.log(`  ${alreadySet.has(k) ? "[set]    " : "[missing]"} ${k}`);
  key = await ask("\nWhich key do you want to set? ");
  if (!key) {
    console.error("No key chosen. Nothing was saved.");
    process.exit(1);
  }
}

if (!/^[A-Z0-9_]+$/.test(key)) {
  console.error("Key names use capital letters, digits and underscores only.");
  process.exit(1);
}
if (!known.includes(key)) {
  console.error(`${key} is not in .env.example. Add it there first so everyone knows it exists.`);
  process.exit(1);
}

const value = await ask(`Paste the value for ${key} (input is hidden): `, { hidden: true });
if (!value) {
  console.error("No value entered. Nothing was saved.");
  process.exit(1);
}

await set(key, value, { path: ENV, quiet: true });
console.log(`Saved ${key} to .env (encrypted). The value was not displayed.`);
