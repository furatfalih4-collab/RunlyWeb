/** What the waitlist pages need from a server. RunlyServer owns the session. Local mode has a sample. */
export type WaitlistState = {
  /** While true, only people with access can open the site. */
  active: boolean;
  joined: number;
  /** Goes up when someone's access changes. */
  revision: number;
};
export type WaitlistEntry = {
  name: string;
  /** The order people joined. It never changes. */
  number: number;
  /** People who go first. Falls as they get in, and as friends join. */
  ahead: number;
  invite_code: string;
  invites: number;
  joined_at: string;
  approved: boolean;
};
export type WaitlistMe = { admin: boolean; entry: WaitlistEntry | null };
export type WaitlistPerson = {
  number: number;
  name: string;
  email: string;
  invites: number;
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
  watch: (
    changed: (state: WaitlistState | null) => void,
    sessionChanged?: () => void,
  ) => () => void;
  signedIn: () => Promise<boolean>;
  /** Keep signup details available if verification is interrupted. */
  sendCode: (email: string, name?: string, invite?: string) => Promise<void>;
  checkCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  me: () => Promise<WaitlistMe>;
  /** What was given when the code was requested. */
  pending: () => Promise<{ name: string; invite: string }>;
  join: (name: string, policyVersion: string, invite: string) => Promise<WaitlistMe>;
  rename: (name: string) => Promise<WaitlistMe>;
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
