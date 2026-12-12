// Regla de inactividad. Sin imports: la usan el cliente de Supabase y el hook de la interfaz.

export const IDLE_TIMEOUT_MS = 30 * 60_000;
/** Tiempo antes del cierre en que se muestra el aviso. */
export const IDLE_WARNING_MS = 60_000;

const LAST_ACTIVITY_KEY = 'resger_last_activity';

const readLastActivity = () => Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || 0;

export const hasActivity = () => readLastActivity() > 0;
export const touchActivity = () => localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
export const clearActivity = () => localStorage.removeItem(LAST_ACTIVITY_KEY);

/** Milisegundos que faltan para el cierre. Sin marca previa cuenta el plazo completo. */
export const idleRemainingMs = () => {
  const last = readLastActivity();
  return last ? IDLE_TIMEOUT_MS - (Date.now() - last) : IDLE_TIMEOUT_MS;
};

export const isIdleExpired = () => idleRemainingMs() <= 0;

/**
 * `fetch` del cliente de Supabase: con el plazo de inactividad vencido no deja renovar el token.
 * supabase-js renueva por su cuenta (al abrir la app, al volver a la pestaña y por temporizador),
 * así que este es el único punto por donde pasan todas las renovaciones.
 * Responde 400 y no lanza un error de red: con un 400 la librería borra la sesión y emite SIGNED_OUT;
 * con un error de red la conservaría y reintentaría.
 */
export const idleAwareFetch: typeof fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);

  if (url.includes('grant_type=refresh_token') && isIdleExpired()) {
    const body = { error_code: 'session_expired', msg: 'Sesión vencida por inactividad' };
    return Promise.resolve(
      new Response(JSON.stringify(body), { status: 400, headers: { 'Content-Type': 'application/json' } }),
    );
  }

  return fetch(input, init);
};
