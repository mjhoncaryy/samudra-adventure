'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Profile } from '@/types/domain';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { fetchUserProfile } from '@/lib/supabase/queries';

interface AuthContextValue {
  user: Profile | null;
  hydrated: boolean;
  refreshProfile: () => Promise<Profile | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  hydrated: false,
  refreshProfile: async () => null,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [user, setUser] = useState<Profile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const loadVerifiedUser = useCallback(async (): Promise<Profile | null> => {
    const {
      data: { user: authUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !authUser) {
      setUser(null);
      setHydrated(true);
      return null;
    }

    const profile = await fetchUserProfile(supabase, authUser);
    setUser(profile);
    setHydrated(true);
    return profile;
  }, [supabase]);

  useEffect(() => {
    let active = true;

    void (async () => {
      const {
        data: { user: authUser },
        error,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !authUser) {
        setUser(null);
        setHydrated(true);
        return;
      }

      const profile = await fetchUserProfile(supabase, authUser);
      if (!active) return;
      setUser(profile);
      setHydrated(true);
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setHydrated(true);
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void loadVerifiedUser();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadVerifiedUser]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    window.location.assign('/');
  }, [supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      hydrated,
      refreshProfile: loadVerifiedUser,
      signOut,
    }),
    [user, hydrated, loadVerifiedUser, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
