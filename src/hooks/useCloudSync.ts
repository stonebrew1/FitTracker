import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isCloudConfigured, supabase } from '../sync/supabaseClient';
import {
  clearSyncMeta,
  readSyncMeta,
  runCloudSync,
  subscribeLocalMutations,
  type CloudSyncState,
} from '../sync/cloudSync';

export interface CloudSyncController {
  isConfigured: boolean;
  user: User | null;
  syncState: CloudSyncState;
  lastSyncedAt: string | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signUp: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolveConflict: (direction: 'push' | 'pull') => Promise<void>;
}

export function useCloudSync(): CloudSyncController {
  const [user, setUser] = useState<User | null>(null);
  const [syncState, setSyncState] = useState<CloudSyncState>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readSyncMeta().lastSyncedAt);
  const [error, setError] = useState<string | null>(null);

  const userRef = useRef<User | null>(null);
  const inFlightRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  userRef.current = user;

  const performSync = useCallback(async (forceDirection?: 'push' | 'pull') => {
    const activeUser = userRef.current;
    if (!supabase || !activeUser) {
      setSyncState('local');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
      return;
    }
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    setSyncState('syncing');
    setError(null);

    try {
      const result = await runCloudSync(activeUser.id, undefined, undefined, forceDirection);
      if (result.action === 'conflict') {
        setSyncState('conflict');
      } else {
        setSyncState('synced');
        if (result.updatedAt) setLastSyncedAt(result.updatedAt);
      }
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncState('offline');
      } else {
        setSyncState('error');
        setError(err instanceof Error ? err.message : 'Помилка синхронізації');
      }
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  // Load current session and listen to auth state changes
  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      userRef.current = nextUser;
      if (nextUser) {
        void performSync();
      } else {
        setSyncState('local');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      userRef.current = nextUser;
      if (nextUser) {
        void performSync();
      } else {
        setSyncState('local');
        setError(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [performSync]);

  // Listen to local Dexie writes (debounced auto-push) + online/visibility events
  useEffect(() => {
    if (!supabase) return;

    const unsubMutations = subscribeLocalMutations(() => {
      if (!userRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncState('offline');
        return;
      }
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = window.setTimeout(() => {
        void performSync();
      }, 1800);
    });

    const handleOnline = () => {
      if (userRef.current) void performSync();
    };
    const handleOffline = () => {
      if (userRef.current) setSyncState('offline');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && userRef.current) {
        void performSync();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubMutations();
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [performSync]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { ok: false, message: 'Хмара не налаштована' };
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) return { ok: false, message: authError.message };
    return { ok: true };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { ok: false, message: 'Хмара не налаштована' };
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (authError) return { ok: false, message: authError.message };
    if (!data.session) {
      return {
        ok: true,
        message: 'Акаунт створено. Перевір пошту для підтвердження (або вимкни Confirm Email у Supabase).',
      };
    }
    return { ok: true, message: 'Акаунт створено та підключено' };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    clearSyncMeta();
    setLastSyncedAt(null);
    setSyncState('local');
    setError(null);
  }, []);

  const syncNow = useCallback(async () => {
    await performSync();
  }, [performSync]);

  const resolveConflict = useCallback(
    async (direction: 'push' | 'pull') => {
      await performSync(direction);
    },
    [performSync]
  );

  return {
    isConfigured: isCloudConfigured,
    user,
    syncState,
    lastSyncedAt,
    error,
    signIn,
    signUp,
    signOut,
    syncNow,
    resolveConflict,
  };
}
