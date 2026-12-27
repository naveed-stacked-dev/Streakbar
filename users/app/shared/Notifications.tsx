"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  CheckCheck,
  CircleCheck,
  Dumbbell,
  Inbox,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Modal } from "./PortalShell";

type Notice = {
  _id: string;
  title: string;
  message: string;
  destination: string;
  createdAt: string;
  type: string;
  read?: string;
};
type PendingGym = {
  _id: string;
  name: string;
  locality: string;
  city: string;
  createdAt: string;
};
type Props = {
  request: <T>(path: string, method?: string) => Promise<T>;
  go: (destination: string) => void;
  gym?: string;
  admin?: boolean;
};
const icons: Record<string, typeof Bell> = {
  assignment: Dumbbell,
  expiry: CalendarClock,
  activation: CircleCheck,
  enrollment: Users,
  role: ShieldCheck,
  approval: Building2,
};
function groupLabel(timestamp: string) {
  const date = new Date(timestamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function Notifications({ request, go, gym, admin }: Props) {
  const [items, load] = useState<Notice[]>();
  const [open, setOpen] = useState(false);
  const [unreadOnly, filter] = useState(false);
  const [query, search] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const scope = gym ? "?gym=" + encodeURIComponent(gym) : "";
  const refresh = useCallback(async () => {
    const id = ++version.current;
    try {
      const rows = admin
        ? (await request<PendingGym[]>("/admin/pending-gyms")).map((g) => ({
            _id: g._id,
            title: g.name,
            message: [g.locality, g.city].filter(Boolean).join(", "),
            destination: g._id,
            createdAt: g.createdAt,
            type: "approval",
          }))
        : await request<Notice[]>("/notifications" + scope);
      if (id === version.current) {
        load(rows);
        setError("");
      }
    } catch (e) {
      if (id === version.current) setError((e as Error).message);
    }
  }, [request, scope, admin]);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function mark(id: string, destination?: string) {
    if (busy) return;
    setBusy(true);
    try {
      await request("/notifications/" + id + scope, "PUT");
      version.current++;
      load((old) =>
        old?.map((n) =>
          !n.read && (n._id === id || id === "all")
            ? { ...n, read: new Date().toISOString() }
            : n,
        ),
      );
      setError("");
      if (destination) {
        setOpen(false);
        go(destination);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const rows = items || [];
  const count = rows.filter((n) => !n.read).length;
  const visible = rows.filter((n) =>
    admin
      ? (n.title + " " + n.message)
          .toLowerCase()
          .includes(query.toLowerCase().trim())
      : !unreadOnly || !n.read,
  );
  const title = admin ? "Pending gym approvals" : "Notifications";
  return (
    <>
      <button
        className="gp-notice-toggle"
        aria-label={title}
        aria-haspopup="dialog"
        title={
          count + (admin ? " pending gym approvals" : " unread notifications")
        }
        onClick={() => {
          search("");
          filter(false);
          setOpen(true);
          refresh();
        }}
      >
        <Bell size={19} />
        {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
      </button>
      {open && (
        <Modal
          title={title}
          className="notice-panel"
          close={() => setOpen(false)}
        >
          <div className="notice-tools">
            {admin ? (
              <>
                <span className="notice-total">{count} pending</span>
                <label className="notice-search">
                  <Search size={16} />
                  <input
                    type="search"
                    aria-label="Search pending gyms"
                    placeholder="Gym or city"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <div className="notice-filters">
                  <button
                    aria-pressed={!unreadOnly}
                    onClick={() => filter(false)}
                  >
                    All
                  </button>
                  <button
                    aria-pressed={unreadOnly}
                    onClick={() => filter(true)}
                  >
                    Unread <span>{count}</span>
                  </button>
                </div>
                {count > 0 && (
                  <button
                    className="notice-all"
                    disabled={busy}
                    onClick={() => mark("all")}
                  >
                    <CheckCheck size={17} /> Mark all as read
                  </button>
                )}
              </>
            )}
          </div>
          <div className="notice-feed" key={String(unreadOnly) + query}>
            {error && (
              <div className="notice-error" role="alert">
                {error}
                <button onClick={refresh}>Retry</button>
              </div>
            )}
            {!error && !visible.length && (
              <div className="notice-empty" role="status">
                <Inbox size={32} />
                <h3>
                  {!items
                    ? "Loading…"
                    : query
                      ? "No matching gyms"
                      : admin
                        ? "No pending approvals"
                        : unreadOnly
                          ? "All caught up"
                          : "No notifications yet"}
                </h3>
                {items && !query && (
                  <p>
                    {admin
                      ? "New gym requests will appear here."
                      : unreadOnly
                        ? "You’ve read all your updates."
                        : "New updates will appear here."}
                  </p>
                )}
              </div>
            )}
            {visible.map((n, index) => {
              const Icon = icons[n.type] || BellRing;
              const date = groupLabel(n.createdAt);
              return (
                <div key={n._id}>
                  {(!index ||
                    groupLabel(visible[index - 1].createdAt) !== date) && (
                    <h3 className="notice-day">{date}</h3>
                  )}
                  <article
                    className={"notice-row" + (!n.read ? " is-new" : "")}
                  >
                    <span className="notice-icon">
                      <Icon size={20} />
                    </span>
                    <div className="notice-body">
                      <div className="notice-meta">
                        <time
                          dateTime={n.createdAt}
                          title={new Date(n.createdAt).toLocaleString()}
                        >
                          {new Date(n.createdAt).toLocaleTimeString(undefined, {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                        {!n.read && <span>{admin ? "Pending" : "Unread"}</span>}
                      </div>
                      <h4>{n.title}</h4>
                      <p>{n.message}</p>
                      <div className="notice-actions">
                        {n.destination && (
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (admin || n.read) {
                                setOpen(false);
                                go(n.destination);
                              } else void mark(n._id, n.destination);
                            }}
                          >
                            {admin ? "Review gym" : "Open"}{" "}
                            <ArrowUpRight size={15} />
                          </button>
                        )}
                        {!admin && !n.read && (
                          <button
                            className="notice-read"
                            disabled={busy}
                            onClick={() => mark(n._id)}
                          >
                            <Check size={15} /> Mark as read
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </Modal>
      )}
    </>
  );
}
