import { defineConfig } from "vitest/config";

// Tests read the workspace packages' TypeScript source (the "source" export condition), like `pnpm dev` does,
// so they never run against a stale build.
export default defineConfig({
  resolve: { conditions: ["source"] },
  ssr: { resolve: { conditions: ["source"] } },
});
