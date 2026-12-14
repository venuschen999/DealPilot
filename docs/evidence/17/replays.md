# Replays of the #17 red/green commits and the Stop hook (2026-12-11)

The original logs from 2026-12-07 were in a session scratchpad that was cleared before this evidence was written, so they are not quoted.
These are fresh re-runs of the committed code, each in a detached throwaway worktree (`git worktree add --detach <dir> <sha>`, `node_modules` symlinked), using the same test command.
Cycles 5 and 6 (`6d5d42f`, `04f220f`) record their original failure output in the commit body.

## `8798322`: `npx vitest run src/lib/ranking/presets.test.ts`

```
 FAIL  src/lib/ranking/presets.test.ts [ src/lib/ranking/presets.test.ts ]
Error: Cannot find module './presets' imported from <replay>/8798322/src/lib/ranking/presets.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

## `8dee0f8`: `npx vitest run src/lib/ranking/presets.test.ts`

```
 Test Files  1 passed (1)
      Tests  16 passed (16)
```

## `2b4f8f7`: `npx vitest run src/lib/search/client.test.ts`

```
 FAIL  src/lib/search/client.test.ts [ src/lib/search/client.test.ts ]
Error: Cannot find module './client' imported from <replay>/2b4f8f7/src/lib/search/client.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

## `eadef0f`: `npx vitest run src/lib/search/client.test.ts`

```
 Test Files  1 passed (1)
      Tests  13 passed (13)
```

## `2f317aa`: `npx vitest run src/app/results`

```
 FAIL  src/app/results/format.test.ts [ src/app/results/format.test.ts ]
Error: Cannot find module './format' imported from <replay>/2f317aa/src/app/results/format.test.ts
 FAIL  src/app/results/results-params.test.ts [ src/app/results/results-params.test.ts ]
Error: Cannot find module './results-params' imported from <replay>/2f317aa/src/app/results/results-params.test.ts
 Test Files  2 failed (2)
      Tests  no tests
```

## `9326b28`: `npx vitest run src/app/results`

```
 Test Files  2 passed (2)
      Tests  30 passed (30)
```

## `708e231`: `npx vitest run src/app/results/ResultsView.test.tsx`

```
 FAIL  src/app/results/ResultsView.test.tsx [ src/app/results/ResultsView.test.tsx ]
Error: Failed to resolve import "./ResultsView" from "src/app/results/ResultsView.test.tsx". Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
```

## `1088ca1`: `npx vitest run src/app/results/ResultsView.test.tsx`

```
 Test Files  1 passed (1)
      Tests  22 passed (22)
```

## Stop hook `.claude/hooks/quality-gate.mjs`, run by hand in a throwaway worktree at `51f6083`

Input is JSON on stdin, the way Claude Code calls the hook. Exit code is always 0; the decision is in stdout.

### clean: no uncommitted code files

```
(no output: stop allowed)
```

### pass: untracked src/hook-demo.ts = 1 (all four gates run, ~5 s)

```
(no output: stop allowed)
```

### fail: untracked src/hook-demo.ts with a type error

```
{"decision":"block","reason":"Quality gate failed: `npm run typecheck` exited 2 with 1 uncommitted code file(s).
Fix the cause (do not weaken the check, disable rules or lower thresholds), re-run it, then finish.
--- last 40 lines ---
Generating route types...
✓ Types generated successfully
src/hook-demo.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'."}
```

### fail-active: same, with stop_hook_active true

```
{"systemMessage":"Quality gate failed: `npm run typecheck` exited 1 with 1 uncommitted code file(s). It was already reported once this turn, so the stop is allowed. Fix it before committing; CI runs the same check."}
```

In the `fail-active` run, typecheck exited 1 rather than 2; both outputs are quoted exactly as the hook produced them.
