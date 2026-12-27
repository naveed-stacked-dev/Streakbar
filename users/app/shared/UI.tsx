"use client";
import Link from "next/link";
import {
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  X,
  ArrowRight,
  ArrowUpRight,
  AlertCircle,
  Eye,
  EyeOff,
  Flame,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import QRCode from "qrcode";
import GoogleSignIn from "./GoogleSignIn";
import { api, field, tokenKey, sessionMarker, hasSession, endSession } from "./api";
import type { Me } from "./types";
import { Logo } from "./PortalShell";
export { Logo, Modal, Shell } from "./PortalShell";
export function Qr({ code }: { code: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    let live = true;
    set("");
    const url = new URL(
      process.env.NEXT_PUBLIC_MEMBER_URL || "http://localhost:3000",
    );
    url.searchParams.set("scan", code);
    QRCode.toDataURL(url.href, { width: 320, margin: 3 }).then((s) => {
      if (live) set(s);
    });
    return () => {
      live = false;
    };
  }, [code]);
  return src ? (
    <img className="qr" src={src} alt="Location check-in QR code" />
  ) : (
    <p>Preparing QR…</p>
  );
}
export function Field({
  name,
  label,
  type = "text",
  value,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} defaultValue={value} required={required} />
    </label>
  );
}
export function Form({
  children,
  submit,
  label,
}: {
  children: ReactNode;
  submit: (data: FormData) => Promise<unknown>;
  label: string;
}) {
  const [busy, set] = useState(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(true);
    try {
      await submit(new FormData(e.currentTarget));
    } finally {
      set(false);
    }
  }
  return (
    <form onSubmit={send} className="form">
      {children}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}
function AuthField({
  name,
  label,
  type = "text",
  value,
  placeholder,
  autoComplete,
  Icon,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  placeholder?: string;
  autoComplete?: string;
  Icon: typeof Mail;
}) {
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  return (
    <label className="auth-field">
      <span>{label}</span>
      <div className="auth-input-wrap">
        <Icon size={16} className="auth-input-icon" aria-hidden="true" />
        <input
          name={name}
          type={isPassword && reveal ? "text" : type}
          defaultValue={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
        />
        {isPassword && (
          <button
            type="button"
            className="auth-eye-btn"
            aria-label={reveal ? "Hide password" : "Show password"}
            onClick={() => setReveal((v) => !v)}
          >
            {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </label>
  );
}
export function Auth({ app, onLogin }: { app: string; onLogin: () => void }) {
  const [register, set] = useState(
      () =>
        app === "users" &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("auth") === "signup",
    ),
    [error, err] = useState(""),
    [busy, setBusy] = useState(false);
  const demo = process.env.NEXT_PUBLIC_DEMO === "true";
  const portalLabel =
    app === "users"
      ? "Member workspace"
      : app === "gym"
        ? "Gym portal"
        : "Admin console";
  const heroTitle =
    app === "users" ? (
      <>
        Show up. Train. Keep your <em>streak.</em>
      </>
    ) : app === "gym" ? (
      <>
        Run the floor. Grow every <em>member.</em>
      </>
    ) : (
      <>
        Command the network. Verify <em>trust.</em>
      </>
    );
  const heroSub =
    app === "users"
      ? "Check in with QR, follow weekly plans, and track every macro from one unified training space."
      : app === "gym"
        ? "Live front-desk QR passes, instant enrollments, staff roles, and real-time retention analytics."
        : "Review gym approvals, oversee member accounts, and monitor platform activity with precision.";
  const features =
    app === "users"
      ? ["Daily streaks", "Workout plans", "Nutrition studio"]
      : app === "gym"
        ? ["Live QR desk", "Enrollments", "Attendance reports"]
        : ["Gym approvals", "Role governance", "Audit trail"];

  async function complete(token: string) {
    sessionStorage.setItem(tokenKey, token);
    sessionStorage.removeItem("signed-out");
    await onLogin();
  }
  async function signin(b: Record<string, string>, signup = false) {
    err("");
    setBusy(true);
    try {
      const { token } = await api<{ token: string }>(
        signup ? "/signup" : "/login",
        "POST",
        b,
      );
      await complete(token);
    } catch (e) {
      err((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth auth-shell">
      <div className="authPhoto auth-visual">
        <div className="auth-visual-top">
          <Logo />
          <span className="auth-portal-badge">
            <i />
            {portalLabel}
          </span>
        </div>

        <div className="auth-visual-copy">
          <p className="auth-visual-eyebrow">
            {app === "users"
              ? "Training club"
              : app === "gym"
                ? "Operations desk"
                : "Platform control"}
          </p>
          <h2>{heroTitle}</h2>
          <p className="auth-visual-sub">{heroSub}</p>
        </div>

        <div className="auth-visual-foot">
          <div className="auth-feature-strip">
            {features.map((label) => (
              <span key={label}>
                <Sparkles size={13} />
                {label}
              </span>
            ))}
          </div>
          <small>
            <ShieldCheck size={12} /> STREAKBAR · HYDERABAD
          </small>
        </div>
      </div>

      <section className="auth-panel">
        <div className="auth-card auth-enter">
          <div className="auth-card-head">
            <p className="eyebrow">
              <i />
              {portalLabel}
            </p>
            <h1>
              {register ? "Join Streakbar" : "Welcome back"}
              <span className="accent">.</span>
            </h1>
            <p className="auth-lead">
              {register
                ? "Create your account to start building unstoppable consistency."
                : app === "admin"
                  ? "Sign in with your administrator credentials."
                  : "Enter your credentials to jump back into your workspace."}
            </p>
          </div>

          {app !== "admin" && (
            <div className="auth-mode-switch" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={!register}
                className={!register ? "is-active" : ""}
                onClick={() => {
                  set(false);
                  err("");
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={register}
                className={register ? "is-active" : ""}
                onClick={() => {
                  set(true);
                  err("");
                }}
              >
                Create account
              </button>
            </div>
          )}

          <form
            className="auth-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              await signin(
                Object.fromEntries([...f].map(([k, v]) => [k, String(v)])),
                register,
              );
            }}
          >
            {register && (
              <AuthField
                name="name"
                label="Full name"
                placeholder="Arjun Mehta"
                autoComplete="name"
                Icon={UserRound}
              />
            )}
            <AuthField
              name="email"
              label="Email"
              type="email"
              placeholder="you@streakbar.test"
              autoComplete="email"
              Icon={Mail}
            />
            <AuthField
              name="password"
              label={register ? "Password (at least 10 characters)" : "Password"}
              type="password"
              placeholder={register ? "At least 10 characters" : "Enter your password"}
              autoComplete={register ? "new-password" : "current-password"}
              Icon={Lock}
            />
            {register && (
              <div className="auth-field-row">
                <AuthField
                  name="city"
                  label="City"
                  value="Hyderabad"
                  autoComplete="address-level2"
                  Icon={MapPin}
                />
                <AuthField
                  name="zone"
                  label="Timezone"
                  value={Intl.DateTimeFormat().resolvedOptions().timeZone}
                  Icon={Globe}
                />
              </div>
            )}
            <button className="primary auth-submit-btn" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={17} className="auth-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                <>
                  <span>{register ? "Create account" : "Sign in"}</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {app === "users" && <GoogleSignIn complete={complete} onError={err} />}

          {error && (
            <div role="alert" className="auth-error-box">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="auth-links-row">
            {!register && (
              <Link className="auth-link-btn" href="/forgot-password">
                Forgot password?
              </Link>
            )}
            {app !== "admin" && (
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  set(!register);
                  err("");
                }}
              >
                {register ? "Already registered? Sign in" : "Create an account"}{" "}
                <ArrowUpRight size={14} />
              </button>
            )}
          </div>

          {demo && (
            <div className="demoLogins auth-demo-box">
              <p className="auth-demo-label">
                <i />
                Demo accounts
              </p>
              <div className="auth-demo-chips">
                {(app === "users"
                  ? ["member", "independent"]
                  : app === "gym"
                    ? ["owner", "reception", "trainer", "secondowner"]
                    : ["admin"]
                ).map((r) => (
                  <button
                    type="button"
                    key={r}
                    className="auth-demo-chip"
                    disabled={busy}
                    onClick={() =>
                      signin({
                        email: r + "@streakbar.test",
                        password: "StreakbarDemo1!",
                      })
                    }
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
export function Title({
  over,
  title,
  children,
}: {
  over: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="title">
      <div>
        <p className="eyebrow">
          <i />
          {over}
        </p>
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function useAccount(app: string) {
  const [me, set] = useState<Me | null>(null),
    [ready, setReady] = useState(false),
    [message, msg] = useState(""),
    [failure, fail] = useState(false);
  useEffect(() => {
    if (!message || failure) return;
    const timer = window.setTimeout(() => msg(""), 4500);
    return () => clearTimeout(timer);
  }, [message, failure]);
  async function refresh() {
    const marker = localStorage.getItem(sessionMarker);
    const current = await api<Me>("/me");
    if (hasSession() && marker === localStorage.getItem(sessionMarker)) set(current);
  }
  async function logout() {
    try { await endSession(); }
    catch { msg("Unable to sign out. Check your connection and retry."); fail(true); }
  }
  function signedOut() {
    sessionStorage.removeItem(tokenKey);
    sessionStorage.setItem("signed-out", "1");
    localStorage.setItem(sessionMarker + "-signed-out", "1");
    set(null);
    msg("");
    setReady(true);
  }
  useEffect(() => {
    window.addEventListener("session-ended", signedOut);
    function sessionChanged(event: StorageEvent) {
      if (event.key !== sessionMarker) return;
      sessionStorage.removeItem(tokenKey);
      if (!event.newValue) signedOut();
      else window.location.reload();
    }
    window.addEventListener("storage", sessionChanged);
    let live = true;
    async function init() {
      try {
        if (
          !hasSession() &&
          process.env.NEXT_PUBLIC_DEMO === "true" &&
          app === "users" &&
          !sessionStorage.getItem("signed-out") &&
          !localStorage.getItem(sessionMarker + "-signed-out") &&
          !new URLSearchParams(location.search).has("auth") &&
          !new URLSearchParams(location.search).has("scan")
        ) {
          const r = await api<{ token: string }>("/login", "POST", {
            email: "member@streakbar.test",
            password: "StreakbarDemo1!",
          });
          sessionStorage.setItem(tokenKey, r.token);
        }
        if (hasSession()) {
          const m = await api<Me>("/me");
          if (live) set(m);
        }
      } catch (e) {
        if (live) {
          msg((e as Error).message);
          fail(true);
        }
      } finally {
        if (live) setReady(true);
      }
    }
    init();
    return () => {
      live = false;
      window.removeEventListener("session-ended", signedOut);
      window.removeEventListener("storage", sessionChanged);
    };
  }, [app]);
  async function act(work: () => Promise<unknown>, message = "Saved.") {
    try {
      await work();
      await refresh();
      msg(message);
      fail(false);
      return true;
    } catch (e) {
      msg((e as Error).message);
      fail(true);
      window.dispatchEvent(
        new CustomEvent("streakbar-error", { detail: (e as Error).message }),
      );
      return false;
    }
  }
  return {
    me,
    ready,
    refresh,
    logout,
    act,
    notice: message ? (
      <div
        className={"toast " + (failure ? "error" : "")}
        role={failure ? "alert" : "status"}
      >
        {message}
        <button aria-label="Dismiss" onClick={() => msg("")}>
          <X size={16} />
        </button>
      </div>
    ) : null,
  };
}
export function Loading() {
  return (
    <main className="loading">
      <Logo />
      <p>Opening your workspace…</p>
    </main>
  );
}
export function StreakIcon() {
  return <Flame size={17} />;
}
export { field };
