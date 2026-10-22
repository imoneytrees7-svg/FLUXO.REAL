# Fluxo Real AI Workforce — Foundation v0.1

Status: design and architecture proposal, not deployed.

## Principles
- Zero incremental spend target; fail closed when free inference quotas are exhausted.
- Production deployment, database writes, Instagram publishing, and Meta Ads spending require explicit human approval.
- Never store credentials, tokens, or personal customer data in agent memory or logs.
- Keep AI workforce storage isolated from production tenant data.
- Prefer short event-driven runs; no promise of always-on agents.
- All code changes through isolated branches, CI and human-reviewed pull requests.

## Agents
1. Director: intake, delegation, budgets, approval routing.
2. Engineering: propose and implement changes in isolated branches.
3. QA/Security: review code, test, report vulnerabilities.
4. Project Manager: triage GitHub issues and track dependencies.
5. Marketing: draft content strategy, copy and calendar.
6. Instagram: prepare publication packages; no posting before authorization.
7. Paid Media: draft campaign plans and analyze read-only metrics; never spend.
8. Data Analyst: aggregate authorized non-sensitive metrics.
9. Content Reviewer: review tone, claims and brand consistency.

## Proposed stack
- Cloudflare Workers: API gateway, event intake and scheduler.
- Cloudflare Workers AI: limited inference where free quota permits.
- GitHub Actions: CI and short bounded jobs.
- GitHub Issues: task ledger.
- Separate storage namespace/database for agent run state and approvals.
- Existing Vercel and Supabase production services remain unchanged.

## Workflow
event -> authenticate -> validate schema -> create task -> authorize scope -> dispatch agent -> collect artifact -> review -> approval gate -> optional execution -> audit log

## Minimal task record
id, source, department, status, priority, requested_by, approval_required, approved_by, created_at, updated_at, run_id, artifact_refs, error_code

## State machine
queued -> running -> review -> approved/rejected -> completed/failed
No direct transition from running to production deployment, publishing or paid-media changes.

## Visual Office specification
- Name: Fluxo Real AI Workforce.
- Theme: charcoal #101113, muted gold #C6A36A, warm ivory #F3EFE8.
- Premium restraint: thin rules, generous whitespace, subtle serif headings and modern sans-serif UI.
- Areas: Office, Tasks, Projects, Marketing, Instagram, Paid Media, Reports.
- Agent status comes only from real execution logs: idle, running, waiting_approval, failed, completed.
- No invented activity or fake live counters.

## First implementation backlog
1. Confirm Cloudflare account and free quota; provision worker only after review.
2. Create isolated workforce state storage and minimal audit schema.
3. Implement authenticated intake with idempotency, retries, rate limiting, and spend caps.
4. Connect GitHub read-only issue listing; only then enable controlled issue writes.
5. Implement task dashboard with real states and approval queue.
6. Add Meta Instagram and Ads read-only integrations after permissions are confirmed.
7. Add monitoring and dry-run integration tests.

## Acceptance criteria
- No impact on Fluxo Real production.
- No secrets in source control.
- No unauthorized deployments, posting or advertising expenditure.
- Every run traceable by task and agent.
- Explicit quota exhaustion behavior and emergency kill switch.
