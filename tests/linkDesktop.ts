import type request from 'supertest';
import { randomBytes } from 'node:crypto';

// Use real pairing for workspace requests. Authentication, account management and billing
// stay on the original browser session so both surfaces exercise their own permissions.
export async function linkDesktop(agent: ReturnType<typeof request.agent>) {
  const token = randomBytes(32).toString('hex');
  const { body } = await agent.post('/api/desktop/link').send({}).expect(200);
  await agent.post('/api/desktop/redeem').send({ code: body.code, token }).expect(200);
  agent.use((test: request.Test) => {
    const path = new URL(test.url).pathname;
    if (!/^\/api\/(?:auth|admin|billing|desktop|session|me|waitlist|public)(?:\/|$)/.test(path))
      test.set('X-Runly-Device', token);
  });
}
