"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { api } from "./shared/api";
import {
  Auth,
  Field,
  Form,
  Empty,
  Loading,
  Modal,
  Shell,
  Title,
  useAccount,
} from "./shared/UI";
import type { Person, Gym, Link, Visit } from "./shared/types";
type Data = { users: Person[]; gyms: Gym[]; active: number; visits: number };
type Detail = {
  gym?: Gym;
  user?: Person;
  links: Link[];
  visits?: Visit[];
  staff?: Gym[];
};
export default function Admin() {
  const a = useAccount("admin"),
    [page, set] = useState("Overview"),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [d, load] = useState<Data | null>(null),
    [detail, select] = useState<Detail | null>(null),
    [error, err] = useState(""),
    [requestId, create] = useState("");
  const allowed = a.me?.user.admin,
    reload = useCallback(async () => {
      load(await api<Data>("/admin"));
    }, []);
  useEffect(() => {
    if (allowed) reload().catch((e) => err(e.message));
  }, [allowed, reload]);
  async function open(type: string, id: string) {
    try {
      select(await api<Detail>("/admin/" + type + "/" + id));
    } catch (e) {
      err((e as Error).message);
    }
  }
  if (!a.ready) return <Loading />;
  if (!a.me)
    return (
      <>
        <Auth app="admin" onLogin={a.refresh} />
        {a.notice}
      </>
    );
  const gyms = (d?.gyms || []).filter(
      (g) =>
        (g.name + g.city).toLowerCase().includes(q.toLowerCase()) &&
        (!status || g.status === status),
    ),
    users = (d?.users || []).filter((u) =>
      (u.name + u.email + u.memberId).toLowerCase().includes(q.toLowerCase()),
    );
  return (
    <Shell
      app="admin"
      me={a.me}
      page={page}
      setPage={(s) => {
        set(s);
        search("");
        filter("");
      }}
      groups={[["Platform", ["Overview", "Gyms", "Accounts"]]]}
      logout={() => {
        select(null);
        load(null);
        a.logout();
      }}
    >
      <Title title={page} over="Platform administration" />
      {!allowed ? (
        <Empty>
          Platform admin access required. Sign in with your administrator
          account.
        </Empty>
      ) : !d ? (
        <Empty>{error || "Loading platform records…"}</Empty>
      ) : (
        <>
          {page === "Overview" && (
            <div className="stats">
              {[
                [d.gyms.length, "Registered gyms"],
                [d.users.length, "Platform accounts"],
                [d.active, "Active subscriptions"],
                [d.visits, "Recorded gym visits"],
              ].map(([n, label]) => (
                <div className="card stat" key={label}>
                  <p>{label}</p>
                  <strong className="big">{n}</strong>
                </div>
              ))}
            </div>
          )}
          {page === "Gyms" && (
            <button
              className="primary"
              onClick={() => create(crypto.randomUUID())}
            >
              Add gym
            </button>
          )}
          {requestId && (
            <Modal title="Add gym" close={() => create("")}>
              <Form
                label="Create gym"
                submit={async (f) => {
                  const values = Object.fromEntries(f);
                  const list = (key: string) =>
                    String(values[key])
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                  if (
                    await a.act(async () => {
                      await api("/admin/gyms", "POST", {
                        ...values,
                        requestId,
                        plans: list("plans"),
                        amenities: list("amenities"),
                      });
                      await reload();
                    }, "Gym created.")
                  )
                    create("");
                }}
              >
                {[
                  "name",
                  "city",
                  "locality",
                  "address",
                  "hours",
                  "contact",
                ].map((key) => (
                  <Field key={key} name={key} label={key} />
                ))}
                <Field
                  name="ownerEmail"
                  label="Registered owner email"
                  type="email"
                />
                <Field name="zone" label="Timezone" value="Asia/Kolkata" />
                <Field name="plans" label="Plan names (comma separated)" />
                <Field name="amenities" label="Facilities (comma separated)" />
              </Form>
            </Modal>
          )}
          <section className="card">
            <h2>
              {page === "Accounts" ? "Platform accounts" : "Gym directory"}
            </h2>
            <div className="formgrid foot">
              <label className="field">
                Search records
                <input
                  value={q}
                  onChange={(e) => search(e.target.value)}
                  placeholder={
                    page === "Accounts"
                      ? "Name, email or member ID"
                      : "Gym or city"
                  }
                />
              </label>
              {page !== "Accounts" && (
                <label className="field">
                  Listing status
                  <select
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {["pending", "approved", "suspended"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    {(page === "Accounts"
                      ? ["Account", "City", "Member ID", ""]
                      : ["Gym", "City", "Status", ""]
                    ).map((s, i) => (
                      <th key={i}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page === "Accounts"
                    ? users.map((u) => (
                        <tr key={u._id}>
                          <td>
                            {u.name}
                            <br />
                            <small>{u.email}</small>
                          </td>
                          <td>{u.city}</td>
                          <td>{u.memberId}</td>
                          <td>
                            <button
                              className="textbtn"
                              onClick={() => location.assign("/users/" + u._id)}
                            >
                              Details <ArrowUpRight size={14} />
                            </button>
                          </td>
                        </tr>
                      ))
                    : gyms.map((g) => (
                        <tr key={g._id}>
                          <td>
                            {g.name}
                            {g.demo && <small> · Demo</small>}
                          </td>
                          <td>{g.city}</td>
                          <td>
                            <span className="chip">{g.status}</span>
                          </td>
                          <td>
                            <button
                              className="textbtn"
                              onClick={() => location.assign("/gyms/" + g._id)}
                            >
                              Details <ArrowUpRight size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
              {!(page === "Accounts" ? users : gyms).length && (
                <Empty>No matching records.</Empty>
              )}
            </div>
          </section>
        </>
      )}
      {detail && allowed && (
        <Modal
          title={detail.gym?.name || detail.user?.name || "Details"}
          close={() => select(null)}
        >
          <div className="detail">
            {detail.gym ? (
              <>
                <p>
                  <button
                    className="secondary"
                    onClick={() =>
                      navigator.clipboard.writeText(detail.gym!._id)
                    }
                  >
                    Copy Gym ID
                  </button>{" "}
                  Gym ID {detail.gym._id}
                  <br />
                  {detail.gym.address} · {detail.gym.city}
                </p>
                <p>
                  {detail.gym.status} · {detail.visits?.length} recorded gym
                  visits
                </p>
                <div className="inline">
                  {["approved", "suspended"]
                    .filter((s) => detail.gym?.status !== s)
                    .map((status) => (
                      <button
                        className="secondary"
                        key={status}
                        onClick={async () => {
                          const id = detail.gym!._id;
                          await a.act(
                            async () => {
                              await api("/admin/gyms/" + id, "PUT", { status });
                              await reload();
                              await open("gyms", id);
                            },
                            "Listing " + status + ".",
                          );
                        }}
                      >
                        {status === "approved"
                          ? "Approve listing"
                          : "Suspend listing"}
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <>
                <p>
                  {detail.user?.email} · {detail.user?.memberId}
                </p>
                {detail.staff?.map((g) => (
                  <p key={g._id}>
                    {g.name} ·{" "}
                    {g.staff.find((s) => s.user === detail.user?._id)?.role}
                  </p>
                ))}
              </>
            )}
            <h3 className="foot">Subscriptions</h3>
            {detail.links.flatMap((l) =>
              l.periods.map((p) => (
                <p key={p.id}>
                  {l.name} · {l.gymName} · {p.plan} · {p.status}
                  <br />
                  <small>
                    {p.start} – {p.end}
                  </small>
                </p>
              )),
            )}
            {!detail.links.length && <Empty>No subscriptions.</Empty>}
            <h3 className="foot">Audit history</h3>
            {[
              ...(detail.gym?.audit || []),
              ...detail.links.flatMap((l) => l.audit),
              ...(detail.visits || []).flatMap((v) => v.audit || []),
            ]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((e, i) => (
                <p key={i}>
                  {e.action}
                  <br />
                  <small>
                    {new Date(e.at).toLocaleString()} ·{" "}
                    {d?.users.find((u) => u._id === e.actor)?.name || e.actor}
                  </small>
                </p>
              ))}
            {detail.visits
              ?.filter((v) => v.reason)
              .map((v) => (
                <p key={v._id}>
                  Manual visit · {v.date} · {v.reason} ·{" "}
                  {d?.users.find((u) => u._id === v.actor)?.name || v.actor}
                </p>
              ))}
          </div>
        </Modal>
      )}
      {error && <p className="error">{error}</p>}
      {a.notice}
    </Shell>
  );
}
