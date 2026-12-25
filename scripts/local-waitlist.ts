/**
 * A waitlist that lives in this page, for working on it without Supabase.
 * Everyone in it is made up, any email works and the code is always 123456.
 * An email that starts with "admin" gets the admin desk. Nothing is ever sent.
 */
import {
  WaitlistError,
  type Waitlist,
  type WaitlistMe,
  type WaitlistOverview,
  type WaitlistPerson,
  type WaitlistState,
} from '../site/waitlist-api';

const names = 'Mika,Noor,Rune,Theo,Ada,Ivo,Lena,Omar,Suki,Finn,Zara,Cleo,Hugo,Priya,Emil,Yuna';
export const sampleCode = '123456';

export function localWaitlist({ busy = true } = {}): Waitlist {
  const first = names.split(',');
  const people: WaitlistPerson[] = Array.from({ length: 128 }, (_, i) => ({
    number: i + 1,
    name: `${first[(i * 7) % first.length]} Sample`,
    invites: i % 9 === 4 ? 1 + (i % 4) : 0,
    email: `sample${i + 1}@example.test`,
    joined_at: new Date(Date.now() - (128 - i) * 9_000_000).toISOString(),
    approved_at: i < 6 ? new Date(Date.now() - 86_400_000).toISOString() : null,
    mailed_at: null,
  }));
  let active = true;
  let revision = 0;
  let sent = 6;
  let queued = 0;
  let who: string | null = null;
  let asked = '';
  let next = people.length + 1;
  const log: WaitlistOverview['log'] = [];
  const watchers = new Set<(state: WaitlistState) => void>();
  const state = () => ({ active, joined: people.length, revision });
  const tell = () => watchers.forEach((changed) => changed(state()));
  const note = (action: string, detail = '') =>
    log.unshift({
      id: log.length + 1,
      actor: who ?? '',
      action,
      detail,
      created_at: new Date().toISOString(),
    });
  const add = (name: string, email: string) => {
    people.push({
      number: next++,
      name,
      email,
      invites: 0,
      joined_at: new Date().toISOString(),
      approved_at: null,
      mailed_at: null,
    });
    tell();
  };
  const inOrder = (one: WaitlistPerson, two: WaitlistPerson) =>
    two.invites - one.invites || one.number - two.number;
  const isAdmin = () => who?.startsWith('admin') ?? false;
  function mine(): WaitlistMe {
    const entry = people.find((person) => person.email === who);
    return {
      admin: isAdmin(),
      entry: entry
        ? {
            name: entry.name,
            number: entry.number,
            ahead: people.filter((other) => !other.approved_at && inOrder(other, entry) < 0).length,
            invite_code: 'samplelink',
            invites: entry.invites,
            joined_at: entry.joined_at,
            approved: entry.approved_at !== null,
          }
        : null,
    };
  }
  function guard() {
    if (!isAdmin()) throw new WaitlistError('Administrator access required');
  }
  function admit(chosen: WaitlistPerson[], approve: boolean) {
    const changed = chosen.filter((person) => (person.approved_at !== null) !== approve);
    for (const person of changed) person.approved_at = approve ? new Date().toISOString() : null;
    if (!changed.length) return 0;
    if (approve) queued += changed.length;
    revision++;
    note(
      approve ? 'Gave access' : 'Removed access',
      changed
        .slice(0, 5)
        .map((person) => `${person.name} (${person.email})`)
        .join(', '),
    );
    tell();
    return changed.length;
  }
  /** Three pretend friends use the new person's link, to show what moving ahead looks like. */
  function bringFriends(email: string) {
    for (const wait of [32_000, 50_000, 68_000])
      setTimeout(() => {
        const entry = people.find((person) => person.email === email);
        if (!entry || entry.approved_at) return;
        entry.invites++;
        revision++;
        add(`${first[next % first.length]} Sample`, `sample${next}@example.test`);
      }, wait);
  }
  if (busy)
    setInterval(() => {
      if (active) add(`${first[next % first.length]} Sample`, `sample${next}@example.test`);
    }, 6500);

  const pause = () => new Promise((done) => setTimeout(done, 250));
  return {
    state: async () => state(),
    watch(changed) {
      watchers.add(changed);
      return () => void watchers.delete(changed);
    },
    signedIn: async () => who !== null,
    async sendCode(_email, name) {
      await pause();
      asked = name ?? '';
    },
    async checkCode(email, code) {
      await pause();
      if (code !== sampleCode)
        throw new WaitlistError('That code is wrong or has expired. Check it or send a new one.');
      who = email.toLowerCase();
    },
    async signOut() {
      who = null;
    },
    me: async () => mine(),
    pending: async () => ({ name: asked, invite: '' }),
    async join(name) {
      await pause();
      if (/[<>@]/.test(name) || !name.trim())
        throw new WaitlistError('Enter a name without links or symbols like @.');
      if (!people.some((person) => person.email === who)) {
        add(name.trim(), who!);
        if (busy) bringFriends(who!);
      }
      return mine();
    },
    async rename(name) {
      await pause();
      if (/[<>@]/.test(name) || !name.trim())
        throw new WaitlistError('Enter a name without links or symbols like @.');
      const entry = people.find((person) => person.email === who);
      if (entry) entry.name = name.trim();
      return mine();
    },
    async leave() {
      const index = people.findIndex((person) => person.email === who);
      if (index >= 0) people.splice(index, 1);
      tell();
    },
    async overview() {
      guard();
      const today = new Date();
      return {
        active,
        joined: people.length,
        approved: people.filter((person) => person.approved_at).length,
        days: Array.from({ length: 14 }, (_, i) => {
          const day = new Date(today.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
          return {
            day,
            joined: people.filter((person) => person.joined_at.startsWith(day)).length,
          };
        }),
        mail: { waiting: queued, failed: 0, sent },
        log: log.slice(0, 20),
      };
    },
    async people(find, show, skip) {
      guard();
      const matching = people.filter(
        (person) =>
          `${person.name} ${person.email}`.toLowerCase().includes(find.trim().toLowerCase()) &&
          (show === 'all' || (show === 'waiting') === (person.approved_at === null)),
      );
      matching.sort(inOrder);
      return {
        total: matching.length,
        people: matching.slice(skip, skip + 50).map((person) => ({ ...person })),
      };
    },
    async setAccess(numbers, approve) {
      guard();
      return admit(
        people.filter((person) => numbers.includes(person.number)),
        approve,
      );
    },
    async letInNext(amount) {
      guard();
      return admit(
        people
          .filter((person) => !person.approved_at)
          .sort(inOrder)
          .slice(0, amount),
        true,
      );
    },
    async setActive(on, sendLaunch) {
      guard();
      if (on === active) return;
      active = on;
      revision++;
      if (!on && sendLaunch) queued += people.filter((person) => !person.approved_at).length;
      note(on ? 'Started the waitlist' : 'Stopped the waitlist');
      tell();
    },
    retryMail: async () => guard(),
    async deliver() {
      guard();
      await pause();
      const now = queued;
      sent += now;
      queued = 0;
      return { sent: now, more: false };
    },
  };
}
