# LogLens — CloudWatch Log Investigation Assistant

An end-to-end portfolio project that investigates application logs, groups recurring errors, and generates evidence-backed troubleshooting guidance. The backend is **Node.js + Express.js**. The frontend is **React**. PostgreSQL stores users and investigation history. A separate Node worker processes long-running investigations.

> **Start in mock mode.** The complete app runs locally without an AWS account or AI API key by using a generated demo log stream and a deterministic analysis engine. Configure AWS CloudWatch and OpenAI later when you are ready.

## Features

- Email/password registration and login with JWT authentication.
- React dashboard with overview metrics, log explorer and investigation history.
- Mock log source with realistic, time-relative sample events.
- AWS CloudWatch Logs Insights integration using AWS SDK for JavaScript v3.
- Background processing: API creates a job and returns HTTP `202`; a worker queries logs and builds the report.
- Rule-based severity classification, repeated-pattern grouping, service attribution and five-minute timeline buckets.
- Optional OpenAI enrichment. When no key is configured or AI is unavailable, the deterministic report still completes.
- Sensitive-value redaction before AI prompts.
- PostgreSQL persistence for investigations, evidence, reports and event history.
- Docker Compose development environment.
- Terraform starter that creates a CloudWatch log group and a scoped reader policy.
- Unit tests for log analysis and redaction.

## Architecture at a glance

```mermaid
flowchart LR
  Browser[React dashboard] -->|REST + JWT| API[Express API]
  API --> DB[(PostgreSQL)]
  API -->|enqueue PENDING job| DB
  Worker[Node.js worker] -->|claim job| DB
  Worker --> CW[CloudWatch Logs Insights]
  Worker --> Rules[Log analysis engine]
  Rules --> Redact[Secret/PII redaction]
  Redact --> AI[Optional OpenAI API]
  Worker -->|save report/evidence| DB
  API -->|report/status| Browser
```

The first version is a **modular monolith plus a separate worker process**. PostgreSQL is the simple job queue for the MVP. SQS can replace it when you need independent worker scaling or more advanced delivery/retry semantics.

## Prerequisites

- Docker Desktop or Docker Engine with the Compose plugin.
- A modern browser.
- Optional: AWS account and AWS CLI for real CloudWatch mode.
- Optional: OpenAI API key for AI-enriched narratives.

For local development without Docker, use Node.js 20+ and PostgreSQL 14+.

## Run the complete project (recommended)

1. Open a terminal in the project root.
2. Copy `.env.example` to `.env`.
3. Start the services:

```bash
docker compose up --build
```

4. Open the dashboard at <http://localhost:5173>.
5. Create an account using any email you control and a password of at least 8 characters.
6. On the Overview page, select one of the generated log groups, choose the default recent two-hour time window, and click **Start investigation**.
7. The worker will process the job. The report drawer refreshes while the job is active.

Useful endpoints:

- Dashboard: <http://localhost:5173>
- API health: <http://localhost:4000/health>
- API base: <http://localhost:4000/api/v1>

Stop services with `Ctrl+C`. Stop and remove containers with `docker compose down`. To also delete the local PostgreSQL data volume (this deletes accounts and investigation history), run `docker compose down -v`.

## Run services manually

Start PostgreSQL only:

```bash
docker compose up -d db
```

Backend terminal:

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Worker terminal (in another terminal):

```bash
cd backend
npm install
npm run worker
```

Frontend terminal:

```bash
cd frontend
npm install
npm run dev
```

When running the backend outside Docker, the default database URL in `backend/.env.example` points to `localhost:5432`.

## Configuration

The root `.env` file is used by Docker Compose for substitutions. Never commit real secrets.

| Variable | Default | Description |
|---|---|---|
| `LOG_SOURCE` | `mock` | `mock` or `cloudwatch` |
| `AWS_REGION` | `ap-south-1` | AWS region for CloudWatch |
| `AWS_LOG_GROUP` | `/aws/application/auth-api` | Default log group used by the backend configuration |
| `OPENAI_API_KEY` | empty | Optional AI provider key |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model name accepted by your API account |
| `JWT_SECRET` | local placeholder | Replace with a long, random secret before sharing/deploying |
| `CLOUDWATCH_QUERY_LIMIT` | `1000` | Maximum events requested from Logs Insights |
| `CLOUDWATCH_QUERY_TIMEOUT_MS` | `300000` | CloudWatch query timeout in milliseconds |
| `WORKER_POLL_INTERVAL_MS` | `2000` | Idle worker polling interval |

The backend also reads these values; see `backend/.env.example` for the full local configuration.

## Enable real AWS CloudWatch integration

### 1. Provision a demo log group and IAM policy

The Terraform directory creates a log group and an IAM policy. From the project root:

```bash
cd terraform
terraform init
terraform plan
terraform apply
```

Review the plan before applying. The resources can create billable AWS usage if you later ingest or retain logs. The Terraform output includes `cloudwatch_log_group_name` and `cloudwatch_reader_policy_arn`.

