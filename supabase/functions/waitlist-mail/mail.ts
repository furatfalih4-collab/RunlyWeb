/** Everything about the emails except the connections, so it can be tested without sending any. */
export type Message = { id: number; kind: 'access' | 'launch'; name: string; email: string };
export type Mailer = {
  claim: () => Promise<Message[]>;
  finish: (ids: number[], problem?: string) => Promise<void>;
  /** Sends up to 100 emails. The key stops a repeated request from sending twice. */
  send: (emails: ReturnType<typeof compose>[], key: string) => Promise<void>;
  pause: () => Promise<void>;
};

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (mark) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[mark]!,
  );

export function compose(message: Message, from: string, site: string) {
  const origin = new URL(site).origin;
  const launch = message.kind === 'launch';
  const link = origin + (launch ? '/' : '/enter');
  const title = launch ? 'Runly is open.' : 'You’re in.';
  const body = launch
    ? 'The waitlist is over and Runly is open to everyone. Thanks for waiting.'
    : 'Your spot came up. Enter with this email address and we’ll send you a code.';
  const action = launch ? 'Open Runly' : 'Enter Runly';
  const why = 'You’re getting this because you joined the Runly waitlist with this address.';
  return {
    from,
    to: [message.email],
    subject: launch ? 'Runly is open' : 'You’re off the Runly waitlist',
    text: `Hi ${message.name},\n\n${title} ${body}\n\n${action}: ${link}\n\n${why}`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"></head><body style="margin:0;background:#8fc1f4;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#1d1d1f"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:48px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:28px"><tr><td style="padding:36px 32px"><p style="margin:0 0 28px;font-size:20px;font-weight:700;letter-spacing:-0.04em">runly.</p><h1 style="margin:0;font-size:38px;line-height:1.1;letter-spacing:-0.045em">${title}</h1><p style="margin:16px 0 28px;font-size:17px;line-height:1.5;color:#5f5f64">Hi ${escape(message.name)}. ${body}</p><a href="${escape(link)}" style="display:inline-block;padding:15px 26px;border-radius:99px;background:#000000;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none">${action}</a><p style="margin:32px 0 0;font-size:13px;line-height:1.5;color:#6e6e73">${why}</p></td></tr></table></td></tr></table></body></html>`,
  };
}

/** Sends what is queued, a hundred at a time, and stops after `rounds` so one call stays short. */
export async function deliver(mailer: Mailer, from: string, site: string, rounds = 10) {
  let sent = 0;
  for (let round = 0; round < rounds; round++) {
    const batch = await mailer.claim();
    if (!batch.length) return { sent, more: false };
    const ids = batch.map((message) => message.id);
    try {
      await mailer.send(
        batch.map((message) => compose(message, from, site)),
        `waitlist-${ids[0]}-${ids[ids.length - 1]}-${ids.length}`,
      );
    } catch (error) {
      // Stop here. The same trouble would meet the next batch, and an admin can try again.
      const problem = error instanceof Error ? error.message : 'Sending failed';
      await mailer.finish(ids, problem);
      return { sent, more: false, problem };
    }
    await mailer.finish(ids);
    sent += batch.length;
    await mailer.pause();
  }
  return { sent, more: true };
}
