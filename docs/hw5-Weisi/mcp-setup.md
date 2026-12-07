# MCP setup: Playwright MCP for DealPilot

The Playwright MCP server lets Claude Code drive a real Chromium browser against the local dev server: navigate, resize to 390 px, fill forms, read the accessibility tree and console, and save screenshots. DealPilot uses it to check UI states against `docs/design/DESIGN.md` before the Playwright E2E suite (#25) exists.

## Why Playwright MCP

- The PRD requires every page to work at 390 px and have 0 critical axe violations. Unit tests can't see layout, so a browser has to.
- It returns an accessibility snapshot (roles, names, refs), so Claude checks labels and buttons the way a screen reader sees them, not only pixels.
- It is the same engine the E2E suite will use, so selectors and flows found here carry over to `e2e/`.

## Configuration (project scope, committed)

`.mcp.json` in the repo root:

```json
{
  "mcpServers": {
    "playwright": {
      "type": "stdio",
      "command": "npx",
      "args": ["@playwright/mcp@0.0.86"],
      "env": {}
    }
  }
}
```

- **Project scope:** checked in, so every clone gets the same server. Equivalent CLI: `claude mcp add --scope project playwright -- npx @playwright/mcp@0.0.86`.
- **Version pinned** (`@0.0.86`, not `@latest`): a new release can't change tool names or behavior in the middle of the course, and `npx` won't pull unreviewed code on each start.
- **No secrets:** `env` is empty. The server only reaches `http://localhost:3000`.

## Reproduce

1. Prerequisites: Node 20+, Docker Desktop, Claude Code.
2. Local app setup (see `README.md`): `npm install`, `docker compose up -d db`, create `.env` with `DATABASE_URL` and `AUTH_SECRET`, `npx prisma migrate dev`, `npm run dev`.
3. Start `claude` in the repo root. Claude Code asks once whether to trust the project MCP servers in `.mcp.json`: approve `playwright`. (Approval is stored per user in `.claude/settings.local.json` as `enabledMcpjsonServers`, which is gitignored, so each clone approves it again.)
4. Check it is connected: run `/mcp`. `playwright` should show as connected with its `browser_*` tools.
5. The first run downloads `@playwright/mcp` and its Chromium build, which can take a minute.
6. Ask Claude, for example: "With the Playwright MCP, resize to 390×844, open http://localhost:3000/wishlist as a guest, and screenshot where it lands."

## Permissions

- The browser tools run under the normal permission prompts. Navigation stays on `localhost:3000`; the project's deny rules (no `curl`/`wget`, no `.env` reads) still apply to Claude's own tools.
- The server writes snapshots and console logs to `.playwright-mcp/`, which is gitignored. Screenshots for the demo are saved under `docs/hw5-Weisi/screenshots/` on purpose.

## Troubleshooting

| Symptom                                                                            | Cause and fix                                                                                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `/mcp` doesn't list `playwright`                                                   | The project server wasn't approved. Restart `claude` in the repo root and accept, or run `claude mcp reset-project-choices`.                    |
| Pages render an empty `<main>` and the console shows `[auth][error] MissingSecret` | No `.env` / `AUTH_SECRET` in this clone. Create `.env` as in `README.md`, then restart `npm run dev`. (Hit during the demo: see `mcp-demo.md`.) |
| Browser fails to launch                                                            | Run `npx playwright install chromium` once.                                                                                                     |
| `ERR_CONNECTION_REFUSED`                                                           | The dev server isn't running on port 3000.                                                                                                      |
