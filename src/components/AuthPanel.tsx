import { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { isSupabaseConfigured } from '../services/storage/supabaseClient';

// Sign-in only gates cross-device position *sync* — the local library and
// playback work fully signed-out (AETHEL_SPEC.md: "app works read-only-ish
// when signed out"). This panel is purely account UI, not a paywall.
export function AuthPanel() {
  const { status, user, magicLinkSentTo, error, sendMagicLink, signOut, clearMagicLinkSent } =
    useAuthStore();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');

  const close = () => {
    setOpen(false);
    clearMagicLinkSent();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-medium text-fg-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        {status === 'signed-in' ? (user?.email ?? 'Account') : 'Sign in'}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Sign in"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-border bg-bg-elevated p-4 shadow-lg"
        >
          {!isSupabaseConfigured && (
            <p className="text-sm text-fg-muted">
              Sync isn't configured for this deployment. Your library still works fully — only
              cross-device position sync needs it. See README for setup.
            </p>
          )}

          {isSupabaseConfigured && status === 'signed-in' && (
            <div>
              <p className="text-sm text-fg">Signed in as</p>
              <p className="truncate text-sm font-medium text-fg">{user?.email}</p>
              <button
                type="button"
                onClick={() => {
                  void signOut();
                  close();
                }}
                className="mt-3 rounded-md border border-border px-3 py-1.5 text-sm text-fg hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
              >
                Sign out
              </button>
            </div>
          )}

          {isSupabaseConfigured && status !== 'signed-in' && magicLinkSentTo && (
            <p className="text-sm text-fg-muted">
              Check <span className="font-medium text-fg">{magicLinkSentTo}</span> for a sign-in
              link.
            </p>
          )}

          {isSupabaseConfigured && status !== 'signed-in' && !magicLinkSentTo && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMagicLink(email);
              }}
            >
              <label className="block text-sm text-fg-muted" htmlFor="auth-email">
                Sign in to sync reading position across devices
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
              />
              {error && <p className="mt-1 text-sm text-red-400">{error}</p>}
              <button
                type="submit"
                className="mt-3 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Send magic link
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
