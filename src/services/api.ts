import { Sprint0StatusResponse } from '../types/status';
import { ApiUserResponse, Room, UsernameCheckResponse } from '../types/auth';

// La URL de la API se define con VITE_API_URL (en Vercel apunta al servicio de Render).
function resolveApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL || 'http://localhost:4000';
  return envUrl.replace(/\/+$/, '');
}

export const API_BASE_URL = resolveApiBaseUrl();

export class ApiFieldError extends Error {
  public readonly field?: string;
  public readonly status: number;

  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = 'ApiFieldError';
    this.status = status;
    this.field = field;
  }
}

class BackendUnavailableError extends Error {
  public readonly status: number;
  constructor(status: number) {
    super(`Backend status ${status}`);
    this.name = 'BackendUnavailableError';
    this.status = status;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 6000
): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch {
    throw new BackendUnavailableError(0);
  } finally {
    window.clearTimeout(id);
  }
}

async function parseJsonOrFallback<T>(response: Response): Promise<T> {
  if (response.status === 404 || response.status >= 502) {
    throw new BackendUnavailableError(response.status);
  }
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new BackendUnavailableError(response.status);
  }
}

function validateUsernameFormat(rawUsername: string): string {
  const cleaned = rawUsername.trim();
  if (!cleaned) {
    throw new ApiFieldError(
      'Debes elegir un nombre de usuario único.',
      400,
      'username'
    );
  }
  if (cleaned.length < 3 || cleaned.length > 20) {
    throw new ApiFieldError(
      'El nombre de usuario debe tener entre 3 y 20 caracteres.',
      400,
      'username'
    );
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
    throw new ApiFieldError(
      'Usa solo letras, números, puntos (.), guiones (-) o guiones bajos (_), sin espacios.',
      400,
      'username'
    );
  }
  return cleaned;
}

export async function fetchSprint0FirestoreStatus(): Promise<Sprint0StatusResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/sprint0/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });
  } catch {
    throw new Error(
      'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
    );
  }

  const text = await response.text();
  let payload: Sprint0StatusResponse;
  try {
    payload = JSON.parse(text) as Sprint0StatusResponse;
  } catch {
    throw new Error('No se pudo leer la respuesta del servidor.');
  }

  if (!response.ok || !payload.ok) {
    throw new Error(
      payload.error ||
        `Error HTTP ${response.status} al consultar el endpoint /api/sprint0/status`
    );
  }

  return payload;
}

export async function checkUsernameAvailabilityApi(
  username: string,
  excludeUid?: string
): Promise<UsernameCheckResponse> {
  const cleaned = validateUsernameFormat(username);
  const params = new URLSearchParams({ username: cleaned });
  if (excludeUid) {
    params.set('excludeUid', excludeUid);
  }

  try {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/api/users/check-username?${params.toString()}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      }
    );

    const payload = await parseJsonOrFallback<UsernameCheckResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No se pudo verificar el nombre de usuario.',
        response.status,
        payload.field || 'username'
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }

    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0, 'username'
    );
  }
}

export async function fetchCurrentUserProfileApi(
  idToken: string
): Promise<ApiUserResponse> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/me`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No se pudo obtener tu perfil.',
        response.status,
        payload.field
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }

    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function registerManualProfileApi(
  idToken: string,
  input: {
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    avatar: string;
  }
): Promise<ApiUserResponse> {
  try {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/api/users/register`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(input),
      }
    );

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No fue posible completar el registro.',
        response.status,
        payload.field
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }

    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function syncGoogleProfileApi(
  idToken: string,
  input?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    avatar?: string;
  }
): Promise<ApiUserResponse> {
  try {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/api/users/google-sync`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(input || {}),
      }
    );

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No fue posible sincronizar tu cuenta de Google.',
        response.status,
        payload.field
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }

    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function assignUniqueUsernameApi(
  idToken: string,
  input: { username: string; avatar?: string }
): Promise<ApiUserResponse> {
  const cleanedUsername = validateUsernameFormat(input.username);

  try {
    const response = await fetchWithTimeout(
      `${API_BASE_URL}/api/users/username`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          username: cleanedUsername,
          avatar: input.avatar,
        }),
      }
    );

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No fue posible guardar el nombre de usuario.',
        response.status,
        payload.field || 'username'
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }

    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function registerViaBackendAuthApi(input: {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  password: string;
  avatar: string;
}): Promise<ApiUserResponse> {
  const response = await fetch(`${API_BASE_URL}/api/users/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(input),
  });

  const payload = await parseJsonOrFallback<ApiUserResponse>(response);

  if (!response.ok || !payload.ok) {
    throw new ApiFieldError(
      payload.error || 'No fue posible completar el registro.',
      response.status,
      payload.field
    );
  }

  return payload;
}

