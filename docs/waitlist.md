# Waitlist

While the waitlist is on, visitors see only the waitlist page and the policies. They join with a name and an email address, confirm the address with a code, and get a number. The visible page checks RunlyServer every five seconds for changes to the queue and access.

Try it without Supabase:

```sh
npm run dev:waitlist
```

Any email works and the code is `123456`. An address that starts with `admin` opens the admin desk. The line starts empty, counts only people who join in that browser, and never sends email. Tabs share it: open an invite link in a second tab, join with another address, and the first tab moves ahead.

## Production

A production build always asks RunlyServer at `POST /v1/waitlist` for the current state. The desk controls access at runtime. If RunlyServer is unavailable, new visits stay on the retry screen. Local samples are separate.

Run the waitlist profile in the Runly-Server repository. Only that process needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. It holds the Supabase access token in memory and returns an opaque HttpOnly cookie with a lifetime under an hour. Restarting the process signs waitlist visitors out. Product sessions use separate RunlyServer endpoints. No Supabase configuration goes into Vite.

## Set it up

You need a Supabase project and an account with an email sender. These steps use [Resend](https://resend.com). Supabase's built-in email is only for testing and sends a few messages an hour.

1. **Database.** Link the project and apply the migrations, or paste `202612250001_waitlist.sql` and then `202612250002_waitlist_invites.sql` from `supabase/migrations/` into the SQL editor.

   ```sh
   npx supabase link --project-ref YOUR_PROJECT
   npx supabase db push
   ```

2. **Sign-in codes.** In Authentication, set up custom SMTP with your sender. Put `supabase/templates/code.html` in both the **Confirm signup** and **Magic link** templates. Under URL Configuration, set the Site URL to `https://runly-ai.xyz`. Raise the hourly email limit to what you expect on launch day.

3. **Waitlist emails.** Deploy the function and give it its secrets. `WAITLIST_FROM` must use a domain you verified with Resend.

   ```sh
   npx supabase functions deploy waitlist-mail
   npx supabase secrets set RESEND_API_KEY=... WAITLIST_FROM="Runly <hello@your-domain>" SITE_URL=https://runly-ai.xyz
   ```

4. **Administrators.** Add each address, in lower case, in the SQL editor.

   ```sql
   insert into runly_private.waitlist_admins (email) values ('you@your-domain');
   ```

5. **The site.** Serve the static build and forward only `/v1/waitlist` to the waitlist profile over loopback. See the sample Caddyfile in Runly-Server. The queue updates while the tab is visible.

## Run it

### Get in as an administrator

1. Add your address to `runly_private.waitlist_admins` (step 4 above). You do not have to join the waitlist.
2. Open `https://runly-ai.xyz/waitlist/admin`, enter that address and type the code from the email.

You stay signed in on that browser, and the whole site is open to you. **Already joined? Enter here** on the waitlist page works too. To add another administrator, add another row. To remove one, delete their row; it applies at once.

### Invites

Each ticket has its own link, such as `runly-ai.xyz/?invite=3f9c…`. Set `VITE_SITE_URL` to use another address. When a friend joins through it, the owner moves ahead of everyone with fewer friends. Ties go to whoever joined first. A friend counts once per inbox, so `name+1@` does not add another, and leaving the waitlist takes the step back.

### The desk

- **Let people in** one by one, by choosing several, or the next 1 to 500 from the front of the line. Each person gets one email.
- **Remove access** sends someone back to the line with the same number.
- **Stop waitlist** opens the site to everyone, and can email everyone still waiting. Each person gets that email at most once, even if the waitlist starts and stops again.
- **Start waitlist** closes the site again for anyone without access.

If email fails, the access change still counts. The desk shows how many messages are left and can send them again.

### Blog

Posts are in `site/blog.tsx`. The blog is open before the site is, so do not describe what is behind the waitlist.

## What it protects

The database decides who may read or change the waitlist. Its tables are closed to the browser, and every function checks the caller's confirmed email.

The gate on the pages is there to keep visitors on the waitlist, not to keep secrets. Site files are public, so anyone who digs can read the text of the marketing pages. **RunlyServer does not know about the waitlist.** Until it checks access itself, someone who calls its sign-up address directly can create an account. Turn off registration there while the waitlist is on, or have it check `waitlist_me` first.

## Policies and cookies

`site/policy-text.tsx` holds the Terms, Privacy, Cookie and Refund pages, and `site/legal.ts` the details of who runs Runly. Change `sitePolicyVersion` whenever the wording changes; each person's record keeps the version they agreed to. Have someone qualified review them for your company and countries before launch, and add your legal name and address where the law requires it.

Only necessary storage is used before someone chooses. `site/consent.ts` stores preferences only after a yes and removes them after a no.

## Checks

- `tests/waitlist.test.ts` runs the migration on Postgres and tests who can do what.
- `npm run smoke:waitlist` tests the pages in a browser with a pretend Supabase.
- The **Waitlist with local Supabase** job in the staging workflow tests codes, access and live updates against a real one. It also opens an invite link in a second browser and watches the first ticket move ahead (`scripts/waitlist-live.mjs`).
