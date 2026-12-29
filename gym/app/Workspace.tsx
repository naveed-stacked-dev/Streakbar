"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { routes } from "./routes";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Dumbbell,
  Info,
  Mail,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import GymImages from "./GymImages";
import Enrollment from "./Enrollment";
import { OfferEditor } from "./Offers";
import { Reports, RoleEditor } from "./shared/Reports";
import { Workouts } from "./Workouts";
import MuscleMap from "../../users/app/MuscleMap";
import { PortalTour } from "../../users/app/shared/PortalTour";
import { gymTour } from "./gymTour";
import { Templates } from "./shared/Templates";
import Notifications from "./shared/Notifications";
import Limited from "./Limited";
import Pin from "./Pin";
import { api, field, fmt, sessionMarker, tourKey } from "./shared/api";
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
  rows: { user: string; name: string; gymMemberId: string }[];
  diets: Diet[];
};

function GymDetails({
  gym,
  save,
}: {
  gym?: Gym;
  save: (b: unknown) => Promise<boolean>;
}) {
  return (
    <Form
      key={gym?._id}
      tourId="Submit gym"
      label={gym ? "Save changes" : "Submit gym for approval"}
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
      <div className="gp-form-section">
        <h3>Club details</h3>
        <div className="formgrid gp-listing-grid">
          {(
            ["name", "city", "locality", "address", "hours", "contact"] as const
          ).map((k) => (
            <Field
              key={k}
              tourId={k === "name" ? "Club details" : undefined}
              name={k}
              label={k.charAt(0).toUpperCase() + k.slice(1)}
              value={gym?.[k]}
            />
          ))}
        </div>
        <label>
          Gym bio
          <textarea
            name="bio"
            rows={4}
            maxLength={2000}
            defaultValue={gym?.bio}
          />
        </label>
      </div>

      <div className="gp-form-section">
        <h3>Map location</h3>
        <Pin saved={gym?.pin} />
        {!gym && (
          <Field name="zone" label="Gym timezone" value="Asia/Kolkata" />
        )}
      </div>

      <div className="gp-form-section">
        <h3>Plans & facilities</h3>
        <div className="formgrid">
          <Field
            name="plans"
            tourId="Plans"
            label="Plans (comma separated)"
            value={gym?.plans.join(", ")}
          />
          <Field
            name="amenities"
            tourId="Facilities"
            label="Facilities (comma separated)"
            value={gym?.amenities.join(", ")}
          />
        </div>
      </div>
    </Form>
  );
}

