// Sends queued waitlist emails through Resend. An admin's page calls this after
// giving access or stopping the waitlist, and again until nothing is left.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { deliver } from './mail.ts';

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(name + ' is not set');
  return value;
};

Deno.serve(async (request) => {
  const site = Deno.env.get('SITE_URL') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': site ? new URL(site).origin : 'null',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  };
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Use POST.' });
  try {
    const url = need('SUPABASE_URL');
    const caller = createClient(url, need('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: admin } = await caller.rpc('waitlist_is_admin');
    if (admin !== true) return reply(403, { error: 'Administrator access required' });

    const key = need('RESEND_API_KEY');
    const from = need('WAITLIST_FROM');
    const secret = createClient(url, need('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    });
    const result = await deliver(
      {
        claim: async () => {
          const { data, error } = await secret.rpc('waitlist_mail_claim');
          if (error) throw error;
          return data;
        },
        finish: async (ids, problem) => {
          const { error } = await secret.rpc('waitlist_mail_finish', { ids, problem });
          if (error) throw error;
        },
        send: async (emails, idempotency) => {
          const response = await fetch('https://api.resend.com/emails/batch', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + key,
              'Content-Type': 'application/json',
              'Idempotency-Key': idempotency,
            },
            body: JSON.stringify(emails),
          });
          if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new Error(`Resend ${response.status}: ${body?.message ?? 'request refused'}`);
          }
        },
        pause: () => new Promise((done) => setTimeout(done, 600)),
      },
      from,
      need('SITE_URL'),
    );
    return reply(200, result);
  } catch (error) {
    console.error(error);
    return reply(500, {
      error: 'Emails are not set up yet. Check the function’s secrets and logs.',
    });
  }
});
