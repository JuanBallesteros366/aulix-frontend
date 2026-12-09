import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { createRealtimeSocket } from '../services/realtime';
import type { ChatMessage, Participant, RoomJoinAck, SendResult } from '../types/realtime';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface JoinError {
  code: string;
  message: string;
}

/**
 * Conecta con el servidor de tiempo real, entra a la sala y mantiene al día
 * la lista de participantes. Si la conexión se cae, vuelve a entrar sola.
 */
export function useRoomConnection(token: string, roomId: string, enabled: boolean) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [joinError, setJoinError] = useState<JoinError | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notice, setNotice] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    setStatus('connecting');
    setJoinError(null);
    setParticipants([]);
    setMessages([]);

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
      });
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
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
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

  return { status, joinError, participants, messages, notice, sendMessage, socketRef };
}
