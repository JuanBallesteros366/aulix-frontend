import React, { FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  fetchSprint0FirestoreStatus,
  checkUsernameAvailabilityApi,
  fetchCurrentUserProfileApi,
  registerManualProfileApi,
  syncGoogleProfileApi,
  assignUniqueUsernameApi,
  updateProfileApi,
  deleteAccountApi,
  createRoomApi,
  fetchRoomsApi,
  fetchRoomApi,
  updateRoomApi,
  deleteRoomApi,
  registerViaBackendAuthApi,
  loginViaBackendAuthApi,
  ApiFieldError,
} from "./services/api";
import {
  getFirebaseClientAuth,
  googleProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  firebaseSignOut,
  sendPasswordResetEmail,
} from "./services/firebase";
import { Sprint0FirestoreData } from "./types/status";
import { Room, UserProfile } from "./types/auth";
import { useRoomConnection, HistoryStatus } from "./hooks/useRoomConnection";
import { useVideoCall } from "./hooks/useVideoCall";
import { PanelButton, VideoCall } from "./components/VideoCall";
import { UiIcon, IconChip, RoomIllustration, EmptyChatIllustration } from "./components/UiIcon";
import type { ChatMessage, SendResult } from "./types/realtime";

const SESSION_STORAGE_TOKEN_KEY = "aulix_auth_token";
const SESSION_STORAGE_USER_KEY = "aulix_auth_user";
// La pantalla de estado técnico es visible para cualquier usuario con sesión.
function canViewStatus(user?: UserProfile | null): boolean {
  return Boolean(user);
}

type IconName =
  | "arrow"
  | "book"
  | "check"
  | "chevron"
  | "eye"
  | "eyeOff"
  | "grid"
  | "lock"
  | "logout"
  | "mail"
  | "user";

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </>
    ),
    book: (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m6 9 6 6 6-6" />,
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="m3 3 18 18" />
        <path d="M10.6 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.1 3.1M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4-.8" />
        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      </>
    ),
    grid: (
      <>
        <rect width="7" height="7" x="3" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="3" rx="1" />
        <rect width="7" height="7" x="3" y="14" rx="1" />
        <rect width="7" height="7" x="14" y="14" rx="1" />
      </>
    ),
    lock: (
      <>
        <rect width="16" height="12" x="4" y="10" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="m16 17 5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),
    mail: (
      <>
        <rect width="20" height="16" x="2" y="4" rx="2" />
        <path d="m22 7-8.6 5.5a2.6 2.6 0 0 1-2.8 0L2 7" />
      </>
    ),
    user: (
      <>
        <path d="M19 21a7 7 0 0 0-14 0" />
        <circle cx="12" cy="7" r="4" />
      </>
    ),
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
    >
      {paths[name]}
    </svg>
  );
}

const AVATAR_OPTIONS = [
  { id: "INI", label: "Iniciales" },
  { id: "avatar-1", label: "Avatar 1" },
  { id: "avatar-2", label: "Avatar 2" },
  { id: "avatar-3", label: "Avatar 3" },
  { id: "avatar-4", label: "Avatar 4" },
  { id: "avatar-5", label: "Avatar 5" },
];

const isImageAvatar = (value?: string) => Boolean(value && /^avatar-[1-5]$/.test(value));

