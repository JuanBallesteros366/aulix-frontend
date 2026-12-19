import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { Socket } from 'socket.io-client';
import { fetchIceServersApi } from '../services/api';
import type { CallJoinAck, CallPeerInfo, WebRtcSignal } from '../types/realtime';

/**
 * Fases de la llamada:
 * - idle: todavía no se pidió nada
 * - requesting: esperando que el navegador dé acceso a cámara y micrófono
 * - joining: ya hay medios, entrando a la llamada
 * - active: dentro de la llamada
 * - denied: el usuario bloqueó cámara y micrófono
 * - nodevice: no hay cámara ni micrófono disponibles
 * - chatonly: el usuario siguió solo con el chat (o salió de la llamada)
 * - error: falló la preparación o la entrada a la llamada
 */
export type CallPhase = 'idle' | 'requesting' | 'joining' | 'active' | 'denied' | 'nodevice' | 'chatonly' | 'error';

export type PeerConnState = 'connecting' | 'connected' | 'failed';

export interface RemotePeer {
  socketId: string;
  uid: string;
  displayName: string;
  audio: boolean;
  video: boolean;
  stream: MediaStream;
  state: PeerConnState;
  /** Silenciado solo para quien lo escucha: no afecta a los demás. */
  localMuted: boolean;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  stream: MediaStream;
  info: CallPeerInfo;
  pendingCandidates: RTCIceCandidateInit[];
  state: PeerConnState;
  localMuted: boolean;
}

const AUDIO_CONSTRAINTS: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

const FALLBACK_ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302'] }];

