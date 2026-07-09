import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Auth + position sync are the ONLY things that touch Supabase (AETHEL_SPEC.md
// constraint #1/#4) — books themselves never leave the device. Everything
// here is optional: with no .env configured, `supabase` is null and the app
// runs as a fully local-only library (see PositionSync.ts, AuthPanel.tsx).
//
// Free Supabase projects pause after ~7 days of inactivity and must be
// manually resumed from the dashboard — if sync/auth suddenly stop working,
// check that first before assuming a bug.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null;