function Reception({ id }: { id: string }) {
  const [code, set] = useState(""),
    [error, err] = useState(""),
    [seconds, setSeconds] = useState(30);

  useEffect(() => {
    let live = true;
    async function rotate() {
      try {
        const r = await api<{ code: string }>("/gyms/" + id + "/qr", "POST");
        if (live) {
          set(r.code);
          setSeconds(30);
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
    const tick = setInterval(
      () => setSeconds((s) => (s > 1 ? s - 1 : 30)),
      1000,
    );
    return () => {
      live = false;
      clearInterval(t);
      clearInterval(tick);
    };
  }, [id]);

  return (
    <div className="gp-qr-stage gp-enter">
      <section className="card gp-qr-card printQR">
        <div className="gp-qr-head">
          <span className="gp-live-pill">
            <i />
            Live front-desk pass
          </span>
          <h2>Reception check-in</h2>
          <p className="gp-section-sub">
            Scan in your signed-in member app. This code rotates every 30
            seconds.
          </p>
        </div>

        <div className="gp-qr-box">
          {code ? (
            <>
              <Qr code={code} />
              <div className="gp-qr-code-badge gp-tabular">
                <small>Attendance code</small>
                <strong>{code}</strong>
              </div>
              <div className="gp-qr-timer">
                <div className="gp-qr-timer-track">
                  <i style={{ width: (seconds / 30) * 100 + "%" }} />
                </div>
                <small className="gp-tabular">
                  <Clock size={12} /> Refreshes in {seconds}s
                </small>
              </div>
            </>
          ) : (
            <Empty>{error || "Preparing reception QR…"}</Empty>
          )}
        </div>
      </section>
    </div>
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
      (r.name + r.gymMemberId).toLowerCase().includes(query.toLowerCase()),
    ),
    selected = rows.find((r) => r.user === member) || rows[0];

  return (
    <div className="gp-trainer-layout gp-enter">
      <section className="card gp-card gp-roster-card">
        <div className="cardtop">
          <div>
            <p className="eyebrow">
              <i />
              Coaching
            </p>
            <h2>Assigned roster</h2>
          </div>
          <span className="gp-badge gp-tabular">{rows.length}</span>
        </div>
        <label className="field">
          <span>Name or member ID</span>
          <div className="diet-input-icon-wrap">
            <Search size={15} className="diet-input-icon" aria-hidden="true" />
            <input
              value={query}
              placeholder="Search assigned members…"
              onChange={(e) => {
                search(e.target.value);
                edit(null);
              }}
            />
          </div>
        </label>
        <div className="gp-roster-list">
          {rows.map((r) => {
            const active = selected?.user === r.user;
            return (
              <button
                type="button"
                className={"gp-roster-item " + (active ? "is-active" : "")}
                key={r.user}
                onClick={() => {
                  set(r.user);
                  edit(null);
                }}
              >
                <span className="gp-roster-avatar">
                  {r.name
                    .split(" ")
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="grow">
                  <b>{r.name}</b>
                  <small className="gp-tabular">{r.gymMemberId}</small>
                </div>
                <ArrowUpRight size={15} />
              </button>
            );
          })}
          {!rows.length && (
            <div className="gp-empty-box">
              <Users size={20} />
              <Empty>No matching assignments.</Empty>
            </div>
          )}
        </div>
      </section>

      {selected && (
        <section className="card gp-card gp-trainer-detail">
          <div className="cardtop">
            <div>
              <p className="eyebrow">
                <i />
                Diet plan version
              </p>
              <h2>{selected.name}</h2>
            </div>
            <span className="gp-badge is-dark gp-tabular">
              {selected.gymMemberId}
            </span>
          </div>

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
            <div className="formgrid">
              <Field
                type="date"
                name="effective"
                label="Effective date"
                value={version?.effective}
              />
              <label>
                Visibility
                <select aria-label="Visibility" name="mode">
                  <option>Draft</option>
                  <option>Published</option>
                </select>
              </label>
            </div>
            <label>
              Meals and portions (one meal | portion per line)
              <textarea
                required
                aria-label="Meals and portions"
                name="meals"
                placeholder="Breakfast | Oats, milk and banana"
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
          </Form>

          <div className="gp-plan-history">
            <h3>Plan history</h3>
            {data.diets
              .filter((d) => d.user === selected.user)
              .map((d) => (
                <div className="gp-history-row" key={d._id}>
                  <span className="grow gp-tabular">
                    <b>{d.effective}</b> ·{" "}
                    <em
                      className={
                        "gp-status-pill " +
                        (d.published ? "is-active" : "is-pending")
                      }
                    >
                      {d.published ? "Published" : "Draft"}
                    </em>
                  </span>
                  <button
                    type="button"
                    className="secondary gp-mini-btn"
                    onClick={() => edit(d)}
                  >
                    Edit version
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Portal({ page }: { page: string }) {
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
      <Workspace page={page} m={a.me} act={a.act} logout={a.logout} />
      {a.notice}
    </>
  );
}

function Workspace({
  page,
  m,
  act,
  logout,
}: {
  page: string;
  m: Me;
  act: Action;
  logout: () => void;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("gym");
  const renewalId =
    page === "Enrollment" ? params.get("gymMemberId") || "" : "";
  const [data, load] = useState<Dashboard | null>(null),
    [assigned, assign] = useState<Assigned | null>(null),
    [error, err] = useState(""),
    [range, dates] = useState(""),
    [query, search] = useState(""),
    [from, startDate] = useState(""),
    [to, endDate] = useState("");
  const grant = m.gyms.find((g) => g.id === id) || m.gyms[0],
    gid = grant?.id,
    base = "/gyms/" + gid,
    role = grant?.role;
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
          "Workouts",
          "Muscle Map",
          "Diet Plans",
          "Reports",
          "Staff",
          "Account",
        ]
      : role === "receptionist"
        ? ["Overview", "Enrollment", "Members", "Reception QR"]
        : role === "trainer"
          ? ["Assigned members", "Workouts", "Muscle Map", "Diet Plans"]
          : grant
            ? ["Reports"]
            : ["Account"];
  const tab = links.includes(page) ? page : links[0];
  const [tour, setTour] = useState<number | null>(null);
  const steps = gymTour(links, Boolean(grant), m.invites.length > 0);
  const replay = links.includes("Account") ? tab === "Account" : tab === links[0];
  useEffect(() => {
    const marker = sessionStorage.getItem(tourKey);
    if (!marker || page !== tab || marker !== localStorage.getItem(sessionMarker)) return;
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem(tourKey);
      setTour(0);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [page, tab, gid]);

  async function joinFirstGym(path: string, body: unknown) {
    await api(path, "POST", body);
    const marker = localStorage.getItem(sessionMarker);
    if (!grant && marker) sessionStorage.setItem(tourKey, marker);
  }
  const href = (next: string, gym: string | null) =>
    "/" + routes[next] + (gym ? "?gym=" + encodeURIComponent(gym) : "");

  useEffect(() => {
    if (page !== tab || (id && id !== gid))
      router.replace(href(tab, id && gid ? gid : null));
  }, [page, tab, id, gid, router]);

  const renew = (memberId: string) => {
    const url = new URL(href("Enrollment", id), location.origin);
    if (memberId) url.searchParams.set("gymMemberId", memberId);
    router.push(url.pathname + url.search);
  };
  const go = (next: string) => {
    if (links.includes(next)) router.push(href(next, id));
    if (next === tab) void reload();
  };

  return (
    <Shell
      app="gym"
      me={m}
      page={tab}
      setPage={go}
      groups={[[role || "Gym onboarding", links]]}
      touringNav={tour !== null && steps[tour]?.nav}
      logout={logout}
      action={
        <div className="gp-header-actions">
          {gid && <Notifications gym={gid} go={go} />}
          {grant && (
            <div className="gp-club-control" data-tour-id="Active gym">
              <span className="gp-club-mark" aria-hidden="true">
                {data?.gym._id === gid && data.gym.logoUrl ? (
                  <img alt="" src={data.gym.logoUrl} />
                ) : (
                  grant.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((word) => word[0])
                    .join("")
                    .toUpperCase()
                )}
              </span>
              <span className="gp-club-copy">
                <strong>{grant.name}</strong>
                <small>
                  <MapPin size={11} />
                  {data?.gym._id === gid
                    ? data.gym.city
                    : grant.city || m.user.city}
                </small>
              </span>
              <ChevronDown size={16} />
              <select
                aria-label="Active gym"
                className="gp-gym-switcher"
                value={gid}
                onChange={(e) => {
                  const next = m.gyms.find((gym) => gym.id === e.target.value);
                  if (!next) return;
                  const destination =
                    next.role === "trainer"
                      ? "Assigned members"
                      : ["owner", "receptionist"].includes(next.role)
                        ? "Overview"
                        : "Reports";
                  router.push(href(destination, next.id));
                }}
              >
                {m.gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      }
    >
      {tour !== null && steps[tour] && (
        <PortalTour guide="Gym guide" tourSteps={steps} index={tour} change={setTour} />
      )}
      <Title over={grant?.name || "Gym onboarding"} title={tab}>
        {replay && (
          <button type="button" className="primary" data-tour-id="Replay" onClick={() => setTour(0)}>
            <Info size={17} /> Start tour
          </button>
        )}
      </Title>

      {error && (
        <p role="alert" className="gp-alert-error gp-top-alert">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button type="button" className="secondary" onClick={reload}>
            <RefreshCw size={14} /> Retry
          </button>
        </p>
      )}

      {m.invites.map((i) => (
        <section className="card gp-invite-banner" key={i.id}>
          <div className="gp-invite-text">
            <Mail size={18} />
            <p>
              <b>{i.name}</b> invited you to join as <em>{i.role}</em>.
            </p>
          </div>
          <div className="gp-invite-btns">
            {[true, false].map((accept) => (
              <button
                type="button"
                className={accept ? "primary" : "secondary"}
                key={String(accept)}
                data-tour-id={accept ? "Invitation" : undefined}
                onClick={() =>
                  act(
                    () => accept
                      ? joinFirstGym("/gyms/invitations/" + i.id, { accept })
                      : api("/gyms/invitations/" + i.id, "POST", { accept }),
                    accept ? "Invitation accepted." : "Invitation declined.",
                  )
                }
              >
                {accept ? "Accept invitation" : "Decline"}
              </button>
            ))}
          </div>
        </section>
      ))}

      {tab === "Workouts" && gid ? (
        <Workouts key={gid} gym={gid} />
      ) : tab === "Muscle Map" && gid ? (
        <MuscleMap key={gid} />
      ) : tab === "Diet Plans" && gid ? (
        <Templates key={gid} gym={gid} />
      ) : !["owner", "receptionist", "trainer"].includes(role || "") &&
        grant ? (
        <Limited key={gid} path={base} />
      ) : tab === "Reports" ? (
        <Reports path={base} />
      ) : !grant ? (
        <section className="card gp-card gp-enter">
          <div className="cardtop">
            <div>
              <p className="eyebrow">
                <i />
                Onboarding
              </p>
              <h2>Register your gym</h2>
            </div>
            <span className="sq gp-sq-orange">
              <Building2 size={18} />
            </span>
          </div>
          <GymDetails
            save={(b) =>
              act(() => joinFirstGym("/gyms", b), "Gym submitted for approval.")
            }
          />
        </section>
      ) : tab === "Assigned members" ? (
        assigned ? (
          <Trainer key={gid} data={assigned} write={write} />
        ) : (
          <div className="card gp-empty-box">
            <Empty>Loading assignments…</Empty>
          </div>
        )
      ) : !data ? (
        <div className="card gp-empty-box">
          <Empty>Loading gym records…</Empty>
        </div>
      ) : (
        <div className="gp-enter gp-main-stack">
          {/* ===================== OVERVIEW ===================== */}
          {tab === "Overview" && (
            <>
              <section className="hero gp-hero">
                <div>
                  <p className="eyebrow">Front desk</p>
                  <h2>{grant.name}</h2>
                  <p className="gp-hero-sub">
                    Manage check-ins, enrollments, and renewals from one command
                    desk.
                  </p>
                  <div className="heroActions">
                    <button
                      type="button"
                      className="primary gp-hero-cta"
                      onClick={() => go("Enrollment")}
                    >
                      <ClipboardList size={16} />
                      Enroll member
                    </button>
                    <button
                      type="button"
                      className="secondary gp-hero-sec"
                      onClick={() => go("Reception QR")}
                    >
                      <QrCode size={16} />
                      Reception QR
                    </button>
                  </div>
                </div>
              </section>

              <div className="gp-kpi-strip">
                {[
                  {
                    n: data.active,
                    l: "Active subscriptions today",
                    cls: "is-orange",
                    Icon: CheckCircle2,
                  },
                  {
                    n: data.visits,
                    l: "Visits in selected period",
                    cls: "is-ink",
                    Icon: BarChart3,
                  },
                  {
                    n: data.expiries.length,
                    l: "Expiring within 30 days",
                    cls: "",
                    Icon: CalendarClock,
                  },
                ].map(({ n, l, cls, Icon }) => (
                  <div key={l} className={"gp-stat-tile " + cls}>
                    <div className="gp-stat-head">
                      <span>{l}</span>
                      <Icon size={16} />
                    </div>
                    <strong className="gp-tabular">{n}</strong>
                  </div>
                ))}
              </div>

              <div className="gp-overview-grid">
                <section className="card gp-card">
                  <div className="cardtop">
                    <div>
                      <p className="eyebrow">
                        <i />
                        Attendance
                      </p>
                      <h2>Visits by day</h2>
                    </div>
                    <span className="sq">
                      <BarChart3 size={18} />
                    </span>
                  </div>

                  <form
                    className="gp-date-filter"
                    onSubmit={(e) => {
                      e.preventDefault();
                      dates("?start=" + from + "&end=" + to);
                    }}
                  >
                    <div className="formgrid">
                      <label className="field">
                        From
                        <input
                          type="date"
                          value={from}
                          required
                          onChange={(e) => startDate(e.target.value)}
                        />
                      </label>
                      <label className="field">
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

                  <div className="gp-bars-wrap">
                    {Object.entries(data.byDay)
                      .sort()
                      .map(([d, n]) => (
                        <div key={d} className="gp-bar-row">
                          <small className="gp-tabular">{fmt(d)}</small>
                          <div className="gp-bar-track">
                            <i
                              style={{
                                width:
                                  Math.max(
                                    6,
                                    (100 * n) /
                                      Math.max(...Object.values(data.byDay)),
                                  ) + "%",
                              }}
                            />
                          </div>
                          <b className="gp-tabular">{n}</b>
                        </div>
                      ))}
                    {!data.visits && (
                      <div className="gp-empty-box">
                        <Empty>No visits in this period.</Empty>
                      </div>
                    )}
                  </div>
                </section>

                <section className="card gp-card">
                  <div className="cardtop">
                    <div>
                      <p className="eyebrow">
                        <i />
                        Retention
                      </p>
                      <h2>Upcoming renewals</h2>
                    </div>
                    <span className="gp-badge is-orange gp-tabular">
                      {data.expiries.length}
                    </span>
                  </div>
                  <div className="gp-renewals-list">
                    {data.expiries.map((p) => (
                      <div className="gp-renewal-row" key={p.id}>
                        <div className="grow">
                          <b>{p.name}</b>
                          <small className="gp-tabular">Ends {p.end}</small>
                        </div>
                        <button
                          type="button"
                          className="secondary gp-mini-btn"
                          onClick={() => {
                            renew(
                              data.rows.find((r) =>
                                r.periods.some((x) => x.id === p.id),
                              )?.gymMemberId || "",
                            );
                          }}
                        >
                          Renew <ArrowUpRight size={13} />
                        </button>
                      </div>
                    ))}
                    {!data.expiries.length && (
                      <div className="gp-empty-box">
                        <Empty>No upcoming expiries.</Empty>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <section className="card gp-card">
                <div className="cardtop">
                  <div>
                    <p className="eyebrow">
                      <i />
                      Audit log
                    </p>
                    <h2>Visit records</h2>
                  </div>
                  <span className="sq">
                    <Clock size={18} />
                  </span>
                </div>
                <div className="gp-visit-records">
                  {data.attendance.map((v) => (
                    <details className="gp-accordion" key={v._id}>
                      <summary>
                        <span className="gp-accordion-title">
                          <b>{v.member}</b>
                          <span className="gp-tabular gp-muted-inline">
                            {v.date} ·{" "}
                            {new Date(v.at).toLocaleTimeString("en-GB", {
                              timeZone: data.gym.zone,
                            })}
                          </span>
                          <span className="gp-badge">
                            {v.reason || "QR check-in"}
                          </span>
                        </span>
                        <ChevronDown size={15} className="gp-chevron" />
                      </summary>
                      <div className="gp-accordion-body">
                        <Form
                          label="Correct visit time"
                          submit={(f) =>
                            write(
                              "/attendance/" + v._id,
                              "PUT",
                              {
                                at: new Date(
                                  field(f, "at") + "Z",
                                ).toISOString(),
                                reason: field(f, "reason"),
                              },
                              "Attendance correction saved.",
                            )
                          }
                        >
                          <div className="formgrid">
                            <Field
                              type="datetime-local"
                              name="at"
                              label="Corrected time (UTC)"
                              value={v.at.slice(0, 16)}
                            />
                            <Field
                              name="reason"
                              label="Reason for correction"
                            />
                          </div>
                        </Form>
                      </div>
                    </details>
                  ))}
                  {!data.attendance.length && (
                    <div className="gp-empty-box">
                      <Empty>No visit records yet.</Empty>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {/* ===================== MEMBERSHIP PLANS ===================== */}
          {tab === "Membership Plans" && role === "owner" && (
            <OfferEditor gym={data.gym} write={write} />
          )}

          {/* ===================== ENROLLMENT ===================== */}
          {tab === "Enrollment" && (
            <Enrollment
              key={gid + ":" + renewalId}
              gym={data.gym}
              renewalId={renewalId}
              submit={(body, direct) =>
                write(
                  "/enroll",
                  "POST",
                  body,
                  direct
                    ? "Enrollment recorded."
                    : "Request sent for member approval.",
                )
              }
            />
          )}

          {/* ===================== MEMBERS ===================== */}
          {tab === "Members" && (
            <section className="card gp-card">
              <div className="gp-members-toolbar">
                <label className="field grow">
                  <span>Find a member</span>
                  <div className="diet-input-icon-wrap">
                    <Search
                      size={15}
                      className="diet-input-icon"
                      aria-hidden="true"
                    />
                    <input
                      value={query}
                      onChange={(e) => search(e.target.value)}
                      placeholder="Search name, phone or member ID"
                    />
                  </div>
                </label>
                <span className="gp-badge is-dark gp-tabular">
                  {data.rows.length} members
                </span>
              </div>

              <div className="tablewrap gp-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Member",
                        "Phone / address",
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
                              <details
                                className="gp-member-details"
                                key={r._id}
                              >
                                <summary>
                                  <b>{r.name}</b>
                                  <small className="gp-tabular">
                                    {r.gymMemberId}
                                  </small>
                                </summary>
                                <div className="gp-member-drawer">
                                  {["diet", "workout"].map((kind) => {
                                    const assigned = data.assignments?.find(
                                      (a) =>
                                        a.user === r.user && a.kind === kind,
                                    );
                                    return (
                                      assigned && (
                                        <p className="gp-badge" key={kind}>
                                          Assigned {kind}: {assigned.name} ·{" "}
                                          {assigned.effective}
                                        </p>
                                      )
                                    );
                                  })}
                                  {r.periods.map((p) => (
                                    <div
                                      className="gp-drawer-period"
                                      key={p.id}
                                    >
                                      <div className="grow">
                                        <small>
                                          {p.fullName} {p.phone} {p.details}
                                        </small>
                                        <b>
                                          {p.plan} · {p.status}
                                        </b>
                                        <small className="gp-tabular">
                                          {p.start} – {p.end} ·{" "}
                                          {p.daysRemaining} days remaining
                                        </small>
                                      </div>
                                      {p.state === "accepted" && (
                                        <button
                                          type="button"
                                          className="gp-danger-btn"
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
                                    type="button"
                                    className="secondary gp-mini-btn"
                                    onClick={() => renew(r.gymMemberId || "")}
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
                                          <option value="">
                                            Choose trainer
                                          </option>
                                          {data.staff
                                            .filter((s) => s.role === "trainer")
                                            .map((s) => (
                                              <option
                                                key={s.user}
                                                value={s.user}
                                              >
                                                {s.name}
                                              </option>
                                            ))}
                                        </select>
                                      </label>
                                    </Form>
                                  )}
                                </div>
                              </details>
                            </td>
                            <td className="gp-tabular">
                              <b>{period?.phone}</b>
                              <br />
                              <small>
                                {r.periods.at(-1)?.address ||
                                  "Address not recorded"}
                              </small>
                            </td>
                            <td>
                              <b>{period?.plan}</b>
                              <br />
                              <small className="gp-tabular">
                                {period?.duration} {period?.unit}
                              </small>
                            </td>
                            <td className="gp-tabular">{period?.start}</td>
                            <td className="gp-tabular">{period?.end}</td>
                            <td className="gp-tabular">
                              <strong>{period?.daysRemaining}</strong>
                            </td>
                            <td>
                              {period?.status && (
                                <span
                                  className={
                                    "gp-status-pill is-" +
                                    period.status.toLowerCase()
                                  }
                                >
                                  {period.status}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {!data.rows.length && (
                <div className="gp-empty-box">
                  <Empty>No enrollments yet.</Empty>
                </div>
              )}
            </section>
          )}

          {/* ===================== RECEPTION QR ===================== */}
          {tab === "Reception QR" && (
            <div className="gp-reception-layout">
              <Reception id={gid} />
              <section className="card gp-card gp-manual-card">
                <div className="cardtop">
                  <div>
                    <p className="eyebrow">
                      <i />
                      Override
                    </p>
                    <h2>Manual check-in</h2>
                  </div>
                  <span className="sq gp-sq-ink">
                    <Dumbbell size={17} />
                  </span>
                </div>
                <p className="gp-section-sub">
                  Record attendance directly when a member cannot scan the
                  reception QR.
                </p>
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
                  <Field name="gymMemberId" label="Gym member ID" />
                  <Field name="reason" label="Correction or check-in reason" />
                </Form>
              </section>
            </div>
          )}

          {/* ===================== STAFF ===================== */}
          {tab === "Staff" && role === "owner" && (
            <>
              <div className="gp-staff-grid">
                <section className="card gp-card">
                  <div className="cardtop">
                    <div>
                      <p className="eyebrow">
                        <i />
                        Team roster
                      </p>
                      <h2>Gym staff</h2>
                    </div>
                    <span className="gp-badge gp-tabular">
                      {data.staff.length + data.invites.length}
                    </span>
                  </div>
                  <div className="gp-staff-list">
                    {data.invites.map((s) => (
                      <div className="gp-staff-row is-pending" key={s.user}>
                        <span className="gp-roster-avatar is-pending">
                          <Mail size={15} />
                        </span>
                        <div className="grow">
                          <b>{s.name}</b>
                          <small>{s.role} invitation pending</small>
                        </div>
                        <button
                          type="button"
                          className="gp-danger-btn"
                          onClick={() =>
                            write(
                              "/staff/" + s.user,
                              "DELETE",
                              undefined,
                              "Invitation revoked.",
                            )
                          }
                        >
                          <Trash2 size={13} />
                          Revoke
                        </button>
                      </div>
                    ))}
                    {data.staff.map((s) => (
                      <div className="gp-staff-row" key={s.user}>
                        <span className="gp-roster-avatar">
                          {(s.name || s.email || "?")
                            .split(" ")
                            .map((x) => x[0])
                            .slice(0, 2)
                            .join("")}
                        </span>
                        <div className="grow">
                          <b>{s.name}</b>
                          <small>
                            <span className="gp-role-tag">{s.role}</span> ·{" "}
                            {s.email}
                          </small>
                        </div>
                        {s.role !== "owner" && (
                          <button
                            type="button"
                            className="gp-danger-btn"
                            onClick={() =>
                              write(
                                "/staff/" + s.user,
                                "DELETE",
                                undefined,
                                "Staff access revoked.",
                              )
                            }
                          >
                            <Trash2 size={13} />
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="card gp-card">
                  <div className="cardtop">
                    <div>
                      <p className="eyebrow">
                        <i />
                        Grow your team
                      </p>
                      <h2>Invite staff</h2>
                    </div>
                    <span className="sq gp-sq-orange">
                      <UserPlus size={18} />
                    </span>
                  </div>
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
              <RoleEditor path={base} />
            </>
          )}

          {/* ===================== ACCOUNT ===================== */}
          {tab === "Account" && role === "owner" && (
            <div className="gp-account-stack">
              <GymImages key={data.gym._id} gym={data.gym} reload={reload} />
              <section className="card gp-card">
                <div className="cardtop">
                  <div>
                    <p className="eyebrow">
                      <i />
                      Account details
                    </p>
                    <h2>Gym details & location</h2>
                  </div>
                  <span
                    className={
                      "gp-status-pill is-" +
                      (data.gym.status || "pending").toLowerCase()
                    }
                  >
                    {data.gym.status}
                  </span>
                </div>
                <GymDetails
                  gym={data.gym}
                  save={(b) =>
                    write("/profile", "PUT", b, "Gym profile updated.")
                  }
                />
              </section>
            </div>
          )}
        </div>
      )}
    </Shell>
  );
}