/** Videollamada P2P (malla) entre los participantes de la sala. La señalización pasa por Socket.IO. */
export function useVideoCall(options: {
  socketRef: MutableRefObject<Socket | null>;
  token: string;
  roomId: string;
  selfUid: string;
  connected: boolean;
  enabled: boolean;
}) {
  const { socketRef, token, roomId, selfUid, connected, enabled } = options;

  const [phase, setPhase] = useState<CallPhase>('idle');
  const [error, setError] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [hasMic, setHasMic] = useState(false);
  const [hasCam, setHasCam] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<RemotePeer[]>([]);
  const [callNotice, setCallNotice] = useState('');
  const [controlNotice, setControlNotice] = useState('');

  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const infoRef = useRef<Map<string, CallPeerInfo>>(new Map());
  const localRef = useRef<MediaStream | null>(null);
  const iceRef = useRef<RTCIceServer[]>(FALLBACK_ICE);
  const wantCallRef = useRef(false);
  const inCallRef = useRef(false);
  const micRef = useRef(true);
  const camRef = useRef(true);
  const startedRef = useRef(false);
  const noticeTimer = useRef<number | undefined>(undefined);
  const controlTimer = useRef<number | undefined>(undefined);

  const announce = useCallback((text: string) => {
    setCallNotice('');
    window.clearTimeout(noticeTimer.current);
    // Se vacía un instante para que el lector de pantalla repita el aviso aunque el texto sea igual.
    noticeTimer.current = window.setTimeout(() => {
      setCallNotice(text);
      noticeTimer.current = window.setTimeout(() => setCallNotice(''), 6000);
    }, 50);
  }, []);

  const announceControl = useCallback((text: string) => {
    setControlNotice(text);
    window.clearTimeout(controlTimer.current);
    controlTimer.current = window.setTimeout(() => setControlNotice(''), 4000);
  }, []);

  const publishRemotes = useCallback(() => {
    setRemotes(
      [...peersRef.current.values()].map((p) => ({
        socketId: p.info.socketId,
        uid: p.info.uid,
        displayName: p.info.displayName,
        audio: p.info.audio,
        video: p.info.video,
        stream: p.stream,
        state: p.state,
        localMuted: p.localMuted,
      }))
    );
  }, []);

  const sendSignal = useCallback(
    (targetSocketId: string, signal: WebRtcSignal) => {
      socketRef.current?.emit('webrtc:signal', { roomId, targetSocketId, signal });
    },
    [socketRef, roomId]
  );

  const trackOf = (kind: 'audio' | 'video'): MediaStreamTrack | null =>
    localRef.current?.getTracks().find((t) => t.kind === kind && t.readyState === 'live') || null;

  const closePeer = useCallback(
    (socketId: string) => {
      const entry = peersRef.current.get(socketId);
      if (entry) {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.close();
        peersRef.current.delete(socketId);
      }
      publishRemotes();
    },
    [publishRemotes]
  );

  const closeAllPeers = useCallback(() => {
    for (const id of [...peersRef.current.keys()]) closePeer(id);
  }, [closePeer]);

  const createPeer = useCallback(
    (info: CallPeerInfo): PeerEntry => {
      const pc = new RTCPeerConnection({ iceServers: iceRef.current });
      const entry: PeerEntry = {
        pc,
        stream: new MediaStream(),
        info,
        pendingCandidates: [],
        state: 'connecting',
        localMuted: false,
      };
      peersRef.current.set(info.socketId, entry);

      pc.onicecandidate = (e) => {
        if (e.candidate) sendSignal(info.socketId, { type: 'candidate', candidate: e.candidate.toJSON() });
      };
      pc.ontrack = (e) => {
        if (!entry.stream.getTracks().includes(e.track)) entry.stream.addTrack(e.track);
        publishRemotes();
      };
      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        entry.state = s === 'connected' ? 'connected' : s === 'failed' ? 'failed' : 'connecting';
        if (s === 'disconnected') entry.state = 'connecting';
        publishRemotes();
      };
      publishRemotes();
      return entry;
    },
    [publishRemotes, sendSignal]
  );

  /** Quien entra a la llamada llama a todos los que ya estaban. */
  const callPeer = useCallback(
    async (info: CallPeerInfo) => {
      if (peersRef.current.has(info.socketId)) return;
      const entry = createPeer(info);
      try {
        // Siempre se reservan los dos canales, así la cámara o el micrófono se pueden activar después sin renegociar.
        const audioTr = entry.pc.addTransceiver('audio', { direction: 'sendrecv' });
        const videoTr = entry.pc.addTransceiver('video', { direction: 'sendrecv' });
        await audioTr.sender.replaceTrack(micRef.current ? trackOf('audio') : null);
        await videoTr.sender.replaceTrack(camRef.current ? trackOf('video') : null);
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        sendSignal(info.socketId, { type: 'offer', sdp: offer.sdp || '' });
      } catch {
        entry.state = 'failed';
        publishRemotes();
      }
    },
    [createPeer, publishRemotes, sendSignal]
  );

  const flushCandidates = async (entry: PeerEntry) => {
    const pending = entry.pendingCandidates.splice(0);
    for (const c of pending) {
      try {
        await entry.pc.addIceCandidate(c);
      } catch {
        // Un candidato viejo no debe tumbar la llamada
      }
    }
  };

  const handleSignal = useCallback(
    async (data: { roomId: string; senderSocketId: string; signal: WebRtcSignal }) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      const { senderSocketId: from, signal } = data;
      const known = infoRef.current.get(from);
      // La misma persona en otra pestaña no se conecta consigo misma.
      if (known && known.uid === selfUid) return;

      try {
        if (signal.type === 'offer') {
          let entry = peersRef.current.get(from);
          if (entry) closePeer(from);
          entry = createPeer(known || { socketId: from, uid: '', displayName: 'Participante', audio: true, video: true });
          await entry.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
          for (const tr of entry.pc.getTransceivers()) {
            const kind = tr.receiver.track.kind as 'audio' | 'video';
            tr.direction = 'sendrecv';
            const on = kind === 'audio' ? micRef.current : camRef.current;
            await tr.sender.replaceTrack(on ? trackOf(kind) : null);
          }
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          sendSignal(from, { type: 'answer', sdp: answer.sdp || '' });
          await flushCandidates(entry);
        } else if (signal.type === 'answer') {
          const entry = peersRef.current.get(from);
          if (!entry || entry.pc.signalingState !== 'have-local-offer') return;
          await entry.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
          await flushCandidates(entry);
        } else if (signal.type === 'candidate') {
          const entry = peersRef.current.get(from);
          if (!entry) return;
          if (entry.pc.remoteDescription) await entry.pc.addIceCandidate(signal.candidate).catch(() => undefined);
          else entry.pendingCandidates.push(signal.candidate);
        }
      } catch {
        const entry = peersRef.current.get(from);
        if (entry) {
          entry.state = 'failed';
          publishRemotes();
        }
      }
    },
    [roomId, selfUid, closePeer, createPeer, publishRemotes, sendSignal]
  );

  /** Pide cámara y micrófono. Devuelve true si hay al menos un medio. */
  const acquireMedia = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('nodevice');
      return false;
    }
    const attempts: MediaStreamConstraints[] = [
      { audio: AUDIO_CONSTRAINTS, video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } } },
      { audio: AUDIO_CONSTRAINTS },
      { video: true },
    ];
    for (let i = 0; i < attempts.length; i++) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(attempts[i]);
        localRef.current = stream;
        const a = stream.getAudioTracks().length > 0;
        const v = stream.getVideoTracks().length > 0;
        setHasMic(a);
        setHasCam(v);
        // Por privacidad se entra con el micrófono y la cámara apagados: el audio no se envía
        // y la cámara se detiene (su luz se apaga) hasta que la persona los active.
        stream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
        stream.getVideoTracks().forEach((t) => {
          t.stop();
          stream.removeTrack(t);
        });
        micRef.current = false;
        camRef.current = false;
        setMicOn(false);
        setCamOn(false);
        setLocalStream(new MediaStream(stream.getTracks()));
        return true;
      } catch (err) {
        const name = (err as DOMException)?.name;
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          setPhase('denied');
          return false;
        }
        // Sin dispositivo o en uso: se prueba con menos medios
      }
    }
    setPhase('nodevice');
    return false;
  }, []);

  const joinCall = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    setPhase('joining');
    setError('');
    try {
      const ice = await fetchIceServersApi(token);
      iceRef.current = ice.iceServers?.length ? ice.iceServers : FALLBACK_ICE;
    } catch {
      iceRef.current = FALLBACK_ICE;
    }
    socket.timeout(8000).emit(
      'call:join',
      { roomId, audio: micRef.current, video: camRef.current },
      (err: unknown, ack: CallJoinAck) => {
        if (err || !ack?.ok) {
          const full = ack?.code === 'CALL_FULL';
          setError(
            full
              ? 'La llamada está llena. Puedes seguir en el chat.'
              : 'No pudimos entrar a la llamada. Inténtalo de nuevo.'
          );
          setPhase(full ? 'chatonly' : 'error');
          return;
        }
        inCallRef.current = true;
        infoRef.current.clear();
        const others = (ack.peers || []).filter((p) => p.uid !== selfUid);
        for (const p of ack.peers || []) infoRef.current.set(p.socketId, p);
        setPhase('active');
        announceControl('Entraste con el micrófono y la cámara apagados. Actívalos con los botones.');
        for (const p of others) void callPeer(p);
      }
    );
  }, [socketRef, token, roomId, selfUid, callPeer, announceControl]);

  const stopMedia = useCallback(() => {
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocalStream(null);
    setHasMic(false);
    setHasCam(false);
  }, []);

  /** Sale de la llamada: avisa al servidor, cierra las conexiones y apaga cámara y micrófono. */
  const leaveCall = useCallback(
    (nextPhase: CallPhase = 'chatonly') => {
      wantCallRef.current = false;
      if (inCallRef.current) socketRef.current?.emit('call:leave', { roomId });
      inCallRef.current = false;
      closeAllPeers();
      infoRef.current.clear();
      stopMedia();
      setPhase(nextPhase);
    },
    [socketRef, roomId, closeAllPeers, stopMedia]
  );

  /** Pide permisos y entra a la llamada. También sirve para reintentar. */
  const startCall = useCallback(async () => {
    wantCallRef.current = true;
    setPhase('requesting');
    setError('');
    stopMedia();
    const ok = await acquireMedia();
    if (!ok) {
      wantCallRef.current = false;
      return;
    }
    await joinCall();
  }, [acquireMedia, joinCall, stopMedia]);

  const continueWithChatOnly = useCallback(() => {
    wantCallRef.current = false;
    setPhase('chatonly');
  }, []);

  // Al entrar a la sala se piden los permisos una sola vez.
  useEffect(() => {
    if (!enabled || !connected || startedRef.current) return;
    startedRef.current = true;
    void startCall();
  }, [enabled, connected, startCall]);

  // Si el socket se cae, el servidor nos saca de la llamada: al volver se entra de nuevo con los mismos medios.
  const wasConnected = useRef(false);
  useEffect(() => {
    const before = wasConnected.current;
    wasConnected.current = connected;
    if (!connected && before && inCallRef.current) {
      inCallRef.current = false;
      closeAllPeers();
      infoRef.current.clear();
      setPhase('joining');
    }
    if (connected && !before && startedRef.current && wantCallRef.current && !inCallRef.current && localRef.current) {
      void joinCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  // Eventos de la llamada que llegan del servidor.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected) return;

    const onPeerJoined = (p: CallPeerInfo) => {
      infoRef.current.set(p.socketId, p);
      if (p.uid !== selfUid && inCallRef.current) announce(`${p.displayName} se unió a la llamada.`);
    };
    const onPeerLeft = (p: { socketId: string; uid: string; displayName: string }) => {
      infoRef.current.delete(p.socketId);
      const had = peersRef.current.has(p.socketId);
      closePeer(p.socketId);
      if (p.uid !== selfUid && inCallRef.current && had) announce(`${p.displayName} salió de la llamada.`);
    };
    const onMedia = (m: { socketId: string; uid: string; audio: boolean; video: boolean }) => {
      const known = infoRef.current.get(m.socketId);
      if (known) infoRef.current.set(m.socketId, { ...known, audio: m.audio, video: m.video });
      const entry = peersRef.current.get(m.socketId);
      if (entry) {
        entry.info = { ...entry.info, audio: m.audio, video: m.video };
        publishRemotes();
      }
    };

    socket.on('call:peer-joined', onPeerJoined);
    socket.on('call:peer-left', onPeerLeft);
    socket.on('call:media-state', onMedia);
    socket.on('webrtc:signal', handleSignal);
    return () => {
      socket.off('call:peer-joined', onPeerJoined);
      socket.off('call:peer-left', onPeerLeft);
      socket.off('call:media-state', onMedia);
      socket.off('webrtc:signal', handleSignal);
    };
  }, [socketRef, connected, selfUid, handleSignal, closePeer, publishRemotes, announce]);

  const emitMediaState = () => {
    if (!inCallRef.current) return;
    socketRef.current?.emit('call:media-state', { roomId, audio: micRef.current, video: camRef.current });
  };

  const replaceOnAllPeers = async (kind: 'audio' | 'video', track: MediaStreamTrack | null) => {
    for (const { pc } of peersRef.current.values()) {
      const sender = pc.getSenders().find((s) => (s.track ? s.track.kind === kind : false)) ||
        pc.getTransceivers().find((t) => t.receiver.track.kind === kind)?.sender;
      if (sender) await sender.replaceTrack(track).catch(() => undefined);
    }
  };

  /** Micrófono: apagado no se envía audio a nadie; los demás ven el ícono tachado. */
  const toggleMic = useCallback(async () => {
    if (!hasMic) return;
    const next = !micRef.current;
    micRef.current = next;
    setMicOn(next);
    const track = localRef.current?.getAudioTracks()[0] || null;
    if (track) track.enabled = next;
    await replaceOnAllPeers('audio', next ? track : null);
    emitMediaState();
    announceControl(next ? 'Micrófono activado.' : 'Micrófono silenciado.');
  }, [hasMic]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Cámara: apagada se detiene la captura (la luz de la cámara se apaga) y no se envía video. */
  const toggleCam = useCallback(async () => {
    if (!hasCam) return;
    const next = !camRef.current;
    camRef.current = next;
    setCamOn(next);
    const stream = localRef.current;
    if (!stream) return;
    if (!next) {
      stream.getVideoTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
      await replaceOnAllPeers('video', null);
    } else {
      try {
        const cam = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } },
        });
        const track = cam.getVideoTracks()[0];
        stream.addTrack(track);
        await replaceOnAllPeers('video', track);
        setLocalStream(new MediaStream(stream.getTracks()));
      } catch {
        camRef.current = false;
        setCamOn(false);
        announceControl('No pudimos encender la cámara.');
        emitMediaState();
        return;
      }
    }
    emitMediaState();
    announceControl(next ? 'Cámara activada.' : 'Cámara apagada.');
  }, [hasCam]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Silencia o activa el audio de otra persona solo para ti. */
  const toggleRemoteMute = useCallback(
    (socketId: string) => {
      const entry = peersRef.current.get(socketId);
      if (!entry) return;
      entry.localMuted = !entry.localMuted;
      publishRemotes();
      announceControl(
        entry.localMuted ? `Silenciaste a ${entry.info.displayName}.` : `Activaste el audio de ${entry.info.displayName}.`
      );
    },
    [publishRemotes, announceControl]
  );

  // Al salir de la sala (o cerrar la pestaña) se apaga todo.
  useEffect(() => {
    const onPageHide = () => {
      if (inCallRef.current) socketRef.current?.emit('call:leave', { roomId });
      localRef.current?.getTracks().forEach((t) => t.stop());
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.clearTimeout(noticeTimer.current);
      window.clearTimeout(controlTimer.current);
      if (inCallRef.current) socketRef.current?.emit('call:leave', { roomId });
      inCallRef.current = false;
      for (const { pc } of peersRef.current.values()) pc.close();
      peersRef.current.clear();
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    };
  }, [socketRef, roomId]);

  return {
    phase,
    error,
    micOn,
    camOn,
    hasMic,
    hasCam,
    localStream,
    remotes,
    callNotice,
    controlNotice,
    startCall,
    leaveCall,
    continueWithChatOnly,
    toggleMic,
    toggleCam,
    toggleRemoteMute,
  };
}
