# Business Workspace (`Business/`)

Single source of truth for **Jadded (جَدِّد)** Business Requirements Documents (BRDs), Epics, User Stories, Acceptance Criteria, and Jira CSV exports.

## Folder Structure
- `docs/` — Approved and reference BRDs & Backlogs:
  - `02-jadded-marketplace-brd.md` — **Approved `BRD-002`** for the Jadded Egyptian Home Goods Marketplace (`MVP v1.0`).
  - `02-jadded-epics-and-stories.md` — 8 Epics (`EPIC-00`–`EPIC-07`), 30 Stories (`STORY-001`–`STORY-030`), 129 Story Points, 6 Sprints.
  - `02-jadded-jira-import.csv` — Validated Jira CSV import for all 8 Epics & 30 Stories.
  - `01-ecommerce-catalog-brd.md` — Reference BRD for the starter Auth + Catalog + DataTable module.
- `templates/` — Reusable templates (`BRD-template.md`, `epic-and-stories-template.md`, `jira-import-template.csv`).

## Story Delivery Workflow
Every Story follows the mandatory 6-stage pipeline in `.agents/skills/story-delivery-workflow/SKILL.md`:
1. **Product Owner (`product-owner`)** runs the Business Gap Gate and waits for `@i-radi` confirmation if gaps exist.
2. **Technical Lead (`technical-lead`)** freezes the API/Domain contract before parallel coding.
3. **Backend, Web & Mobile Engineers** implement in parallel with strict directory ownership.
4. **Technical Lead** performs Read-Only code review loops until `APPROVED`.
5. **QA Engineer (`qa-engineer`)** writes simple focused tests and runs all quality gates.
6. **Orchestrator** commits per completed Story and opens 1 PR per Sprint targeting `Production`.
