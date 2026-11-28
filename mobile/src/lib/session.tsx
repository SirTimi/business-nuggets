import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { ApiError, memberApi, type Member } from './api';

const SESSION_KEY = 'business-nuggets.member-token';
type Session = { token: string; user: Member };
type SessionContextValue = {
  session: Session | null;
  loading: boolean;
  restoreError: string;
  retry: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateMember: (user: Member, token: string) => void;
};
const SessionContext = createContext<SessionContextValue | null>(null);

// Native credentials are stored in the OS keychain/keystore. Web previews
// deliberately keep the session in memory rather than browser localStorage.
async function readToken() {
  return Platform.OS === 'web' ? null : SecureStore.getItemAsync(SESSION_KEY);
}
async function writeToken(token: string | null) {
  if (Platform.OS === 'web') return;
  if (token) await SecureStore.setItemAsync(SESSION_KEY, token);
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const version = useRef(0);

  const retry = useCallback(async () => {
    const current = ++version.current;
    setLoading(true);
    setRestoreError('');
    try {
      const token = await readToken();
      if (current !== version.current) return;
      if (!token) { setSession(null); return; }
      const user = await memberApi.me(token);
      if (current !== version.current) return;
      if (!user?.id) throw new Error('Incomplete member profile');
      setSession({ token, user });
    } catch (error) {
      if (current !== version.current) return;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        try { await writeToken(null); }
        catch { setRestoreError('Could not clear the expired session. Please retry.'); }
        if (current === version.current) setSession(null);
      } else {
        setRestoreError('Could not restore your session. Check your connection and try again.');
      }
    } finally {
      if (current === version.current) setLoading(false);
    }
  }, []);
  useEffect(() => { void retry(); }, [retry]);

  async function establish(result: Awaited<ReturnType<typeof memberApi.login>>) {
    if (!result?.token || !result.user?.id) {
      throw new Error('This account needs additional verification. Please sign in on the website.');
    }
    await writeToken(result.token);
    setSession({ token: result.token, user: result.user });
    setRestoreError('');
  }
  async function signIn(email: string, password: string) {
    await establish(await memberApi.login(email, password));
  }
  async function signUp(name: string, email: string, password: string) {
    await establish(await memberApi.register(name, email, password));
  }
  async function signOut() {
    const token = session?.token || await readToken();
    ++version.current;
    await writeToken(null);
    setSession(null);
    setRestoreError('');
    setLoading(false);
    if (token) {
      try { await memberApi.logout(token); } catch { /* Local credentials are already cleared. */ }
    }
  }

  function updateMember(user: Member, token: string) {
    setSession(current => current?.token === token && current.user.id === user.id ? { ...current, user: { ...current.user, ...user } } : current);
  }
  return <SessionContext.Provider value={{ session, loading, restoreError, retry, signIn, signUp, signOut, updateMember }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider is missing');
  return context;
}
