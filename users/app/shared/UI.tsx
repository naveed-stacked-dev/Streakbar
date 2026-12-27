"use client";
import {
  useRef,
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  X,
  ArrowUpRight,
  Menu,
  LogOut,
  MapPin,
  ChevronRight,
  Activity,
  LayoutDashboard,
  CalendarDays,
  Dumbbell,
  Compass,
  Building2,
  Salad,
  UserRound,
  QrCode,
  Users,
  ClipboardList,
  ShieldCheck,
  SlidersHorizontal,
  PanelLeft,
  Flame,
} from "lucide-react";
import QRCode from "qrcode";
import GoogleSignIn from "./GoogleSignIn";
import { api, field, tokenKey, sessionMarker, hasSession, endSession } from "./api";
import type { Me } from "./types";
export function Logo() {
  return (
    <div className="brand">
      <span className="mark">
        <i />
        <i />
        <i />
      </span>
      Streakbar<span className="brandDot">.</span>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [error, setError] = useState("");
  useEffect(() => {
    const notify = (e: Event) => setError((e as CustomEvent<string>).detail);
    window.addEventListener("streakbar-error", notify);
    return () => window.removeEventListener("streakbar-error", notify);
  }, []);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogtop">
        <h2>{title}</h2>
        <button className="iconbtn" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </dialog>
  );
}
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
export function Auth({ app, onLogin }: { app: string; onLogin: () => void }) {
  const [register, set] = useState(() => app === "users" && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("auth") === "signup"),
    [error, err] = useState("");
  const demo = process.env.NEXT_PUBLIC_DEMO === "true";
  async function complete(token: string) {
    sessionStorage.setItem(tokenKey, token);
    sessionStorage.removeItem("signed-out");
    await onLogin();
  }
  async function signin(b: Record<string, string>, signup = false) {
    err("");
    try {
      const { token } = await api<{ token: string }>(
        signup ? "/signup" : "/login",
        "POST",
        b,
      );
      await complete(token);
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <main className="auth">
      <div className="authPhoto">
        <Logo />
        <span>TRAINING CLUB</span>
      </div>
      <section>
        <p className="eyebrow">
          {app === "users" ? "Member workspace" : app + " portal"}
        </p>
        <h1>
          {register ? "Join Streakbar" : "Welcome back"}
          <span className="accent">.</span>
        </h1>
        <Form
          label={register ? "Create account" : "Sign in"}
          submit={async (f) =>
            signin(
              Object.fromEntries([...f].map(([k, v]) => [k, String(v)])),
              register,
            )
          }
        >
          {register && <Field name="name" label="Full name" />}
          <Field name="email" label="Email" type="email" />
          <Field
            name="password"
            label={register ? "Password (at least 10 characters)" : "Password"}
            type="password"
          />
          {register && (
            <>
              <Field name="city" label="City" value="Hyderabad" />
              <Field
                name="zone"
                label="Timezone"
                value={Intl.DateTimeFormat().resolvedOptions().timeZone}
              />
            </>
          )}
        </Form>
        {app === "users" && <GoogleSignIn complete={complete} onError={err} />}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {app !== "admin" && (
          <button className="textbtn" onClick={() => set(!register)}>
            {register ? "Already registered? Sign in" : "Create an account"}{" "}
            <ArrowUpRight size={14} />
          </button>
        )}
        {demo && (
          <div className="demoLogins">
            <p className="eyebrow">Demo accounts</p>
            {(app === "users"
              ? ["member", "independent"]
              : app === "gym"
                ? ["owner", "reception", "trainer", "secondowner"]
                : ["admin"]
            ).map((r) => (
              <button
                key={r}
                className="chip"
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
        )}
      </section>
    </main>
  );
}
const icons: Record<string, typeof Activity> = {
  Today: LayoutDashboard,
  "Muscle Map": Dumbbell,
  "Visit calendar": CalendarDays,
  "Workout planner": Dumbbell,
  "My gym": Building2,
  "Diet plans": Salad,
  "Discover gyms": Compass,
  Account: UserRound,
  "Personal QR": QrCode,
  Overview: LayoutDashboard,
  Members: Users,
  Enrollment: ClipboardList,
  "Reception QR": QrCode,
  Staff: Users,
  Listing: SlidersHorizontal,
  "Assigned members": Users,
  Gyms: Building2,
  Accounts: Users,
  Activity: ShieldCheck,
};
export function Shell({
  app,
  me,
  page,
  setPage,
  groups,
  children,
  logout,
  action,
}: {
  app: string;
  me: Me;
  page: string;
  setPage: (s: string) => void;
  groups: [string, string[]][];
  children: ReactNode;
  logout: () => void;
  action?: ReactNode;
}) {
  const [open, toggle] = useState(false),
    [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  function go(s: string) {
    setPage(s);
    toggle(false);
    window.scrollTo(0, 0);
  }
  return (
    <div className="shell">
      {open && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={open ? "open" : ""}>
        <Logo />
        <div className="navwrap">
          {groups.map(([name, links]) => (
            <section key={name}>
              <p className="navlabel">{name}</p>
              {links.map((s) => {
                const I = icons[s] || Activity;
                return (
                  <button
                    className={"navitem " + (page === s ? "chosen" : "")}
                    onClick={() => go(s)}
                    key={s}
                  >
                    <I size={18} />
                    {s}
                    {s === page && <span className="navdot" />}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
        <div className="profile">
          <span className="avatar">
            {me.user.name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </span>
          <div>
            <b>{me.user.name}</b>
            <small>
              {me.user.demo
                ? "Demo account"
                : app === "users"
                  ? "Member account"
                  : app + " portal"}
            </small>
          </div>
          <button aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <button
            className="mobile iconbtn"
            aria-label="Open navigation"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <PanelLeft size={16} />
            <span>
              {app === "users"
                ? "Member space"
                : app === "gym"
                  ? "Gym portal"
                  : "Administration"}
            </span>
            <ChevronRight size={13} />
            <strong>{page}</strong>
          </div>
          <div className="headerRight">
            <span className="city">
              <MapPin size={14} />
              {me.user.city}
            </span>
            {action}
          </div>
        </header>
        <main className="content">
          {offline && (
            <p className="card error" role="status">
              Offline. Reconnect to save changes or check in.
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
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
