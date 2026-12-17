# Skills Playbook

Consolidated operational skills for building, logging, testing, and delivering features and bug fixes.

---

## Skill 1: `request-pipeline`
Apply to every MediatR request handler in `Jadded.Application/Features/`.

### Pipeline Order
`ValidationBehavior` → `DistributedLockBehavior` → `IdempotencyBehavior` → `TransactionalBehavior` → `Handler`

### Marker Matrix (`<Verb><Entity>Request`)
| Feature Category | `IDistributedLockRequest` | `IIdempotentRequest` | `ITransactionalRequest` |
|---|---|---|---|
| **Payments, captures, refunds, payouts, ledger postings, wallet transfers** | Required | Required (`IsIdempotencyKeyRequired => true`) | Required |
| **Order / Booking / Resource creation, confirmation, cancellation with side effects** | Required | Recommended (`IsIdempotencyKeyRequired => false` if legacy clients omit header) | Required |
| **Multi-entity write mutations** | When concurrent writes race | Optional | Required |
| **Pure read queries (`Get*`, `List*`)** | No | No | No |

### Key Rules
- `IIdempotentRequest` inherits `IDistributedLockRequest` and must implement `GetLockKey(ICurrentUser)`.
- Never hold a database transaction (`ITransactionalRequest`) open across an external HTTP call.
- Use `IRollbackOnFailure` (instead of `ITransactionalRequest`) only when returning a failure `Response<T>` must roll back all staged DB writes.
- `ApiExceptionHandler` automatically maps `DbUpdateConcurrencyException` to `409 CONCURRENCY_CONFLICT`.

---

## Skill 2: `serilog-logging`
1. Use `[LoggerMessage]` source-generated structured log methods with named properties (never string interpolation).
2. **Outbound External HTTP:** Chain `.AddExternalHttpDefaults()` on every Refit client in `Jadded.Infrastructure/DependencyInjection.cs` (`ExternalHttpLoggingHandler` + Polly resilience). Pass `logBodies: false` for OTPs, tokens, or documents; pass `enableRetries: false` for non-idempotent billed calls (`POST` charges).
3. **Inbound Webhooks:** Ensure callback routes match `InboundWebhookLoggingMiddleware.IsThirdPartyInboundPath` so payloads are logged with `HttpPayloadRedactor`.
4. **Never Log Unredacted:** Passwords, passcodes, JWT/refresh tokens, API keys, webhook signatures, card PAN/CVV, or raw bank credentials.

---

## Skill 3: `integration-testing`
- Tests live in `api/tests/Jadded.Tests/Integration/`.
- `PostgresApiFactory` (`WebApplicationFactory<Program>`) + `PostgresApiTestBase` runs the real HTTP pipeline against cloned PostgreSQL 17 scratch databases (`JADDED_TEST_DB` / `JADDED_TEST_TEMPLATE_DB`).
- Mark DB-dependent tests `[PostgresFact]` or `[PostgresApiFact]`.
- Replace external HTTP providers with fake Refit implementations or test doubles — never call live third-party services in tests.
- Cover: success, validation (`400`), auth (`401`/`403`), not-found (`404`), conflict/idempotency (`409`), and DB persistence.

---

## Skill 4: `jira-story-pipeline` (legacy 3-Phase Delivery — superseded by `story-delivery-workflow`)
> Jadded now uses `.agents/skills/story-delivery-workflow/SKILL.md` (backend ∥ frontend ∥ mobile, read-only tech-lead review, QA bug loop, 1 commit per story, 1 PR per sprint, Sprint Integrations Briefing). The steps below are kept for reference only.
1. **Intake:** Fetch story via `.agents/scripts/jira-client.ps1 get <KEY>`. Exclude QA subtasks.
2. **Plan (`product-owner`, strong tier):** Audit `api/` and `mobile/` (Delete / Modify / Implement Fresh), declare frontend surface, list Real Business Gaps, and produce the Locked API Contract.
3. **Business Gap Gate:** If real gaps exist, ask the user and wait for confirmation before writing code.
4. **Branch:** Create `story/<KEY>` from `dev` and push immediately.
5. **Implement (`backend-engineer` ∥ `mobile-engineer`, implementation tier):** Implement both sides against the Locked API Contract, run verification gates, commit each subtask `feat(<SUBTASK_KEY>): <summary>`.
6. **PR, Review & Merge:** Open one PR to `dev` with QA Handoff Note. Export diff, run `technical-lead` (review tier). Fix any `CHANGES_REQUESTED` via Phase 2 agents. Merge only when `technical-lead` says `APPROVED` and CI is green.
7. **Complete:** Transition story to `Ready For QA` (dev subtasks `Done`, QA subtasks untouched).

---

## Skill 5: `jira-bug-pipeline`
1. **Intake:** Fetch bug, extract steps to reproduce, expected vs actual, logs/stack traces.
2. **Branch:** Create `bug/<BUG_KEY>` from `dev`.
3. **Root Cause & Regression Test First:** Pinpoint exact line/query/component; design the regression test that proves the fix.
4. **Fix & Verify:** Fix via Phase 2 agents, run full unit tests + `tsc` + `jest`, commit `fix(<BUG_KEY>): <summary>`.
5. **PR, Review & Merge:** Same review gate via `technical-lead` + CI before merging to `dev` and moving to `Ready For QA`.

---

## Skill 6: `e2e-testing-pipeline`
1. **Pre-flight:** Verify device (`adb devices`), build/APK, test credentials, and target API health (`/health/ready`).
2. **Execute & Triage:** Classify every failure into **External/Config Blocker** (missing secret/env) vs **Code Defect**.
3. **Cluster & Report:** Group related defects by technical root cause before filing bugs with screenshots/recordings attached.
