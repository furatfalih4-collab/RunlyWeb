# Deployment requirements

## Current runtime

One Node 24 process serves the built React client, JSON API, and a bounded background worker. SQLite WAL persists users, sessions, projects, memberships, files, conversations, jobs, events, usage, ledger, and audit records. Generated media is stored in a persistent private directory and streamed only after project authorization.

## Before opening registration to customers

1. Configure an HTTPS origin and disable local mode. Put the server behind a reverse proxy; configure proxy trust only for that known proxy, rather than accepting arbitrary forwarded headers.
2. Verify API account access, generation quality, cancellation behavior, and cost reconciliation with real provider test runs.
3. Test Stripe webhooks and subscription renewal in test mode, including webhook retries and cancellation. Choose pricing that covers the worst-case model context and tool loop, media, sandbox time, and infrastructure.
4. Add verified email, password recovery, and a production identity provider if required. There is no outbound email transport in this build.
5. Exercise backups and restore for both SQLite and media. Do not copy a live WAL database without using the backup API or a consistent snapshot.
6. Set provider account spending limits. Configure the persistent DAILY_CREDIT_LIMIT and add dollar-level invoice reconciliation before sharing operator-funded keys with unrestricted signups.
7. Move queue leases to a dedicated queue, database to Postgres, media to object storage, and rate limits to shared storage before adding replicas. Current startup recovery assumes one worker owner.
8. Run deployment-specific load, penetration, dependency, and accessibility audits. The included checks are meaningful development checks, not an independent production certification.

## Recovery

Known video task IDs are polled after restart. Other in-flight requests are marked failed because the provider may already have charged them. Saved source files remain intact. Inspect provider history before granting a refund or submitting a replacement run. Logs and costs deliberately distinguish unknown/unpriced operations from successful free operations.

## Code execution

Users explicitly allow commands per run. E2B receives project source files, not platform provider keys. The sandbox has a five-minute lifetime and individual commands have a one-minute timeout. Dependencies and Git state are sandbox-local; UTF-8 project source is checkpointed after successful commands. New process replicas and advanced preview hosting need separate sandbox ownership and networking controls.
