import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  api,
  ApiError,
  browserSessionMode,
  loadCredential,
  saveCredential,
  type Account,
  type SessionCredential,
} from './api';

type SessionState = {
  credential: SessionCredential | null;
  account: Account | null;
  loading: boolean;
  accountError: string | null;
  signIn: (credential: SessionCredential) => void;
  update: (account: Account) => void;
  refresh: () => void;
  clear: () => void;
  signOut: () => Promise<void>;
};
const SessionContext = createContext<SessionState | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [credential, setCredential] = useState<SessionCredential | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [bootstrapRevision, setBootstrapRevision] = useState(0);
  useEffect(() => {
    const initial = loadCredential();
    if (!browserSessionMode) {
      setCredential(initial);
      setLoading(initial !== null);
      return;
    }
    const abort = new AbortController();
    setLoading(true);
    setAccountError(null);
    api
      .browserSession(abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setCredential(value);
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        setCredential(null);
        setAccount(null);
        if (!(error instanceof ApiError && error.status === 401)) {
          setAccountError(error instanceof Error ? error.message : 'Unable to load your session.');
        }
        setLoading(false);
      });
    return () => abort.abort();
  }, [bootstrapRevision]);
  useEffect(() => {
    if (!credential) return;
    const abort = new AbortController();
    setLoading(true);
    setAccountError(null);
    api
      .account(credential, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setAccount(value);
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          saveCredential(null);
          setLoading(false);
          setCredential(null);
          setAccount(null);
        } else {
          setAccountError(error instanceof Error ? error.message : 'Unable to load your account.');
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [credential, revision]);
  function signIn(next: SessionCredential) {
    saveCredential(next);
    setAccount(null);
    setAccountError(null);
    setCredential(next);
    setLoading(true);
  }
  async function signOut() {
    if (credential) await api.logout(credential);
  }
  function clear() {
    saveCredential(null);
    setCredential(null);
    setAccount(null);
    setLoading(false);
    setAccountError(null);
  }
  return (
    <SessionContext.Provider
      value={{
        credential,
        account,
        loading,
        accountError,
        signIn,
        signOut,
        clear,
        update: setAccount,
        refresh: () =>
          credential
            ? setRevision((value) => value + 1)
            : setBootstrapRevision((value) => value + 1),
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
export function useSession() {
  const state = useContext(SessionContext);
  if (!state) throw new Error('SessionProvider is required');
  return state;
}
