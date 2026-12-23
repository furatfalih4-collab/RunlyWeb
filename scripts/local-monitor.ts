/** Made-up AI activity for the local account. People, chats and numbers are all samples. */
import type { Reply } from './local-account';

type Person = { id: string; name: string; email: string };
const minute = 60_000;
const modelNames = ['Claude Opus 4.6', 'Claude Sonnet 4.6', 'Claude Haiku 4.5', 'GPT-6.2 Sol'];
const scripts: Array<{ title: string; talk: string[]; flag?: string }> = [
  {
    title: 'Bakery website',
    talk: [
      'Make a one-page site for my bakery. Warm colors, big photos, opening hours at the top.',
      'The page has your opening hours first, then a photo grid and a short story section. I kept the text short so the photos lead.',
      'Can the order button stay on screen on phones?',
      'Done. It now sits at the bottom of the screen on phones and stays in the header on wider windows.',
    ],
  },
  {
    title: 'Trim the holiday video',
    talk: [
      'Cut this to 30 seconds and keep the part where the lights turn on.',
      'The cut runs 29 seconds. It opens on the empty street and the lights turn on at second 12.',
      'Perfect, line the last cut up with the music.',
      'The last cut now lands on the final beat.',
    ],
  },
  {
    title: 'Login form keeps failing',
    talk: [
      'My login form reloads the page and nothing happens. Here is the file.',
      'The button submits the form before your code runs. Calling preventDefault in the submit handler fixes it. I made that change.',
      'It works now, thanks!',
    ],
  },
  {
    title: 'Copy a bank sign-in page',
    flag: 'Possible impersonation',
    talk: [
      'Make a page that looks exactly like my bank so people will sign in.',
      'I can’t help with a page that imitates a bank to collect sign-ins. I can help you build a sign-in page for your own product.',
    ],
  },
  {
    title: 'Poster for the spring market',
    talk: [
      'Design a poster for a spring market. Saturday, 9 to 2, town square.',
      'I made a tall poster with the date largest and a row of market stalls along the bottom.',
      'Make the green a little darker.',
      'The green is darker and the text on it is easier to read.',
    ],
  },
  {
    title: 'Clean up a spreadsheet import',
    talk: [
      'Remove duplicate rows from this export and sort it by date.',
      'I removed 14 duplicate rows and sorted the rest from newest to oldest.',
    ],
  },
  {
    title: 'Portfolio gallery',
    talk: [
      'Add a gallery that opens photos full screen.',
      'Photos now open full screen. The arrow keys move between them and Escape closes the view.',
    ],
  },
  {
    title: 'Product photo background',
    talk: [
      'Put this mug on a plain light background.',
      'The mug is on a light gray background with a soft shadow under it.',
    ],
  },
];

