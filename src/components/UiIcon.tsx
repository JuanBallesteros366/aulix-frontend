import type { ReactNode } from "react";

export type UiIconName =
  | "link"
  | "copy"
  | "pencil"
  | "trash"
  | "logout"
  | "send"
  | "refresh"
  | "chat"
  | "users"
  | "video"
  | "warning";

const PATHS: Record<UiIconName, ReactNode> = {
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </>
  ),
  copy: (
    <>
      <rect width="13" height="13" x="9" y="9" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  pencil: <path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  send: (
    <>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </>
  ),
  refresh: (
    <>
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
      <path d="M3 21v-5h5" />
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
  video: (
    <>
      <rect width="14" height="12" x="2" y="6" rx="2" />
      <path d="m16 10 6-3v10l-6-3" />
    </>
  ),
  warning: (
    <>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
};

/** Ícono decorativo: siempre va junto a un texto, por eso se oculta a los lectores de pantalla. */
export function UiIcon({ name, size = 18 }: { name: UiIconName; size?: number }) {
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
      className="shrink-0"
    >
      {PATHS[name]}
    </svg>
  );
}

/** Título de tarjeta: ícono dentro de un cuadrito azul claro, como en el prototipo. */
export function IconChip({ name }: { name: UiIconName }) {
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-700 text-indigo-500">
      <UiIcon name={name} size={18} />
    </span>
  );
}

/** Ilustración decorativa del encabezado de la sala (birrete sobre libros). */
export function RoomIllustration() {
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true" focusable="false" className="h-auto w-full">
      <ellipse cx="100" cy="126" rx="72" ry="8" fill="#1e40af" opacity="0.12" />
      <rect x="44" y="100" width="112" height="16" rx="4" fill="#1e40af" />
      <rect x="52" y="84" width="96" height="16" rx="4" fill="#3b6fe0" />
      <rect x="48" y="68" width="104" height="16" rx="4" fill="#172554" />
      <rect x="60" y="73" width="30" height="3" rx="1.5" fill="#adcaf5" />
      <path d="M72 44v14c0 8 56 8 56 0V44l-28 10Z" fill="#172554" />
      <path d="M100 14 160 36 100 58 40 36Z" fill="#1e40af" />
      <path d="M100 14 160 36 100 58Z" fill="#3b6fe0" opacity="0.55" />
      <path d="M150 40v26" stroke="#3b6fe0" strokeWidth="3" strokeLinecap="round" />
      <circle cx="150" cy="70" r="4" fill="#3b6fe0" />
      <g stroke="#3b6fe0" strokeWidth="2" strokeLinecap="round">
        <path d="M168 14v10M163 19h10" />
        <path d="M30 28v8M26 32h8" />
        <path d="M176 78v6M173 81h6" />
      </g>
    </svg>
  );
}

/** Ilustración del chat vacío (libro abierto). */
export function EmptyChatIllustration() {
  return (
    <svg viewBox="0 0 120 80" aria-hidden="true" focusable="false" className="mx-auto h-16 w-auto">
      <ellipse cx="60" cy="70" rx="44" ry="5" fill="#1e40af" opacity="0.1" />
      <path d="M60 22C48 14 30 14 16 18v44c14-4 32-4 44 4Z" fill="#adcaf5" />
      <path d="M60 22c12-8 30-8 44-4v44c-14-4-32-4-44 4Z" fill="#cdd9f3" />
      <path d="M60 22v44" stroke="#1e40af" strokeWidth="2" />
      <g stroke="#3b6fe0" strokeWidth="2" strokeLinecap="round">
        <path d="M60 8V2M48 11l-3-5M72 11l3-5" />
      </g>
    </svg>
  );
}
