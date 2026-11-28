# Architecture and design notes

## Context

LogLens helps a developer investigate a chosen application log group over a bounded time range. It retrieves events, normalizes them, groups recurring patterns and creates an evidence-backed report. An LLM is optional and is only used to enrich the report, not as the source of truth for event counts.

## Containers / processes

1. **React browser app:** Auth UI, overview, log explorer, investigation history and report drawer.
2. **Express API:** Authentication, request validation, ownership checks, persistence and read APIs.
3. **Node worker:** Claims pending investigation rows using PostgreSQL row locking, queries the configured log source, runs analysis and saves the report.
4. **PostgreSQL:** User accounts, job state, evidence, report JSON and lifecycle events.
5. **Log provider:** Mock event source for local development or AWS CloudWatch Logs Insights for real integration.
6. **Analysis engine:** Deterministic severity counting, message fingerprinting, recurring-pattern grouping, cause heuristics and timeline aggregation.
7. **AI enrichment:** Optional provider call with sanitized and size-limited evidence.

## Key design choices

- **Asynchronous API:** Investigation creation returns `202 Accepted`; the browser reads status from `GET /investigations/:id`.
- **Worker isolation:** The API remains responsive while CloudWatch queries and AI calls run.
- **PostgreSQL queue for MVP:** `FOR UPDATE SKIP LOCKED` prevents two worker processes from claiming the same pending row. SQS is a future replacement when queue requirements grow.
- **Evidence first:** Counts, patterns and evidence samples originate from retrieved logs. AI cannot change the raw evidence list or deterministic counts.
- **Bounded scans:** API validation limits time windows to seven days; CloudWatch result limits are configurable.
- **Provider abstraction:** Mock and CloudWatch data sources share the same high-level interface.

## Sequence

```mermaid
sequenceDiagram
    actor Developer
    participant UI as React
    participant API as Express
    participant DB as PostgreSQL
    participant Worker as Node worker
    participant Source as Mock / CloudWatch
    participant AI as Optional AI provider

    Developer->>UI: Choose log group and time range
    UI->>API: POST /investigations
    API->>DB: Insert PENDING job
    API-->>UI: 202 + investigationId
    Worker->>DB: Claim one job (row lock)
    Worker->>Source: Query log events
    Source-->>Worker: Events
    Worker->>Worker: Normalize, group and count
    Worker->>Worker: Redact sensitive fields
    opt AI configured
      Worker->>AI: Send sanitized summary/evidence
      AI-->>Worker: Suggested narrative
    end
    Worker->>DB: Save report, evidence and COMPLETED status
    UI->>API: GET /investigations/:id
    API->>DB: Read investigation
    DB-->>API: Report and evidence
    API-->>UI: JSON response
    UI-->>Developer: Render report
```

## Data model

- `users`: account ID, normalized email, password hash and creation timestamp.
- `investigations`: owner, source, region, log group, time range, lifecycle status, query ID, evidence and report.
- `investigation_events`: append-only lifecycle messages associated with an investigation.

## Report contract

`report` stores:

- `severity`, `summary`;
- `stats` (`total`, `info`, `warn`, `error`, `fatal`);
- `affectedServices`;
- `topPatterns` with occurrence count, service set, timestamps and sample request IDs;
- `possibleCauses` with confidence, rationale and validation checks;
- `recommendations`;
- `timeline` aggregated into five-minute buckets;
- `evidence` with the newest bounded sample of source events;
- metadata identifying deterministic or AI-assisted generation.

Possible causes are hypotheses and must be validated against metrics, traces, change history and system context.

## Failure handling

- CloudWatch query failure/timeout: mark job `FAILED` with a concise error.
- AI provider failure: preserve deterministic report and add an AI-unavailable note.
- Empty result set: complete with zero counts and an explicit no-matching-events summary.
- API error: use a consistent JSON error envelope.
- Worker collision: database row locking prevents duplicate claims by concurrent workers.

## Security boundaries

- API access uses bearer JWTs; report and history queries are scoped by `user_id`.
- AWS credentials remain server-side and should come from workload IAM roles.
- Terraform policy is an example; validate and reduce permissions in the target account.
- Log content is untrusted data. It must not be treated as model instructions.
- Common credentials and email patterns are redacted before optional AI submission; this is best-effort, not a DLP guarantee.
