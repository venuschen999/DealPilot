# Stop hook demo: session rooted at the worktree, 2026-12-11

## Step 1: failing file

- I created the untracked file `src/hook-demo.ts` containing `export const hookDemo: number = "not a number";` and did not commit it.
- I then ended my turn. The Stop hook fired, blocked the stop, and handed me the feedback below. I received it in two parts, quoted here exactly.

### Part 1 (harness system reminder)

```
Stop hook feedback:
Quality gate failed: `npm run typecheck` exited 2 with 1 uncommitted code file(s).
Fix the cause (do not weaken the check, disable rules or lower thresholds), re-run it, then finish.
--- last 40 lines ---
Generating route types...
✓ Types generated successfully
src/hook-demo.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'.
```

### Part 2 (blocking-error line)

```
Stop hook blocking error from command: "node "$CLAUDE_PROJECT_DIR/.claude/hooks/quality-gate.mjs"": Quality gate failed: `npm run typecheck` exited 2 with 1 uncommitted code file(s).
Fix the cause (do not weaken the check, disable rules or lower thresholds), re-run it, then finish.
--- last 40 lines ---
Generating route types...
✓ Types generated successfully
src/hook-demo.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'.
```

The feedback names only typecheck. Either lint and format:check passed before it and test was not reached, or the hook stops at the first failure. The feedback does not say which.

## Step 2: fix

- I changed the file to `export const hookDemo: number = 1;` and ended my turn again.
- Outcome: see the end of this session's turn (to be appended).
- Before ending the turn, I re-ran `npm run typecheck` by hand, as the hook asked: exit 0. `git status` still shows `src/hook-demo.ts` as untracked and uncommitted, so the hook should see a code file and run all four gates.
- If the hook passes, it produces no feedback and the turn simply ends. If no new "Stop hook feedback" appears after this point, the hook ran and passed, but I cannot observe that from inside this session.

## Step 2 outcome (added by the parent session from the native session's transcript)

After the second stop, with `src/hook-demo.ts` containing `= 1` and still uncommitted, no further "Stop hook feedback" appeared. The session's turn ended and it went idle. So the hook ran its gates on an uncommitted code file and let the stop through. The parent session then deleted `src/hook-demo.ts`; it was never committed.
