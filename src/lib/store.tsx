import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Profile, Snapshot } from './types';

interface Toast { id: number; text: string; error?: boolean }

interface Ctx {
  me: Profile;
  snap: Snapshot;
  now: number;
  profileById: (id: string) => Profile | undefined;
  toast: (text: string, error?: boolean) => void;
  /** Runs an api call, toasts errors, refreshes data. Resolves to true on success. */
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
}

const StoreCtx = createContext<Ctx | null>(null);

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}

const EMPTY: Snapshot = { settings: { signup_open: false }, profiles: [], walls: [], tasks: [], requests: [], comments: [] };

export function StoreProvider({ me, children }: { me: Profile; children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [now, setNow] = useState(Date.now());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    try {
      setSnap(await api.load());
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    refresh();
    const off = api.subscribe(refresh);
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      off();
      clearInterval(tick);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const toast = useCallback((text: string, error?: boolean) => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string) => {
      try {
        await fn();
        if (success) toast(success);
        await refresh();
        return true;
      } catch (e) {
        toast((e as Error).message || 'Something went wrong', true);
        return false;
      }
    },
    [refresh, toast],
  );

  const value = useMemo<Ctx>(() => {
    const byId = new Map(snap.profiles.map((p) => [p.id, p]));
    const fresh = byId.get(me.id) ?? me;
    return { me: fresh, snap, now, profileById: (id) => byId.get(id), toast, run };
  }, [snap, now, me, toast, run]);

  return (
    <StoreCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? ' error' : ''}`} style={{ rotate: `${(t.id % 5) - 2}deg` }}>
            {t.text}
          </div>
        ))}
      </div>
    </StoreCtx.Provider>
  );
}
