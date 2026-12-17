import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { RemotePeer, useVideoCall } from "../hooks/useVideoCall";
import { useMicLevel } from "../hooks/useMicLevel";

type Call = ReturnType<typeof useVideoCall>;

type CallIcon = "mic" | "micOff" | "cam" | "camOff" | "volume" | "volumeOff" | "hangup";

function CallIconSvg({ name, size = 22 }: { name: CallIcon; size?: number }) {
  const paths: Record<CallIcon, ReactNode> = {
    mic: (
      <>
        <rect width="6" height="12" x="9" y="2" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
      </>
    ),
    micOff: (
      <>
        <path d="m3 3 18 18" />
        <path d="M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.7-1.3" />
        <path d="M5 11a7 7 0 0 0 11.4 5.4M19 11a7 7 0 0 1-.6 2.8M12 18v4" />
      </>
    ),
    cam: (
      <>
        <rect width="14" height="12" x="2" y="6" rx="2" />
        <path d="m16 10 6-3v10l-6-3" />
      </>
    ),
    camOff: (
      <>
        <path d="m3 3 18 18" />
        <path d="M16 16v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2m5 0h3a2 2 0 0 1 2 2v3l6-3v10" />
      </>
    ),
    volume: (
      <>
        <path d="M11 5 6 9H2v6h4l5 4V5Z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      </>
    ),
    volumeOff: (
      <>
        <path d="M11 5 6 9H2v6h4l5 4V5Z" />
        <path d="m22 9-6 6m0-6 6 6" />
      </>
    ),
    hangup: <path d="M3 14c5-5 13-5 18 0l-2.5 2.5-3-1.5v-3a11 11 0 0 0-7 0v3l-3 1.5L3 14Z" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

function StreamVideo({
  stream,
  muted,
  mirrored,
  visible,
  onBlocked,
}: {
  stream: MediaStream | null;
  muted: boolean;
  mirrored?: boolean;
  visible: boolean;
  onBlocked?: (blocked: boolean) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) {
      el.play().then(
        () => onBlocked?.(false),
        () => onBlocked?.(true)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      aria-hidden="true"
      tabIndex={-1}
      className={`${visible ? "block" : "hidden"} size-full object-cover ${mirrored ? "-scale-x-100" : ""}`}
    />
  );
}

function Tile({
  uid,
  renderAvatar,
  name,
  self,
  audio,
  video,
  stream,
  connState,
  localMuted,
  onToggleMute,
}: {
  uid: string;
  renderAvatar: (uid: string, name: string) => ReactNode;
  name: string;
  self?: boolean;
  audio: boolean;
  video: boolean;
  stream: MediaStream | null;
  connState?: RemotePeer["state"];
  localMuted?: boolean;
  onToggleMute?: () => void;
}) {
  const [blocked, setBlocked] = useState(false);
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const status = [
    `${name}${self ? " (tú)" : ""}`,
    audio ? "micrófono activado" : "micrófono silenciado",
    video ? "cámara activada" : "cámara apagada",
    !self && localMuted ? "silenciado para ti" : "",
    !self && connState === "connecting" ? "conectando" : "",
    !self && connState === "failed" ? "sin conexión" : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li className="relative aspect-video overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
      <span className="sr-only">{status}.</span>
      <div ref={videoBoxRef} className="size-full" aria-hidden="true">
        <StreamVideo
          stream={stream}
          muted={Boolean(self) || Boolean(localMuted)}
          mirrored={self}
          visible={video}
          onBlocked={self ? undefined : setBlocked}
        />
        {!video && (
          <div className="grid size-full place-items-center">
            {renderAvatar(uid, name)}
          </div>
        )}
      </div>

      {!self && connState === "connecting" && (
        <p aria-hidden="true" className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-[#ffffff]">
          Conectando...
        </p>
      )}
      {!self && connState === "failed" && (
        <p aria-hidden="true" className="absolute left-2 top-2 rounded-full bg-red-700 px-2.5 py-1 text-xs font-bold text-[#ffffff]">
          Sin conexión
        </p>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/70 px-3 py-2">
        <span aria-hidden="true" className="min-w-0 flex-1 truncate text-sm font-bold text-[#ffffff]">
          {name}
          {self ? " (tú)" : ""}
        </span>
        <span
          aria-hidden="true"
          className={`grid size-7 place-items-center rounded-full ${audio ? "text-[#ffffff]" : "bg-red-700 text-[#ffffff]"}`}
          title={audio ? "Micrófono activado" : "Micrófono silenciado"}
        >
          <CallIconSvg name={audio ? "mic" : "micOff"} size={16} />
        </span>
        <span
          aria-hidden="true"
          className={`grid size-7 place-items-center rounded-full ${video ? "text-[#ffffff]" : "bg-red-700 text-[#ffffff]"}`}
          title={video ? "Cámara activada" : "Cámara apagada"}
        >
          <CallIconSvg name={video ? "cam" : "camOff"} size={16} />
        </span>
      </div>

      {!self && onToggleMute && (
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={localMuted ? `Activar el audio de ${name}` : `Silenciar a ${name}`}
          className="button-focus absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-black/70 text-[#ffffff] hover:bg-black/90"
        >
          <CallIconSvg name={localMuted ? "volumeOff" : "volume"} size={20} />
        </button>
      )}

      {blocked && (
        <button
          type="button"
          onClick={() => {
            const el = videoBoxRef.current?.querySelector("video");
            void el?.play().then(() => setBlocked(false));
          }}
          className="button-focus absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-bold text-[#ffffff]"
        >
          Activar el audio de {name}
        </button>
      )}
    </li>
  );
}

function gridClass(count: number): string {
  if (count <= 1) return "mx-auto max-w-2xl grid-cols-1";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-2 lg:grid-cols-3";
}

const ctrlBtn =
  "button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 disabled:cursor-not-allowed disabled:opacity-50";

export function VideoCall({
  call,
  selfUid,
  selfName,
  nameOf,
  renderAvatar,
}: {
  call: Call;
  selfUid: string;
  selfName: string;
  nameOf: (uid: string, fallback: string) => string;
  renderAvatar: (uid: string, name: string) => ReactNode;
}) {
  const { phase } = call;
  const total = call.remotes.length + 1;
  const audioTrack = call.localStream?.getAudioTracks()[0] || null;
  const mic = useMicLevel(audioTrack, phase === "active" && call.micOn && call.hasMic);

  return (
    <section aria-labelledby="llamada-titulo" className="rounded-3xl border border-slate-700/80 bg-slate-800/90 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="llamada-titulo" className="text-lg font-bold text-white">
          Videollamada
        </h2>
        {phase === "active" && (
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-indigo-400">
            {total} {total === 1 ? "persona" : "personas"}
          </span>
        )}
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {call.callNotice}
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {call.controlNotice}
      </div>

      {(phase === "idle" || phase === "requesting") && (
        <p role="status" className="mt-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-300">
          Tu navegador te va a pedir permiso para usar la cámara y el micrófono. Acepta para entrar a la llamada.
        </p>
      )}

      {phase === "joining" && (
        <p role="status" className="mt-3 flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-300">
          <span className="size-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-500" aria-hidden="true" />
          Entrando a la llamada...
        </p>
      )}

      {(phase === "denied" || phase === "nodevice" || phase === "error") && (
        <div role="alert" className="mt-3 rounded-2xl border border-amber-300 bg-amber-100 px-4 py-4 text-amber-950">
          {phase === "denied" && (
            <>
              <p className="text-base font-extrabold">No se permitió el acceso a la cámara y al micrófono.</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm font-semibold">
                <li>Abre la configuración del sitio junto a la dirección del navegador.</li>
                <li>Selecciona «Permitir» para Cámara y Micrófono.</li>
                <li>Recarga la página y vuelve a entrar a la sala, o pulsa «Intentar de nuevo».</li>
              </ol>
            </>
          )}
          {phase === "nodevice" && (
            <>
              <p className="text-base font-extrabold">No encontramos una cámara ni un micrófono.</p>
              <p className="mt-2 text-sm font-semibold">
                Conéctalos, revisa que ninguna otra aplicación los esté usando y pulsa «Intentar de nuevo».
              </p>
            </>
          )}
          {phase === "error" && (
            <p className="text-base font-extrabold">
              {call.error || "No pudimos conectar la videollamada. Revisa tu conexión e inténtalo de nuevo."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void call.startCall()}
              className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-[#ffffff] hover:bg-indigo-400"
            >
              {phase === "error" ? "Reintentar" : "Intentar de nuevo"}
            </button>
            <button
              type="button"
              onClick={call.continueWithChatOnly}
              className="button-focus min-h-[44px] rounded-xl border border-amber-900 bg-white px-5 py-2.5 text-sm font-bold text-amber-950 hover:bg-amber-50"
            >
              Continuar solo con el chat
            </button>
          </div>
        </div>
      )}

      {phase === "chatonly" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3">
          <p className="text-sm font-semibold text-slate-300">
            {call.error || "Estás en la sala solo con el chat. Tu cámara y tu micrófono están apagados."}
          </p>
          <button
            type="button"
            onClick={() => void call.startCall()}
            className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-[#ffffff] hover:bg-indigo-400"
          >
            Unirme a la llamada
          </button>
        </div>
      )}

      {phase === "active" && (
        <>
          <ul aria-label="Participantes en la llamada" className={`mt-4 grid gap-3 ${gridClass(total)}`}>
            <Tile
              uid={selfUid}
              renderAvatar={renderAvatar}
              name={selfName}
              self
              audio={call.micOn}
              video={call.camOn}
              stream={call.localStream}
            />
            {call.remotes.map((p) => (
              <Tile
                key={p.socketId}
                uid={p.uid}
                renderAvatar={renderAvatar}
                name={nameOf(p.uid, p.displayName)}
                audio={p.audio}
                video={p.video}
                stream={p.stream}
                connState={p.state}
                localMuted={p.localMuted}
                onToggleMute={() => call.toggleRemoteMute(p.socketId)}
              />
            ))}
          </ul>
          {call.remotes.length === 0 && (
            <p className="mt-3 text-center text-sm font-semibold text-slate-400">
              Estás solo en la llamada. Comparte el ID de la sala para que se unan.
            </p>
          )}

          <div
            role="group"
            aria-label="Controles de la llamada"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-3"
          >
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void call.toggleMic()}
                disabled={!call.hasMic}
                aria-label={
                  !call.hasMic
                    ? "Micrófono no disponible"
                    : call.micOn
                      ? "Micrófono encendido. Pulsa para silenciarlo"
                      : "Micrófono apagado. Pulsa para activarlo"
                }
                className={`${ctrlBtn} ${call.micOn && call.hasMic ? "border-slate-600 bg-white text-slate-100" : "border-red-700 bg-red-50 text-red-700"}`}
              >
                <CallIconSvg name={call.micOn && call.hasMic ? "mic" : "micOff"} size={18} />
                <span className="text-left leading-tight">
                  <span className="block text-sm font-extrabold">Micrófono</span>
                  <span className="block text-xs font-semibold">{!call.hasMic ? "No disponible" : call.micOn ? "Encendido" : "Apagado"}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void call.toggleCam()}
                disabled={!call.hasCam}
                aria-label={
                  !call.hasCam
                    ? "Cámara no disponible"
                    : call.camOn
                      ? "Cámara encendida. Pulsa para apagarla"
                      : "Cámara apagada. Pulsa para encenderla"
                }
                className={`${ctrlBtn} ${call.camOn && call.hasCam ? "border-slate-600 bg-white text-slate-100" : "border-red-700 bg-red-50 text-red-700"}`}
              >
                <CallIconSvg name={call.camOn && call.hasCam ? "cam" : "camOff"} size={18} />
                <span className="text-left leading-tight">
                  <span className="block text-sm font-extrabold">Cámara</span>
                  <span className="block text-xs font-semibold">{!call.hasCam ? "No disponible" : call.camOn ? "Encendida" : "Apagada"}</span>
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => call.leaveCall()}
              aria-label="Salir de la llamada"
              className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-[#ffffff] hover:bg-red-600"
            >
              <CallIconSvg name="hangup" size={18} />
              Salir
            </button>
          </div>
          {call.micOn && call.hasMic && (
            <div aria-hidden="true" className="mx-auto mt-2 flex w-48 items-center gap-2">
              <span className="text-xs font-semibold text-slate-400">Tu voz</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-600">
                <span className="block h-full rounded-full bg-emerald-300 transition-[width] duration-150" style={{ width: `${Math.round(mic.level * 100)}%` }} />
              </span>
            </div>
          )}
          <div role="status" aria-live="polite">
            {mic.silent && call.micOn && (
              <p className="mx-auto mt-3 max-w-xl rounded-xl border border-amber-300 bg-amber-100 px-4 py-3 text-sm font-bold text-amber-950">
                No estamos recibiendo sonido de tu micrófono. Si estás hablando, revisa que ninguna otra aplicación lo
                esté usando, que no esté silenciado en tu dispositivo y que sea el micrófono correcto.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