function AvatarBadge({
  avatar,
  initials,
  className = "size-10 rounded-xl text-sm",
}: {
  avatar?: string;
  initials: string;
  className?: string;
}) {
  if (isImageAvatar(avatar)) {
    return (
      <img
        src={`/avatars/${avatar}.png`}
        alt=""
        aria-hidden="true"
        className={`${className.replace(/\b(rounded-\S+|shadow-\S+)/g, "")} shrink-0 rounded-full bg-transparent object-cover`}
      />
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center bg-gradient-to-br from-indigo-400 to-violet-600 font-bold text-white ${className}`}
      aria-hidden="true"
    >
      {avatar || initials}
    </span>
  );
}

function AvatarPicker({
  value,
  onChange,
  initials,
  legend,
  hint,
}: {
  value: string;
  onChange: (id: string) => void;
  initials: string;
  legend: string;
  hint?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-bold text-slate-200">{legend}</legend>
      {hint && <p className="mb-2 text-sm text-slate-400">{hint}</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {AVATAR_OPTIONS.map((item) => {
          const isSelected = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={isSelected}
              aria-label={`Avatar ${item.label}`}
              className={`login-focus flex items-center justify-center rounded-xl border p-2 transition ${
                isSelected
                  ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/30"
                  : "border-slate-600 bg-white hover:border-slate-500"
              }`}
            >
              <AvatarBadge
                avatar={item.id === "INI" ? undefined : item.id}
                initials={initials}
                className="size-12 rounded-full text-sm"
              />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.32 2.98-7.41Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.98-.9 6.63-2.43l-3.24-2.54c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.62A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.39 13.86A6 6 0 0 1 6.07 12c0-.65.11-1.28.32-1.86V7.52H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.48l3.35-2.62Z"
      />
      <path
        fill="#EA4335"
        d="M12 6.01c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.65 9.65 0 0 0 12 2a10 10 0 0 0-8.96 5.52l3.35 2.62C7.18 7.77 9.39 6.01 12 6.01Z"
      />
    </svg>
  );
}

const FLASH_NOTICE_KEY = "aulix_flash_notice";
const RETURN_TO_KEY = "aulix_return_to";
const DASHBOARD_FLASH_KEY = "aulix_flash_dashboard";

function FieldErrorAlert({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold leading-snug text-red-700"
    >
      <span
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-red-600 text-[10px] text-[#fff]"
        aria-hidden="true"
      >
        !
      </span>
      <span>{message}</span>
    </p>
  );
}

type FieldErrors = {
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  password?: string;
  general?: string;
};

function LoginPage({
  initialMode,
  navigateTo,
  onAuthenticated,
}: {
  initialMode: "login" | "register";
  navigateTo: (path: string) => void;
  onAuthenticated: (profile: UserProfile, token: string) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameAvailableMsg, setUsernameAvailableMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState(() => {
    try {
      return sessionStorage.getItem(FLASH_NOTICE_KEY) || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      sessionStorage.removeItem(FLASH_NOTICE_KEY);
    } catch {
      // Sin almacenamiento disponible
    }
  }, []);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const computedInitials =
    `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() || "AU";
  const [avatarChoice, setAvatarChoice] = useState("INI");
  const resolvedAvatar = avatarChoice === "INI" ? computedInitials : avatarChoice;

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field] && !prev.general) return prev;
      return { ...prev, [field]: undefined, general: undefined };
    });
  };

  const handleUsernameBlur = async () => {
    if (mode !== "register") return;
    const trimmed = username.trim();
    if (!trimmed) return;

    setCheckingUsername(true);
    setUsernameAvailableMsg("");
    try {
      const res = await checkUsernameAvailabilityApi(trimmed);
      if (!res.available) {
        setFieldErrors((prev) => ({
          ...prev,
          username:
            res.message || "Este nombre de usuario ya está ocupado. Elige otro diferente.",
        }));
      } else {
        setFieldErrors((prev) => ({ ...prev, username: undefined }));
        setUsernameAvailableMsg("Nombre de usuario disponible");
      }
    } catch (err) {
      if (err instanceof ApiFieldError) {
        setFieldErrors((prev) => ({ ...prev, username: err.message }));
      }
    } finally {
      setCheckingUsername(false);
    }
  };

  const validateClientFields = (): boolean => {
    const errors: FieldErrors = {};
    const emailTrimmed = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (mode === "register") {
      if (!firstName.trim()) {
        errors.firstName = "Escribe tus nombres para completar tu perfil.";
      }
      if (!lastName.trim()) {
        errors.lastName = "Escribe tus apellidos para completar tu perfil.";
      }
      const userTrimmed = username.trim();
      if (!userTrimmed) {
        errors.username = "Elige un nombre de usuario único (ej. camila.rojas).";
      } else if (userTrimmed.length < 3 || userTrimmed.length > 20) {
        errors.username = "El nombre de usuario debe tener entre 3 y 20 caracteres.";
      } else if (!/^[a-zA-Z0-9._-]+$/.test(userTrimmed)) {
        errors.username =
          "Usa solo letras, números, puntos (.), guiones (-) o guiones bajos (_), sin espacios.";
      }
    }

    if (!emailTrimmed) {
      errors.email = "Escribe tu correo.";
    } else if (!emailRegex.test(emailTrimmed)) {
      errors.email =
        "El formato del correo no es válido. Usa el formato ejemplo@correo.com.";
    }

    if (!password) {
      errors.password =
        mode === "login"
          ? "Escribe tu contraseña para iniciar sesión."
          : "Crea una contraseña de al menos 8 caracteres con letras y números.";
    } else if (mode === "register") {
      if (password.length < 8) {
        errors.password =
          "La contraseña es muy corta: escribe al menos 8 caracteres.";
      } else if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        errors.password =
          "La contraseña es débil: combina letras y al menos un número.";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setNotice("");

    if (!validateClientFields()) {
      return;
    }

    setLoading(true);
    setFieldErrors({});

    try {
      const fbAuth = getFirebaseClientAuth();

      if (mode === "register") {
        const check = await checkUsernameAvailabilityApi(username.trim());
        if (!check.available) {
          setFieldErrors({
            username:
              check.message ||
              "Este nombre de usuario ya está ocupado. Elige otro diferente.",
          });
          setLoading(false);
          return;
        }

        if (fbAuth) {
          try {
            const cred = await createUserWithEmailAndPassword(
              fbAuth,
              email.trim(),
              password
            );
            const idToken = await cred.user.getIdToken();
            const apiRes = await registerManualProfileApi(idToken, {
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              username: username.trim(),
              email: email.trim().toLowerCase(),
              avatar: resolvedAvatar,
            });
            if (apiRes.data) {
              onAuthenticated(apiRes.data, idToken);
              navigateTo("/dashboard");
              return;
            }
          } catch (fbErr: unknown) {
            const code = (fbErr as { code?: string })?.code || "";
            if (
              code !== "auth/configuration-not-found" &&
              code !== "auth/operation-not-allowed"
            ) {
              throw fbErr;
            }
          }
        }

        const apiRes = await registerViaBackendAuthApi({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          username: username.trim(),
          email: email.trim().toLowerCase(),
          password,
          avatar: resolvedAvatar,
        });
        if (apiRes.data && apiRes.token) {
          onAuthenticated(apiRes.data, apiRes.token);
          navigateTo("/dashboard");
          return;
        }
      } else {
        if (fbAuth) {
          try {
            const cred = await signInWithEmailAndPassword(
              fbAuth,
              email.trim(),
              password
            );
            const idToken = await cred.user.getIdToken();
            const meRes = await fetchCurrentUserProfileApi(idToken);
            if (meRes.data) {
              onAuthenticated(meRes.data, idToken);
              if (meRes.requiresUsername || !meRes.data.username) {
                navigateTo("/completar-username");
              } else {
                navigateTo("/dashboard");
              }
              return;
            }
          } catch (fbErr: unknown) {
            const code = (fbErr as { code?: string })?.code || "";
            if (
              code !== "auth/configuration-not-found" &&
              code !== "auth/operation-not-allowed"
            ) {
              throw fbErr;
            }
          }
        }

        const apiRes = await loginViaBackendAuthApi({
          email: email.trim().toLowerCase(),
          password,
        });
        if (apiRes.data && apiRes.token) {
          onAuthenticated(apiRes.data, apiRes.token);
          if (apiRes.requiresUsername || !apiRes.data.username) {
            navigateTo("/completar-username");
          } else {
            navigateTo("/dashboard");
          }
          return;
        }
      }
    } catch (err: unknown) {
      if (err instanceof ApiFieldError) {
        if (
          err.field &&
          ["firstName", "lastName", "username", "email", "password"].includes(err.field)
        ) {
          setFieldErrors({ [err.field]: err.message });
        } else {
          setFieldErrors({ general: err.message });
        }
      } else {
        const fbCode = (err as { code?: string })?.code || "";
        if (fbCode === "auth/email-already-in-use") {
          setFieldErrors({
            email: "Este correo ya está registrado. Inicia sesión o usa otro correo.",
          });
        } else if (
          fbCode === "auth/invalid-credential" ||
          fbCode === "auth/wrong-password" ||
          fbCode === "auth/user-not-found"
        ) {
          setFieldErrors({ general: "Correo o contraseña incorrectos" });
        } else if (fbCode === "auth/weak-password") {
          setFieldErrors({
            password:
              "La contraseña es muy débil. Usa al menos 8 caracteres con letras y números.",
          });
        } else {
          setFieldErrors({
            general:
              mode === "login"
                ? "Correo o contraseña incorrectos"
                : "No se pudo completar el registro. Verifica tus datos e inténtalo de nuevo.",
          });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const continueWithGoogle = async () => {
    const fbAuth = getFirebaseClientAuth();

    if (!fbAuth) {
      setFieldErrors({
        general:
          "No se encontró la configuración de Firebase para abrir la ventana de Google.",
      });
      return;
    }

    const popupPromise = signInWithPopup(fbAuth, googleProvider);
    setFieldErrors({});
    setNotice("Conectando con tu cuenta de Google...");
    setLoading(true);

    try {
      const cred = await popupPromise;
      const idToken = await cred.user.getIdToken();
      const syncRes = await syncGoogleProfileApi(idToken, {
        email: cred.user.email || "",
        firstName: cred.user.displayName?.split(" ")[0] || "Estudiante",
        lastName: cred.user.displayName?.split(" ").slice(1).join(" ") || "",
      });
      if (syncRes.data) {
        onAuthenticated(syncRes.data, idToken);
        if (syncRes.requiresUsername || !syncRes.data.username) {
          navigateTo("/completar-username");
        } else {
          navigateTo("/dashboard");
        }
      }
    } catch (err: unknown) {
      setNotice("");
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setFieldErrors({
          general: "Cerraste la ventana de Google antes de elegir una cuenta.",
        });
      } else if (code === "auth/popup-blocked") {
        setFieldErrors({
          general:
            "Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e intenta de nuevo.",
        });
      } else if (
        code === "auth/configuration-not-found" ||
        code === "auth/operation-not-allowed"
      ) {
        setFieldErrors({
          general:
            "Falta activar el proveedor Google en Firebase Console (Authentication -> Sign-in method -> Google -> Habilitar).",
        });
      } else if (code === "auth/unauthorized-domain") {
        setFieldErrors({
          general: `El dominio actual (${window.location.hostname}) no está autorizado en Firebase Authentication.`,
        });
      } else if (err instanceof ApiFieldError) {
        setFieldErrors({
          general: err.message,
        });
      } else {
        setFieldErrors({
          general:
            "No se pudo conectar con el servidor tras autenticar con Google. Verifica tu conexión e inténtalo de nuevo.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const recoverPassword = async () => {
    setFieldErrors({});
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setFieldErrors({
        email: "Escribe primero tu correo para recuperar la contraseña.",
      });
      return;
    }
    const fbAuth = getFirebaseClientAuth();
    if (fbAuth) {
      try {
        await sendPasswordResetEmail(fbAuth, cleanEmail);
      } catch {
        // Aviso estándar por privacidad
      }
    }
    setNotice(`Enviaremos las instrucciones de recuperación a ${cleanEmail}.`);
  };

  const switchMode = () => {
    const nextMode = mode === "login" ? "register" : "login";
    setMode(nextMode);
    setFieldErrors({});
    setNotice("");
    setUsernameAvailableMsg("");
    navigateTo(nextMode === "register" ? "/register" : "/login");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-8 text-slate-100 selection:bg-indigo-500/40 sm:px-6 sm:py-10">
      <div className="pointer-events-none absolute left-[-8rem] top-[20%] size-80 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-9rem] right-[-5rem] size-96 rounded-full bg-[#bcd2ff]/45 blur-3xl" />

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="relative mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-lg flex-col justify-center focus:outline-none"
      >
        <header className="mb-7 text-center">
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              setMode("login");
              navigateTo("/login");
            }}
            className="button-focus mx-auto inline-flex items-center gap-3 rounded-xl"
            aria-label="Aulix, volver al inicio"
          >
            <img src="/logo.png" alt="" aria-hidden="true" className="size-11 rounded-2xl" />
            <span className="text-2xl font-extrabold tracking-tight text-white">Aulix</span>
          </a>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
            Salón de Estudio Colaborativo en Tiempo Real
          </p>
        </header>

        <section className="rounded-3xl border border-slate-700/80 bg-slate-800/90 p-5 shadow-2xl shadow-black/10 sm:p-8">
          <div className="mb-7 text-center">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {mode === "login" ? "Iniciar sesión en Aulix" : "Crear una cuenta en Aulix"}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {mode === "login" ? "Ingresa con Google" : "Regístrate con Google"}
            </p>
          </div>

          <button
            type="button"
            onClick={continueWithGoogle}
            disabled={loading}
            className="login-focus flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-600 bg-white px-4 text-sm font-bold text-slate-100 shadow-sm transition hover:border-slate-500 hover:bg-slate-900 active:scale-[.99] disabled:opacity-60"
          >
            <GoogleMark />
            Continuar con Google
          </button>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-slate-600" />
            <span className="text-sm font-medium text-slate-500">
              {mode === "login" ? "o ingresa con tu correo" : "o regístrate con tu correo"}
            </span>
            <div className="h-px flex-1 bg-slate-600" />
          </div>

          <form onSubmit={submitAuth} noValidate>
            {mode === "register" && (
              <>
                <div className="mb-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="register-firstName"
                      className="mb-1.5 block text-sm font-bold text-slate-200"
                    >
                      Nombres
                    </label>
                    <input
                      id="register-firstName"
                      type="text"
                      autoComplete="given-name"
                      required
                      value={firstName}
                      onChange={(e) => {
                        setFirstName(e.target.value);
                        clearFieldError("firstName");
                      }}
                      placeholder="Ej. Camila"
                      aria-invalid={!!fieldErrors.firstName}
                      aria-describedby={
                        fieldErrors.firstName ? "firstName-error" : undefined
                      }
                      className={`login-focus h-12 w-full rounded-xl border bg-white px-3.5 text-[15px] text-slate-100 placeholder:text-slate-500 ${
                        fieldErrors.firstName
                          ? "border-red-500 ring-1 ring-red-500/30"
                          : "border-slate-600 hover:border-slate-500"
                      }`}
                    />
                    <FieldErrorAlert
                      id="firstName-error"
                      message={fieldErrors.firstName}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="register-lastName"
                      className="mb-1.5 block text-sm font-bold text-slate-200"
                    >
                      Apellidos
                    </label>
                    <input
                      id="register-lastName"
                      type="text"
                      autoComplete="family-name"
                      required
                      value={lastName}
                      onChange={(e) => {
                        setLastName(e.target.value);
                        clearFieldError("lastName");
                      }}
                      placeholder="Ej. Rojas"
                      aria-invalid={!!fieldErrors.lastName}
                      aria-describedby={
                        fieldErrors.lastName ? "lastName-error" : undefined
                      }
                      className={`login-focus h-12 w-full rounded-xl border bg-white px-3.5 text-[15px] text-slate-100 placeholder:text-slate-500 ${
                        fieldErrors.lastName
                          ? "border-red-500 ring-1 ring-red-500/30"
                          : "border-slate-600 hover:border-slate-500"
                      }`}
                    />
                    <FieldErrorAlert
                      id="lastName-error"
                      message={fieldErrors.lastName}
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label
                    htmlFor="register-username"
                    className="mb-1.5 block text-sm font-bold text-slate-200"
                  >
                    Nombre de usuario
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-500">
                      <Icon name="user" size={18} />
                    </span>
                    <input
                      id="register-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setUsernameAvailableMsg("");
                        clearFieldError("username");
                      }}
                      onBlur={handleUsernameBlur}
                      placeholder="Ej. camila.rojas"
                      aria-invalid={!!fieldErrors.username}
                      aria-describedby={
                        fieldErrors.username
                          ? "username-error"
                          : "username-help"
                      }
                      className={`login-focus h-12 w-full rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-100 placeholder:text-slate-500 ${
                        fieldErrors.username
                          ? "border-red-500 ring-1 ring-red-500/30"
                          : "border-slate-600 hover:border-slate-500"
                      }`}
                    />
                  </div>
                  <p id="username-help" className="mt-1 text-sm text-slate-400">
                    Utiliza solo números, letras, guiones o puntos.
                  </p>
                  {checkingUsername && (
                    <p role="status" className="mt-1 text-sm font-semibold text-slate-300">
                      Verificando disponibilidad...
                    </p>
                  )}
                  {usernameAvailableMsg && !fieldErrors.username && (
                    <p
                      role="status"
                      className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-emerald-300"
                    >
                      <Icon name="check" size={15} /> {usernameAvailableMsg}
                    </p>
                  )}
                  <FieldErrorAlert
                    id="username-error"
                    message={fieldErrors.username}
                  />
                </div>

                <div className="mb-4">
                  <AvatarPicker
                    value={avatarChoice}
                    onChange={setAvatarChoice}
                    initials={computedInitials}
                    legend="Avatar"
                    hint="Escoge un avatar para tu perfil."
                  />
                </div>

              </>
            )}

            <div className="mb-5">
              <label htmlFor="login-email" className="mb-2 block text-sm font-bold text-slate-200">
                Correo
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-500">
                  <Icon name="mail" size={19} />
                </span>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    clearFieldError("email");
                  }}
                  placeholder="ejemplo@correo.com"
                  aria-invalid={!!fieldErrors.email}
                  aria-describedby={fieldErrors.email ? "email-error" : undefined}
                  className={`login-focus h-13 w-full rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-100 placeholder:text-slate-500 hover:border-slate-500 ${
                    fieldErrors.email
                      ? "border-red-500 ring-1 ring-red-500/30"
                      : "border-slate-600"
                  }`}
                />
              </div>
              <FieldErrorAlert id="email-error" message={fieldErrors.email} />
            </div>

            <div className="mb-2">
              <label htmlFor="login-password" className="block text-sm font-bold text-slate-200">
                Contraseña
              </label>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-500">
                <Icon name="lock" size={19} />
              </span>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearFieldError("password");
                }}
                placeholder={
                  mode === "login"
                    ? "Ingresa tu contraseña"
                    : "Crea tu contraseña"
                }
                aria-invalid={!!fieldErrors.password || !!fieldErrors.general}
                aria-describedby={
                  fieldErrors.password
                    ? "password-error"
                    : fieldErrors.general
                      ? "auth-error"
                      : mode === "register"
                        ? "password-help"
                        : undefined
                }
                className={`login-focus h-13 w-full rounded-xl border bg-white pl-11 pr-12 text-[15px] text-slate-100 placeholder:text-slate-500 hover:border-slate-500 ${
                  fieldErrors.password || fieldErrors.general
                    ? "border-red-500 ring-1 ring-red-500/30"
                    : "border-slate-600"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="login-focus absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
              >
                <Icon name={showPassword ? "eyeOff" : "eye"} size={20} />
              </button>
            </div>
            <FieldErrorAlert id="password-error" message={fieldErrors.password} />
            {mode === "register" && (
              <p id="password-help" className="mt-1 text-sm text-slate-400">
                Mínimo 8 caracteres, con letras y números.
              </p>
            )}
            {mode === "login" && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={recoverPassword}
                  className="login-focus rounded text-sm font-bold text-indigo-300 underline-offset-4 hover:text-indigo-400 hover:underline"
                >
                  ¿Has olvidado la contraseña?
                </button>
              </div>
            )}

            <div className="min-h-10 pt-2">
              {fieldErrors.general && (
                <p
                  id="auth-error"
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold leading-snug text-red-700"
                >
                  <span
                    className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-red-600 text-[10px] text-[#fff]"
                    aria-hidden="true"
                  >
                    !
                  </span>
                  {fieldErrors.general}
                </p>
              )}
              {notice && !fieldErrors.general && (
                <p
                  role="status"
                  className="rounded-lg bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-300"
                >
                  {notice}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="login-focus mt-2 flex min-h-13 w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-500 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-indigo-400 active:scale-[.99] disabled:cursor-not-allowed disabled:bg-indigo-400 disabled:opacity-80"
            >
              {loading ? (
                <>
                  <span
                    className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    aria-hidden="true"
                  />
                  {mode === "login" ? "Autenticando..." : "Creando tu cuenta..."}
                </>
              ) : mode === "login" ? (
                "Iniciar sesión"
              ) : (
                "Crear cuenta"
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            {mode === "login" ? "¿Necesitas una cuenta?" : "¿Ya tienes una cuenta?"}{" "}
            <button
              type="button"
              onClick={switchMode}
              className="login-focus rounded font-bold text-indigo-300 underline-offset-4 hover:text-indigo-400 hover:underline"
            >
              {mode === "login" ? "Regístrate aquí" : "Inicia sesión"}
            </button>
          </p>
        </section>

        <p className="mt-6 text-center text-sm leading-relaxed text-slate-500">
          {mode === "login"
            ? "Al continuar, aceptas los términos de uso y la política de privacidad de Aulix."
            : "Al crear tu cuenta, aceptas los términos de uso y la política de privacidad de Aulix."}
        </p>
      </main>
    </div>
  );
}

function CompleteUsernamePage({
  user,
  token,
  onProfileUpdated,
  onLogout,
  navigateTo,
}: {
  user: UserProfile;
  token: string;
  onProfileUpdated: (profile: UserProfile) => void;
  onLogout: () => void;
  navigateTo: (path: string) => void;
}) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [availableNotice, setAvailableNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const initials =
    `${user.firstName.charAt(0)}${user.lastName.charAt(0) || "G"}`.toUpperCase() || "AU";
  const resolvedAvatar = initials;

  const verifyUsernameOnBlur = async () => {
    const trimmed = username.trim();
    if (!trimmed) return;
    try {
      const check = await checkUsernameAvailabilityApi(trimmed, user.uid);
      if (!check.available) {
        setError(
          check.message || "Este nombre de usuario ya está ocupado. Elige otro diferente."
        );
        setAvailableNotice("");
      } else {
        setError("");
        setAvailableNotice("¡Nombre de usuario disponible!");
      }
    } catch (err) {
      if (err instanceof ApiFieldError) {
        setError(err.message);
        setAvailableNotice("");
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setAvailableNotice("");

    const trimmed = username.trim();
    if (!trimmed) {
      setError("Debes elegir un nombre de usuario antes de entrar a tu panel.");
      return;
    }
    if (trimmed.length < 3 || trimmed.length > 20) {
      setError("El nombre de usuario debe tener entre 3 y 20 caracteres.");
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
      setError(
        "Usa solo letras, números, puntos (.), guiones (-) o guiones bajos (_), sin espacios."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await assignUniqueUsernameApi(token, {
        username: trimmed,
        avatar: resolvedAvatar,
      });
      if (res.data) {
        onProfileUpdated(res.data);
        navigateTo("/dashboard");
      }
    } catch (err) {
      if (err instanceof ApiFieldError) {
        setError(err.message);
      } else {
        setError("No se pudo guardar el nombre de usuario. Inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-8 text-slate-100 selection:bg-indigo-500/40 sm:px-6 sm:py-10">
      <div className="pointer-events-none absolute left-[-8rem] top-[20%] size-80 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-9rem] right-[-5rem] size-96 rounded-full bg-[#bcd2ff]/45 blur-3xl" />

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="relative mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-lg flex-col justify-center focus:outline-none"
      >
        <section className="rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6 shadow-2xl shadow-black/10 sm:p-8">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-indigo-500 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25">
              {resolvedAvatar}
            </span>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.18em] text-indigo-400">
              Configura tu perfil
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Elige tu nombre de usuario
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              ¡Hola, <strong className="text-slate-200">{user.firstName}</strong>! Para
              identificarte en las salas de estudio, elige un nombre de usuario único antes de
              continuar.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-5">
              <label
                htmlFor="google-username-input"
                className="mb-2 block text-sm font-bold text-slate-200"
              >
                Nombre de usuario
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-500">
                  <Icon name="user" size={19} />
                </span>
                <input
                  id="google-username-input"
                  type="text"
                  autoFocus
                  required
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError("");
                    if (availableNotice) setAvailableNotice("");
                  }}
                  onBlur={verifyUsernameOnBlur}
                  placeholder="Ej. camila.rojas"
                  aria-invalid={!!error}
                  aria-describedby={error ? "google-username-error" : "google-username-help"}
                  className={`login-focus h-13 w-full rounded-xl border bg-white pl-11 pr-4 text-[15px] text-slate-100 placeholder:text-slate-500 ${
                    error ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600"
                  }`}
                />
              </div>
              <p id="google-username-help" className="mt-1.5 text-xs text-slate-400">
                Utiliza solo números, letras, guiones o puntos.
              </p>
              {availableNotice && !error && (
                <p
                  role="status"
                  className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-300"
                >
                  <Icon name="check" size={15} /> {availableNotice}
                </p>
              )}
              <FieldErrorAlert id="google-username-error" message={error} />
            </div>

            <div className="mb-6" />

            <button
              type="submit"
              disabled={loading}
              className="login-focus flex min-h-13 w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-500 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-indigo-400 disabled:opacity-70"
            >
              {loading ? (
                <>
                  <span
                    className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    aria-hidden="true"
                  />
                  Guardando tu nombre de usuario...
                </>
              ) : (
                <>
                  Guardar y entrar al panel <Icon name="arrow" size={18} />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={onLogout}
              className="login-focus rounded text-xs font-bold text-slate-400 underline-offset-4 hover:text-indigo-300 hover:underline"
            >
              Cancelar y usar otra cuenta
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

function PostLoginHeader({
  currentPath,
  user,
  navigateTo,
  onLogout,
}: {
  currentPath: "/dashboard" | "/sala" | "/perfil" | "/ayuda" | "/firestore";
  user: UserProfile;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeMenu = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const fullName = `${user.firstName} ${user.lastName}`.trim() || "Estudiante";
  const avatarBadge =
    user.avatar ||
    `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() ||
    "AU";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/85 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[72px] max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:px-6 lg:flex-nowrap lg:py-0 lg:px-8">
        <a
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            navigateTo("/dashboard");
          }}
          className="button-focus flex items-center gap-3 rounded-lg"
          aria-label="Aulix, ir al panel principal"
        >
          <img src="/logo.png" alt="" aria-hidden="true" className="size-9 rounded-xl" />
          <span className="text-lg font-extrabold tracking-tight text-white">Aulix</span>
        </a>

        <div className="contents lg:flex lg:items-center lg:gap-4">
          <nav aria-label="Navegación privada" className="order-last flex w-full items-center gap-1 overflow-x-auto pb-1 lg:order-none lg:w-auto lg:pb-0">
            {[
              { path: "/dashboard", label: "Panel" },
              { path: "/sala", label: "Sala" },
              { path: "/perfil", label: "Perfil" },
              { path: "/ayuda", label: "Ayuda" },
              { path: "/firestore", label: "Estado técnico" },
            ].map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(item.path);
                }}
                aria-current={currentPath === item.path ? "page" : undefined}
                className={`button-focus inline-flex w-auto shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-bold transition sm:px-3 lg:w-32 ${
                  currentPath === item.path
                    ? "bg-indigo-500 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((open) => !open)}
              className="button-focus flex items-center gap-2 rounded-xl p-1 transition hover:bg-slate-800"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Menú de cuenta de ${fullName}`}
            >
              <AvatarBadge avatar={user.avatar} initials={avatarBadge} className="size-10 rounded-xl text-sm shadow-lg shadow-indigo-950" />
              <Icon name="chevron" size={15} />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-14 w-60 rounded-xl border border-slate-700 bg-slate-800 p-1.5 shadow-2xl shadow-black/40"
              >
                <div className="border-b border-slate-700 px-3 py-2.5">
                  <p className="text-sm font-semibold text-white">{fullName}</p>
                  {user.username && (
                    <p className="text-xs font-bold text-indigo-300">@{user.username}</p>
                  )}
                  <p className="truncate text-xs text-slate-400">{user.email}</p>
                </div>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="button-focus mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-red-600 transition hover:bg-red-50 hover:text-red-700"
                >
                  <Icon name="logout" size={17} /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Se intenta el método alternativo
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function CopyIdButton({ id }: { id: string }) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    const ok = await copyText(id);
    setFailed(!ok);
    setMessage(ok ? "ID copiado." : "No pudimos copiar el ID. Cópialo manualmente.");
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setMessage(""), 4000);
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copiar ID ${id}`}
        className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 bg-white px-4 py-2 text-sm font-bold text-slate-100 hover:border-slate-500"
      >
        <UiIcon name="copy" />
        Copiar ID
      </button>
      <span
        role="status"
        aria-live="polite"
        className={`text-sm font-bold ${failed ? "text-red-700" : "text-emerald-700"}`}
      >
        {message}
      </span>
    </span>
  );
}

function RoomRoleBadge({ role }: { role: Room["role"] }) {
  return (
    <span className="inline-block rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-[#064e3b]">
      {role === "host" ? "Anfitrión" : "Participante"}
    </span>
  );
}

function DashboardPage({
  user,
  token,
  navigateTo,
  onLogout,
}: {
  user: UserProfile;
  token: string;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsStatus, setRoomsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [flash, setFlash] = useState(() => {
    try {
      const text = sessionStorage.getItem(DASHBOARD_FLASH_KEY) || "";
      sessionStorage.removeItem(DASHBOARD_FLASH_KEY);
      return text;
    } catch {
      return "";
    }
  });
  useEffect(() => {
    if (!flash) return undefined;
    const timer = window.setTimeout(() => setFlash(""), 6000);
    return () => window.clearTimeout(timer);
  }, [flash]);
  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;

  useEffect(() => {
    let active = true;
    setRoomsStatus("loading");
    fetchRoomsApi(token)
      .then((list) => {
        if (!active) return;
        setRooms(list);
        setRoomsStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiFieldError && err.status === 401) {
          logoutRef.current();
          return;
        }
        setRoomsStatus("error");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  const fullName = `${user.firstName} ${user.lastName}`.trim() || "Estudiante";
  const avatarBadge =
    user.avatar ||
    `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() ||
    "AU";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-indigo-500/40">
      <PostLoginHeader
        currentPath="/dashboard"
        user={user}
        navigateTo={navigateTo}
        onLogout={onLogout}
      />

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 pb-16 pt-9 focus:outline-none sm:px-6 lg:px-8 lg:pt-12"
      >
        <section
          aria-labelledby="welcome-heading"
          className="mb-8 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6 shadow-2xl shadow-black/10 sm:p-8"
        >
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <AvatarBadge avatar={user.avatar} initials={avatarBadge} className="size-14 rounded-2xl text-lg font-extrabold shadow-lg shadow-indigo-500/25" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-400">
                  Panel principal
                </p>
                <h1
                  id="welcome-heading"
                  className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                >
                  ¡Bienvenido, {fullName}!
                </h1>
              </div>
            </div>
          </div>
        </section>

        <div role="status" aria-live="polite">
          {flash && (
            <p className="mb-6 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-[#064e3b]">{flash}</p>
          )}
        </div>

        <section aria-labelledby="rooms-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-indigo-400">
                <Icon name="grid" size={18} />
                <span className="text-xs font-bold uppercase tracking-[.16em]">
                  Tu espacio de estudio
                </span>
              </div>
              <h2
                id="rooms-title"
                className="mt-1.5 text-xl font-extrabold tracking-tight text-white sm:text-2xl"
              >
                Mis salas de estudio
              </h2>
            </div>
            {roomsStatus === "ready" && rooms.length > 0 && (
              <button
                type="button"
                onClick={() => navigateTo("/sala")}
                className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
              >
                Crear sala
              </button>
            )}
          </div>

          {roomsStatus === "loading" && (
            <div role="status" aria-busy="true">
              <span className="sr-only">Cargando tus salas...</span>
              <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
                {[0, 1].map((item) => (
                  <div key={item} className="h-40 animate-pulse rounded-3xl bg-slate-800" />
                ))}
              </div>
            </div>
          )}

          {roomsStatus === "error" && (
            <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/45 px-6 py-14 text-center">
              <p role="alert" className="text-lg font-bold text-red-700">
                No pudimos cargar tus salas. Reintenta.
              </p>
              <button
                type="button"
                onClick={() => setReloadKey((value) => value + 1)}
                className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60 mt-5"
              >
                Reintentar
              </button>
            </div>
          )}

          {roomsStatus === "ready" && rooms.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/45 px-6 py-16 text-center">
              <div className="mx-auto mb-5 grid size-20 place-items-center rounded-full bg-slate-800 text-indigo-300">
                <Icon name="book" size={34} />
              </div>
              <h3 className="text-xl font-bold text-white">Aún no tienes salas registradas</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400">
                Tu cuenta está activa y lista. Aquí aparecerán tus salones de estudio colaborativo.
              </p>
              <button
                type="button"
                onClick={() => navigateTo("/sala")}
                className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60 mt-6"
              >
                Crear sala
              </button>
            </div>
          )}

          {roomsStatus === "ready" && rooms.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {rooms.map((room) => (
                <li
                  key={room.id}
                  className="flex flex-col gap-4 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="min-w-0 break-words text-lg font-bold text-white">{room.name}</h3>
                    <RoomRoleBadge role={room.role} />
                  </div>
                  <p className="text-sm text-slate-400">
                    ID de la sala: <strong className="text-white">{room.id}</strong>
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo(`/sala/${room.id}`)}
                      aria-label={`Abrir sala ${room.name}`}
                      className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
                    >
                      Abrir sala
                    </button>
                    <CopyIdButton id={room.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

function ProfilePage({
  user,
  token,
  navigateTo,
  onLogout,
  onProfileUpdated,
  onAccountDeleted,
}: {
  user: UserProfile;
  token: string;
  navigateTo: (path: string) => void;
  onLogout: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onAccountDeleted: () => void;
}) {
  const currentChoice =
    AVATAR_OPTIONS.find((item) => item.id !== "INI" && item.id === user.avatar)?.id || "INI";
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [username, setUsername] = useState(user.username || "");
  const [email, setEmail] = useState(user.email);
  const [choice, setChoice] = useState(currentChoice);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const initials =
    `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "AU";
  const selectedAvatar = choice === "INI" ? initials : choice;
  const emailLocked = user.provider === "google";

  const clearError = (field: keyof FieldErrors) => {
    setSaved("");
    setFieldErrors((prev) => ({ ...prev, [field]: undefined, general: undefined }));
  };

  const handleCancel = () => {
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setUsername(user.username || "");
    setEmail(user.email);
    setChoice(currentChoice);
    setFieldErrors({});
    setSaved("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaved("");

    const errors: FieldErrors = {};
    if (!firstName.trim()) errors.firstName = "Por favor ingresa tus nombres.";
    if (!lastName.trim()) errors.lastName = "Por favor ingresa tus apellidos.";
    if (!username.trim()) errors.username = "Escribe un nombre de usuario para identificarte en las salas.";
    if (!emailLocked && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Escribe un correo válido (ejemplo: ejemplo@correo.com).";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const changed: string[] = [];
    const nameChanged = firstName.trim() !== user.firstName;
    const lastNameChanged = lastName.trim() !== user.lastName;
    if (nameChanged) changed.push("el nombre");
    if (lastNameChanged) changed.push("el apellido");
    if (username.trim() !== (user.username || "")) changed.push("el usuario");
    if (!emailLocked && email.trim().toLowerCase() !== user.email.toLowerCase()) {
      changed.push("el correo");
    }
    if (selectedAvatar !== user.avatar) changed.push("el avatar");

    if (changed.length === 0) {
      setFieldErrors({});
      setSaved("No hay cambios por guardar.");
      return;
    }

    const changedText =
      changed.length === 1
        ? changed[0]
        : `${changed.slice(0, -1).join(", ")} y ${changed[changed.length - 1]}`;

    setFieldErrors({});
    setSaving(true);
    try {
      const res = await updateProfileApi(token, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        email: email.trim(),
        avatar: selectedAvatar,
      });
      if (res.data) {
        onProfileUpdated(res.data);
        setUsername(res.data.username || "");
        setEmail(res.data.email);
        setSaved(`Se ha cambiado ${changedText} con éxito.`);
      }
    } catch (err) {
      if (
        err instanceof ApiFieldError &&
        err.field &&
        ["firstName", "lastName", "username", "email"].includes(err.field)
      ) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setFieldErrors({
          general:
            err instanceof ApiFieldError
              ? err.message
              : "No pudimos guardar los cambios. Revisa tu conexión e inténtalo de nuevo.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleteError("");
    setDeleting(true);
    try {
      await deleteAccountApi(token);
      onAccountDeleted();
    } catch {
      setDeleteError("No pudimos eliminar tu cuenta. Inténtalo de nuevo.");
      setDeleting(false);
    }
  };

  const inputClass = (hasError?: string) =>
    `login-focus h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-slate-100 placeholder:text-slate-500 ${
      hasError ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600 hover:border-slate-500"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <PostLoginHeader
        currentPath="/perfil"
        user={user}
        navigateTo={navigateTo}
        onLogout={onLogout}
      />
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-9 focus:outline-none sm:px-6 lg:pt-12"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Mi perfil</h1>

        <form
          onSubmit={handleSubmit}
          noValidate
          aria-labelledby="editar-titulo"
          className="mt-6 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6"
        >
          <h2 id="editar-titulo" className="sr-only">
            Edita tus datos
          </h2>

          <div role="status" aria-live="polite" className="empty:hidden">
            {saved && (
              <p className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-bold text-[#064e3b]">
                {saved}
              </p>
            )}
          </div>
          <FieldErrorAlert id="perfil-general-error" message={fieldErrors.general} />

          <div className="mt-4 flex flex-wrap items-center gap-5">
            <AvatarBadge
              avatar={selectedAvatar}
              initials={initials}
              className="size-20 shrink-0 rounded-full text-2xl font-extrabold"
            />
            <div className="min-w-0 flex-1">
              <AvatarPicker
                value={choice}
                initials={initials}
                legend="Avatar"
                onChange={(id) => {
                  setChoice(id);
                  setSaved("");
                }}
              />
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="perfil-firstName" className="mb-1.5 block text-sm font-bold text-slate-200">
                Nombres
              </label>
              <input
                id="perfil-firstName"
                type="text"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  clearError("firstName");
                }}
                aria-invalid={!!fieldErrors.firstName}
                aria-describedby={fieldErrors.firstName ? "perfil-firstName-error" : undefined}
                className={inputClass(fieldErrors.firstName)}
              />
              <FieldErrorAlert id="perfil-firstName-error" message={fieldErrors.firstName} />
            </div>
            <div>
              <label htmlFor="perfil-lastName" className="mb-1.5 block text-sm font-bold text-slate-200">
                Apellidos
              </label>
              <input
                id="perfil-lastName"
                type="text"
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  clearError("lastName");
                }}
                aria-invalid={!!fieldErrors.lastName}
                aria-describedby={fieldErrors.lastName ? "perfil-lastName-error" : undefined}
                className={inputClass(fieldErrors.lastName)}
              />
              <FieldErrorAlert id="perfil-lastName-error" message={fieldErrors.lastName} />
            </div>
            <div>
              <label htmlFor="perfil-username" className="mb-1.5 block text-sm font-bold text-slate-200">
                Nombre de usuario
              </label>
              <input
                id="perfil-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearError("username");
                }}
                aria-invalid={!!fieldErrors.username}
                aria-describedby={fieldErrors.username ? "perfil-username-error" : undefined}
                className={inputClass(fieldErrors.username)}
              />
              <FieldErrorAlert id="perfil-username-error" message={fieldErrors.username} />
            </div>
            <div>
              <label htmlFor="perfil-email" className="mb-1.5 block text-sm font-bold text-slate-200">
                Correo
              </label>
              <input
                id="perfil-email"
                type="email"
                autoComplete="email"
                value={email}
                disabled={emailLocked}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError("email");
                }}
                aria-invalid={!!fieldErrors.email}
                aria-describedby={
                  fieldErrors.email ? "perfil-email-error" : emailLocked ? "perfil-email-help" : undefined
                }
                className={`${inputClass(fieldErrors.email)} disabled:cursor-not-allowed disabled:opacity-70`}
              />
              {emailLocked && (
                <p id="perfil-email-help" className="mt-1 text-sm text-slate-400">
                  Tu correo viene de Google y no se puede cambiar aquí.
                </p>
              )}
              <FieldErrorAlert id="perfil-email-error" message={fieldErrors.email} />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
            >
              {saving ? (
                <span className="inline-flex items-center gap-2">
                  <span
                    className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    aria-hidden="true"
                  />
                  Cargando...
                </span>
              ) : (
                "Guardar cambios"
              )}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving}
              className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </form>

        <section
          aria-labelledby="eliminar-titulo"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6"
        >
          <div className="min-w-0">
            <h2 id="eliminar-titulo" className="text-lg font-bold text-white">
              Eliminar cuenta
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Esta acción eliminará de forma permanente tu perfil y tus salas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteError("");
              setDeleteOpen(true);
            }}
            className="button-focus min-h-[44px] rounded-xl border border-red-700 bg-white px-5 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50"
          >
            Eliminar cuenta
          </button>
        </section>
      </main>

      {deleteOpen && (
        <DeleteAccountDialog
          loading={deleting}
          error={deleteError}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}

function DeleteAccountDialog({
  loading,
  error,
  onCancel,
  onConfirm,
}: {
  loading: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const loadingRef = useRef(loading);
  loadingRef.current = loading;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => {
      previous?.focus();
    };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!loadingRef.current) onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
      "button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])"
    );
    if (!focusables || focusables.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#0b1b3a]/60 px-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="eliminar-dialogo-titulo"
        aria-describedby="eliminar-dialogo-texto"
        onKeyDown={handleKeyDown}
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="eliminar-dialogo-titulo" className="text-xl font-extrabold text-white">
          ¿Eliminar tu cuenta?
        </h2>
        <p id="eliminar-dialogo-texto" className="mt-3 text-sm leading-relaxed text-slate-400">
          Se borrarán tu perfil y tus salas, y tu nombre de usuario quedará libre. Esta acción no se
          puede deshacer.
        </p>

        <div aria-live="assertive">
          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="button-focus min-h-[44px] rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-[#fff] hover:bg-red-800 disabled:opacity-70"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <span
                  className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  aria-hidden="true"
                />
                Eliminando...
              </span>
            ) : (
              "Sí, eliminar mi cuenta"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

const ROOM_ID_FORMAT = /^AUL-[A-Z0-9]{4}$/;

function JoinRoomCard({
  token,
  navigateTo,
  onLogout,
}: {
  token: string;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [id, setId] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const clean = id.trim().toUpperCase();
    setGeneralError("");
    if (!clean) {
      setFieldError("Escribe el ID de la sala.");
      inputRef.current?.focus();
      return;
    }
    if (!ROOM_ID_FORMAT.test(clean)) {
      setFieldError("El ID no es válido. Debe verse así: AUL-7X4Q.");
      inputRef.current?.focus();
      return;
    }
    setFieldError("");
    setLoading(true);
    try {
      const room = await fetchRoomApi(token, clean);
      navigateTo(`/sala/${room.id}`);
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiFieldError && err.status === 401) {
        onLogout();
        return;
      }
      if (err instanceof ApiFieldError && err.status === 404) {
        setGeneralError("No encontramos esa sala. Revisa el ID e inténtalo de nuevo.");
        return;
      }
      setGeneralError("No pudimos comprobar la sala. Inténtalo de nuevo.");
    }
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby="unirse-sala-titulo"
      className="flex flex-col rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6 sm:p-8"
    >
      <h2 id="unirse-sala-titulo" className="text-xl font-bold text-white">
        Unirme a una sala
      </h2>
      <p className="mt-1 text-sm text-slate-400">
        Pega el ID que te compartió el anfitrión. Se ve así: AUL-7X4Q.
      </p>

      <div aria-live="assertive">
        {generalError && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
            {generalError}
          </p>
        )}
      </div>

      <label htmlFor="join-room-id" className="mt-5 block text-sm font-bold text-white">
        ID de la sala
      </label>
      <input
        id="join-room-id"
        ref={inputRef}
        type="text"
        value={id}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="AUL-7X4Q"
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={fieldError ? "join-room-hint join-room-error" : "join-room-hint"}
        onChange={(event) => {
          setId(event.target.value);
          if (fieldError) setFieldError("");
          if (generalError) setGeneralError("");
        }}
        className={`login-focus mt-2 h-12 w-full rounded-xl border bg-white px-4 text-[15px] uppercase text-slate-100 placeholder:normal-case placeholder:text-slate-500 ${
          fieldError ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600 hover:border-slate-500"
        }`}
      />
      <p id="join-room-hint" className="mt-2 text-sm text-slate-400">
        Empieza con AUL- y tiene 4 letras o números.
      </p>
      <div id="join-room-error" role="alert">
        {fieldError && <p className="mt-2 text-sm font-semibold text-red-700">{fieldError}</p>}
      </div>

      <div className="mt-auto pt-6">
        <button
          type="submit"
          disabled={loading}
          className="button-focus min-h-[44px] min-w-[9rem] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
        >
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <span
                className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                aria-hidden="true"
              />
              Entrando...
            </span>
          ) : (
            "Unirme"
          )}
        </button>
      </div>
    </form>
  );
}

