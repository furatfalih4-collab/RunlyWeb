import { createServer } from 'node:http';
import { localAccount, localLogin } from './local-account';

// Loopback only. Used by `npm run dev:account` behind the Vite proxy.
const { handle, token } = localAccount();
const cookie = 'runly_local=' + token;
createServer(async (request, response) => {
  let text = '';
  for await (const chunk of request) text += chunk;
  let body: Record<string, unknown>;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    response.writeHead(400).end();
    return;
  }
  const { pathname: path } = new URL(request.url ?? '/', 'http://127.0.0.1');
  const signedIn =
    request.headers.authorization === 'Bearer ' + token ||
    (request.headers.cookie ?? '').split('; ').includes(cookie);
  const reply = handle({ method: request.method ?? 'GET', path, body, signedIn });
  if (reply.status < 300 && path.endsWith('/login'))
    response.setHeader('Set-Cookie', cookie + '; HttpOnly; SameSite=Strict; Path=/');
  if (reply.status < 300 && /\/(logout|password)$/.test(path))
    response.setHeader('Set-Cookie', cookie + '; Max-Age=0; HttpOnly; SameSite=Strict; Path=/');
  if (reply.body) response.setHeader('Content-Type', 'application/json');
  response.writeHead(reply.status).end(reply.body ? JSON.stringify(reply.body) : undefined);
}).listen(8080, '127.0.0.1', () =>
  console.log(
    `Local account ready. Open http://127.0.0.1:5173/login\n  Email     ${localLogin.email}\n  Password  ${localLogin.password}`,
  ),
);
