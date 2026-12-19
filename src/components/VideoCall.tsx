import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { RemotePeer, useVideoCall } from "../hooks/useVideoCall";
import { useMicLevel } from "../hooks/useMicLevel";
import { IconChip, UiIcon } from "./UiIcon";

type Call = ReturnType<typeof useVideoCall>;

type CallIcon = "mic" | "micOff" | "cam" | "camOff" | "volume" | "volumeOff" | "hangup" | "chat" | "users";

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
    chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />,
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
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

const HALO =
  "repeating-radial-gradient(circle at center, rgba(255,255,255,0.07) 0 1px, transparent 1px 38px)";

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
  // Borde verde cuando la persona está hablando (solo visual; el lector de pantalla no lo anuncia).
  const audioTrack = stream?.getAudioTracks()[0] || null;
  const voice = useMicLevel(audioTrack, audio && !localMuted);
  const speaking = voice.level > 0.12;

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
    <li
      className={`relative aspect-video overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e3a8a] to-[#1e40af] ${
        speaking ? "ring-[3px] ring-green-600" : "ring-1 ring-white/10"
      }`}
    >
      <span className="sr-only text-[#ffffff]">{status}.</span>
      <div ref={videoBoxRef} className="size-full" aria-hidden="true">
        <StreamVideo
          stream={stream}
          muted={Boolean(self) || Boolean(localMuted)}
          mirrored={self}
          visible={video}
          onBlocked={self ? undefined : setBlocked}
        />
        {!video && (
          <div className="grid size-full place-items-center" style={{ backgroundImage: HALO }}>
            <span className="rounded-full ring-4 ring-white/80">{renderAvatar(uid, name)}</span>
          </div>
        )}
      </div>

      {!self && connState === "connecting" && (
        <p aria-hidden="true" className="absolute left-2 top-11 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-[#ffffff] sm:top-2">
          Conectando...
        </p>
      )}
      {!self && connState === "failed" && (
        <p aria-hidden="true" className="absolute left-2 top-11 rounded-full bg-red-700 px-2.5 py-1 text-xs font-bold text-[#ffffff] sm:top-2">
          Sin conexión
        </p>
      )}

      <span
        aria-hidden="true"
        className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-lg bg-black/65 px-2.5 py-1 text-xs font-bold text-[#ffffff] sm:max-w-[65%] sm:text-sm"
      >
        {name}
        {self ? " (tú)" : ""}
      </span>
      <div
        aria-hidden="true"
        className="absolute left-2 top-2 flex gap-1.5 sm:bottom-2.5 sm:left-auto sm:right-2.5 sm:top-auto"
      >
        <span
          className={`grid size-7 place-items-center rounded-full text-[#ffffff] ${audio ? "bg-black/65" : "bg-red-700"}`}
          title={audio ? "Micrófono activado" : "Micrófono silenciado"}
        >
          <CallIconSvg name={audio ? "mic" : "micOff"} size={15} />
        </span>
        <span
          className={`grid size-7 place-items-center rounded-full text-[#ffffff] ${video ? "bg-black/65" : "bg-red-700"}`}
          title={video ? "Cámara activada" : "Cámara apagada"}
        >
          <CallIconSvg name={video ? "cam" : "camOff"} size={15} />
        </span>
      </div>

      {!self && onToggleMute && (
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={localMuted ? `Activar el audio de ${name}` : `Silenciar a ${name}`}
          className="button-focus absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-black/65 text-[#ffffff] hover:bg-black/85"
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
  if (count <= 1) return "mx-auto max-w-3xl grid-cols-1";
  if (count === 2) return "grid-cols-1 sm:grid-cols-2";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-2 lg:grid-cols-3";
}

function DockButton({
  icon,
  label,
  state,
  off,
  disabled,
  ariaLabel,
  onClick,
}: {
  icon: CallIcon;
  label: string;
  state: string;
  off: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className="button-focus group flex min-w-[60px] flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 sm:min-w-[72px] sm:gap-1 sm:px-2 sm:py-1.5 text-[#ffffff] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={`grid size-10 place-items-center rounded-full sm:size-12 ${off ? "bg-red-700 group-hover:bg-red-600" : "bg-white/15 group-hover:bg-white/25"}`}
      >
        <CallIconSvg name={icon} />
      </span>
      <span aria-hidden="true" className="text-center leading-tight">
        <span className="block text-[11px] font-bold sm:text-xs">{label}</span>
        <span className="block text-[11px] font-semibold text-[#cdd9f3] sm:text-xs">{state}</span>
      </span>
    </button>
  );
}

/** Botón redondo para abrir o cerrar un panel lateral (chat, participantes). Mismo estilo que los controles de la llamada. */
export function PanelButton({
  icon,
  label,
  state,
  open,
  badge,
  ariaLabel,
  onClick,
}: {
  icon: "chat" | "users";
  label: string;
  state: string;
  open: boolean;
  badge?: number;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={open}
      aria-label={ariaLabel}
      className="button-focus group flex min-w-[60px] flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 text-[#ffffff] sm:min-w-[72px] sm:gap-1 sm:px-2 sm:py-1.5"
    >
      <span
        aria-hidden="true"
        className={`relative grid size-10 place-items-center rounded-full sm:size-12 ${open ? "bg-indigo-500 group-hover:bg-indigo-400" : "bg-white/15 group-hover:bg-white/25"}`}
      >
        <CallIconSvg name={icon} />
        {!!badge && badge > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-[20px] place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-5 text-[#ffffff]">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="text-center leading-tight">
        <span className="block text-[11px] font-bold sm:text-xs">{label}</span>
        <span className="block text-[11px] font-semibold text-[#cdd9f3] sm:text-xs">{state}</span>
      </span>
    </button>
  );
}

export function VideoCall({
  call,
  selfUid,
  selfName,
  nameOf,
  renderAvatar,
  extraControls,
}: {
  extraControls?: ReactNode;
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
    <section aria-labelledby="llamada-titulo" className="rounded-3xl border border-slate-700/80 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="llamada-titulo" className="flex items-center gap-3 text-lg font-bold text-white">
          <IconChip name="video" />
          Videollamada
        </h2>
        {phase === "active" && (
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-indigo-400">
            <UiIcon name="users" size={14} />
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
        <div role="alert" className="mt-3 flex gap-3 rounded-2xl border border-amber-300 bg-amber-100 px-4 py-4 text-amber-950">
          <span className="mt-0.5">
            <UiIcon name="warning" size={22} />
          </span>
          <div className="min-w-0 flex-1">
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
                className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-[#ffffff] hover:bg-indigo-400"
              >
                <UiIcon name="refresh" />
                {phase === "error" ? "Reintentar" : "Intentar de nuevo"}
              </button>
              <button
                type="button"
                onClick={call.continueWithChatOnly}
                className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-900 bg-white px-5 py-2.5 text-sm font-bold text-amber-950 hover:bg-amber-50"
              >
                <UiIcon name="chat" />
                Continuar solo con el chat
              </button>
            </div>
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
            className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400"
          >
            <UiIcon name="video" />
            Unirme a la llamada
          </button>
        </div>
      )}

      {phase === "active" && (
        <>
          <div className="mt-4 rounded-2xl bg-[#0b1b3a] p-3 sm:p-4">
            <ul aria-label="Participantes en la llamada" className={`grid gap-3 ${gridClass(total)}`}>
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
              <p className="mt-3 text-center text-sm font-semibold text-[#cdd9f3]">
                Esperando a los participantes. Comparte el ID de la sala para que se unan.
              </p>
            )}
          </div>

          <div
            role="group"
            aria-label="Controles de la llamada"
            className="mx-auto mt-4 grid w-full max-w-sm grid-cols-3 items-center justify-items-center gap-1 rounded-3xl bg-[#0b1b3a] px-2 py-1.5 shadow-lg sm:flex sm:w-fit sm:max-w-full sm:flex-wrap sm:justify-center sm:gap-2 sm:px-4 sm:py-2"
          >
            <DockButton
              icon={call.micOn && call.hasMic ? "mic" : "micOff"}
              label="Micrófono"
              state={!call.hasMic ? "No disponible" : call.micOn ? "Encendido" : "Apagado"}
              off={!call.micOn || !call.hasMic}
              disabled={!call.hasMic}
              ariaLabel={
                !call.hasMic
                  ? "Micrófono no disponible"
                  : call.micOn
                    ? "Micrófono encendido. Pulsa para silenciarlo"
                    : "Micrófono apagado. Pulsa para activarlo"
              }
              onClick={() => void call.toggleMic()}
            />
            <DockButton
              icon={call.camOn && call.hasCam ? "cam" : "camOff"}
              label="Cámara"
              state={!call.hasCam ? "No disponible" : call.camOn ? "Encendida" : "Apagada"}
              off={!call.camOn || !call.hasCam}
              disabled={!call.hasCam}
              ariaLabel={
                !call.hasCam
                  ? "Cámara no disponible"
                  : call.camOn
                    ? "Cámara encendida. Pulsa para apagarla"
                    : "Cámara apagada. Pulsa para encenderla"
              }
              onClick={() => void call.toggleCam()}
            />
            {extraControls}
            <span aria-hidden="true" className="mx-1 hidden h-10 w-px bg-white/25 sm:block" />
            <button
              type="button"
              onClick={() => call.leaveCall()}
              aria-label="Salir de la llamada"
              className="button-focus group flex min-w-[60px] flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 sm:min-w-[72px] sm:gap-1 sm:px-2 sm:py-1.5 text-[#ffffff]"
            >
              <span aria-hidden="true" className="grid size-10 place-items-center rounded-full sm:size-12 bg-red-700 group-hover:bg-red-600">
                <CallIconSvg name="hangup" />
              </span>
              <span aria-hidden="true" className="text-[11px] font-bold sm:text-xs">
                Salir
              </span>
            </button>
          </div>
          {call.micOn && call.hasMic && (
            <div aria-hidden="true" className="mx-auto mt-3 flex w-48 items-center gap-2">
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