function SalaPage({
  user,
  token,
  navigateTo,
  onLogout,
}: {
  user: UserProfile;
  token: string;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const clean = name.replace(/\s+/g, " ").trim();
    setGeneralError("");
    if (clean.length < 3 || clean.length > 40) {
      setFieldError("Escribe un nombre de entre 3 y 40 caracteres.");
      inputRef.current?.focus();
      return;
    }
    setFieldError("");
    setLoading(true);
    try {
      const room = await createRoomApi(token, clean);
      navigateTo(`/sala/${room.id}`);
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiFieldError && err.status === 401) {
        onLogout();
        return;
      }
      if (err instanceof ApiFieldError && err.status === 400 && err.field === "name") {
        setFieldError(err.message);
        inputRef.current?.focus();
        return;
      }
      setGeneralError("No pudimos crear la sala. Inténtalo de nuevo.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <PostLoginHeader
        currentPath="/sala"
        user={user}
        navigateTo={navigateTo}
        onLogout={onLogout}
      />
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-9 focus:outline-none sm:px-6 lg:pt-12"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Sala</h1>

        <div className="mt-6 grid items-stretch gap-6 lg:grid-cols-2">
        <form
          noValidate
          onSubmit={handleSubmit}
          aria-labelledby="nueva-sala-titulo"
          className="flex flex-col rounded-3xl border border-slate-700/80 bg-slate-800/90 p-6 sm:p-8"
        >
          <h2 id="nueva-sala-titulo" className="text-xl font-bold text-white">
            Nueva sala de estudio
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Asigna un nombre claro para que todos puedan reconocerla.
          </p>

          <div aria-live="assertive">
            {generalError && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">
                {generalError}
              </p>
            )}
          </div>

          <label htmlFor="room-name" className="mt-5 block text-sm font-bold text-white">
            Nombre de la sala
          </label>
          <input
            id="room-name"
            ref={inputRef}
            type="text"
            value={name}
            autoComplete="off"
            placeholder="Ej. Repaso de cálculo"
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? "room-name-hint room-name-error" : "room-name-hint"}
            onChange={(event) => {
              setName(event.target.value);
              if (fieldError) setFieldError("");
            }}
            className={`login-focus mt-2 h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-slate-100 placeholder:text-slate-500 ${
              fieldError ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600 hover:border-slate-500"
            }`}
          />
          <p id="room-name-hint" className="mt-2 text-sm text-slate-400">
            Escribe entre 3 y 40 caracteres.
          </p>
          <div id="room-name-error" role="alert">
            {fieldError && <p className="mt-1 text-sm font-semibold text-red-700">{fieldError}</p>}
          </div>

          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            <button type="submit" disabled={loading} className="button-focus min-h-[44px] min-w-[9rem] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span
                    className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    aria-hidden="true"
                  />
                  Cargando...
                </span>
              ) : (
                "Crear sala"
              )}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => navigateTo("/dashboard")}
              className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </form>

        <JoinRoomCard token={token} navigateTo={navigateTo} onLogout={onLogout} />
        </div>
      </main>
    </div>
  );
}

