"use client";
import {
  ArrowLeft,
  Copy,
  Check,
  Ban,
  UserRound,
  Building2,
  History,
  CreditCard,
} from "lucide-react";
import Notifications from "../../users/app/shared/Notifications";
import { useRouter } from "next/navigation";
import { adminGroups, routes } from "./routes";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { api } from "./shared/api";
import { useAccount, Auth, Loading, Shell, Title } from "./shared/UI";
import { RoleEditor, Reports, Download } from "./shared/Reports";
import type { Gym, Person, Link, Visit, Audit } from "./shared/types";
export default function Detail({
  kind,
  id,
}: {
  kind: "users" | "gyms";
  id: string;
}) {
  const router = useRouter();
  const path = "/admin/" + kind + "/" + encodeURIComponent(id),
    a = useAccount("admin");
  const [data, set] = useState<{
      gym?: Gym;
      user?: Person;
      links: Link[];
      visits: Visit[];
      owners?: Person[];
    }>(),
    [error, err] = useState("");
  const [busy, saving] = useState(false);
  const [copied, copy] = useState(false);
  const allowed = a.me?.user.admin;
  useEffect(() => {
    if (allowed && ["users", "gyms"].includes(kind))
      api<NonNullable<typeof data>>(path)
        .then(set)
        .catch((e) => err(e.message));
  }, [allowed, path, kind]);
  if (!a.ready) return <Loading />;
  if (!a.me) return <Auth app="admin" onLogin={a.refresh} />;
  if (!allowed) return <p>Platform administrator access required.</p>;
  const gym = data?.gym;
  const roleCount = new Set(gym?.staff.map((s) => s.role)).size;
  const user = data?.user;
  const events = gym?.audit || user?.audit || [];
  async function changeStatus(status: string) {
    if (busy) return;
    saving(true);
    err("");
    try {
      await api(path, "PUT", { status });
      set(await api(path));
    } catch (e) {
      err((e as Error).message);
    } finally {
      saving(false);
    }
  }
  return (
    <Shell
      app="admin"
      me={a.me}
      page={kind === "gyms" ? "Gyms" : "Users"}
      action={
        <Notifications
          key={data?.gym?.status}
          admin
          request={api}
          go={(id) => router.push("/gyms/" + encodeURIComponent(id))}
        />
      }
      groups={adminGroups}
      setPage={(page) => router.push("/" + routes[page])}
      logout={a.logout}
    >
      <div className="ad-stack ad-record-page">
        <NextLink
          className="ad-back"
          href={kind === "gyms" ? "/gyms" : "/users"}
        >
          <ArrowLeft size={16} />
          Back to {kind === "gyms" ? "gyms" : "users"}
        </NextLink>
        <Title
          over={kind === "gyms" ? "Gym profile" : "User profile"}
          title={gym?.name || user?.name || "Details"}
        >
          {gym && (
            <span className={"ad-state " + gym.status}>{gym.status}</span>
          )}
        </Title>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!error && !data && <p role="status">Loading details...</p>}
        {gym && data && (
          <>
            <section className="card ad-panel">
              <div className="ad-panel-head">
                <h2>
                  <Building2 size={23} />
                  Club details
                </h2>
                <div className="ad-actions">
                  {gym.status !== "approved" && (
                    <button
                      disabled={busy}
                      className="primary ad-primary"
                      onClick={() => changeStatus("approved")}
                    >
                      <Check size={16} />
                      Approve listing
                    </button>
                  )}
                  {gym.status !== "suspended" && (
                    <button
                      disabled={busy}
                      className="secondary ad-danger"
                      onClick={() => changeStatus("suspended")}
                    >
                      <Ban size={16} />
                      Suspend listing
                    </button>
                  )}
                </div>
              </div>
              <div className="ad-info">
                <div>
                  <small>Location</small>
                  <b>
                    {[gym.address, gym.locality, gym.city]
                      .filter(Boolean)
                      .join(", ")}
                  </b>
                </div>
                <div>
                  <small>Opening hours</small>
                  <b>{gym.hours}</b>
                </div>
                <div>
                  <small>Contact</small>
                  <b>{gym.contact}</b>
                </div>
                {data.owners?.map((o) => (
                  <div key={o._id}>
                    <small>Registered owner</small>
                    <b>{o.name}</b>
                    {o.email}
                  </div>
                ))}
                <div>
                  <small>Staff</small>
                  <b>
                    {gym.staff.length} staff across {roleCount}{" "}
                    {roleCount === 1 ? "role" : "roles"}
                  </b>
                </div>
                <div>
                  <small>Memberships</small>
                  <b>
                    {
                      data.links.filter((l) =>
                        l.periods.some((p) => p.status === "active"),
                      ).length
                    }{" "}
                    active /{" "}
                    {
                      data.links.filter((l) =>
                        l.periods.some((p) => p.state === "accepted"),
                      ).length
                    }{" "}
                    linked
                  </b>
                </div>
              </div>
              {gym.bio && <p>{gym.bio}</p>}
              {!!gym.amenities.length && (
                <div className="ad-actions">
                  {gym.amenities.map((item, i) => (
                    <span className="ad-count" key={i}>
                      {item}
                    </span>
                  ))}
                </div>
              )}
              <div className="ad-id">
                <code>{id}</code>
                <button
                  type="button"
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(id);
                      copy(true);
                    } catch {
                      err("Select and copy the gym ID manually.");
                    }
                  }}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? "Copied" : "Copy Gym ID"}
                </button>
              </div>
            </section>
            <Reports path={path} />
            <RoleEditor path={path} />
          </>
        )}
        {user && (
          <section className="card ad-panel">
            <div className="ad-panel-head">
              <h2>
                <UserRound size={23} />
                User details
              </h2>
              <Download path={path + "/export"} />
            </div>
            <div className="ad-info">
              <div>
                <small>Global user ID</small>
                <b>{user.memberId}</b>
              </div>
              <div>
                <small>Registered email</small>
                <b>{user.email}</b>
              </div>
              <div>
                <small>City</small>
                <b>{user.city}</b>
              </div>
              <div>
                <small>Gym visits</small>
                <b>{data?.visits?.length || 0}</b>
              </div>
            </div>
          </section>
        )}
        {data && (
          <section className="card ad-panel">
            <h2>
              <CreditCard size={23} />
              Membership history{" "}
              <span className="ad-count">{data.links.length}</span>
            </h2>
            {!data.links.length && (
              <p className="muted">No memberships recorded.</p>
            )}
            {data.links.map((l) => (
              <details key={l._id}>
                <summary>
                  {kind === "gyms" ? l.name : l.gymName}{" "}
                  <span className="ad-code">{l.gymMemberId}</span>
                </summary>
                <p>
                  {l.gymName} &middot; {l.name}
                </p>
                {l.periods.map((p) => (
                  <div className="ad-period" key={p.id}>
                    <b>{p.plan}</b>
                    <span>
                      {p.start} &ndash; {p.end}
                    </span>
                    <span className={"ad-state " + p.status}>{p.status}</span>
                  </div>
                ))}
                <AuditLog events={l.audit} />
              </details>
            ))}
          </section>
        )}
        {events.length > 0 && (
          <section className="card ad-panel">
            <h2>
              <History size={23} />
              Activity history
            </h2>
            <AuditLog events={events} />
          </section>
        )}
      </div>
    </Shell>
  );
}
function AuditLog({ events }: { events: Audit[] }) {
  return (
    <div className="ad-log">
      {[...events].reverse().map((e, i) => (
        <div key={i}>
          <time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time>
          <span>{e.action}</span>
        </div>
      ))}
    </div>
  );
}
