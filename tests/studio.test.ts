import { cameraAt } from '../shared/finishing.js';
import { timelineSchema } from '../shared/edit.js';
import { test, after, afterEach, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { applyEdit, initial, edits, lengthOf, directEdits } from '../shared/edit.js';
Object.assign(process.env, {
  WAITLIST_ENABLED: 'false',
  DATABASE_PATH: ':memory:',
  DATABASE_URL: '',
  LOCAL_MODE: 'false',
  INITIAL_CREDITS: '2000',
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  MEDIA_PATH: 'test-results/studio-media',
  OPENAI_API_KEY: 'test-only',
  RUNLY_OPENAI_BILLING_VERIFIED:'true',
  GEMINI_API_KEY: 'test-only',
  FAL_KEY: 'test-only',
  RUNLY_CHAT_MODEL: '',
  RUNLY_AGENT_MODEL: '',
});
const { app } = await import('../server/app.js');
const { processNext, pollVideo } = await import('../server/jobs.js');
const { selectModel } = await import('../server/registry.js');
const { tokenCost } = await import('../server/costs.js');
const { klingPrice, bananaPrice } = await import('../server/generation.js');
const { transferTools, prepareAction } = await import('../server/transfers.js');
const { encrypt } = await import('../server/vault.js');
const { run, db, one, id } = await import('../server/db.js');
const a = request.agent(app),
  b = request.agent(app),
  original = globalThis.fetch;
let uid: string, chat: any, image: string, video: string;
before(async () => {
  for (const [i, agent] of [a, b].entries())
    await agent
      .post('/api/auth/register')
      .send({
        name: 'Editorial',
        email: 'studio' + i + '@example.test',
        password: 'editorial test only',
      })
      .expect(201);
  await linkDesktop(a);
  await linkDesktop(b);
  uid = one("SELECT id FROM users WHERE email='studio0@example.test'").id;
  run("UPDATE users SET plan='studio' WHERE id=?",uid);
  chat = (await a.post('/api/chats').send({ name: 'Studio' }).expect(201)).body;
});
afterEach(() => {
  globalThis.fetch = original;
});
after(() => db.close());
test('desktop editing is local while Drive operations still require a scoped connection', async () => {
  await a.get('/api/editor/templates').expect(200);
  await a.get('/api/film-drive').expect(403);
  const key = id();
  run(
    'INSERT INTO connections VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    key,
    uid,
    'drive',
    'studio-test',
    'Studio',
    'https://www.googleapis.com/auth/drive.file',
    encrypt({ access_token: 'test' }),
    Date.now() + 500000,
    'connected',
    Date.now(),
    Date.now(),
  );
  let calls = 0;
  globalThis.fetch = async (input, init) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://www.googleapis.com');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test');
    if (url.pathname.endsWith('/files')) {
      assert.match(url.searchParams.get('q')!, /runlyFilm/);
      return Response.json({ files: [] });
    }
    return Response.json({ ownedByMe: true, appProperties: { runlyFilm: 'another-account' } });
  };
  try {
    await b.get('/api/film-drive').set('X-Runly-Drive', key).expect(403);
    await a.get('/api/editor/templates').expect(200);
    await a.get('/api/film-drive').set('X-Runly-Drive', key).expect(200, []);
    await a.get('/api/film-drive/other').set('X-Runly-Drive', key).expect(404);
    await a.delete('/api/film-drive/other').set('X-Runly-Drive', key).expect(404);
    run("UPDATE connections SET status='reconnect' WHERE id=?", key);
    await a.get('/api/editor/templates').expect(200);
    await a.get('/api/film-drive').set('X-Runly-Drive', key).expect(403);
    assert.equal(calls, 3);
  } finally {
    run('DELETE FROM connections WHERE id=?', key);
  }
});
test('OpenAI routing honors plan, complexity, budget and long context', () => {
  const route = (s: string, p = 'studio', budget = 1000) =>
    selectModel('auto', 'agent', p, s, budget);
  assert.equal(route('Rename a label').id, 'luna');
  assert.equal(route('Create a button').id, 'sol');
  assert.equal(route('Design a distributed architecture').id, 'astra');
  assert.equal(route('Design a distributed architecture', 'starter').id, 'astra');
  assert.equal(route('Design a distributed architecture', 'studio', 5).id, 'luna');
  assert.equal(tokenCost(route('fix typo'), 100001, 100), 10050100);
  assert.equal(klingPrice({ duration: 5, videoQuality: '4k' }), 2745000000);
  assert.equal(bananaPrice(0, 0, 3780), 113400000);
});
test('validated operations preserve source ranges and subtitle times through cuts', () => {
  assert.equal(directEdits('Split at 1s then mute', 6)?.length, 2);
  assert.equal(directEdits('split at 1s and send it', 6), undefined);
  const t = initial(180);
  const caption = applyEdit(t, { op: 'caption', start: 3, end: 4, text: 'Hello' });
  const cut = applyEdit(caption, { op: 'cut', start: 1, end: 2 });
  assert.equal(cut.captions[0].start, 60);
  assert.equal(lengthOf(cut), 150);
  assert.equal(applyEdit(cut, { op: 'split', at: 2 }).clips.length, 3);
  assert.equal(lengthOf(applyEdit(t, { op: 'pauses' }, [{ start: 10, end: 50 }])), 148);
  assert.equal(applyEdit(t, { op: 'fade', seconds: 0.5 }).fade, 15);
  assert.throws(() => applyEdit(t, { op: 'trim', start: 4, end: 2 }));
  assert.throws(() => edits.parse([{ op: 'exec', command: 'no' }]));
});
test('Nano Banana sends a real reference part and bills provider-reported output categories', async () => {
  let count = 0;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /gemini-nano-banana-2.1:generateContent/);
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.generationConfig.imageConfig.imageSize, '2K');
    if (count++) assert.equal(payload.contents[0].parts[1].inlineData.mimeType, 'image/png');
    return Response.json({
      candidates: [{ content: { parts: [{ inlineData: { data: 'iVBORw0KGgo=' } }] } }],
      usageMetadata: {
        promptTokenCount: 100,
        thoughtsTokenCount: 50,
        candidatesTokenCount: 1680,
        candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1680 }],
      },
    });
  };
  for (let i = 0; i < 2; i++) {
    const r = await a
      .post('/api/chats/' + chat.id + '/jobs')
      .send({ kind: 'image', prompt: 'Photo', config: { imageSize: '2K', referenceJobId: image } })
      .expect(202);
    image = r.body.id;
    await processNext();
    assert.equal(one('SELECT status FROM jobs WHERE id=?', image).status, 'completed');
    assert.equal(one('SELECT charged FROM budget_runs WHERE ref=?', image).charged, 50925000);
  }
  assert.equal(count, 2);
  await b.get('/api/media/' + image).expect(404);
  const library = (await a.get('/api/assets').expect(200)).body;
  assert.ok(library.some((asset: any) => asset.id === image && asset.kind === 'image'));
  assert.deepEqual((await b.get('/api/assets').expect(200)).body, []);
  const totals = (await a.get('/api/usage').expect(200)).body.tokens;
  assert.ok(Number(totals.input) > 0);
  assert.ok(Number(totals.output) > 0);
});
test('Kling submission is persisted, polled and billed exactly once', async () => {
  let submits = 0;
  globalThis.fetch = async (url, init) => {
    if (init?.method === 'POST') {
      submits++;
      assert.match(String(url), /kling\/v4\/image-to-video$/);
      assert.equal(JSON.parse(String(init.body)).resolution, '1080p');
      return Response.json({
        status_url: 'https://queue.fal.run/status',
        response_url: 'https://queue.fal.run/result',
      });
    }
    if (String(url).endsWith('/status')) return Response.json({ status: 'COMPLETED' });
    if (String(url).endsWith('/result'))
      return Response.json({ video: { url: 'https://v3.fal.media/file.mp4' } });
    return new Response(new Uint8Array([1, 2, 3]));
  };
  video = (
    await a
      .post('/api/chats/' + chat.id + '/jobs')
      .send({
        kind: 'video',
        prompt: 'Pan left',
        config: { duration: 3, videoQuality: '1080p', referenceJobId: image },
      })
      .expect(202)
  ).body.id;
  await processNext();
  const job = one('SELECT * FROM jobs WHERE id=?', video);
  assert.equal(job.status, 'waiting');
  await pollVideo(job);
  await pollVideo(job);
  assert.equal(submits, 1);
  assert.equal(one('SELECT charged FROM budget_runs WHERE ref=?', video).charged, 705000000);
  assert.ok(
    (await a.get('/api/assets').expect(200)).body.some(
      (asset: any) => asset.id === video && asset.kind === 'video',
    ),
  );
});
test('user credentials stay encrypted and disconnect disables new actions', async () => {
  globalThis.fetch = async () => Response.json({ url: 'unused' });
  const credential = 'test-id:private-test-only';
  await a.post('/api/connections/higgsfield/link').send({ credential }).expect(200);
  const c = one("SELECT * FROM connections WHERE provider='higgsfield'");
  assert.ok(!c.encrypted_tokens.includes(credential));
  assert.ok(!(await a.get('/api/connections')).text.includes(credential));
  await b.delete('/api/connections/' + c.id).expect(404);
  await a.delete('/api/connections/' + c.id).expect(200);
  await a
    .post('/api/chats/' + chat.id + '/jobs')
    .send({ kind: 'image', prompt: 'photo', config: { imageSource: 'higgsfield' } })
    .expect(403);
});
test('only an owner can confirm a private YouTube upload or Drive save and replay is blocked', async () => {
  for (const provider of ['drive', 'youtube']) {
    const key = id();
    const scope = provider === 'drive' ? 'drive.file' : 'youtube.upload';
    run(
      'INSERT INTO connections VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      key,
      uid,
      provider,
      '1',
      'Example',
      'https://www.googleapis.com/auth/' + scope,
      encrypt({ access_token: 'test' }),
      Date.now() + 500000,
      'connected',
      Date.now(),
      Date.now(),
    );
    let sent = 0;
    globalThis.fetch = async (url, init) => {
      if (init?.method === 'POST') {
        if (provider === 'youtube')
          assert.equal(JSON.parse(String(init.body)).status.privacyStatus, 'private');
        return new Response('', { headers: { Location: 'https://www.googleapis.com/session' } });
      }
      assert.equal(init?.method, 'PUT');
      sent++;
      return Response.json({ id: 'remote-id' });
    };
    assert.equal(transferTools(uid, chat.project_id)[0].name, 'prepare_delivery');
    const intent = prepareAction(
      uid,
      { title: 'Demo', provider, jobId: provider === 'drive' ? image : video },
      chat.project_id,
    );
    const route = '/api/transfers/' + intent.id + '/confirm';
    await b.post(route).send({ confirmed: true }).expect(409);
    await a.post(route).send({ confirmed: false }).expect(400);
    assert.equal(sent, 0);
    await a.post(route).send({ confirmed: true }).expect(200);
    await a.post(route).send({ confirmed: true }).expect(409);
    assert.equal(sent, 1);
  }
});

