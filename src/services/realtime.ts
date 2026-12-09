import { io, Socket } from 'socket.io-client';

// En producción apunta al servidor de tiempo real de Render; en local, al puerto 4001.
function resolveRealtimeUrl(): string {
  const envUrl =
    import.meta.env.VITE_REALTIME_URL ||
    (import.meta.env.PROD ? 'https://aulix-realtime.onrender.com' : 'http://localhost:4001');
  return envUrl.replace(/\/+$/, '');
}

export const REALTIME_URL = resolveRealtimeUrl();

/** Abre el socket con el token de sesión. Se reconecta solo si se cae la conexión. */
export function createRealtimeSocket(token: string): Socket {
  return io(REALTIME_URL, {
    auth: { token },
    reconnectionDelayMax: 5000,
  });
}