export async function loginViaBackendAuthApi(input: {
  email: string;
  password: string;
}): Promise<ApiUserResponse> {
  const response = await fetch(`${API_BASE_URL}/api/users/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(input),
  });

  const payload = await parseJsonOrFallback<ApiUserResponse>(response);

  if (!response.ok || !payload.ok) {
    throw new ApiFieldError(
      payload.error || 'Correo o contraseña incorrectos',
      response.status,
      payload.field
    );
  }

  return payload;
}

export async function updateAvatarApi(
  idToken: string,
  avatar: string
): Promise<ApiUserResponse> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/avatar`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ avatar }),
    });

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No fue posible guardar tu avatar.',
        response.status,
        payload.field || 'avatar'
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }
    throw new ApiFieldError(
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function updateProfileApi(
  idToken: string,
  input: {
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    avatar: string;
  }
): Promise<ApiUserResponse> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/me`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(input),
    });

    const payload = await parseJsonOrFallback<ApiUserResponse>(response);

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No pudimos guardar los cambios. Inténtalo de nuevo.',
        response.status,
        payload.field
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }
    throw new ApiFieldError(
      'No pudimos guardar los cambios. Revisa tu conexión e inténtalo de nuevo.',
      0
    );
  }
}

export async function deleteAccountApi(idToken: string): Promise<void> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/me`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    const payload = await parseJsonOrFallback<{ ok?: boolean; error?: string }>(
      response
    );

    if (!response.ok || !payload.ok) {
      throw new ApiFieldError(
        payload.error || 'No pudimos eliminar tu cuenta. Inténtalo de nuevo.',
        response.status
      );
    }
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }
    throw new ApiFieldError(
      'No pudimos eliminar tu cuenta. Inténtalo de nuevo.',
      0
    );
  }
}

async function roomsRequest<T>(
  path: string,
  idToken: string,
  options: {
    method?: string;
    body?: unknown;
    networkMessage: string;
    fallbackMessage: string;
    expectData?: boolean;
  }
): Promise<T> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    // Se lee el JSON directamente: un 404 de la API ("No encontramos esa sala.")
    // no es lo mismo que un servidor caído.
    const text = await response.text();
    let payload: { ok?: boolean; data?: T; error?: string; field?: string } = {};
    try {
      payload = JSON.parse(text);
    } catch {
      payload = {};
    }

    const needsData = options.expectData !== false;
    if (!response.ok || !payload.ok || (needsData && payload.data === undefined)) {
      const fromApi = Boolean(payload.error) && response.status < 502;
      throw new ApiFieldError(
        fromApi ? (payload.error as string) : options.fallbackMessage,
        fromApi ? response.status : 0,
        payload.field
      );
    }
    return payload.data as T;
  } catch (err) {
    if (err instanceof ApiFieldError) {
      throw err;
    }
    throw new ApiFieldError(options.networkMessage, 0);
  }
}

export function createRoomApi(idToken: string, name: string): Promise<Room> {
  return roomsRequest<Room>('/api/rooms', idToken, {
    method: 'POST',
    body: { name },
    networkMessage: 'No pudimos crear la sala. Inténtalo de nuevo.',
    fallbackMessage: 'No pudimos crear la sala. Inténtalo de nuevo.',
  });
}

export function fetchRoomsApi(idToken: string): Promise<Room[]> {
  return roomsRequest<Room[]>('/api/rooms', idToken, {
    networkMessage: 'No pudimos cargar tus salas. Reintenta.',
    fallbackMessage: 'No pudimos cargar tus salas. Reintenta.',
  });
}

export function fetchRoomApi(idToken: string, roomId: string): Promise<Room> {
  return roomsRequest<Room>(`/api/rooms/${encodeURIComponent(roomId)}`, idToken, {
    networkMessage: 'No pudimos cargar la sala. Reintenta.',
    fallbackMessage: 'No pudimos cargar la sala. Reintenta.',
  });
}

export function updateRoomApi(idToken: string, roomId: string, name: string): Promise<Room> {
  return roomsRequest<Room>(`/api/rooms/${encodeURIComponent(roomId)}`, idToken, {
    method: 'PUT',
    body: { name },
    networkMessage: 'No pudimos guardar el nombre. Inténtalo de nuevo.',
    fallbackMessage: 'No pudimos guardar el nombre. Inténtalo de nuevo.',
  });
}

export function deleteRoomApi(idToken: string, roomId: string): Promise<void> {
  return roomsRequest<void>(`/api/rooms/${encodeURIComponent(roomId)}`, idToken, {
    method: 'DELETE',
    expectData: false,
    networkMessage: 'No pudimos eliminar la sala. Inténtalo de nuevo.',
    fallbackMessage: 'No pudimos eliminar la sala. Inténtalo de nuevo.',
  });
}

export interface IceServersResponse {
  iceServers: RTCIceServer[];
  turn: boolean;
}

/** Servidores STUN/TURN para la videollamada. Las credenciales de TURN las entrega el servidor, no van en el código. */
export function fetchIceServersApi(idToken: string): Promise<IceServersResponse> {
  return roomsRequest<IceServersResponse>('/api/rtc/ice-servers', idToken, {
    networkMessage: 'No pudimos preparar la videollamada. Revisa tu conexión.',
    fallbackMessage: 'No pudimos preparar la videollamada. Inténtalo de nuevo.',
  });
}
