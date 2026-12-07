import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      include: ["src/lib/**"],
      // Global gate (PRD: >= 70%) plus a separate gate for the ranking engine
      // (CLAUDE.md: >= 90%). Vitest checks glob thresholds independently of the
      // global ones, so a well-covered codebase can't hide a weak ranking module.
      // If src/lib/ranking moves, update this glob: a glob matching no files passes.
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
        "src/lib/ranking/**": {
          lines: 90,
          functions: 90,
          branches: 90,
          statements: 90,
        },
      },
    },
  },
});