test('keyframes interpolate and cuts shift layers and keyframes on the edited clock', () => {
  const t = initial(120);
  t.keys = [
    { ...t.camera, frame: 0 },
    { ...t.camera, frame: 90, zoom: 200 },
  ];
  t.layers = [
    {
      kind: 'Title',
      text: 'Hello',
      color: '#ff3300',
      x: 50,
      y: 50,
      size: 8,
      opacity: 100,
      width: 60,
      height: 30,
      plate: false,
      enter: 'Rise',
      start: 60,
      end: 120,
    },
  ];
  assert.equal(cameraAt(t, 45).zoom, 150);
  assert.ok(cameraAt(t, 22).zoom < 124);
  const cut = applyEdit(t, { op: 'cut', start: 0, end: 1 });
  assert.equal(cut.layers[0].start, 30);
  assert.equal(cut.layers[0].end, 90);
  assert.equal(cut.keys[1].frame, 60);
  assert.equal(cameraAt(cut, 75).zoom, 200);
  assert.throws(() => timelineSchema.parse({ ...t, keys: [t.keys[1], t.keys[0]] }));
  assert.throws(() =>
    timelineSchema.parse({ ...t, layers: [{ ...t.layers[0], color: 'invalid' }] }),
  );
  assert.throws(() => timelineSchema.parse({ ...t, grade: { ...t.grade, blur: 800 } }));
});

test('picture-in-picture sources survive timeline edits and invalid ranges are rejected', () => {
  const t = timelineSchema.parse({
    ...initial(180),
    videoLayers: [{ source: 1, start: 10, end: 130, at: 30, corner: 0 }],
  });
  const cut = applyEdit(t, { op: 'cut', start: 2, end: 3 });
  assert.deepEqual(cut.videoLayers, [
    { source: 1, start: 10, end: 40, at: 30, corner: 0 },
    { source: 1, start: 70, end: 130, at: 60, corner: 0 },
  ]);
  assert.throws(() =>
    timelineSchema.parse({ ...t, videoLayers: [{ ...t.videoLayers![0], at: 100 }] }),
  );
  assert.doesNotThrow(() => timelineSchema.parse({ ...initial(300), clips: [] }));
});
