/**
 * A waitlist that lives in this browser, for working on it without Supabase.
 * It starts empty and counts only people who join here. Tabs share it, so an
 * invite link opened in a second tab works. Any email will do, the code is
 * always 123456, and an email that starts with "admin" gets the desk. Nothing
 * is ever sent. The rules match supabase/migrations.
 */
import {
  WaitlistError,
  type Waitlist,
  type WaitlistMe,
  type WaitlistOverview,
  type WaitlistPerson,
  type WaitlistState,
} from '../site/waitlist-api';

export const sampleCode = '123456';
const key = 'runly-local-waitlist';
type Person = WaitlistPerson & { invite_code: string; invited_by: string | null };
type Line = {
  active: boolean;
  revision: number;
  sent: number;
  queued: string[];
  next: number;
  people: Person[];
  log: WaitlistOverview['log'];
};

export function localWaitlist(): Waitlist {
  let line: Line = {
    active: true,
    revision: 0,
    sent: 0,
    queued: [],
    next: 1,
    people: [],
    log: [],
  };
  const watchers = new Set<(state: WaitlistState) => void>();
  const state = () => ({
    active: line.active,
    joined: line.people.length,
    revision: line.revision,
  });
  function read() {
    try {
      line = JSON.parse(localStorage.getItem(key) ?? '') as Line;
    } catch {
      /* Nothing saved yet, or no storage. This tab keeps its own line. */
    }
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(line));
    } catch {
      /* Kept in memory instead. */
    }
    watchers.forEach((changed) => changed(state()));
  }
  read();
  addEventListener('storage', (event) => {
    if (event.key !== key) return;
    read();
    watchers.forEach((changed) => changed(state()));
  });

  // Each tab is its own person, and stays that person through a reload.
  const session = {
    get: () => {
      try {
        return sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (email: string | null) => {
      try {
        if (email) sessionStorage.setItem(key, email);
        else sessionStorage.removeItem(key);
      } catch {
        /* Signed in until the page reloads. */
      }
    },
  };
  let who = session.get();
  let asked = { name: '', invite: '' };

  const isAdmin = () => who?.startsWith('admin') ?? false;
  const inOrder = (one: Person, two: Person) =>
    two.invites - one.invites || one.number - two.number;
  const mailbox = (email: string) => email.replace(/\+[^@]*/, '');
  const pause = () => new Promise((done) => setTimeout(done, 250));
  function guard() {
    if (!isAdmin()) throw new WaitlistError('Administrator access required');
  }
  function clean(name: string) {
    const plain = name.trim().replace(/\s+/g, ' ');
    if (!plain || /[<>@]|https?:|www\./i.test(plain))
      throw new WaitlistError('Enter a name without links or symbols like @.');
    return plain;
  }
  const note = (action: string, detail = '') =>
    line.log.unshift({
      id: line.log.length + 1,
      actor: who ?? '',
      action,
      detail,
      created_at: new Date().toISOString(),
    });
  function mine(): WaitlistMe {
    const entry = line.people.find((person) => person.email === who);
    return {
      admin: isAdmin(),
      entry: entry
        ? {
            name: entry.name,
            number: entry.number,
            ahead: line.people.filter((other) => !other.approved_at && inOrder(other, entry) < 0)
              .length,
            invite_code: entry.invite_code,
            invites: entry.invites,
            joined_at: entry.joined_at,
            approved: entry.approved_at !== null,
          }
        : null,
    };
  }
  function admit(chosen: Person[], approve: boolean) {
    const changed = chosen.filter((person) => (person.approved_at !== null) !== approve);
    if (!changed.length) return 0;
    for (const person of changed) {
      person.approved_at = approve ? new Date().toISOString() : null;
      if (approve) line.queued.push(person.email);
    }
    line.revision++;
    note(
      approve ? 'Gave access' : 'Removed access',
      changed.map((person) => `${person.name} (${person.email})`).join(', '),
    );
    save();
    return changed.length;
  }
  return {
    state: async () => state(),
    watch(changed) {
      watchers.add(changed);
      return () => void watchers.delete(changed);
    },
    signedIn: async () => who !== null,
    async sendCode(_email, name = '', invite = '') {
      await pause();
      asked = { name, invite };
    },
    async checkCode(email, code) {
      await pause();
      if (code !== sampleCode)
        throw new WaitlistError('That code is wrong or has expired. Check it or send a new one.');
      who = email.toLowerCase();
      session.set(who);
    },
    async signOut() {
      who = null;
      session.set(null);
    },
    me: async () => mine(),
    pending: async () => asked,
    async join(name, _version, invite) {
      await pause();
      const plain = clean(name);
      if (!who || line.people.some((person) => person.email === who)) return mine();
      const box = mailbox(who);
      const friend = line.people.some((person) => mailbox(person.email) === box)
        ? undefined
        : line.people.find((person) => person.invite_code === invite);
      line.people.push({
        number: line.next++,
        name: plain,
        email: who,
        invites: 0,
        invite_code: Math.random().toString(36).slice(2, 12),
        invited_by: friend?.email ?? null,
        joined_at: new Date().toISOString(),
        approved_at: null,
        mailed_at: null,
      });
      if (friend) {
        friend.invites++;
        line.revision++;
      }
      save();
      return mine();
    },
    async rename(name) {
      await pause();
      const plain = clean(name);
      const entry = line.people.find((person) => person.email === who);
      if (entry) entry.name = plain;
      save();
      return mine();
    },
    async leave() {
      const entry = line.people.find((person) => person.email === who);
      if (!entry) return;
      line.people = line.people.filter((person) => person !== entry);
      const friend = line.people.find((person) => person.email === entry.invited_by);
      if (friend) {
        friend.invites--;
        line.revision++;
      }
      save();
    },
    async overview() {
      guard();
      const today = Date.now();
      return {
        active: line.active,
        joined: line.people.length,
        approved: line.people.filter((person) => person.approved_at).length,
        days: Array.from({ length: 14 }, (_, i) => {
          const day = new Date(today - (13 - i) * 86_400_000).toISOString().slice(0, 10);
          return {
            day,
            joined: line.people.filter((person) => person.joined_at.startsWith(day)).length,
          };
        }),
        mail: { waiting: line.queued.length, failed: 0, sent: line.sent },
        log: line.log.slice(0, 20),
      };
    },
    async people(find, show, skip) {
      guard();
      const matching = line.people
        .filter(
          (person) =>
            `${person.name} ${person.email}`.toLowerCase().includes(find.trim().toLowerCase()) &&
            (show === 'all' || (show === 'waiting') === (person.approved_at === null)),
        )
        .sort(inOrder);
      return {
        total: matching.length,
        people: matching.slice(skip, skip + 50).map((person) => ({ ...person })),
      };
    },
    async setAccess(numbers, approve) {
      guard();
      return admit(
        line.people.filter((person) => numbers.includes(person.number)),
        approve,
      );
    },
    async letInNext(amount) {
      guard();
      const waiting = line.people.filter((person) => !person.approved_at).sort(inOrder);
      return admit(waiting.slice(0, amount), true);
    },
    async setActive(on, sendLaunch) {
      guard();
      if (on === line.active) return;
      line.active = on;
      line.revision++;
      if (!on && sendLaunch)
        line.queued.push(
          ...line.people.filter((person) => !person.approved_at).map((person) => person.email),
        );
      note(on ? 'Started the waitlist' : 'Stopped the waitlist');
      save();
    },
    retryMail: async () => guard(),
    /** Clears the queue without sending. The count of sent emails stays honest at zero. */
    async deliver() {
      guard();
      line.queued = [];
      save();
      return { sent: 0, more: false };
    },
  };
}
