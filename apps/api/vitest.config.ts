import { defineConfig } from "vitest/config";

// Tests read the workspace packages' TypeScript source (the "source" export condition), like `pnpm dev` does,
// so they never run against a stale build.
export default defineConfig({
  resolve: { conditions: ["source"] },
  ssr: { resolve: { conditions: ["source"] } },
  // Each database test keeps one long transaction open on the shared ledger accounts, so two files at the same time
  // could wait for each other forever. The app itself uses one short transaction per step.
  test: { fileParallelism: !process.env.DATABASE_URL },
});
