"use client";
import { useRef, useEffect, useState, type ReactNode } from "react";
import {
  X,
  MapPin,
  ChevronDown,
  Menu,
  LogOut,
  Search,
  CreditCard,
  BarChart3,
  ChevronRight,
  Activity,
  LayoutDashboard,
  CalendarDays,
  BicepsFlexed,
  Dumbbell,
  Compass,
  Building2,
  Salad,
  UserRound,
  QrCode,
  Users,
  ClipboardList,
  ShieldCheck,
  PanelLeft,
} from "lucide-react";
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
  className,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  className?: string;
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
      aria-label={title}
      className={className}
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
const icons: Record<string, typeof Activity> = {
  Today: LayoutDashboard,
  "Visit calendar": CalendarDays,
  Workouts: Dumbbell,
  "Muscle Map": BicepsFlexed,
  "My Analytics": BarChart3,
  "Diet plans": Salad,
  "My gym": Building2,
  "Diet Plans": Salad,
  "Membership Plans": CreditCard,
  Pricing: CreditCard,
  Reports: BarChart3,
  "Discover gyms": Compass,
  Account: UserRound,
  "Personal QR": QrCode,
  Overview: LayoutDashboard,
  Members: Users,
  Enrollment: ClipboardList,
  "Reception QR": QrCode,
  Staff: Users,
  "Assigned members": Users,
  Gyms: Building2,
  Users,
  Activity: ShieldCheck,
};
function PageSearch({
  pages,
  page,
  go,
}: {
  pages: string[];
  page: string;
  go: (page: string) => void;
}) {
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const [active, highlight] = useState(0);
  const results = pages.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const list = useRef<HTMLDivElement>(null);
  function start() {
    search("");
    highlight(0);
    show(true);
  }
  function choose(name: string) {
    show(false);
    go(name);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        start();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <>
      <button
        className="gp-page-search"
        aria-label="Search pages"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={start}
      >
        <Search size={17} />
        <span>Search pages</span>
        <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <Modal title="Go to page" close={() => show(false)}>
          <input
            ref={(el) => {
              if (el && !el.closest("dialog")?.open) el.autofocus = true;
            }}
            type="search"
            aria-label="Search pages"
            placeholder="Type a page name"
            value={query}
            role="combobox"
            aria-expanded="true"
            aria-controls="gp-page-options"
            aria-activedescendant={
              results[active] ? "gp-page-" + active : undefined
            }
            onChange={(e) => {
              search(e.target.value);
              highlight(0);
            }}
            onKeyDown={(e) => {
              if (!results.length) return;
              if (e.key === "Enter") {
                e.preventDefault();
                choose(results[active] || results[0]);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                highlight(
                  (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                    results.length,
                );
              }
            }}
          />
          <div
            className="gp-page-options"
            role="listbox"
            aria-label="Portal pages"
            id="gp-page-options"
            ref={list}
          >
            {results.map((name, i) => {
              const Icon = icons[name] || Activity;
              return (
                <button
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={"gp-page-" + i}
                  aria-selected={active === i}
                  key={name}
                  onClick={() => choose(name)}
                >
                  <Icon size={17} />
                  {name}
                  {page === name && <small>Current</small>}
                  <ChevronRight size={15} />
                </button>
              );
            })}
          </div>
          {!results.length && <p role="status">No matching pages.</p>}
        </Modal>
      )}
    </>
  );
}

export function Shell({
  app,
  me,
  page,
  setPage,
  groups,
  touringNav = false,
  children,
  logout,
  action,
}: {
  app: "gym" | "users" | "admin";
  me: { user: { name: string; city: string; email: string; demo?: boolean } };
  page: string;
  setPage: (s: string) => void;
  groups: [string, string[]][];
  touringNav?: boolean;
  children: ReactNode;
  logout: () => void;
  action?: ReactNode;
}) {
  const [collapsed, collapse] = useState(false);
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
    <div className={"shell" + (collapsed && !touringNav ? " gp-collapsed" : "")}>
      {open && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => toggle(false)}
        />
      )}
      <aside id="portal-navigation" className={open || touringNav ? "open" : ""}>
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
                    data-tour-id={s}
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
        <header className="gp-topbar">
          <div className="gp-topbar-inner">
            <button
              className="gp-nav-control gp-mobile-nav"
              aria-label="Open navigation"
              aria-expanded={open || touringNav}
              aria-controls="portal-navigation"
              onClick={() => toggle(true)}
            >
              <Menu size={20} />
            </button>
            <button
              className="gp-nav-control gp-desktop-nav"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              aria-controls="portal-navigation"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft size={19} />
            </button>
            <div className="gp-page-context">
              <span>
                <i aria-hidden="true" />
                {app === "gym"
                  ? "Gym portal"
                  : app === "admin"
                    ? "Admin portal"
                    : "Member space"}
              </span>
              <strong title={page} aria-current="page">
                {page}
              </strong>
            </div>
            <PageSearch
              pages={groups.flatMap(([, links]) => links)}
              page={page}
              go={go}
            />
            {app === "gym" ? (
              action
            ) : (
              <div className="gp-header-actions">
                {action}
                <AccountMenu
                  user={me.user}
                  member={app === "users"}
                  go={go}
                  logout={logout}
                />
              </div>
            )}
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

function AccountMenu({
  user,
  member,
  go,
  logout,
}: {
  user: { name: string; city: string; email: string };
  member: boolean;
  go: (page: string) => void;
  logout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={root} className="gp-account-control">
      <button
        type="button"
        ref={trigger}
        className="gp-club-control"
        aria-label={"Account menu for " + user.name}
        aria-expanded={open}
        aria-controls={open ? "portal-account" : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="gp-club-mark">
          {user.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase()}
        </span>
        <span className="gp-club-copy">
          <strong>{user.name}</strong>
          <small>
            {user.city ? (
              <>
                <MapPin size={11} />
                {user.city}
              </>
            ) : member ? (
              "Member"
            ) : (
              "Administrator"
            )}
          </small>
        </span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div id="portal-account" className="gp-account-dropdown">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              go("Account");
            }}
          >
            <UserRound size={16} />
            My account
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
