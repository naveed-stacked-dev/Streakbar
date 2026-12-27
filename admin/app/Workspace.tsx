"use client";
import { useRouter } from "next/navigation";
import { routes } from "./routes";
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
import type { Person, Gym } from "./shared/types";
type Data = { users: Person[]; gyms: Gym[]; active: number; visits: number };
export default function Admin({ page }: { page: string }) {
  const router = useRouter();
  const a = useAccount("admin"),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [d, load] = useState<Data | null>(null),
    [error, err] = useState(""),
    [requestId, create] = useState("");
  const allowed = a.me?.user.admin,
    reload = useCallback(async () => {
      load(await api<Data>("/admin"));
    }, []);
  useEffect(() => {
    if (allowed) reload().catch((e) => err(e.message));
  }, [allowed, reload]);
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
        const route = routes[s];
        if (route) router.push("/" + route);
        search("");
        filter("");
      }}
      groups={[["Platform", ["Overview", "Gyms", "Accounts"]]]}
      logout={() => {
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
                      ? "Name, email or global user ID"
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
                      ? ["Account", "City", "Global user ID", ""]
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
                              onClick={() => router.push("/users/" + encodeURIComponent(u._id))}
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
                              onClick={() => router.push("/gyms/" + encodeURIComponent(g._id))}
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
      {error && <p className="error">{error}</p>}
      {a.notice}
    </Shell>
  );
}
