#!/usr/bin/env node
// Claude Code Stop hook: before Claude ends a turn with uncommitted code
// changes, run the CLAUDE.md "before declaring a task done" gates
// (lint, format:check, typecheck, test). If one fails, block the stop and give
// Claude the failing check and the end of its output so it fixes it first.
//
// Loop safety: when Claude is already continuing because of this hook
// (stop_hook_active), a still-failing gate is reported to the human as a
// visible warning instead of blocking again, so a turn can never loop forever.
// Never installs dependencies, never prints environment values, never calls
// Claude. Output: JSON on stdout (decision/reason or systemMessage), exit 0.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const CODE_FILE = /\.(ts|tsx|js|mjs|cjs|json|css|ya?ml)$/;
const GATES = [
  ["lint", ["run", "--silent", "lint"]],
  ["format:check", ["run", "--silent", "format:check"]],
  ["typecheck", ["run", "--silent", "typecheck"]],
  ["test", ["test", "--silent"]],
];
const TAIL_LINES = 40;

function readInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

// Uncommitted (staged, unstaged or untracked) code files; docs-only turns skip.
function changedCodeFiles(cwd) {
  const out = execFileSync("git", ["status", "--porcelain", "-uall"], {
    cwd,
    encoding: "utf8",
  });
  return out
    .split("\n")
    .filter(Boolean)
    .map((line) => line.slice(3).split(" -> ").pop().replace(/^"|"$/g, ""))
    .filter((path) => CODE_FILE.test(path));
}

function runGates(cwd) {
  for (const [name, args] of GATES) {
    const res = spawnSync("npm", args, {
      cwd,
      encoding: "utf8",
      env: { ...process.env, CI: "1", FORCE_COLOR: "0" },
      timeout: 240_000,
    });
    if (res.status !== 0) {
      const output = `${res.stdout ?? ""}${res.stderr ?? ""}`.trimEnd();
      const tail = output.split("\n").slice(-TAIL_LINES).join("\n");
      return {
        name,
        status: res.status,
        tail: tail || String(res.error ?? ""),
      };
    }
  }
  return null;
}

function emit(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exit(0);
}

const input = readInput();
const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

let changed;
try {
  changed = changedCodeFiles(cwd);
} catch {
  emit({ systemMessage: "quality-gate: not a git checkout; checks skipped." });
}
if (changed.length === 0) process.exit(0);

if (!existsSync(join(cwd, "node_modules"))) {
  emit({
    systemMessage:
      "quality-gate: node_modules is missing, so lint/typecheck/tests were not run. Run `npm ci` yourself; this hook never installs dependencies.",
  });
}

const failure = runGates(cwd);
if (!failure) process.exit(0);

const summary = `Quality gate failed: \`npm run ${failure.name}\` exited ${failure.status} with ${changed.length} uncommitted code file(s).`;
if (input.stop_hook_active) {
  emit({
    systemMessage: `${summary} It was already reported once this turn, so the stop is allowed. Fix it before committing; CI runs the same check.`,
  });
}
emit({
  decision: "block",
  reason: `${summary}\nFix the cause (do not weaken the check, disable rules or lower thresholds), re-run it, then finish.\n--- last ${TAIL_LINES} lines ---\n${failure.tail}`,
});