### 2. Attach the policy to the application runtime role

Attach the output policy ARN to the EC2 instance role, ECS task role, or other IAM role used by the API/worker. Prefer IAM roles and temporary credentials. Do not create long-lived IAM user keys for a deployed application.

The policy is a starter least-privilege policy for the configured log group. Review and tighten it to match your account, log groups and access requirements before production use. `DescribeLogGroups` and query-result operations require broader resource scopes in the AWS API.

### 3. Send some logs to the log group

The Terraform configuration creates the group but does not generate application traffic. Configure an application or CloudWatch agent to write events to the output log group.

### 4. Switch the application to CloudWatch mode

Set the configuration:

```env
LOG_SOURCE=cloudwatch
AWS_REGION=ap-south-1
AWS_LOG_GROUP=/aws/application/auth-api
```

Ensure the AWS SDK default credential provider chain can obtain credentials for the API and worker. On a local machine, you can configure the AWS CLI profile and run the backend/worker locally so the SDK can use `~/.aws` credentials. In AWS, attach an IAM role to the workload. Do not put credentials in source code or commit them in `.env`.

Restart the API and worker after changing configuration. The dashboard will display real log groups returned by CloudWatch.

## Enable OpenAI analysis (optional)

Set these values in the root `.env` file for Compose, or in `backend/.env` for a manual backend run:

```env
OPENAI_API_KEY=your-key
OPENAI_MODEL=gpt-4o-mini
```

Restart the API/worker. The deterministic analysis engine always runs first. If an API key is present, a sanitized summary of the evidence is sent to the configured Chat Completions endpoint for narrative enrichment. If the provider fails, the deterministic report remains available.

**Privacy:** Logs can contain credentials, tokens, personal information and customer data. The project masks common secret patterns and email addresses before AI submission, but redaction is not guaranteed to catch every sensitive value. Use synthetic or scrubbed logs for learning. Review your organization's data handling rules before sending real production logs to any external AI provider.

## API reference

All `/api/v1` routes except register/login require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/register` | Create an account |
| `POST` | `/auth/login` | Sign in |
| `GET` | `/auth/me` | Current user |
| `GET` | `/log-groups` | List mock or CloudWatch log groups |
| `GET` | `/logs` | Inspect events in a time window |
| `GET` | `/overview` | Dashboard metrics and recent investigations |
| `POST` | `/investigations` | Queue an investigation; returns `202 Accepted` |
| `GET` | `/investigations` | List investigations |
| `GET` | `/investigations/:id` | Get status, report, evidence and event history |
| `POST` | `/investigations/:id/cancel` | Cancel a job that is still pending |

Example request:

```http
POST /api/v1/investigations
Authorization: Bearer <JWT>
Content-Type: application/json
```

```json
{
  "logGroup": "/aws/application/auth-api",
  "title": "Investigate authentication errors",
  "startTime": "2026-11-28T10:00:00.000Z",
  "endTime": "2026-11-28T11:00:00.000Z"
}
```

The API accepts a maximum seven-day query window to limit accidental scans. CloudWatch Logs Insights queries are asynchronous; the worker polls the query until it completes or times out. Only pending jobs can be cancelled in this MVP.

## Investigation lifecycle

`PENDING → QUERY_RUNNING → PROCESSING → AI_ANALYSIS → COMPLETED`

A failed stage marks the investigation `FAILED`. A still-pending job can be `CANCELLED`. Each transition is recorded in `investigation_events`.

## Run tests and build the frontend

```bash
cd backend
npm install
npm test

cd ../frontend
npm install
npm run build
```

## Important limitations / production hardening

This is a complete learning/portfolio implementation, not a production incident-management platform. Before production use:

- Replace localStorage JWT storage with secure, HttpOnly, SameSite cookies and add CSRF protections as appropriate.
- Add email verification, password reset, account lockout and stronger authentication controls.
- Add per-user AWS account/log-group authorization; the MVP assumes a trusted workspace and a single configured AWS credential context.
- Store secrets in AWS Secrets Manager/SSM, rotate them, and use workload IAM roles.
- Add database migrations/versioning, backups, encryption configuration and retention policies.
- Add worker leases, stale-job recovery, bounded retries, dead-letter handling and distributed queueing (e.g. SQS).
- Add CloudWatch query pagination where needed, concurrency throttling, cost budgets and scanned-byte visibility.
- Improve redaction with an organization-approved DLP policy and review all AI inputs/outputs.
- Add structured logging, metrics, tracing, audit events, integration tests and deployment automation.
- Validate the Terraform IAM policy against the exact IAM resource-level support and runtime role in your AWS account.

## Project layout

```text
backend/       Express API, worker, AWS integration, analysis, auth, tests
frontend/      React dashboard
terraform/     CloudWatch log group and IAM policy
 docs/         Architecture and design notes
docker-compose.yml
```

## License

MIT. See `LICENSE`.
