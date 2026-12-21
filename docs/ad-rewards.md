# Verified display impressions

Rewards are off by default. Only use a partner that explicitly permits passive, incentivized display impressions on the intended surfaces, including embedded desktop browsers. The partner must implement this contract, verify viewability, exclude invalid traffic and confirm actual eligible revenue. A normal ad tag or a page-load counter cannot qualify. Runly supplies no traffic estimates or fallback grants.

## Configuration

Set these on the account server and restart it.

- `RUNLY_AD_SPONSOR_URL` is a public HTTPS display endpoint on a separate partner origin. Use a responsive, static display creative up to 320 by 100 pixels. No credentials, fragment, personalized query parameters or tracking identifiers.
- `RUNLY_AD_REWARD_SECRET` is a unique signing key shared only between the partner backend and Runly. Generate at least 32 random bytes and encode as hex. Never put this key in the browser, installer or URL.
- Set `RUNLY_AD_REWARDED_IMPRESSIONS_APPROVED=true` only after confirming the partner permits this reward model and meeting applicable privacy and consent requirements.

When packaging RunlyDesktop, set only the public `RUNLY_AD_SPONSOR_URL` in the build environment. Packaging includes its origin in the frame security policy. Rebuild when that origin changes. Only a linked desktop can request impressions from the account server. Local mode cannot issue or reward them.

## Verification contract

On the Free Usage screen, a visible slot requests one placement via authenticated `POST /api/usage/sponsor`. Balance polling never requests another placement. Runly opens the display in a script-only sandbox without sending the page referrer. The partner reads the 64-character hexadecimal token from the URL fragment `#runly_impression=...`. The fragment contains no account ID. The partner still receives ordinary network information such as IP address and browser headers. Use a cookieless partner endpoint compatible with an opaque sandbox origin. No user interaction, video, automatic refresh or client-side crediting is required.

After verifying a valid, billable display impression, send a server-to-server `POST /api/rewards/ad` with `Content-Type: application/json`. The body must match this exact shape. Replace the example fields with the configured endpoint hostname, a stable unique event ID, the actual token and confirmed USD revenue in billionths of a dollar.

```json
{
  "type": "verified_display_impression",
  "eligible": true,
  "provider": "ads.example.test",
  "eventId": "impression-0123456789",
  "impressionToken": "<64 lowercase hex characters>",
  "revenueNanos": 1234567,
  "currency": "usd"
}
```

Send `X-Runly-Reward-Timestamp` as a 13-digit Unix millisecond timestamp within five minutes of server time. Send `X-Runly-Reward-Signature` as the lowercase hex HMAC-SHA256 of the timestamp, a literal period and the exact raw JSON bytes, using the secret as UTF-8 text. For retries retain the same event ID and token. A 200 response with `credited: false` is terminal.

The server accepts a token one second after issuance and before ten minutes elapse. Each account gets at most one attempt per ten minutes and 24 attempts and credits per rolling 24 hours. Each event must represent 2 through 50,000,000 USD nanodollars. Runly credits 70% rounded down to a whole nanodollar. Duplicate provider event IDs or tokens cannot grant twice. Suspended and paid accounts cannot earn. Issuance digests are pruned after 24 hours during subsequent issuance. Reward records persist for deduplication and accounting.

Run `node --import tsx --test tests/budget.test.ts` against the local in-memory database to exercise the contract without contacting an ad network.
