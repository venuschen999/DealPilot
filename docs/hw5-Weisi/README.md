# HW5: Custom skill + MCP integration

Course assignment (due 2026-12-06 11:59 pm), done on branch `chore/hw5-skill-mcp`.
Rubric: custom skill quality and iteration 25 pts · MCP integration and demo 17.5 pts · retrospective 7.5 pts.

## Deliverables and status

| #   | Deliverable                                                                                                             | Where                                      | Status                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| 1   | Skill v1 with name/description metadata                                                                                 | `.claude/skills/tdd-issue/SKILL.md`        | Done (`6db8d57`)                                                                                           |
| 2   | Skill run on real task 1 + session log                                                                                  | `docs/hw5-Weisi/skill-run-1.md`            | Done: #12 on `feat/12-ranking-presets-properties` (14 commits; found and fixed a `dealScore` rounding bug) |
| 3   | v1 → v2 iteration: keep v1 as `.claude/skills/tdd-issue/v1.md`, write v2 from what went wrong in run 1, explain changes | `docs/hw5-Weisi/skill-iteration.md`        | Done: 11 changes, each traced to run 1                                                                     |
| 4   | Skill v2 run on real task 2 + session log                                                                               | `docs/hw5-Weisi/skill-run-2.md`            | Done: #13 on `chore/13-app-schema` (7 commits; 5 of 11 v2 changes used, 5 gaps found for v3)               |
| 5   | MCP server config (Playwright, project scope, version pinned)                                                           | `.mcp.json`                                | Done (`6db8d57`); must be approved in each clone                                                           |
| 6   | MCP demo: drive `/sign-in` at 390 px (email, check-email, expired-link states) and guest redirect from `/wishlist`      | `docs/hw5-Weisi/mcp-demo.md` + screenshots | Done (4 findings; see demo)                                                                                |
| 7   | MCP setup docs (how to reproduce)                                                                                       | `docs/hw5-Weisi/mcp-setup.md`              | Done                                                                                                       |
| 8   | Retrospective, 1–2 pages                                                                                                | Submitted separately (not in repo)         | Done: answers the 3 assignment questions with evidence from both runs and the demo                         |

## Notes

- Issue #12 is assigned to a teammate and needs fast-check (new dependency): the skill should stop and ask on both.
- v2 changes must come from what actually happened in run 1, not invented flaws.
- Keep v1 as `v1.md` inside the skill folder, not as a second skill folder (that would register a second slash command).
