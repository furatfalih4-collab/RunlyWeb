# Admin monitoring

`/account/admin` has five sections: Monitor, Chats, Models, Accounts and Admin log. Accounts uses the existing `/v1/admin/accounts` endpoints. The other four need the endpoints below. **RunlyServer does not provide them yet.** Until it does, those sections say they are not available. `npm run dev:account` answers them with sample data from `scripts/local-monitor.ts`.

The types are in `site/api.ts`.

| Request                                      | Purpose                                                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/admin/monitor`                      | The last 24 hours by hour, model totals, running work and open alerts. Read every 8 seconds while the page is visible. |
| `GET /v1/admin/chats`                        | Recent chats without their messages.                                                                                   |
| `POST /v1/admin/chats/:id/open` `{ reason }` | The messages of one chat.                                                                                              |
| `POST /v1/admin/runs/:id/stop`               | Stops one running request.                                                                                             |
| `PATCH /v1/admin/ai` `{ paused }`            | Holds or resumes new AI requests for everyone.                                                                         |
| `PATCH /v1/admin/models/:id` `{ paused }`    | Removes a model from use, or brings it back.                                                                           |
| `POST /v1/admin/alerts/:id/resolve`          | Closes an alert.                                                                                                       |
| `GET /v1/admin/audit`                        | Who did what, newest first.                                                                                            |

## What the server must enforce

- Check the administrator role on every request. Hiding the page is not protection.
- Refuse `open` without a reason, and write the log entry before returning any message.
- Log every change above with the administrator, target and time. Do not offer a way to edit or delete log entries.
- Never include message text in `GET /v1/admin/chats`, alerts or the log.

Chats may contain personal or confidential work. The privacy policy has to say that administrators can read chats, and why, before this is used with real people.

## Changing plans without a payment page

`POST /v1/billing/checkout` may return `{ account }` instead of `{ url }` when the plan changed at once. An error with the code `billing_not_connected` is shown as a notice instead of a failure.
