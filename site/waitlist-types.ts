/** What the waitlist pages need from a server. Supabase provides it; local mode has a sample. */
export type WaitlistState = {
  /** While true, only people with access can open the site. */
  active: boolean;
  joined: number;
  /** Goes up when someone's access changes. */
  revision: number;
};
export type WaitlistEntry = {
  name: string;
  number: number;
  ahead: number;
  joined_at: string;
  approved: boolean;
};
export type WaitlistMe = { admin: boolean; entry: WaitlistEntry | null };
export type WaitlistPerson = {
  number: number;
  name: string;
  email: string;
  joined_at: string;
  approved_at: string | null;
  mailed_at: string | null;
};
export type WaitlistOverview = {
  active: boolean;
  joined: number;
  approved: number;
  days: Array<{ day: string; joined: number }>;
  mail: { waiting: number; failed: number; sent: number };
  log: Array<{ id: number; actor: string; action: string; detail: string; created_at: string }>;
};
export type WaitlistShow = 'all' | 'waiting' | 'approved';

export type Waitlist = {
  state: () => Promise<WaitlistState>;
  /** Calls back on every change, and with null when the live connection drops. */
  watch: (changed: (state: WaitlistState | null) => void) => () => void;
  signedIn: () => Promise<boolean>;
  /** Without a name, only people who already joined get a code. */
  sendCode: (email: string, name?: string) => Promise<void>;
  checkCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  me: () => Promise<WaitlistMe>;
  /** The name given when the code was requested, for people who open the emailed link instead. */
  pendingName: () => Promise<string>;
  join: (name: string, policyVersion: string) => Promise<WaitlistMe>;
  leave: () => Promise<void>;
  overview: () => Promise<WaitlistOverview>;
  people: (
    find: string,
    show: WaitlistShow,
    skip: number,
  ) => Promise<{ total: number; people: WaitlistPerson[] }>;
  setAccess: (numbers: number[], approve: boolean) => Promise<number>;
  letInNext: (amount: number) => Promise<number>;
  setActive: (active: boolean, sendLaunch: boolean) => Promise<void>;
  retryMail: () => Promise<void>;
  /** Sends queued emails. `more` means there are some left for another call. */
  deliver: () => Promise<{ sent: number; more: boolean }>;
};

/** An error whose message is written for the person reading it. */
export class WaitlistError extends Error {}
