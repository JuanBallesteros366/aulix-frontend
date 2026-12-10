import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { createRealtimeSocket } from '../services/realtime';
import type { ChatMessage, HistoryResponse, Participant, RoomJoinAck, SendResult } from '../types/realtime';

export type HistoryStatus = 'loading' | 'ready' | 'error';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface JoinError {
  code: string;
  message: string;
}

/**
 * Conecta con el servidor de tiempo real, entra a la sala y mantiene al día
 * la lista de participantes. Si la conexión se cae, vuelve a entrar sola.
 */
function mergeMessages(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const m of [...a, ...b]) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => x.ts - y.ts);
}

export function useRoomConnection(token: string, roomId: string, enabled: boolean) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [joinError, setJoinError] = useState<JoinError | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyStatus, setHistoryStatus] = useState<HistoryStatus>('loading');
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [notice, setNotice] = useState('');
  const [renamedTo, setRenamedTo] = useState<string | null>(null);
  const [roomDeleted, setRoomDeleted] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const retryRef = useRef<() => void>(() => undefined);
  const noticeTimer = useRef<number | undefined>(undefined);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  useEffect(() => {
    if (!enabled) return;
    setStatus('connecting');
    setJoinError(null);
    setParticipants([]);
    setMessages([]);
    setHistoryStatus('loading');
    setHasMore(false);
    setLoadingOlder(false);
    setRenamedTo(null);
    setRoomDeleted(false);
    let historyLoaded = false;

    const socket = createRealtimeSocket(token);
    socketRef.current = socket;

    const showNotice = (text: string) => {
      setNotice(text);
      window.clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setNotice(''), 6000);
    };

    const join = () => {
      socket.emit('room:join', { roomId }, (ack: RoomJoinAck) => {
        if (!ack?.ok) {
          setJoinError({
            code: ack?.code || 'ERROR',
            message: ack?.error || 'No pudimos entrar a la sala. Inténtalo de nuevo.',
          });
          setStatus('error');
          return;
        }
        setJoinError(null);
        setParticipants(ack.participants || []);
        setStatus('connected');
        loadLatest();
      });
    };

    // Últimos 50 mensajes. Si la conexión se cae y vuelve, recupera los que se perdieron.
    const loadLatest = () => {
      socket.emit('chat:history', { roomId }, (res: HistoryResponse) => {
        if (!res?.ok) {
          if (!historyLoaded) setHistoryStatus('error');
          return;
        }
        setMessages((prev) => mergeMessages(prev, res.messages || []));
        if (!historyLoaded) {
          setHasMore(Boolean(res.hasMore));
          historyLoaded = true;
        }
        setHistoryStatus('ready');
      });
    };
    retryRef.current = () => {
      setHistoryStatus('loading');
      loadLatest();
    };

    socket.on('connect', join);
    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') return;
      setStatus('reconnecting');
    });
    socket.on('connect_error', (err) => {
      if (/No autorizado/i.test(err.message)) {
        setJoinError({
          code: 'AUTH',
          message: 'Tu sesión expiró. Inicia sesión de nuevo.',
        });
        setStatus('error');
        return;
      }
      setStatus((prev) => (prev === 'connected' || prev === 'reconnecting' ? 'reconnecting' : 'connecting'));
    });
    socket.on('room:participants', (data: { roomId: string; participants: Participant[] }) => {
      if (data.roomId === roomId) setParticipants(data.participants);
    });
    socket.on('chat:message', (m: ChatMessage) => {
      if (m.roomId !== roomId) return;
      // Se ordena por la marca del servidor: si dos mensajes llegan juntos, quedan en el mismo orden que en el historial.
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m].sort((a, b) => a.ts - b.ts)));
    });
    socket.on('room:updated', (data: { roomId: string; name: string }) => {
      if (data.roomId === roomId) setRenamedTo(data.name);
    });
    socket.on('room:deleted', (data: { roomId: string }) => {
      if (data.roomId === roomId) setRoomDeleted(true);
    });
    socket.on('room:user-joined', (u: { displayName: string }) => showNotice(`${u.displayName} entró a la sala.`));
    socket.on('room:user-left', (u: { displayName: string }) => showNotice(`${u.displayName} salió de la sala.`));

    return () => {
      window.clearTimeout(noticeTimer.current);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, roomId, enabled]);

  /** Envía un mensaje a la sala. El servidor lo guarda y lo reparte a todos (también a quien lo envía). */
  const sendMessage = useCallback(
    (content: string): Promise<SendResult> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({ ok: false, error: 'No hay conexión con la sala. Espera a que se reconecte.' });
          return;
        }
        socket.timeout(8000).emit('chat:message', { roomId, content }, (err: unknown, ack: SendResult) => {
          if (err || !ack) {
            resolve({ ok: false, error: 'No pudimos enviar tu mensaje. Inténtalo de nuevo.' });
            return;
          }
          resolve(ack);
        });
      }),
    [roomId]
  );

  /** Carga los 50 mensajes anteriores al más antiguo que ya se ve. */
  const loadOlder = useCallback(() => {
    const socket = socketRef.current;
    const oldest = messagesRef.current[0];
    if (!socket || !socket.connected || !oldest || loadingOlder) return;
    setLoadingOlder(true);
    socket.timeout(8000).emit('chat:history', { roomId, before: oldest.ts }, (err: unknown, res: HistoryResponse) => {
      setLoadingOlder(false);
      if (err || !res?.ok) return;
      setMessages((prev) => mergeMessages(res.messages || [], prev));
      setHasMore(Boolean(res.hasMore));
    });
  }, [roomId, loadingOlder]);

  /** El anfitrión avisa a la sala que cambió el nombre o que la eliminó (el servidor lo confirma en Firestore). */
  const notifyRoomChange = useCallback(
    (event: 'room:updated' | 'room:deleted'): Promise<void> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve();
          return;
        }
        socket.timeout(3000).emit(event, { roomId }, () => resolve());
      }),
    [roomId]
  );

  const retryHistory = useCallback(() => retryRef.current(), []);

  return {
    status,
    joinError,
    participants,
    messages,
    historyStatus,
    hasMore,
    loadingOlder,
    loadOlder,
    retryHistory,
    renamedTo,
    roomDeleted,
    notifyRoomChange,
    notice,
    sendMessage,
    socketRef,
  };
}