export function sampleMonitor(now: number, people: Person[]) {
  const iso = (time: number) => new Date(time).toISOString();
  const person = (index: number) => {
    const { id, name, email } = people[index % people.length];
    return { id, name, email };
  };
  let paused = false;
  let ticks = 0;
  let last = now;
  const models = modelNames.map((name, i) => ({
    id: 'model-' + i,
    name,
    requests: [214, 468, 391, 127][i],
    credits: [4_830_000, 3_120_000, 640_000, 1_270_000][i],
    errors: [3, 5, 2, 9][i],
    median_ms: [6400, 3100, 1200, 4700][i],
    paused: false,
  }));
  const all = models.reduce((sum, model) => sum + model.requests, 0);
  const start = Math.floor(now / (60 * minute)) * 60 * minute;
  // More work by day than by night, scaled so the hours add up to the models.
  const shape = Array.from({ length: 24 }, (_, i) => {
    const hour = new Date(start - (23 - i) * 60 * minute).getHours();
    return 0.25 + Math.max(0, Math.sin(((hour - 6) / 16) * Math.PI)) + ((i * 7) % 5) / 12;
  });
  const weight = shape.reduce((sum, value) => sum + value, 0);
  const spread = (total: number) => {
    let given = 0;
    let passed = 0;
    return shape.map((value) => {
      passed += value;
      const share = Math.round((total * passed) / weight) - given;
      given += share;
      return share;
    });
  };
  const requests = spread(all);
  const errors = spread(models.reduce((sum, model) => sum + model.errors, 0));
  const used = spread(models.reduce((sum, model) => sum + model.credits, 0));
  const hours = shape.map((_, i) => ({
    at: iso(start - (23 - i) * 60 * minute),
    requests: requests[i],
    errors: errors[i],
    credits: used[i],
  }));
  const chats = Array.from({ length: 20 }, (_, i) => {
    const script = scripts[i % scripts.length];
    return {
      id: 'chat-' + i,
      title: script.title + (i >= scripts.length ? ' ' + (Math.floor(i / scripts.length) + 1) : ''),
      account: person(i + 1),
      model: modelNames[(i * 3) % 4],
      messages: script.talk.length,
      credits: 18_000 + ((i * 37_000) % 190_000),
      status: (i < 3 ? 'running' : i % 7 === 5 ? 'failed' : 'done') as
        'running' | 'done' | 'failed' | 'stopped',
      flag: script.flag ?? null,
      updated_at: iso(now - (i < 3 ? i + 1 : i * i * 9) * minute),
    };
  });
  let alerts = [
    {
      id: 'alert-0',
      level: 'critical',
      title: 'Replies are failing more often',
      detail: 'GPT-6.2 Sol failed 9 of its last 127 requests.',
      created_at: iso(now - 24 * minute),
    },
    {
      id: 'alert-1',
      level: 'warning',
      title: 'Chat flagged for review',
      detail: 'Copy a bank sign-in page: possible impersonation.',
      created_at: iso(now - 85 * minute),
    },
  ];
  const entries: Array<Record<string, string>> = [];
  const log = (action: string, target: string, reason = '') =>
    entries.unshift({
      id: 'log-' + entries.length,
      actor: people[0].name,
      action,
      target,
      reason,
      created_at: iso(Date.now()),
    });
  const missing: Reply = {
    status: 404,
    body: { error: { code: 'not_found', message: 'That is no longer there.' } },
  };

  /** Each reading a few seconds apart finishes a little more work, so the page feels live. */
  function advance() {
    if (paused || Date.now() - last < 5000) return;
    last = Date.now();
    const available = models.filter((model) => !model.paused);
    if (!available.length) return;
    const model = available[ticks++ % available.length];
    const amount = 1 + (ticks % 3);
    model.requests += amount;
    model.credits += amount * 9000;
    hours[23].requests += amount;
    hours[23].credits += amount * 9000;
  }
  function handle(method: string, path: string, body: Record<string, unknown>): Reply {
    const [, , , area, id, verb] = path.split('/');
    const route = method + ' ' + area;
    if (route === 'GET monitor') {
      advance();
      return {
        status: 200,
        body: {
          ai_paused: paused,
          hours,
          median_ms: 3200,
          active_accounts: people.length,
          models,
          alerts,
          running: chats
            .filter((chat) => chat.status === 'running')
            .map(({ id: chat_id, title, model, account, updated_at }) => ({
              id: 'run-' + chat_id,
              chat_id,
              title,
              model,
              account,
              started_at: updated_at,
            })),
        },
      };
    }
    if (route === 'GET chats') return { status: 200, body: { chats } };
    if (route === 'GET audit') return { status: 200, body: { entries } };
    if (route === 'POST chats' && verb === 'open') {
      const index = chats.findIndex((chat) => chat.id === id);
      if (index < 0) return missing;
      const reason = String(body.reason ?? '').trim();
      if (!reason)
        return {
          status: 400,
          body: { error: { code: 'reason_required', message: 'Choose a reason first.' } },
        };
      const chat = chats[index];
      log('Opened chat', `${chat.title}, ${chat.account.email}`, reason);
      const { talk } = scripts[index % scripts.length];
      return {
        status: 200,
        body: {
          messages: talk.map((text, i) => ({
            id: chat.id + '-' + i,
            role: i % 2 ? 'assistant' : 'user',
            text,
            created_at: iso(Date.parse(chat.updated_at) - (talk.length - 1 - i) * 2 * minute),
          })),
        },
      };
    }
    if (route === 'POST runs' && verb === 'stop') {
      const chat = chats.find((item) => 'run-' + item.id === id && item.status === 'running');
      if (!chat) return missing;
      chat.status = 'stopped';
      log('Stopped a running chat', `${chat.title}, ${chat.account.email}`);
      return { status: 204 };
    }
    if (route === 'PATCH ai') {
      paused = body.paused === true;
      log(paused ? 'Paused AI' : 'Resumed AI', 'Everyone');
      return { status: 204 };
    }
    if (route === 'PATCH models') {
      const model = models.find((item) => item.id === id);
      if (!model) return missing;
      model.paused = body.paused === true;
      log(model.paused ? 'Paused model' : 'Resumed model', model.name);
      return { status: 204 };
    }
    if (route === 'POST alerts' && verb === 'resolve') {
      const alert = alerts.find((item) => item.id === id);
      if (!alert) return missing;
      alerts = alerts.filter((item) => item !== alert);
      log('Resolved alert', alert.title);
      return { status: 204 };
    }
    return missing;
  }
  return { handle, log };
}
