"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ClipboardList, QrCode } from "lucide-react";
import GymImages from "./GymImages";
import { EnrollmentFields, OfferEditor } from "./Offers";
import { Reports, RoleEditor } from "./shared/Reports";
import { Templates } from "./shared/Templates";
import Notifications from "./shared/Notifications";
import Limited from "./Limited";
import Pin from "./Pin";
import { api, field, fmt } from "./shared/api";
import {
  Auth,
  Empty,
  Field,
  Form,
  Loading,
  Qr,
  Shell,
  Title,
  useAccount,
} from "./shared/UI";
import type {
  Action,
  Me,
  Gym,
  Link,
  Staff,
  Diet,
  Visit,
  Period,
} from "./shared/types";
type Dashboard = {
  assignments: {
    user: string;
    name: string;
    kind: string;
    effective: string;
  }[];
  invites: Staff[];
  gym: Gym;
  rows: Link[];
  staff: Staff[];
  active: number;
  visits: number;
  byDay: Record<string, number>;
  expiries: (Period & { name: string })[];
  attendance: Visit[];
};
type Assigned = {
  rows: { user: string; name: string; memberId: string }[];
  diets: Diet[];
};
function Listing({
  gym,
  save,
}: {
  gym?: Gym;
  save: (b: unknown) => Promise<boolean>;
}) {
  return (
    <Form
      key={gym?._id}
      label={gym ? "Submit updated listing" : "Submit gym for approval"}
      submit={(f) =>
        save({
          ...Object.fromEntries(f),
          pin: f.get("pin") ? JSON.parse(String(f.get("pin"))) : undefined,
          plans: field(f, "plans")
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
          amenities: field(f, "amenities")
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        })
      }
    >
      <div className="formgrid">
        {(
          ["name", "city", "locality", "address", "hours", "contact"] as const
        ).map((k) => (
          <Field
            key={k}
            name={k}
            label={k.charAt(0).toUpperCase() + k.slice(1)}
            value={gym?.[k]}
          />
        ))}
      </div>
      <Field label="Gym bio" name="bio" value={gym?.bio} required={false} />
      <Pin saved={gym?.pin} />
      {!gym && <Field name="zone" label="Gym timezone" value="Asia/Kolkata" />}
      <Field
        name="plans"
        label="Plans (comma separated)"
        value={gym?.plans.join(", ")}
      />
      <Field
        name="amenities"
        label="Facilities (comma separated)"
        value={gym?.amenities.join(", ")}
      />
    </Form>
  );
}
function Reception({ id }: { id: string }) {
  const [code, set] = useState(""),
    [error, err] = useState("");
  useEffect(() => {
    let live = true;
    async function rotate() {
      try {
        const r = await api<{ code: string }>("/gyms/" + id + "/qr", "POST");
        if (live) {
          set(r.code);
          err("");
        }
      } catch (e) {
        if (live) {
          set("");
          err((e as Error).message);
        }
      }
    }
    rotate();
    const t = setInterval(rotate, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id]);
  return (
    <section className="card printQR" style={{ textAlign: "center" }}>
      <h2>Reception check-in</h2>
      {code ? (
        <>
          <Qr code={code} />
          <p>
            Attendance code <strong>{code}</strong>
          </p>
        </>
      ) : (
        <Empty>{error || "Preparing reception QR…"}</Empty>
      )}
      <p className="muted">
        Scan in your signed-in member app. This code rotates every 30 seconds.
      </p>
    </section>
  );
}
function Trainer({
  data,
  write,
}: {
  data: Assigned;
  write: (
    path: string,
    method: string,
    b: unknown,
    msg: string,
  ) => Promise<boolean>;
}) {
  const [query, search] = useState(""),
    [member, set] = useState(""),
    [version, edit] = useState<Diet | null>(null);
  const rows = data.rows.filter((r) =>
      (r.name + r.memberId).toLowerCase().includes(query.toLowerCase()),
    ),
    selected = rows.find((r) => r.user === member) || rows[0];
  return (
    <div className="grid2">
      <div className="card">
        <h2>Assigned roster</h2>
        <label className="field foot">
          Name or member ID
          <input
            value={query}
            onChange={(e) => {
              search(e.target.value);
              edit(null);
            }}
          />
        </label>
        {rows.map((r) => (
          <button
            className="row"
            key={r.user}
            onClick={() => {
              set(r.user);
              edit(null);
            }}
          >
            <div>
              <b>{r.name}</b>
              <small>{r.memberId}</small>
            </div>
          </button>
        ))}
        {!rows.length && <Empty>No matching assignments.</Empty>}
      </div>
      {selected && (
        <section className="card">
          <h2>{selected.name}</h2>
          <Form
            key={selected.user + (version?._id || "new")}
            label="Save plan version"
            submit={(f) =>
              write(
                "/diets",
                "POST",
                {
                  user: selected.user,
                  effective: field(f, "effective"),
                  published: field(f, "mode") === "Published",
                  meals: field(f, "meals")
                    .split("\n")
                    .filter(Boolean)
                    .map((s) => {
                      const [name, ...parts] = s.split("|");
                      return {
                        name: name.trim(),
                        portion: parts.join("|").trim(),
                      };
                    }),
                  notes: field(f, "notes"),
                },
                "Plan version saved.",
              )
            }
          >
            <Field
              type="date"
              name="effective"
              label="Effective date"
              value={version?.effective}
            />
            <label>
              Meals and portions (one meal | portion per line)
              <textarea
                required
                aria-label="Meals and portions"
                name="meals"
                defaultValue={version?.meals
                  .map((m) => m.name + " | " + m.portion)
                  .join("\n")}
              />
            </label>
            <label>
              Notes
              <textarea
                aria-label="Notes"
                name="notes"
                defaultValue={version?.notes}
              />
            </label>
            <label>
              Visibility
              <select aria-label="Visibility" name="mode">
                <option>Draft</option>
                <option>Published</option>
              </select>
            </label>
          </Form>
          <h3>Plan history</h3>
          {data.diets
            .filter((d) => d.user === selected.user)
            .map((d) => (
              <div className="row" key={d._id}>
                <span className="grow">
                  {d.effective} · {d.published ? "Published" : "Draft"}
                </span>
                <button className="textbtn" onClick={() => edit(d)}>
                  Edit version
                </button>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
export default function Portal() {
  const a = useAccount("gym");
  if (!a.ready) return <Loading />;
  if (!a.me)
    return (
      <>
        <Auth app="gym" onLogin={a.refresh} />
        {a.notice}
      </>
    );
  return (
    <>
      <Workspace m={a.me} act={a.act} logout={a.logout} />
      {a.notice}
    </>
  );
}
function Workspace({
  m,
  act,
  logout,
}: {
  m: Me;
  act: Action;
  logout: () => void;
}) {
  const [id, pick] = useState(m.gyms[0]?.id || ""),
    [page, set] = useState("Overview"),
    [data, load] = useState<Dashboard | null>(null),
    [assigned, assign] = useState<Assigned | null>(null),
    [error, err] = useState(""),
    [range, dates] = useState(""),
    [query, search] = useState(""),
    [memberId, member] = useState(""),
    [match, matched] = useState(""),
    [phone, matchPhone] = useState(""),
    [from, startDate] = useState(""),
    [to, endDate] = useState("");
  const grant = m.gyms.find((g) => g.id === id) || m.gyms[0],
    gid = grant?.id,
    base = "/gyms/" + gid,
    role = grant?.role,
    tab = !grant
      ? "Listing"
      : role === "trainer" && page !== "Diet Plans"
        ? "Assigned members"
        : page;
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    if (!gid || !["owner", "receptionist", "trainer"].includes(role || ""))
      return;
    err("");
    try {
      if (role === "trainer") {
        const result = await api<Assigned>(base + "/assigned");
        if (request === generation.current) assign(result);
      } else {
        const result = await api<Dashboard>(base + "/dashboard" + range);
        if (request === generation.current) load(result);
      }
    } catch (e) {
      err((e as Error).message);
    }
  }, [gid, role, base, range]);
  useEffect(() => {
    load(null);
    assign(null);
    reload();
  }, [reload]);
  const write = (path: string, method: string, b: unknown, msg: string) =>
    act(async () => {
      await api(base + path, method, b);
      await reload();
    }, msg);
  const links =
    role === "owner"
      ? [
          "Overview",
          "Membership Plans",
          "Enrollment",
          "Members",
          "Reception QR",
          "Diet Plans",
          "Reports",
          "Staff",
          "Listing",
        ]
      : role === "receptionist"
        ? ["Overview", "Enrollment", "Members", "Reception QR"]
        : role === "trainer"
          ? ["Assigned members", "Diet Plans"]
          : grant
            ? ["Reports"]
            : ["Listing"];
  return (
    <Shell
      app="gym"
      me={m}
      page={tab}
      setPage={(next) => {
        set(next);
        void reload();
      }}
      groups={[[role || "Gym onboarding", links]]}
      logout={logout}
      action={
        <>
          {gid && <Notifications gym={gid} go={set} />}{" "}
          {m.gyms.length > 0 ? (
            <select
              aria-label="Active gym"
              value={gid}
              onChange={(e) => {
                pick(e.target.value);
                set("Overview");
                member("");
                matched("");
                matchPhone("");
              }}
            >
              {m.gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          ) : null}
        </>
      }
    >
      <Title over={grant?.name || "Gym onboarding"} title={tab} />
      {error && (
        <p role="alert" className="error">
          {error} <button onClick={reload}>Retry</button>
        </p>
      )}
      {(!grant || (role === "owner" && tab === "Listing")) && (
        <details className="card">
          <summary>Open assigned gym by Gym ID</summary>
          <Form
            label="Open gym setup"
            submit={(f) =>
              act(async () => {
                const g = await api<{ id: string }>(
                  "/gyms/" + encodeURIComponent(field(f, "id")) + "/onboard",
                );
                pick(g.id);
                set("Listing");
              }, "Owner access verified.")
            }
          >
            <Field name="id" label="Gym ID" />
          </Form>
        </details>
      )}
      {m.invites.map((i) => (
        <section className="card between" key={i.id}>
          <p>
            {i.name} invited you to join as {i.role}.
          </p>
          {[true, false].map((accept) => (
            <button
              className="secondary"
              key={String(accept)}
              onClick={() =>
                act(
                  () => api("/gyms/invitations/" + i.id, "POST", { accept }),
                  accept ? "Invitation accepted." : "Invitation declined.",
                )
              }
            >
              {accept ? "Accept invitation" : "Decline"}
            </button>
          ))}
        </section>
      ))}
      {tab === "Diet Plans" && gid ? (
        <Templates key={gid} gym={gid} />
      ) : !["owner", "receptionist", "trainer"].includes(role || "") &&
        grant ? (
        <Limited key={gid} path={base} />
      ) : tab === "Reports" ? (
        <Reports path={base} />
      ) : !grant ? (
        <div className="card">
          <h2>Register your gym</h2>
          <Listing
            save={(b) =>
              act(() => api("/gyms", "POST", b), "Gym submitted for approval.")
            }
          />
        </div>
      ) : tab === "Assigned members" ? (
        assigned ? (
          <Trainer key={gid} data={assigned} write={write} />
        ) : (
          <Empty>Loading assignments…</Empty>
        )
      ) : !data ? (
        <Empty>Loading gym records…</Empty>
      ) : (
        <>
          {tab === "Overview" && (
            <>
              <div className="hero">
                <div>
                  <p className="eyebrow">Front desk</p>
                  <h2>{grant.name}</h2>
                  <div className="heroActions">
                    <button
                      className="primary"
                      onClick={() => set("Enrollment")}
                    >
                      <ClipboardList size={16} />
                      Enroll member
                    </button>
                    <button
                      className="secondary"
                      onClick={() => set("Reception QR")}
                    >
                      <QrCode size={16} />
                      Reception QR
                    </button>
                  </div>
                </div>
              </div>
              <div className="stats">
                {[
                  [data.active, "Active subscriptions today"],
                  [data.visits, "Visits in selected period"],
                  [data.expiries.length, "Expiring within 30 days"],
                ].map(([n, l]) => (
                  <div key={l} className="card stat">
                    <p>{l}</p>
                    <strong className="big">{n}</strong>
                  </div>
                ))}
              </div>
              <div className="grid2">
                <section className="card">
                  <h2>Visits by day</h2>
                  <form
                    className="form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      dates("?start=" + from + "&end=" + to);
                    }}
                  >
                    <div className="formgrid">
                      <label>
                        From
                        <input
                          type="date"
                          value={from}
                          required
                          onChange={(e) => startDate(e.target.value)}
                        />
                      </label>
                      <label>
                        Through
                        <input
                          type="date"
                          value={to}
                          required
                          onChange={(e) => endDate(e.target.value)}
                        />
                      </label>
                    </div>
                    <button className="secondary">Apply date filter</button>
                  </form>
                  {Object.entries(data.byDay)
                    .sort()
                    .map(([d, n]) => (
                      <div key={d} className="barrow">
                        <small>{fmt(d)}</small>
                        <i
                          style={{
                            width:
                              (55 * n) /
                                Math.max(...Object.values(data.byDay)) +
                              "%",
                          }}
                        />
                        <b>{n}</b>
                      </div>
                    ))}
                  {!data.visits && <Empty>No visits in this period.</Empty>}
                </section>
                <section className="card">
                  <h2>Upcoming renewals</h2>
                  {data.expiries.map((p) => (
                    <div className="row" key={p.id}>
                      <span className="grow">
                        {p.name}
                        <small> · {p.end}</small>
                      </span>
                      <button
                        className="textbtn"
                        onClick={() => {
                          member(
                            data.rows.find((r) =>
                              r.periods.some((x) => x.id === p.id),
                            )?.memberId || "",
                          );
                          set("Enrollment");
                        }}
                      >
                        Renew <ArrowUpRight size={14} />
                      </button>
                    </div>
                  ))}
                  {!data.expiries.length && (
                    <Empty>No upcoming expiries.</Empty>
                  )}
                </section>
              </div>
              <section className="card foot">
                <h2>Visit records</h2>
                {data.attendance.map((v) => (
                  <details className="foot" key={v._id}>
                    <summary>
                      {v.member} · {v.date} ·{" "}
                      {new Date(v.at).toLocaleTimeString("en-GB", {
                        timeZone: data.gym.zone,
                      })}{" "}
                      · {v.reason || "QR check-in"}
                    </summary>
                    <Form
                      label="Correct visit time"
                      submit={(f) =>
                        write(
                          "/attendance/" + v._id,
                          "PUT",
                          {
                            at: new Date(field(f, "at") + "Z").toISOString(),
                            reason: field(f, "reason"),
                          },
                          "Attendance correction saved.",
                        )
                      }
                    >
                      <Field
                        type="datetime-local"
                        name="at"
                        label="Corrected time (UTC)"
                        value={v.at.slice(0, 16)}
                      />
                      <Field name="reason" label="Reason for correction" />
                    </Form>
                  </details>
                ))}
              </section>
            </>
          )}
          {tab === "Membership Plans" && role === "owner" && (
            <section className="card">
              <OfferEditor gym={data.gym} write={write} />
            </section>
          )}
          {tab === "Enrollment" && (
            <div className="grid2">
              <section className="card">
                <h2>Send link request</h2>
                <label className="field foot">
                  Member ID
                  <input
                    value={memberId}
                    onChange={(e) => {
                      member(e.target.value);
                      matched("");
                      matchPhone("");
                    }}
                  />
                </label>
                <button
                  className="textbtn"
                  onClick={() =>
                    act(async () => {
                      const r = await api<{ name: string; phone?: string }>(
                        base +
                          "/lookup?memberId=" +
                          encodeURIComponent(memberId),
                      );
                      matched(r.name);
                      matchPhone(r.phone || "");
                    }, "Member found.")
                  }
                >
                  Look up member
                </button>
                {match && <p>{match}</p>}
                <Form
                  label="Send request"
                  submit={(f) =>
                    write(
                      "/enroll",
                      "POST",
                      { ...Object.fromEntries(f), memberId },
                      "Request sent for member approval.",
                    )
                  }
                >
                  <EnrollmentFields
                    key={memberId + match + phone}
                    gym={data.gym}
                    name={match}
                    phone={phone}
                  />
                  <Field
                    name="details"
                    label="Enrollment notes"
                    required={false}
                  />
                </Form>
              </section>
              <section className="card">
                <h2>Manual check-in</h2>
                <Form
                  label="Record visit"
                  submit={(f) =>
                    write(
                      "/manual",
                      "POST",
                      Object.fromEntries(f),
                      "Attendance confirmed.",
                    )
                  }
                >
                  <Field name="memberId" label="Member ID" />
                  <Field name="reason" label="Correction or check-in reason" />
                </Form>
              </section>
            </div>
          )}
          {tab === "Members" && (
            <section className="card">
              <label className="field">
                Find a member
                <input
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search name, phone or member ID"
                />
              </label>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Member",
                        "Phone / city",
                        "Plan / duration",
                        "Start",
                        "End",
                        "Days left",
                        "Status",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows
                      .filter((r) =>
                        (
                          r.name +
                          r.memberId +
                          (r.gymMemberId || "") +
                          r.periods.map((p) => p.phone).join(" ")
                        )
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                      )
                      .map((r) => {
                        const period =
                          r.periods.find((p) => p.status === "active") ||
                          r.periods.at(-1);
                        return (
                          <tr key={r._id}>
                            <td>
                              <details className="foot" key={r._id}>
                                <summary>
                                  {r.name} · {r.gymMemberId || r.memberId}
                                </summary>
                                {["diet", "workout"].map((kind) => {
                                  const assigned = data.assignments?.find(
                                    (a) => a.user === r.user && a.kind === kind,
                                  );
                                  return (
                                    assigned && (
                                      <p key={kind}>
                                        Assigned {kind}: {assigned.name} ·{" "}
                                        {assigned.effective}
                                      </p>
                                    )
                                  );
                                })}
                                {r.periods.map((p) => (
                                  <div className="row" key={p.id}>
                                    <div className="grow">
                                      <p>
                                        {p.fullName} {p.phone} {p.details}
                                      </p>
                                      <b>
                                        {p.plan} · {p.status}
                                      </b>
                                      <small>
                                        {p.start} – {p.end} · {p.daysRemaining}{" "}
                                        days remaining
                                      </small>
                                    </div>
                                    {p.state === "accepted" && (
                                      <button
                                        className="chip"
                                        onClick={() =>
                                          write(
                                            "/cancel/" + p.id,
                                            "POST",
                                            {},
                                            "Subscription cancelled.",
                                          )
                                        }
                                      >
                                        Cancel subscription
                                      </button>
                                    )}
                                  </div>
                                ))}
                                <button
                                  className="textbtn"
                                  onClick={() => {
                                    member(r.memberId);
                                    matched(r.name);
                                    set("Enrollment");
                                  }}
                                >
                                  Request renewal
                                </button>
                                {role === "owner" && (
                                  <Form
                                    label="Assign trainer"
                                    submit={(f) =>
                                      write(
                                        "/assignment",
                                        "PUT",
                                        {
                                          user: r.user,
                                          trainer: field(f, "trainer"),
                                        },
                                        "Trainer assigned.",
                                      )
                                    }
                                  >
                                    <label>
                                      Trainer
                                      <select
                                        aria-label="Trainer"
                                        name="trainer"
                                        defaultValue={r.trainer || ""}
                                        required
                                      >
                                        <option value="">Choose trainer</option>
                                        {data.staff
                                          .filter((s) => s.role === "trainer")
                                          .map((s) => (
                                            <option key={s.user} value={s.user}>
                                              {s.name}
                                            </option>
                                          ))}
                                      </select>
                                    </label>
                                  </Form>
                                )}
                              </details>
                            </td>
                            <td>
                              {period?.phone}
                              <br />
                              {r.city}
                            </td>
                            <td>
                              {period?.plan}
                              <br />
                              {period?.duration} {period?.unit}
                            </td>
                            <td>{period?.start}</td>
                            <td>{period?.end}</td>
                            <td>{period?.daysRemaining}</td>
                            <td>{period?.status}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {!data.rows.length && <Empty>No enrollments yet.</Empty>}
            </section>
          )}
          {tab === "Reception QR" && <Reception id={gid} />}
          {tab === "Staff" && role === "owner" && <RoleEditor path={base} />}
          {tab === "Staff" && role === "owner" && (
            <div className="grid2">
              <section className="card">
                <h2>Gym staff</h2>
                {data.invites.map((s) => (
                  <div className="row" key={s.user}>
                    <span className="grow">
                      {s.name} · {s.role} invitation pending
                    </span>
                    <button
                      className="chip"
                      onClick={() =>
                        write(
                          "/staff/" + s.user,
                          "DELETE",
                          undefined,
                          "Invitation revoked.",
                        )
                      }
                    >
                      Revoke
                    </button>
                  </div>
                ))}
                {data.staff.map((s) => (
                  <div className="row" key={s.user}>
                    <div className="grow">
                      <b>{s.name}</b>
                      <small>
                        {s.role} · {s.email}
                      </small>
                    </div>
                    {s.role !== "owner" && (
                      <button
                        className="chip"
                        onClick={() =>
                          write(
                            "/staff/" + s.user,
                            "DELETE",
                            undefined,
                            "Staff access revoked.",
                          )
                        }
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </section>
              <section className="card">
                <h2>Invite staff</h2>
                <Form
                  label="Send invitation"
                  submit={(f) =>
                    write(
                      "/staff",
                      "POST",
                      Object.fromEntries(f),
                      "Staff invitation sent.",
                    )
                  }
                >
                  <Field name="email" type="email" label="Registered email" />
                  <label>
                    Role
                    <select name="role">
                      <option>trainer</option>
                      <option>receptionist</option>
                    </select>
                  </label>
                </Form>
              </section>
            </div>
          )}
          {tab === "Listing" && role === "owner" && (
            <section className="card">
              <p className="eyebrow">{data.gym.status} listing</p>

              <Listing
                gym={data.gym}
                save={(b) =>
                  write("/profile", "PUT", b, "Listing submitted for approval.")
                }
              />
              <GymImages key={data.gym._id} gym={data.gym} reload={reload} />
            </section>
          )}
        </>
      )}
    </Shell>
  );
}
