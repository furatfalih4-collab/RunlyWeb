# Runly budget

The shared spending balance is denominated in USD. One existing credit represents one cent. The server stores sub-cent change in billionths of a dollar. Existing balances and manual grants are non-expiring funds. No historical invoice is replayed during migration.

## Subscription periods

| Plan | Monthly price | Monthly spending budget |
| --- | ---: | ---: |
| Plus | $30 | $25 |
| Pro | $60 | $50 |
| Max | $100 | $85 |

A signed paid Stripe invoice with a recognized non-prorated price starts a term. The server uses the invoice line period when provided. Quarterly and annual purchases include three and twelve monthly releases. The UTC anniversary is clamped to the last day of short months. The renewal worker checks once a minute and budget requests also catch up after downtime. At the end of the paid term a new paid invoice is required. Bonus funds remain available.

At full usage, annual Pro costs $50 against $48 monthly receipts, and annual Max costs $85 against $80. These figures exclude other costs. Review annual pricing before enabling checkout.

## Before enabling paid work

- Apply the normal Runly server update with workers drained. Back up the database and reconcile any existing active jobs first. Version 6 adds private tables on PostgreSQL. SQLite uses the same table definitions.
- Check the actual configured model and vendor contract. Set the server-only rates in [.env.example](../.env.example). The model identifiers are registry IDs. Text defaults are the existing Runly estimates. Unpriced models require both token rates. There is no separate cached-input tariff.
- For images, set per-output USD rates for square and non-square generation and editing. These are unit prices, so token-priced contracts require reconciliation. Set the Runway ceiling high enough to cover a five-second task. Configure a per-second sandbox rate. A confirmed social post uses one configured rate per destination. For free destinations explicitly set zero. Drafts and scheduling do not spend funds.
- Keep provider credentials on the server. The browser sends the requested operation and receives its own history. Missing rates block dispatch. An empty wallet blocks new work. Rolling daily limits remain in cents.
- Verify Stripe deliveries and actual provider invoices in staging before launch. No provider charge is initiated by the local budget tests.

## Settlement and reporting

The server places a hold on enqueue, then checks each model turn and sandbox reservation before dispatch. The hold reduces available funds immediately. On completion, failure or cancellation, measured steps are charged once and unused funds return to their original source. An expired plan hold cannot turn into a bonus. A charge above the authorized ceiling is capped and generates an admin alert.

Usage & billing shows the last 100 actions and a separate balance history. Admin → Usage shows receipts, measured costs and settled spending. The estimated cash margin compares all recorded paid invoices with recorded provider costs and excludes refunds, fees and overhead. It is hidden for known missing rates or non-USD receipts. Check incomplete, interrupted and unconfirmed work against vendor invoices. A provider can bill for a disconnected request without returning usage to Runly.
