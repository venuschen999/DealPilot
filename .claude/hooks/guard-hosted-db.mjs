#!/usr/bin/env node
// Claude Code PreToolUse hook (Bash). Blocks database-changing Prisma commands
// and the Vercel build script unless every database they would use is local.
// Permission rules match command text only; they can't see that DATABASE_URL
// points at a hosted (Neon) database. Hosted migrations happen in the Vercel
// build after a reviewed merge, or by a human, never from a Claude session.
//
// Exit 0 = allow, exit 2 = block (stderr is shown to Claude). Prints hosts
// only, never URLs or passwords. Reads the DATABASE_URL line of .env only to
// get its host, because Prisma loads .env itself.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const GUARDED =
  /\bprisma\s+(migrate\s+(deploy|dev|reset|resolve)|db\s+(push|execute|seed))\b|vercel-build\.mjs/;
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "host.docker.internal",
]);
const URL_VARS = ["DATABASE_URL", "DATABASE_URL_UNPOOLED"];

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isLocal(host) {
  return LOCAL_HOSTS.has(host) || host.endsWith(".localhost");
}

function inlineValues(command, name) {
  const pattern = new RegExp(
    `(?:^|[\\s;&|(])${name}=("[^"]*"|'[^']*'|\\S+)`,
    "g",
  );
  return [...command.matchAll(pattern)].map((m) =>
    m[1].replace(/^["']|["']$/g, ""),
  );
}

function dotenvUrl(projectDir) {
  try {
    const text = readFileSync(join(projectDir, ".env"), "utf8");
    const line = text.split("\n").find((l) => /^\s*DATABASE_URL\s*=/.test(l));
    return line
      ? line
          .split("=")
          .slice(1)
          .join("=")
          .trim()
          .replace(/^["']|["']$/g, "")
      : null;
  } catch {
    return null;
  }
}

function targets(command, projectDir) {
  const found = [];
  for (const name of URL_VARS) {
    const inline = inlineValues(command, name);
    if (inline.length) found.push(...inline.map((value) => ({ name, value })));
    else if (process.env[name]) found.push({ name, value: process.env[name] });
  }
  if (!found.some((t) => t.name === "DATABASE_URL")) {
    const fromFile = dotenvUrl(projectDir);
    if (fromFile) found.push({ name: "DATABASE_URL (.env)", value: fromFile });
  }
  return found;
}

function verdict(command, projectDir) {
  if (!GUARDED.test(command)) return null;
  for (const { name, value } of targets(command, projectDir)) {
    if (value.includes("$"))
      return `${name} is set from a shell variable, so the hook can't tell which database it is. Write the local URL literally.`;
    const host = hostOf(value);
    if (!host) return `${name} is not a URL the hook can read.`;
    if (!isLocal(host))
      return `${name} points at ${host}, which is not a local database.`;
  }
  return null;
}

let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  let command = "";
  try {
    command = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    process.exit(0);
  }
  const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const reason = verdict(command, projectDir);
  if (!reason) process.exit(0);
  process.stderr.write(
    `guard-hosted-db: blocked. ${reason} Hosted databases are migrated only by the Vercel build after a reviewed merge to main, or by a human (see the /deploy skill).\n`,
  );
  process.exit(2);
});
