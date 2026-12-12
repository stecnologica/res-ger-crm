import { useCallback, useEffect, useState } from 'react';
import { supabase, AUTH_STORAGE_KEY } from './supabase';
import { IDLE_WARNING_MS, clearActivity, hasActivity, idleRemainingMs, touchActivity } from './idleClock';

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const;
// capture: el scroll de un contenedor interno no llega a window sin esto
const LISTENER_OPTIONS = { capture: true, passive: true };
const WRITE_THROTTLE_MS = 5_000;
const SERVER_WAIT_MS = 1_500;

/** Cierra solo la sesión de este equipo. Si el servidor falla o tarda, la borra igual. */
async function closeSession() {
  try {
    await Promise.race([
      supabase.auth.signOut({ scope: 'local' }),
      new Promise((resolve) => setTimeout(resolve, SERVER_WAIT_MS)),
    ]);
  } catch (err) {
    console.error('No se pudo cerrar la sesión en el servidor:', err);
  }
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

/**
 * Cierra la sesión cuando pasa el plazo sin actividad.
 *
 * `active`: null mientras la app aún no sabe si hay sesión (no se toca la marca guardada),
 * false sin sesión, true con sesión.
 */
export function useInactivityLogout(active: boolean | null, onExpired: () => void) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (active === null) return;
    if (!active) {
      clearActivity();
      setSecondsLeft(null);
      return;
    }

    let closing = false;
    let lastWrite = 0;

    /** true si el plazo venció (y el cierre ya está en marcha). */
    const check = () => {
      if (closing) return true;
      const remaining = idleRemainingMs();
      if (remaining <= 0) {
        closing = true;
        setSecondsLeft(null);
        closeSession().then(onExpired);
        return true;
      }
      setSecondsLeft(remaining <= IDLE_WARNING_MS ? Math.ceil(remaining / 1000) : null);
      return false;
    };

    const onActivity = () => {
      // Primero se comprueba el plazo: volver tras horas y mover el mouse no revive la sesión
      if (check() || Date.now() - lastWrite < WRITE_THROTTLE_MS) return;
      lastWrite = Date.now();
      touchActivity();
    };

    if (!hasActivity()) touchActivity();
    check();

    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, onActivity, LISTENER_OPTIONS));
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const timer = window.setInterval(check, 1000);

    return () => {
      window.clearInterval(timer);
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, onActivity, LISTENER_OPTIONS));
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [active, onExpired]);

  const stay = useCallback(() => {
    touchActivity();
    setSecondsLeft(null);
  }, []);

  return { secondsLeft, stay };
}
