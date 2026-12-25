import { defineConfig } from "@playwright/test";

/**
 * Visual capture and compare of the built app. Kept outside `tests/e2e/` so CI and `test:e2e`
 * never run it. Needs `pnpm run build` first.
 *
 * - `pnpm run test:visual:capture` writes to `EMK_VISUAL_OUT_DIR`.
 * - `pnpm run test:visual:compare` reads `EMK_VISUAL_BEFORE_DIR` and `EMK_VISUAL_AFTER_DIR`
 *   and writes to `EMK_VISUAL_DIFF_DIR`.
 */
export default defineConfig({
  testDir: "./tests/visual",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: "list",
});
