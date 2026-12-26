"use client";
import { useEffect, useState, useCallback } from "react";
import { Bell } from "lucide-react";
import { api } from "./api";
import { Modal } from "./UI";
type Notice = {
  _id: string;
  title: string;
  message: string;
  destination: string;
  createdAt: string;
  read?: string;
};
export default function Notifications({
  gym,
  go,
}: {
  gym?: string;
  go: (s: string) => void;
}) {
  const [items, load] = useState<Notice[]>([]),
    [open, set] = useState(false),
    [error, err] = useState("");
  const query = gym ? "?gym=" + encodeURIComponent(gym) : "";
  const refresh = useCallback(async () => {
    try {
      load(await api<Notice[]>("/notifications" + query));
      err("");
    } catch (e) {
      load([]);
      err((e as Error).message);
    }
  }, [query]);
  useEffect(() => {
    load([]);
    refresh();
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [refresh]);
  async function mark(id: string, destination?: string) {
    try {
      await api("/notifications/" + id + query, "PUT");
      await refresh();
      if (destination) {
        set(false);
        go(destination);
      }
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <>
      <button
        className="secondary"
        aria-label="Notifications"
        onClick={() => {
          set(true);
          refresh();
        }}
      >
        <Bell size={15} />
        {items.filter((n) => !n.read).length}
      </button>
      {open && (
        <Modal title="Notifications" close={() => set(false)}>
          <button className="textbtn" onClick={() => mark("all")}>
            Mark all as read
          </button>
          {error && <p>{error}</p>}
          {!items.length && <p className="empty">No notifications.</p>}
          {items.map((n) => (
            <section className="foot" key={n._id}>
              <b>{n.title}</b>
              <p>{n.message}</p>
              <small>{new Date(n.createdAt).toLocaleString()}</small>
              <div className="inline">
                <button
                  className="textbtn"
                  onClick={() => mark(n._id, n.destination)}
                >
                  Open
                </button>
                {!n.read && (
                  <button className="chip" onClick={() => mark(n._id)}>
                    Mark as read
                  </button>
                )}
              </div>
            </section>
          ))}
        </Modal>
      )}
    </>
  );
}
