# Plans and sizes

The site gets its plans from `GET /v1/plans`. Until that answers, it shows the published ones in `shared/subscriptions.ts`, and nobody can start a checkout.

Some plans come in sizes. A size has the same features as its plan, with a multiple of its price and credits. The site groups them into one card with a switch.

| ID           | Name     | A month | Monthly credits |
| ------------ | -------- | ------: | --------------: |
| `free`       | Free     |      $0 |               0 |
| `starter`    | Pro      |     $20 |      17,000,000 |
| `starter_x2` | Pro x2   |     $40 |      34,000,000 |
| `studio`     | Max      |     $80 |      70,000,000 |
| `pro`        | Ultra    |    $120 |     108,000,000 |
| `pro_x2`     | Ultra x2 |    $240 |     216,000,000 |

## What the account server needs

**The two `_x2` plans cannot be bought until the server offers them.** A live list without them hides them on the site.

- Return them from `GET /v1/plans`, in the same shape as the others.
- Accept their IDs as `plan_id` in `POST /v1/billing/checkout`, each with its own recurring Stripe price.
- Grant their monthly credits, and let unused plan credits expire when the next month starts, as the Terms promise.
- Return the size's ID as the account's `plan_id`, and give it the same features as its plan.
- Let people move between sizes in the billing portal.

To change a price or add a size, edit `shared/subscriptions.ts` and the server together.

## Sales copy

`site/plan-pitch.ts` holds what each card says. Comparisons such as “Best value” and the offer at the foot of a card are worked out from the live prices, so they stay true when prices change. Do not add claims nobody can check, such as made-up user numbers, reviews or countdowns.

## Policies

`site/policy-text.tsx` holds the Terms, Privacy, Cookie and Refund pages. Put the operator's registered name, address, country and email in `site/legal.ts`. The build lists what is missing, and the pages leave out sentences that need it.

Change `sitePolicyVersion` with every change to the wording. Have a lawyer review the set before launch.
