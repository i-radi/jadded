# Business Workspace (`Business/`)

Welcome to the **RadiBoilerplate** Business & Jira workspace. Use this folder to collaborate with AI agents on requirements before writing code.

## Folder Structure
- `docs/` — Approved and draft Business Requirements Documents (BRDs).
  - `01-ecommerce-catalog-brd.md` — Reference BRD for the built-in Auth + Product Catalog + DataTable feature.
- `templates/` — Reusable templates for new initiatives:
  - `BRD-template.md`
  - `epic-and-stories-template.md`
  - `jira-import-template.csv`

## Workflow
1. Copy `templates/BRD-template.md` to `docs/02-<feature>-brd.md`.
2. Discuss requirements with the Product Owner agent.
3. Break down into stories (`templates/epic-and-stories-template.md`) and export to Jira (`templates/jira-import-template.csv`).
4. Hand off to Backend, Web, and Mobile engineers.
