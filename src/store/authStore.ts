import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../services/storage/supabaseClient';
import { flushPendingSyncs } from '../services/storage/PositionSync';

interface AuthState {
  status: 'loading' | 'signed-in' | 'signed-out';
  user: User | null;
  /** Set after requesting a magic link, so the UI can show "check your email". */
  magicLinkSentTo: string | null;
  error: string | null;
  sendMagicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearMagicLinkSent: () => void;
}

export const useAuthStore = create<AuthState>()((set) => {
  if (supabase) {
    supabase.auth.onAuthStateChange((_event, session) => {
      set({
        status: session?.user ? 'signed-in' : 'signed-out',
        user: session?.user ?? null,
      });
      if (session?.user) void flushPendingSyncs();
    });
    // onAuthStateChange fires once immediately with the current session on
    // subscribe, so no separate getSession() bootstrap call is needed.
  }

  return {
    status: isSupabaseConfigured ? 'loading' : 'signed-out',
    user: null,
    magicLinkSentTo: null,
    error: null,

    sendMagicLink: async (email) => {
      set({ error: null });
      if (!supabase) {
        set({ error: 'Sync is not configured for this deployment (missing Supabase settings).' });
        return;
      }
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) {
        set({ error: error.message });
        return;
      }
      set({ magicLinkSentTo: email });
    },

    signOut: async () => {
      if (!supabase) return;
      try {
        await supabase.auth.signOut();
      } catch (e) {
        // Network failure, etc. — local state still reflects signed-in until
        // onAuthStateChange says otherwise; surface it rather than pretend it worked.
        set({ error: e instanceof Error ? e.message : 'Sign out failed.' });
      }
    },

    clearMagicLinkSent: () => set({ magicLinkSentTo: null }),
  };
});

// Retry queued position writes whenever the browser comes back online.
window.addEventListener('online', () => {
  void flushPendingSyncs();
});