const MAX_CHAT_LENGTH = 1000;

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
}

function ChatPanel({
  roomId,
  messages,
  currentUid,
  connected,
  notice,
  historyStatus,
  hasMore,
  loadingOlder,
  onLoadOlder,
  onRetryHistory,
  onSend,
  embedded = false,
}: {
  embedded?: boolean;
  roomId: string;
  messages: ChatMessage[];
  currentUid: string;
  connected: boolean;
  notice: string;
  historyStatus: HistoryStatus;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onRetryHistory: () => void;
  onSend: (content: string) => Promise<SendResult>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const atBottomRef = useRef(true);
  const prevLastIdRef = useRef<string | undefined>(undefined);
  const prependRef = useRef<number | null>(null);
  const [live, setLive] = useState(false);

  const scrollToBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (atBottomRef.current) setUnread(0);
  };

  // Mensaje nuevo al final: si estás abajo (o es tuyo) baja solo; si estás leyendo arriba, avisa sin moverte.
  // Los mensajes anteriores que se cargan arriba no cuentan como nuevos y no mueven tu lectura.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (prependRef.current !== null && el) {
      el.scrollTop += el.scrollHeight - prependRef.current;
      prependRef.current = null;
    }
    const lastId = messages[messages.length - 1]?.id;
    if (!lastId || lastId === prevLastIdRef.current) return;
    const prevIndex = messages.findIndex((m) => m.id === prevLastIdRef.current);
    const added = prevIndex === -1 ? messages.length : messages.length - 1 - prevIndex;
    prevLastIdRef.current = lastId;
    const last = messages[messages.length - 1];
    if (atBottomRef.current || last.senderUid === currentUid) {
      scrollToBottom();
      setUnread(0);
    } else {
      setUnread((value) => value + added);
    }
  }, [messages, currentUid]);

  // El lector de pantalla solo anuncia los mensajes que llegan en vivo, no el historial completo.
  useEffect(() => {
    if (historyStatus === "ready" && !loadingOlder) {
      const timer = window.setTimeout(() => setLive(true), 800);
      return () => window.clearTimeout(timer);
    }
    setLive(false);
    return undefined;
  }, [historyStatus, loadingOlder]);

  const handleLoadOlder = () => {
    prependRef.current = listRef.current ? listRef.current.scrollHeight : null;
    onLoadOlder();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const content = text.trim();
    if (!content) {
      setError("Escribe un mensaje antes de enviarlo.");
      inputRef.current?.focus();
      return;
    }
    if (content.length > MAX_CHAT_LENGTH) {
      setError(`El mensaje es muy largo. Máximo ${MAX_CHAT_LENGTH} caracteres.`);
      inputRef.current?.focus();
      return;
    }
    setError("");
    setSending(true);
    const result = await onSend(content);
    setSending(false);
    if (result.ok) {
      setText("");
      setFailed(false);
      inputRef.current?.focus();
    } else {
      setFailed(true);
      setError(result.error || "No pudimos enviar tu mensaje. Inténtalo de nuevo.");
    }
  };

  return (
    <section
      aria-labelledby="chat-titulo"
      className={embedded ? "flex h-full min-h-0 flex-col" : "rounded-3xl border border-slate-700/80 bg-slate-800/90 p-4 sm:p-6"}
    >
      {!embedded && (
        <h2 id="chat-titulo" className="flex items-center gap-3 text-lg font-bold text-white">
          <IconChip name="chat" />
          Chat de la sala
        </h2>
      )}

      <div className={`relative ${embedded ? "min-h-0 flex-1" : "mt-3"}`}>
        <div
          ref={listRef}
          onScroll={handleScroll}
          role="log"
          aria-live={live ? "polite" : "off"}
          aria-relevant="additions"
          aria-label="Mensajes de la sala"
          tabIndex={0}
          className={`button-focus overflow-y-auto rounded-2xl bg-white p-3 sm:p-4 ${embedded ? "h-full" : "h-[420px]"}`}
        >
          <ul className="h-full space-y-3">
          {historyStatus === "loading" && (
            <li role="status" className="grid h-full place-items-center text-center text-sm font-semibold text-slate-400">
              <span className="flex items-center gap-3">
                <span className="size-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-500" aria-hidden="true" />
                Cargando mensajes...
              </span>
            </li>
          )}
          {historyStatus === "error" && (
            <li className="grid h-full place-items-center text-center">
              <div>
                <p role="alert" className="text-base font-bold text-red-700">
                  No pudimos cargar los mensajes. Reintenta.
                </p>
                <button
                  type="button"
                  onClick={onRetryHistory}
                  className="button-focus mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400"
                >
                  <UiIcon name="refresh" />
                  Reintentar
                </button>
              </div>
            </li>
          )}
          {historyStatus === "ready" && hasMore && (
            <li className="text-center">
              <button
                type="button"
                onClick={handleLoadOlder}
                disabled={loadingOlder}
                className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
              >
                {loadingOlder ? "Cargando mensajes anteriores..." : "Cargar mensajes anteriores"}
              </button>
            </li>
          )}
          {historyStatus === "ready" && messages.length === 0 && (
            <li className="grid h-full place-items-center text-center">
              <div>
                <EmptyChatIllustration />
                <p className="mt-2 text-base font-bold text-white">Aún no hay mensajes. Escribe el primero.</p>
                <p className="mt-1 text-sm text-slate-400">
                  Comparte el ID <strong className="text-white">{roomId}</strong> para invitar a tus compañeros.
                </p>
              </div>
            </li>
          )}
          {messages.map((m) => {
            const mine = m.senderUid === currentUid;
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                    mine ? "bg-indigo-500 text-white" : "bg-slate-900 text-slate-100"
                  }`}
                >
                  <p className="text-xs font-bold">
                    {mine ? "Tú" : m.senderName}
                    <span aria-hidden="true"> · </span>
                    <time dateTime={m.createdAt} className="font-semibold">
                      {formatMessageTime(m.createdAt)}
                    </time>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.content}</p>
                </div>
              </li>
            );
          })}
          </ul>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => {
              scrollToBottom();
              setUnread(0);
              atBottomRef.current = true;
            }}
            className="button-focus absolute bottom-3 left-1/2 min-h-[44px] -translate-x-1/2 rounded-full bg-indigo-500 px-5 py-2 text-sm font-bold text-white shadow-lg hover:bg-indigo-400"
          >
            Mensajes nuevos ↓
          </button>
        )}
      </div>

      <p aria-hidden="true" className="mt-2 min-h-[1.25rem] text-sm font-semibold text-indigo-400">
        {notice}
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-1">
        <label htmlFor="chat-input" className="sr-only">
          Escribe un mensaje
        </label>
        <div className="flex flex-wrap gap-3 sm:flex-nowrap">
          <input
            id="chat-input"
            ref={inputRef}
            type="text"
            value={text}
            autoComplete="off"
            placeholder="Escribe un mensaje"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "chat-error" : undefined}
            onChange={(event) => {
              setText(event.target.value);
              if (error) setError("");
              if (failed) setFailed(false);
            }}
            className={`login-focus h-12 min-w-0 flex-1 rounded-xl border bg-white px-4 text-[15px] text-slate-100 placeholder:text-slate-500 ${
              error ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600 hover:border-slate-500"
            }`}
          />
          <button
            type="submit"
            disabled={sending || !connected}
            className="button-focus inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            <UiIcon name={failed ? "refresh" : "send"} />
            {sending ? "Enviando..." : failed ? "Reintentar" : "Enviar"}
          </button>
        </div>
        <div id="chat-error" role="alert">
          {error && <p className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
        </div>
      </form>
    </section>
  );
}

function DialogFrame({
  titleId,
  descId,
  busy,
  onClose,
  initialFocus,
  children,
}: {
  titleId: string;
  descId?: string;
  busy?: boolean;
  onClose: () => void;
  initialFocus: React.RefObject<HTMLElement>;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    initialFocus.current?.focus();
    return () => {
      previous?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!busyRef.current) onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
      "button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])"
    );
    if (!focusables || focusables.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#0b1b3a]/60 px-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onKeyDown={handleKeyDown}
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
      >
        {children}
      </div>
    </div>
  );
}

function EditRoomDialog({
  currentName,
  token,
  roomId,
  onClose,
  onSaved,
  onLogout,
}: {
  currentName: string;
  token: string;
  roomId: string;
  onClose: () => void;
  onSaved: (room: Room) => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(currentName);
  const [fieldError, setFieldError] = useState("");
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const clean = name.replace(/\s+/g, " ").trim();
    setGeneralError("");
    if (clean.length < 3 || clean.length > 40) {
      setFieldError("Escribe un nombre de entre 3 y 40 caracteres.");
      inputRef.current?.focus();
      return;
    }
    setFieldError("");
    setLoading(true);
    try {
      const room = await updateRoomApi(token, roomId, clean);
      onSaved(room);
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiFieldError && err.status === 401) {
        onLogout();
        return;
      }
      if (err instanceof ApiFieldError && err.status === 400 && err.field === "name") {
        setFieldError(err.message);
        inputRef.current?.focus();
        return;
      }
      if (err instanceof ApiFieldError && (err.status === 403 || err.status === 404)) {
        setGeneralError(err.message);
        return;
      }
      setGeneralError("No pudimos guardar el nombre. Inténtalo de nuevo.");
    }
  };

  return (
    <DialogFrame titleId="editar-sala-titulo" busy={loading} onClose={onClose} initialFocus={inputRef}>
      <form noValidate onSubmit={handleSubmit}>
        <h2 id="editar-sala-titulo" className="text-xl font-extrabold text-white">
          Editar nombre de la sala
        </h2>
        <div aria-live="assertive">
          {generalError && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{generalError}</p>
          )}
        </div>
        <label htmlFor="edit-room-name" className="mt-4 block text-sm font-bold text-white">
          Nombre de la sala
        </label>
        <input
          id="edit-room-name"
          ref={inputRef}
          type="text"
          value={name}
          autoComplete="off"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "edit-room-hint edit-room-error" : "edit-room-hint"}
          onChange={(event) => {
            setName(event.target.value);
            if (fieldError) setFieldError("");
          }}
          className={`login-focus mt-2 h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-slate-100 ${
            fieldError ? "border-red-500 ring-1 ring-red-500/30" : "border-slate-600 hover:border-slate-500"
          }`}
        />
        <p id="edit-room-hint" className="mt-2 text-sm text-slate-400">
          Entre 3 y 40 caracteres.
        </p>
        <div id="edit-room-error" role="alert">
          {fieldError && <p className="mt-1 text-sm font-semibold text-red-700">{fieldError}</p>}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

function DeleteRoomDialog({
  loading,
  error,
  onCancel,
  onConfirm,
}: {
  loading: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogFrame
      titleId="eliminar-sala-titulo"
      descId="eliminar-sala-texto"
      busy={loading}
      onClose={onCancel}
      initialFocus={cancelRef}
    >
      <h2 id="eliminar-sala-titulo" className="text-xl font-extrabold text-white">
        ¿Eliminar esta sala?
      </h2>
      <p id="eliminar-sala-texto" className="mt-3 text-sm leading-relaxed text-slate-400">
        Se borrarán la sala y todos sus mensajes. Los participantes saldrán de la sala. Esta acción no se puede
        deshacer.
      </p>
      <div aria-live="assertive">
        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className="button-focus min-h-[44px] rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-[#fff] hover:bg-red-800 disabled:opacity-70"
        >
          {loading ? "Eliminando..." : "Sí, eliminar sala"}
        </button>
      </div>
    </DialogFrame>
  );
}

function LeaveCallDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogFrame
      titleId="salir-llamada-titulo"
      descId="salir-llamada-texto"
      onClose={onStay}
      initialFocus={stayRef}
    >
      <h2 id="salir-llamada-titulo" className="text-xl font-extrabold text-white">
        ¿Salir de la videollamada?
      </h2>
      <p id="salir-llamada-texto" className="mt-3 text-sm leading-relaxed text-slate-400">
        Si cambias de apartado saldrás de la sala y de la videollamada, y se apagarán tu cámara y tu micrófono.
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          ref={stayRef}
          type="button"
          onClick={onStay}
          className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500"
        >
          Quedarme en la sala
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="button-focus min-h-[44px] rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-[#fff] hover:bg-red-800"
        >
          Sí, salir
        </button>
      </div>
    </DialogFrame>
  );
}

function RoomDeletedDialog({ onExit }: { onExit: () => void }) {
  const exitRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogFrame titleId="sala-eliminada-titulo" descId="sala-eliminada-texto" onClose={onExit} initialFocus={exitRef}>
      <h2 id="sala-eliminada-titulo" className="text-xl font-extrabold text-white">
        El anfitrión eliminó esta sala
      </h2>
      <p id="sala-eliminada-texto" className="mt-3 text-sm leading-relaxed text-slate-400">
        La sala y sus mensajes ya no están disponibles. Puedes volver al panel y crear o unirte a otra sala.
      </p>
      <div className="mt-6 flex justify-end">
        <button
          ref={exitRef}
          type="button"
          onClick={onExit}
          className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400"
        >
          Ir al panel
        </button>
      </div>
    </DialogFrame>
  );
}

function RoomPage({
  user,
  token,
  roomId,
  navigateTo,
  onLogout,
}: {
  user: UserProfile;
  token: string;
  roomId: string;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "notfound" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;

  useEffect(() => {
    let active = true;
    setStatus("loading");
    fetchRoomApi(token, roomId)
      .then((data) => {
        if (!active) return;
        setRoom(data);
        setStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiFieldError && err.status === 401) {
          logoutRef.current();
          return;
        }
        setStatus(err instanceof ApiFieldError && err.status === 404 ? "notfound" : "error");
      });
    return () => {
      active = false;
    };
  }, [token, roomId, reloadKey]);

  useEffect(() => {
    if (room) document.title = `${room.name} | Aulix`;
  }, [room]);

  const realtime = useRoomConnection(token, roomId, status === "ready");
  const call = useVideoCall({
    socketRef: realtime.socketRef,
    token,
    roomId,
    selfUid: user.uid,
    connected: realtime.status === "connected",
    enabled: status === "ready",
  });

  // Cambiar de apartado saca de la sala y de la llamada, así que antes se pide confirmación.
  const inCall = call.phase === "active" || call.phase === "joining";
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const guardedNavigate = (path: string) => {
    if (inCall && normalizePath(path) !== normalizePath(`/sala/${roomId}`)) {
      setPendingPath(path);
      return;
    }
    navigateTo(path);
  };
  useEffect(() => {
    if (!inCall) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [inCall]);

  // Un solo nombre por persona en toda la sala: el anfitrión se muestra con su nombre completo, igual que en el encabezado.
  const displayNameOf = (uid: string, fallback: string) =>
    room && uid === room.ownerUid && room.ownerName ? room.ownerName : fallback;
  const namedMessages = realtime.messages.map((m) => ({ ...m, senderName: displayNameOf(m.senderUid, m.senderName) }));

  // Panel lateral (chat o participantes), mensajes sin leer y aviso flotante de mensaje nuevo.
  const [panel, setPanel] = useState<"none" | "chat" | "people">("none");
  const [unreadChat, setUnreadChat] = useState(0);
  const [toast, setToast] = useState<{ id: string; name: string; text: string } | null>(null);
  const lastMsgIdRef = useRef<string | null | undefined>(undefined);
  const panelRef = useRef<HTMLElement>(null);
  const panelReturnFocusRef = useRef<HTMLElement | null>(null);
  const panelRef2 = useRef(panel);
  panelRef2.current = panel;

  // Mensajes nuevos de otras personas: si el chat está cerrado suman al contador y muestran un aviso flotante.
  // El historial que carga al entrar no cuenta como nuevo.
  useEffect(() => {
    if (realtime.historyStatus === "loading") return;
    const last = realtime.messages[realtime.messages.length - 1];
    if (lastMsgIdRef.current === undefined) {
      lastMsgIdRef.current = last ? last.id : null;
      return;
    }
    if (!last || last.id === lastMsgIdRef.current) return;
    const prevIndex = realtime.messages.findIndex((m) => m.id === lastMsgIdRef.current);
    const fresh = (prevIndex === -1 ? realtime.messages : realtime.messages.slice(prevIndex + 1)).filter(
      (m) => m.senderUid !== user.uid,
    );
    lastMsgIdRef.current = last.id;
    if (fresh.length === 0 || panelRef2.current === "chat") return;
    const newest = fresh[fresh.length - 1];
    setUnreadChat((n) => n + fresh.length);
    setToast({ id: newest.id, name: displayNameOf(newest.senderUid, newest.senderName), text: newest.content });
  }, [realtime.messages, realtime.historyStatus, user.uid]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const openPanel = (next: "chat" | "people") => {
    if (panel === "none") panelReturnFocusRef.current = document.activeElement as HTMLElement | null;
    setPanel(next);
    if (next === "chat") {
      setUnreadChat(0);
      setToast(null);
    }
  };
  const closePanel = () => {
    setPanel("none");
    window.setTimeout(() => panelReturnFocusRef.current?.focus(), 0);
  };
  const togglePanel = (which: "chat" | "people") => (panel === which ? closePanel() : openPanel(which));

  // Al abrir el panel, el foco pasa a él (al campo de mensaje en el chat).
  useEffect(() => {
    if (panel === "none") return;
    const t = window.setTimeout(() => {
      const target =
        panel === "chat"
          ? document.getElementById("chat-input")
          : (panelRef.current?.querySelector("button") as HTMLElement | null);
      target?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [panel]);

  const panelButtons = (
    <>
      <PanelButton
        icon="chat"
        label="Chat"
        state={panel === "chat" ? "Abierto" : unreadChat > 0 ? "Nuevos" : "Cerrado"}
        open={panel === "chat"}
        badge={unreadChat}
        ariaLabel={
          panel === "chat"
            ? "Chat abierto. Pulsa para cerrarlo"
            : unreadChat > 0
              ? `Chat cerrado, ${unreadChat} ${unreadChat === 1 ? "mensaje nuevo" : "mensajes nuevos"}. Pulsa para abrirlo`
              : "Chat cerrado. Pulsa para abrirlo"
        }
        onClick={() => togglePanel("chat")}
      />
      <PanelButton
        icon="users"
        label="Personas"
        state={String(realtime.participants.length)}
        open={panel === "people"}
        ariaLabel={`${panel === "people" ? "Lista de participantes abierta" : "Lista de participantes cerrada"}, ${realtime.participants.length} en la sala. Pulsa para ${panel === "people" ? "cerrarla" : "abrirla"}`}
        onClick={() => togglePanel("people")}
      />
    </>
  );

  const [dialog, setDialog] = useState<"none" | "edit" | "delete">("none");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [roomNotice, setRoomNotice] = useState("");
  const noticeTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), []);

  const showRoomNotice = (text: string) => {
    setRoomNotice(text);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setRoomNotice(""), 6000);
  };

  // Un participante ve el nombre nuevo cuando el anfitrión lo cambia.
  useEffect(() => {
    if (realtime.renamedTo === null) return;
    const newName = realtime.renamedTo;
    setRoom((prev) => (prev ? { ...prev, name: newName } : prev));
    if (room?.role === "member") showRoomNotice("El anfitrión cambió el nombre de la sala.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtime.renamedTo]);

  const handleRoomSaved = async (updated: Room) => {
    setRoom((prev) => (prev ? { ...prev, name: updated.name } : prev));
    setDialog("none");
    showRoomNotice("Nombre actualizado.");
    await realtime.notifyRoomChange("room:updated");
  };

  const handleDeleteRoom = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteRoomApi(token, roomId);
      await realtime.notifyRoomChange("room:deleted");
      try {
        sessionStorage.setItem(DASHBOARD_FLASH_KEY, "Sala eliminada.");
      } catch {
        // Sin almacenamiento disponible
      }
      navigateTo("/dashboard");
    } catch (err) {
      setDeleting(false);
      if (err instanceof ApiFieldError && err.status === 401) {
        onLogout();
        return;
      }
      setDeleteError(
        err instanceof ApiFieldError && (err.status === 403 || err.status === 404)
          ? err.message
          : "No pudimos eliminar la sala. Inténtalo de nuevo."
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <PostLoginHeader
        currentPath="/sala"
        user={user}
        navigateTo={guardedNavigate}
        onLogout={onLogout}
      />
      {pendingPath && (
        <LeaveCallDialog
          onStay={() => setPendingPath(null)}
          onLeave={() => {
            const path = pendingPath;
            setPendingPath(null);
            navigateTo(path);
          }}
        />
      )}
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-9 focus:outline-none sm:px-6 lg:pt-12"
      >
        {status === "loading" && (
          <p role="status" className="rounded-3xl border border-slate-700/80 bg-slate-800/90 px-6 py-12 text-center text-sm font-semibold text-slate-400">
            Cargando sala...
          </p>
        )}

        {(status === "error" || status === "notfound") && (
          <section className="rounded-3xl border border-slate-700/80 bg-slate-800/90 px-6 py-12 text-center">
            <h1 className="sr-only">Sala de estudio</h1>
            <p role="alert" className="text-lg font-bold text-red-700">
              {status === "notfound" ? "No encontramos esa sala." : "No pudimos cargar la sala. Reintenta."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {status === "error" && (
                <button
                  type="button"
                  onClick={() => setReloadKey((value) => value + 1)}
                  className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400 disabled:opacity-60"
                >
                  Reintentar
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateTo("/dashboard")}
                className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500 disabled:opacity-60"
              >
                Volver al panel
              </button>
            </div>
          </section>
        )}

        {status === "ready" && room && (
          <>
            <header className="relative overflow-hidden rounded-3xl border border-slate-700/80 bg-gradient-to-br from-white to-slate-800 p-6">
              <div aria-hidden="true" className="pointer-events-none absolute -right-2 top-3 hidden w-56 sm:block lg:w-64">
                <RoomIllustration />
              </div>
              <div className="relative min-w-0 sm:pr-56 lg:pr-64">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-600 bg-white px-3 py-1 text-xs font-bold text-slate-100">
                    <span
                      aria-hidden="true"
                      className={`size-2 rounded-full ${realtime.status === "connected" ? "bg-emerald-500" : "bg-amber-500"}`}
                    />
                    {realtime.status === "connected" ? "En línea" : "Conectando"}
                  </span>
                  <RoomRoleBadge role={room.role} />
                </div>
                <h1 className="mt-3 break-words text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  {room.name}
                </h1>
                {room.role === "member" && (
                  <p className="mt-1 text-sm text-slate-400">Anfitrión: {room.ownerName}</p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <p className="inline-flex items-center gap-2 text-sm text-slate-400">
                    <UiIcon name="link" size={16} />
                    <span>
                      ID de la sala: <strong className="text-white">{room.id}</strong>
                    </span>
                  </p>
                  <CopyIdButton id={room.id} />
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  {room.role === "host" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDialog("edit")}
                        className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500"
                      >
                        <UiIcon name="pencil" />
                        Editar nombre
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDialog("delete");
                        }}
                        className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-700 bg-white px-5 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50"
                      >
                        <UiIcon name="trash" />
                        Eliminar sala
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateTo("/dashboard")}
                    className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500"
                  >
                    <UiIcon name="logout" />
                    Salir de la sala
                  </button>
                </div>
                <div role="status" aria-live="polite" className="min-h-[1.25rem]">
                  {roomNotice && <p className="mt-3 text-sm font-bold text-emerald-300">{roomNotice}</p>}
                </div>
              </div>
            </header>

            <div aria-live="polite">
              {realtime.status === "connecting" && (
                <p role="status" className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-400">
                  <span className="size-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-500" aria-hidden="true" />
                  Entrando a la sala...
                </p>
              )}
              {realtime.status === "reconnecting" && (
                <p role="status" className="mt-4 rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3 text-sm font-bold text-amber-900">
                  Se perdió la conexión. Reconectando...
                </p>
              )}
            </div>
            {realtime.status === "error" && realtime.joinError && (
              <div role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-4">
                <p className="text-sm font-bold text-red-700">{realtime.joinError.message}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {realtime.joinError.code !== "NOT_FOUND" && realtime.joinError.code !== "AUTH" && (
                    <button
                      type="button"
                      onClick={() => setReloadKey((value) => value + 1)}
                      className="button-focus inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400"
                    >
                      <UiIcon name="refresh" />
                      Reintentar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateTo("/dashboard")}
                    className="button-focus min-h-[44px] rounded-xl border border-slate-600 bg-white px-5 py-2.5 text-sm font-bold text-slate-100 hover:border-slate-500"
                  >
                    Volver al panel
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 lg:flex lg:items-start lg:gap-6">
              <div className="min-w-0 flex-1">
                <VideoCall
                  call={call}
                  selfUid={user.uid}
                  extraControls={panelButtons}
                  renderAvatar={(uid, name) => (
                    <AvatarBadge
                      avatar={uid === user.uid ? user.avatar : realtime.participants.find((x) => x.uid === uid)?.avatar}
                      initials={name.charAt(0).toUpperCase()}
                      className="size-10 rounded-full text-base sm:size-16 sm:text-2xl lg:size-20 lg:text-3xl"
                    />
                  )}
                  selfName={displayNameOf(user.uid, realtime.participants.find((p) => p.uid === user.uid)?.displayName || user.username || user.firstName)} nameOf={displayNameOf} />
                {call.phase !== "active" && (
                  <div role="group" aria-label="Chat y participantes" className="mt-4 flex justify-center">
                    <div className="flex gap-2 rounded-3xl bg-[#0b1b3a] px-4 py-2 shadow-lg">{panelButtons}</div>
                  </div>
                )}
              </div>

              {panel !== "none" && (
                <aside
                  ref={panelRef}
                  aria-labelledby={panel === "chat" ? "chat-titulo" : "participantes-titulo"}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") closePanel();
                  }}
                  className="fixed inset-0 z-40 flex flex-col bg-white p-4 lg:sticky lg:top-4 lg:z-auto lg:mt-0 lg:h-[min(720px,calc(100vh-2rem))] lg:w-[360px] lg:shrink-0 lg:rounded-3xl lg:border lg:border-slate-700/80 lg:p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2
                      id={panel === "chat" ? "chat-titulo" : "participantes-titulo"}
                      className="flex items-center gap-3 text-lg font-bold text-white"
                    >
                      <IconChip name={panel === "chat" ? "chat" : "users"} />
                      {panel === "chat" ? "Chat de la sala" : `Participantes (${realtime.participants.length})`}
                    </h2>
                    <button
                      type="button"
                      onClick={closePanel}
                      aria-label={panel === "chat" ? "Cerrar el chat" : "Cerrar la lista de participantes"}
                      className="button-focus grid size-11 shrink-0 place-items-center rounded-full border border-slate-600 text-xl font-bold text-slate-100 hover:border-slate-500"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </div>

                  {panel === "chat" ? (
                    <div className="mt-3 min-h-0 flex-1">
                      <ChatPanel
                        embedded
                        roomId={room.id}
                        messages={namedMessages}
                        currentUid={user.uid}
                        connected={realtime.status === "connected"}
                        notice={realtime.notice}
                        historyStatus={realtime.historyStatus}
                        hasMore={realtime.hasMore}
                        loadingOlder={realtime.loadingOlder}
                        onLoadOlder={realtime.loadOlder}
                        onRetryHistory={realtime.retryHistory}
                        onSend={realtime.sendMessage}
                      />
                    </div>
                  ) : (
                    <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
                      <p role="status" aria-live="polite" className="min-h-[1.25rem] text-sm font-semibold text-indigo-400">
                        {realtime.notice}
                      </p>
                      <ul className="mt-2 space-y-3">
                        {realtime.participants.map((p) => (
                          <li key={p.uid} className="flex items-center gap-3">
                            <span className="relative shrink-0" aria-hidden="true">
                              <AvatarBadge
                                avatar={p.uid === user.uid ? user.avatar : p.avatar}
                                initials={displayNameOf(p.uid, p.displayName).charAt(0).toUpperCase()}
                                className="size-9 rounded-full text-sm"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
                            </span>
                            <span className="min-w-0 flex-1 break-words text-sm font-semibold text-white">
                              {displayNameOf(p.uid, p.displayName)}
                              {p.uid === user.uid ? " (tú)" : ""}
                            </span>
                            {p.uid === room.ownerUid && (
                              <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-[#064e3b]">
                                Anfitrión
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </aside>
              )}
            </div>

            <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:justify-end">
              {toast && panel !== "chat" && (
                <div key={toast.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-2xl bg-[#0b1b3a] p-3 text-[#ffffff] shadow-2xl">
                  <button
                    type="button"
                    onClick={() => openPanel("chat")}
                    className="button-focus min-w-0 flex-1 rounded-xl px-2 py-1 text-left"
                  >
                    <span className="block text-sm font-bold">Mensaje nuevo de {toast.name}</span>
                    <span className="mt-0.5 block truncate text-sm font-semibold text-[#cdd9f3]">{toast.text}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    aria-label="Cerrar aviso"
                    className="button-focus grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold text-[#ffffff] hover:bg-white/15"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              )}
            </div>

            {dialog === "edit" && (
              <EditRoomDialog
                currentName={room.name}
                token={token}
                roomId={room.id}
                onClose={() => setDialog("none")}
                onSaved={handleRoomSaved}
                onLogout={onLogout}
              />
            )}
            {dialog === "delete" && (
              <DeleteRoomDialog
                loading={deleting}
                error={deleteError}
                onCancel={() => setDialog("none")}
                onConfirm={handleDeleteRoom}
              />
            )}
            {realtime.roomDeleted && room.role === "member" && (
              <RoomDeletedDialog onExit={() => navigateTo("/dashboard")} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function HelpPage({
  user,
  navigateTo,
  onLogout,
}: {
  user: UserProfile | null;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const faqs = [
    {
      q: "¿Cómo creo mi cuenta?",
      a: "Entra a «Crear cuenta», completa tus datos, elige un nombre de usuario que nadie tenga y pulsa el botón principal.",
    },
    {
      q: "¿Puedo entrar con mi cuenta de Google?",
      a: "Sí. La primera vez te pediremos elegir un nombre de usuario antes de entrar al panel.",
    },
    {
      q: "¿Cómo debe ser mi contraseña?",
      a: "Debe tener mínimo 8 caracteres, con letras y números.",
    },
    {
      q: "¿Puedo usar Aulix solo con el teclado?",
      a: "Sí. Usa Tab para avanzar, Shift + Tab para volver, Enter para confirmar y Esc para cerrar menús. También hay un enlace «Saltar al contenido» al empezar cada página.",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {user ? (
        <PostLoginHeader
          currentPath="/ayuda"
          user={user}
          navigateTo={navigateTo}
          onLogout={onLogout}
        />
      ) : (
        <header className="border-b border-slate-700/80 bg-slate-950">
          <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                navigateTo("/login");
              }}
              className="button-focus flex items-center gap-3 rounded-lg"
              aria-label="Aulix, ir al inicio"
            >
              <img src="/logo.png" alt="" aria-hidden="true" className="size-9 rounded-xl" />
              <span className="text-lg font-extrabold tracking-tight text-white">Aulix</span>
            </a>
            <nav aria-label="Navegación principal" className="flex items-center gap-1">
              <a
                href="/login"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/login");
                }}
                className="button-focus rounded-lg px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
              >
                Ingresar
              </a>
              <a
                href="/register"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/register");
                }}
                className="button-focus rounded-lg px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
              >
                Crear cuenta
              </a>
            </nav>
          </div>
        </header>
      )}
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-9 focus:outline-none sm:px-6 lg:pt-12"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Ayuda</h1>
        <p className="mt-2 text-sm text-slate-400">Respuestas rápidas para empezar a usar Aulix.</p>
        <div className="mt-6 space-y-4">
          {faqs.map((item) => (
            <section
              key={item.q}
              className="rounded-2xl border border-slate-700/80 bg-slate-800/90 p-5"
            >
              <h2 className="text-base font-bold text-white">{item.q}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{item.a}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}

type FetchStatus = "loading" | "success" | "error";

function FirestoreStatusPage({
  user,
  navigateTo,
  onLogout,
}: {
  user: UserProfile;
  navigateTo: (path: string) => void;
  onLogout: () => void;
}) {
  const [firestoreStatus, setFirestoreStatus] = useState<FetchStatus>("loading");
  const [firestoreData, setFirestoreData] = useState<Sprint0FirestoreData | null>(null);
  const [firestoreError, setFirestoreError] = useState<string>("");

  const loadFirestoreData = useCallback(async () => {
    setFirestoreStatus("loading");
    setFirestoreError("");
    try {
      const response = await fetchSprint0FirestoreStatus();
      if (response.data) {
        setFirestoreData(response.data);
        setFirestoreStatus("success");
      } else {
        throw new Error("No se recibió el dato desde Firestore.");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo conectar con el servidor.";
      setFirestoreError(msg);
      setFirestoreStatus("error");
    }
  }, []);

  useEffect(() => {
    loadFirestoreData();
  }, [loadFirestoreData]);

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-slate-950 text-slate-100">
      <PostLoginHeader
        currentPath="/firestore"
        user={user}
        navigateTo={navigateTo}
        onLogout={onLogout}
      />

      <div className="pointer-events-none absolute left-[-8rem] top-[20%] size-80 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-9rem] right-[-5rem] size-96 rounded-full bg-[#bcd2ff]/45 blur-3xl" />

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-10 focus:outline-none"
      >
        <section
          aria-labelledby="titulo-inicio"
          className="w-full space-y-6 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-7 shadow-2xl shadow-black/10 sm:p-9"
        >
          <div className="space-y-1.5 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-400">
              CLOUD FIRESTORE
            </p>
            <h1 id="titulo-inicio" className="text-2xl font-extrabold text-white">
              Estado de Conexión
            </h1>
            <p className="text-xs text-slate-400 sm:text-sm">
              Dato consultado en tiempo real a través de la API
            </p>
          </div>

          {firestoreStatus === "loading" && (
            <div
              role="status"
              aria-live="polite"
              aria-busy="true"
              className="flex items-center justify-center gap-3 rounded-2xl border border-slate-600 bg-white p-6"
            >
              <span
                aria-hidden="true"
                className="size-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent"
              />
              <span className="text-sm font-bold text-slate-100">
                Cargando dato de Firestore...
              </span>
            </div>
          )}

          {firestoreStatus === "error" && (
            <div
              role="alert"
              aria-live="assertive"
              className="space-y-4 rounded-2xl border border-red-500 bg-red-50 p-6 text-center"
            >
              <p className="text-sm font-bold text-red-700">{firestoreError}</p>
              <button
                type="button"
                onClick={loadFirestoreData}
                className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-400"
              >
                Reintentar
              </button>
            </div>
          )}

          {firestoreStatus === "success" && firestoreData && (
            <div
              role="region"
              aria-label="Dato de Firestore"
              aria-live="polite"
              className="space-y-3 rounded-2xl border border-slate-600 bg-white p-6 text-center shadow-sm"
            >
              <span className="inline-block rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
                Conectado a Firestore
              </span>
              <p className="text-base font-bold text-slate-100 sm:text-lg">
                {firestoreData.message}
              </p>
              <p className="text-xs text-slate-400">
                Salas activas: <strong>{firestoreData.activeRoomsCount}</strong>
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={loadFirestoreData}
            disabled={firestoreStatus === "loading"}
            className="button-focus min-h-[48px] w-full rounded-xl bg-indigo-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Actualizar dato
          </button>
        </section>
      </main>
    </div>
  );
}

function normalizePath(pathname: string): string {
  if (!pathname || pathname === "") return "/";
  const clean =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  if (clean === "/panel") return "/dashboard";
  if (clean === "/ingreso") return "/login";
  if (clean === "/registro") return "/register";
  return clean;
}

export function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [authToken, setAuthToken] = useState<string | null>(() =>
    localStorage.getItem(SESSION_STORAGE_TOKEN_KEY)
  );
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_USER_KEY);
      return raw ? (JSON.parse(raw) as UserProfile) : null;
    } catch {
      return null;
    }
  });

  const navigateTo = useCallback((path: string) => {
    const normalized = normalizePath(path);
    window.history.pushState({}, "", normalized);
    setCurrentPath(normalized);
  }, []);

  const handleAuthenticated = useCallback((profile: UserProfile, token: string) => {
    localStorage.setItem(SESSION_STORAGE_TOKEN_KEY, token);
    localStorage.setItem(SESSION_STORAGE_USER_KEY, JSON.stringify(profile));
    setAuthToken(token);
    setCurrentUser(profile);
  }, []);

  const handleProfileUpdated = useCallback((profile: UserProfile) => {
    localStorage.setItem(SESSION_STORAGE_USER_KEY, JSON.stringify(profile));
    setCurrentUser(profile);
  }, []);

  const handleLogout = useCallback(async () => {
    const fbAuth = getFirebaseClientAuth();
    if (fbAuth) {
      try {
        await firebaseSignOut(fbAuth);
      } catch {
        // Continúa cerrando sesión local
      }
    }
    localStorage.removeItem(SESSION_STORAGE_TOKEN_KEY);
    localStorage.removeItem(SESSION_STORAGE_USER_KEY);
    setAuthToken(null);
    setCurrentUser(null);
    navigateTo("/login");
  }, [navigateTo]);

  const handleAccountDeleted = useCallback(async () => {
    try {
      sessionStorage.setItem(FLASH_NOTICE_KEY, "Tu cuenta fue eliminada.");
    } catch {
      // Sin almacenamiento disponible
    }
    await handleLogout();
  }, [handleLogout]);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    fetchCurrentUserProfileApi(authToken)
      .then((res) => {
        if (!active) return;
        if (res.data) {
          handleProfileUpdated(res.data);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiFieldError && err.status === 401) {
          handleLogout();
        }
      });
    return () => {
      active = false;
    };
  }, [authToken, handleProfileUpdated, handleLogout]);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const isPrivateRoute =
      currentPath === "/dashboard" ||
      currentPath === "/sala" ||
      currentPath.startsWith("/sala/") ||
      currentPath === "/perfil" ||
      currentPath === "/firestore" ||
      currentPath === "/completar-username";

    if (!currentUser || !authToken) {
      if (isPrivateRoute) {
        // Enlace directo a una sala sin sesión: se recuerda para volver después de iniciar sesión.
        if (currentPath.startsWith("/sala/")) {
          try {
            sessionStorage.setItem(RETURN_TO_KEY, currentPath);
            sessionStorage.setItem(FLASH_NOTICE_KEY, "Inicia sesión para entrar a la sala.");
          } catch {
            // Sin almacenamiento disponible
          }
        }
        navigateTo("/login");
      }
      return;
    }

    const needsUsername = currentUser.requiresUsername || !currentUser.username;

    if (needsUsername && currentPath !== "/completar-username") {
      navigateTo("/completar-username");
      return;
    }

    if (currentPath === "/firestore" && !canViewStatus(currentUser)) {
      navigateTo("/dashboard");
      return;
    }

    if (
      !needsUsername &&
      (currentPath === "/" ||
        currentPath === "/login" ||
        currentPath === "/register" ||
        currentPath === "/completar-username")
    ) {
      let back = "";
      try {
        back = sessionStorage.getItem(RETURN_TO_KEY) || "";
        sessionStorage.removeItem(RETURN_TO_KEY);
      } catch {
        back = "";
      }
      navigateTo(back.startsWith("/sala/") ? back : "/dashboard");
    }
  }, [currentPath, currentUser, authToken, navigateTo]);

  useEffect(() => {
    if (currentPath === "/" || currentPath === "/login") {
      document.title = "Iniciar sesión | Aulix";
    } else if (currentPath === "/register") {
      document.title = "Crear una cuenta | Aulix";
    } else if (currentPath === "/completar-username") {
      document.title = "Elegir nombre de usuario | Aulix";
    } else if (currentPath === "/dashboard") {
      document.title = "Panel de estudio | Aulix";
    } else if (currentPath === "/sala") {
      document.title = "Sala | Aulix";
    } else if (currentPath.startsWith("/sala/")) {
      document.title = "Sala de estudio | Aulix";
    } else if (currentPath === "/perfil") {
      document.title = "Mi perfil | Aulix";
    } else if (currentPath === "/ayuda") {
      document.title = "Ayuda | Aulix";
    } else if (currentPath === "/firestore") {
      document.title = "Estado técnico | Aulix";
    } else {
      document.title = "Página no encontrada (404) | Aulix";
    }
  }, [currentPath]);

  const handleSkipToContent = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const mainEl = document.getElementById("contenido-principal");
    mainEl?.focus();
  };

  return (
    <>
      <a href="#contenido-principal" onClick={handleSkipToContent} className="skip-link">
        Saltar al contenido
      </a>
      {(currentPath === "/" || currentPath === "/login" || currentPath === "/register") && (
        <LoginPage
          initialMode={currentPath === "/register" ? "register" : "login"}
          navigateTo={navigateTo}
          onAuthenticated={handleAuthenticated}
        />
      )}
      {currentPath === "/completar-username" && currentUser && authToken && (
        <CompleteUsernamePage
          user={currentUser}
          token={authToken}
          onProfileUpdated={handleProfileUpdated}
          onLogout={handleLogout}
          navigateTo={navigateTo}
        />
      )}
      {currentPath === "/dashboard" && currentUser && authToken && (
        <DashboardPage
          user={currentUser}
          token={authToken}
          navigateTo={navigateTo}
          onLogout={handleLogout}
        />
      )}
      {currentPath === "/sala" && currentUser && authToken && (
        <SalaPage
          user={currentUser}
          token={authToken}
          navigateTo={navigateTo}
          onLogout={handleLogout}
        />
      )}
      {currentPath.startsWith("/sala/") && currentUser && authToken && (
        <RoomPage
          user={currentUser}
          token={authToken}
          roomId={decodeURIComponent(currentPath.slice("/sala/".length))}
          navigateTo={navigateTo}
          onLogout={handleLogout}
        />
      )}
      {currentPath === "/perfil" && currentUser && authToken && (
        <ProfilePage
          user={currentUser}
          token={authToken}
          navigateTo={navigateTo}
          onLogout={handleLogout}
          onProfileUpdated={handleProfileUpdated}
          onAccountDeleted={handleAccountDeleted}
        />
      )}
      {currentPath === "/ayuda" && (
        <HelpPage user={authToken ? currentUser : null} navigateTo={navigateTo} onLogout={handleLogout} />
      )}
      {currentPath === "/firestore" &&
        currentUser &&
        authToken &&
        canViewStatus(currentUser) && (
          <FirestoreStatusPage
            user={currentUser}
            navigateTo={navigateTo}
            onLogout={handleLogout}
          />
        )}
      {currentPath !== "/" &&
        currentPath !== "/login" &&
        currentPath !== "/register" &&
        currentPath !== "/completar-username" &&
        currentPath !== "/dashboard" &&
        currentPath !== "/sala" &&
        !currentPath.startsWith("/sala/") &&
        currentPath !== "/perfil" &&
        currentPath !== "/ayuda" &&
        currentPath !== "/firestore" && (
          <div className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100">
            <main
              id="contenido-principal"
              tabIndex={-1}
              className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-10 focus:outline-none"
            >
              <section
                aria-labelledby="titulo-404"
                className="w-full space-y-4 rounded-3xl border border-slate-700/80 bg-slate-800/90 p-8 text-center shadow-xl"
              >
                <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-400">
                  Error 404
                </p>
                <h1 id="titulo-404" className="text-2xl font-extrabold text-white">
                  Página no encontrada
                </h1>
                <p className="text-sm text-slate-400">
                  La ruta que ingresaste no existe en Aulix.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigateTo(currentUser ? "/dashboard" : "/login")}
                    className="button-focus min-h-[44px] rounded-xl bg-indigo-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-400"
                  >
                    {currentUser ? "Volver al panel" : "Ir al inicio de sesión"}
                  </button>
                </div>
              </section>
            </main>
          </div>
        )}
    </>
  );
}

export default App;
