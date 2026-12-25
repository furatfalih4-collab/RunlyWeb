import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  connectWaitlist,
  waitlistConfigured,
  WaitlistError,
  type Waitlist,
  type WaitlistMe,
  type WaitlistState,
} from './waitlist-api';

type Gate = {
  /** `off` means this build has no waitlist. `checking` shows a splash, never the site. */
  status: 'off' | 'checking' | 'closed' | 'open';
  client: Waitlist | null;
  state: WaitlistState | null;
  me: WaitlistMe | null;
  live: boolean;
  error: string | null;
  /** True once someone may come in, while the page congratulates them. */
  arrived: boolean;
  enter: () => void;
  setMe: (me: WaitlistMe | null) => void;
  reload: () => Promise<WaitlistMe | null>;
};
const GateContext = createContext<Gate | null>(null);
export function useWaitlist() {
  const gate = useContext(GateContext);
  if (!gate) throw new Error('WaitlistProvider is required');
  return gate;
}
export const waitlistMessage = (error: unknown) =>
  error instanceof WaitlistError ? error.message : 'Something went wrong. Try again.';

/**
 * Decides who sees the site. This keeps visitors on the waitlist page; it does
 * not protect data. The database and the account server check access themselves.
 */
export function WaitlistProvider({ children }: { children: ReactNode }) {
  const [configured] = useState(waitlistConfigured);
  const [client, setClient] = useState<Waitlist | null>(null);
  const [state, setState] = useState<WaitlistState | null>(null);
  const [me, setMe] = useState<WaitlistMe | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [entered, setEntered] = useState(false);
  const revision = useRef<number | null>(null);

  const allows = (now: WaitlistState | null, who: WaitlistMe | null) =>
    now !== null && (!now.active || who?.admin === true || who?.entry?.approved === true);

  const load = useCallback(async () => {
    const connected = await connectWaitlist();
    const now = await connected.state();
    const who = (await connected.signedIn()) ? await connected.me() : null;
    revision.current = now.revision;
    setClient(connected);
    setState(now);
    setMe(who);
    setError(null);
    return { now, who };
  }, []);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configured) return;
    let current = true;
    load()
      .then(({ now, who }) => {
        if (!current) return;
        // Whoever may already come in goes straight to the site.
        setEntered(allows(now, who));
        setLoaded(true);
      })
      .catch((cause) => current && setError(waitlistMessage(cause)));
    return () => {
      current = false;
    };
  }, [configured, load, attempt]);

  // Follow changes as they happen, and ask now and then while the live connection is down.
  useEffect(() => {
    if (!client) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const take = (now: WaitlistState | null) => {
      setLive(now !== null);
      if (!now) return;
      setState(now);
      if (now.revision === revision.current) return;
      revision.current = now.revision;
      // Spread out, so a full line of waiting pages does not ask in the same instant.
      clearTimeout(timer);
      timer = setTimeout(
        () => void load().catch(() => {}),
        Math.random() * Math.min(4000, 150 + now.joined * 3),
      );
    };
    setLive(true);
    const stop = client.watch(take, () => void load().catch(() => take(null)));
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [client, load]);
  useEffect(() => {
    if (!client || live) return;
    const timer = setInterval(() => {
      if (!document.hidden) void load().catch(() => {});
    }, 20_000);
    return () => clearInterval(timer);
  }, [client, live, load]);

  const allowed = allows(state, me);
  // Losing access, or the waitlist starting again, closes the door.
  useEffect(() => {
    if (loaded && !allowed) setEntered(false);
  }, [loaded, allowed]);

  return (
    <GateContext.Provider
      value={{
        status: !configured ? 'off' : !loaded ? 'checking' : allowed && entered ? 'open' : 'closed',
        client,
        state,
        me,
        live,
        error,
        arrived: loaded && allowed && !entered,
        enter: () => setEntered(true),
        setMe,
        reload: async () => {
          if (loaded) return (await load()).who;
          setError(null);
          setAttempt((value) => value + 1);
          return null;
        },
      }}
    >
      {children}
    </GateContext.Provider>
  );
}
