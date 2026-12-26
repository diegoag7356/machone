// Cliente de Supabase Realtime (solo canales públicos de Broadcast + Presence).
// Fase 7: la librería se descarga solo cuando se entra al online (no en la primera carga).
const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_KEY;

export const hasOnlineConfig = Boolean(URL && KEY);

let client = null;
let libPromise = null;
export async function getSupabase() {
  if (!hasOnlineConfig) return null;
  if (!client) {
    if (!libPromise) libPromise = import('@supabase/supabase-js');
    const { createClient } = await libPromise;
    if (!client) {
      client = createClient(URL, KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 30 } },
      });
    }
  }
  return client;
}

export function makePlayerId() {
  const a = new Uint8Array(8);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}
