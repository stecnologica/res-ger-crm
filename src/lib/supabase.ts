import { createClient } from '@supabase/supabase-js';
import { idleAwareFetch } from './idleClock';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: idleAwareFetch },
});

/** Clave de localStorage donde supabase-js guarda la sesión (misma regla que usa la librería por defecto). */
export const AUTH_STORAGE_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
