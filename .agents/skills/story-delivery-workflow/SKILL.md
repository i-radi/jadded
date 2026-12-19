---
name: story-delivery-workflow
description: Mandatory multi-agent Story Delivery Pipeline for Jadded (Business Gap Gate -> Contract Freeze -> Parallel Dev -> Read-Only Tech Lead Review Loop -> Simple QA Test & Bug Loop -> Per-Story Commit & End-of-Sprint PR -> Sprint Integrations Briefing).
---

# Story Delivery Workflow (`Jadded`)

Every User Story (`STORY-XXX`) MUST follow this exact 6-stage pipeline, and every Sprint ends with the Stage 7 Integrations Briefing. No shortcuts, no skipping review or QA, and no premature commits.

## Stage 1 — Business Gap Analysis (`product-owner`)
1. Analyze the target Story against `Business/docs/02-jadded-marketplace-brd.md` and `Business/docs/02-jadded-epics-and-stories.md`.
2. Check for ambiguities, missing edge cases, unconfirmed business rules, or missing error codes.
3. **If Business Gaps exist:**
   - Output a numbered list (`1, 2, 3...`) describing each gap and a clear **Recommended Proposal** for each point.
   - **STOP** and wait for `@i-radi` confirmation before writing any code.
4. **If No Business Gaps exist:**
   - Explicitly state `"No Business Gaps"` and proceed immediately to Stage 2.

## Stage 2 — Contract Freeze (`technical-lead`, Read-Only)
1. Before parallel coding begins, `technical-lead` publishes a concise **Contract Freeze Spec**:
   - Endpoints, HTTP methods, and auth/role requirements
   - Request/Response JSON field names and types
   - Machine-readable `ApiErrorCodes` and HTTP status codes
   - DB migration / entity impact
2. No implementation subagent starts until the Contract Freeze Spec is locked.

## Stage 3 — Parallel Implementation (`backend-engineer` || `frontend-engineer` || `mobile-engineer`)
1. Launch applicable platform engineers **in parallel** (`invoke_subagent`) with the frozen contract and strict directory ownership:
   - `backend-engineer` → `API/` and `db/` ONLY
   - `frontend-engineer` → `Web/` ONLY
   - `mobile-engineer` → `Mobile/` ONLY
2. Subagents implement production code only for their owned directories and **NEVER** run `git commit`, `git push`, or `gh pr create`.

## Stage 4 — Read-Only Code Review Loop (`technical-lead`, Max 3 Rounds)
1. `technical-lead` is **100% Read-Only**: it inspects the diff/files and **NEVER** edits or creates source code files.
2. Output is strictly either:
   - **`APPROVED`** (all contracts, security, architecture guardrails, RTL/i18n, and code quality satisfied), OR
   - Structured **Review Comments**:
     `[Blocker | Major | Minor] <FilePath>:<Line> — <Issue> — <Required Fix> — Owner: <backend-engineer | frontend-engineer | mobile-engineer>`
3. Owning subagents fix all `Blocker`/`Major` comments and re-submit to `technical-lead`.
4. **Max 3 Rounds:** If not `APPROVED` after Round 3, escalate to `@i-radi`.

## Stage 5 — Focused QA Testing & Bug-Fix Loop (`qa-engineer`, Max 3 Rounds)
1. Runs **ONLY after** `technical-lead` outputs `APPROVED`.
2. **Simple & Focused Test Cases:** `qa-engineer` writes the simplest, most direct test cases covering the happy path and critical validation/error paths (no over-engineered mocks or redundant boilerplate).
3. **Test-Files-Only Ownership:** `qa-engineer` edits ONLY test files (`API/tests/`, `Web/src/**/*.test.*`, `Mobile/__tests__/`) — NEVER edits production code.
4. Runs applicable quality gates (`API`, `Web`, `Mobile`) sequentially per `AGENTS.md`.
5. **If any bug or test failure occurs:**
   - `qa-engineer` emits a structured **Bug Report (`BUG-XXX`)** naming the failing test/case, expected vs actual behavior, and owning agent.
   - Owning subagent fixes the bug → `technical-lead` reviews fix → `qa-engineer` re-runs tests.
   - **Max 3 Rounds:** If still failing after Round 3, escalate to `@i-radi`.

## Stage 6 — Per-Story Commit & Single End-of-Sprint PR (Orchestrator Only)
1. **After each Story** passes Stage 4 (`APPROVED`) and Stage 5 (`ALL TESTS PASSED`), the Orchestrator creates **1 clean commit** on the active Sprint branch:
   `feat(STORY-XXX): <concise summary>`
2. **At the end of the Sprint** (all Sprint stories committed and all 3 quality gates green), the Orchestrator pushes the Sprint branch and opens **1 single Pull Request** targeting `Production` via `gh pr create --base Production`.
3. **STOP IMMEDIATELY** after `gh pr create` — `@i-radi` manually reviews, approves, and merges in the GitHub UI.

## Stage 7 — Sprint Integrations Briefing (`integrations-engineer`, once per Sprint)
1. Runs at the end of every Sprint (after all Sprint stories pass Stage 4 and 5, included in the Sprint PR or opened right after it). It never runs inside the per-story loop.
2. `integrations-engineer` audits every external integration touched by the Sprint (OAuth providers, Email, WhatsApp, R2, payments, push, CI/CD, EAS) and writes `Business/docs/integrations/sprint-<N>-integrations.md` following the briefing template in `.agents/agents/integrations-engineer.md`: accounts to create, step-by-step instructions to obtain each key (researched with `search_web` from current official docs), exact variable names and where they go (GitHub Secret/Variable, Cloud Run Secret Manager, `EXPO_PUBLIC_*`), smoke tests, cost/risk, and a `Needed now | next Sprint | Optional` status table.
3. The briefing contains NO real secrets. The orchestrator summarizes it to `@i-radi` in chat so accounts and keys can be prepared before the next Sprint.

## Model Tier Routing (Provider-Agnostic)

Avoid hardcoding a single vendor model into agent definitions. Route each role by **effort tier** and map the tier to whichever model family the active session supports:

| Tier | Agents / Situations | Gemini (Antigravity) | Claude | GPT |
| --- | --- | --- | --- | --- |
| **Tier 1 — Deep** | Complex `technical-lead` Contract Freeze / Review, hard `payments`/`security`/migration tasks, or **Round 3 escalation** after 2 failed review/QA rounds | `Gemini Carbon (High)` | `Opus` | Flagship reasoning model (high effort) |
| **Tier 2 — Balanced** | Orchestrator, routine `technical-lead` review, `backend-engineer` | `Gemini Neon (Medium)` (or `pro`) | `Sonnet` | Standard coding model (medium effort) |
| **Tier 3 — Fast** | `frontend-engineer`, `mobile-engineer`, `qa-engineer`, `product-owner`, `integrations-engineer` | `Gemini Helium (Medium)` (or `flash`) | `Haiku` *(or `Sonnet` for complex UI/BRD work)* | Mini / fast model |

### Notes for Antigravity (`invoke_subagent`)
- In Gemini sessions, pass the explicit Gemini model names above (or `pro` / `flash` / `flash_lite`).
- In non-Gemini sessions (e.g., Claude in Antigravity), default to `inherit` so subagents stay on the active session model (optionally downgrade **Tier 3** tasks to `flash` / `Gemini Helium (Medium)` when speed and quota matter).
- Escalate a subagent or `technical-lead` to **Tier 1 — Deep** only when complexity warrants it or after two unsuccessful review/QA rounds.
