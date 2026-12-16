import { useEffect, useState } from 'react';

/**
 * Mide el volumen del micrófono propio (0 a 1) para mostrarlo en pantalla.
 * `silent` se activa si el micrófono está encendido pero el navegador no recibe nada de sonido
 * durante unos segundos (micrófono bloqueado por el sistema, otra app usándolo, etc.).
 */
export function useMicLevel(track: MediaStreamTrack | null, active: boolean) {
  const [level, setLevel] = useState(0);
  const [silent, setSilent] = useState(false);

  useEffect(() => {
    setLevel(0);
    setSilent(false);
    if (!track || !active || track.readyState !== 'live') return;
    const AC: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    let ctx: AudioContext;
    try {
      ctx = new AC();
    } catch {
      return;
    }
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);
    let flatMs = 0;

    const timer = window.setInterval(() => {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (const v of buffer) {
        const d = (v - 128) / 128;
        sum += d * d;
      }
      const rms = Math.sqrt(sum / buffer.length);
      setLevel(Math.min(1, rms * 5));
      // Un micrófono vivo siempre tiene algo de ruido de fondo; silencio exacto es señal de que no llega sonido.
      flatMs = rms < 0.0005 || track.muted ? flatMs + 150 : 0;
      setSilent(flatMs >= 6000);
    }, 150);

    return () => {
      window.clearInterval(timer);
      source.disconnect();
      void ctx.close().catch(() => undefined);
    };
  }, [track, active]);

  return { level, silent };
}
