# Business & Product Owner Workspace (`Business/`)

This folder is the single source of truth for Business Requirements Documents (BRDs), Epics, User Stories, Acceptance Criteria, and Jira-ready CSV exports for **RadiBoilerplate**.

## How Agents Work Here
1. **Product Owner / BA Agent** (`.agents/agents/product-owner.md`):
   - Interviews the stakeholder, drafts or updates BRDs in `Business/docs/`.
   - Breaks down requirements into Epics, User Stories, and Acceptance Criteria (`Given / When / Then`).
   - Generates Jira-ready CSV files using `Business/templates/jira-import-template.csv`.
2. **Technical Lead Agent** (`.agents/agents/technical-lead.md`):
   - Reads the approved BRD and translates stories into API vertical slices (`API/`), Web features (`Web/`), and Mobile screens (`Mobile/`).
3. **QA Engineer Agent** (`.agents/agents/qa-engineer.md`):
   - Verifies every Acceptance Criterion against unit, integration, and UI tests.

## Rules
- Never put secrets, customer PII, or production credentials in `Business/`.
- Every BRD must define: Problem Statement, Scope (In/Out), Personas, Functional Requirements, Non-Functional Requirements, API/Data Contract impact, and Acceptance Criteria.
- Keep story IDs stable (`EPIC-XX`, `STORY-XXX`, `BUG-XXX`) so Jira CSV imports remain idempotent.
