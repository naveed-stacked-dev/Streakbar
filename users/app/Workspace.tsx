"use client";
import { useRouter } from "next/navigation";
import { routes } from "./routes";
import { tourSteps } from "./memberTour";
import { PortalTour } from "./shared/PortalTour";
import { tourKey } from "./shared/api";
import { HeightField, formatHeight } from "./HeightField";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  Info,
  Lock,
  LogOut,
  MapPin,
  Phone,
  Printer,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AssignedWorkouts } from "./shared/Templates";
import DietPlans from "./DietPlans";
import MuscleMap, { BodyFigure } from "./MuscleMap";
import Analytics from "./Analytics";
import Notifications from "./shared/Notifications";
import Pin from "./SharedPin";
import Discovery from "./Discovery";
import Calendar from "./Calendar";
import { TodayList, Planner } from "./Workout";
import Scanner from "./Scanner";
import { api, fmt } from "./shared/api";
import {
  Auth,
  Empty,
  Field,
  Form,
  Loading,
  Modal,
  Qr,
  Shell,
  Title,
  useAccount,
} from "./shared/UI";
import type { Gym, Diet, Me, Action } from "./shared/types";

const groups: [string, string[]][] = [
  ["Workspace", ["Today", "Visit calendar", "Workouts", "Muscle Map", "My Analytics"]],
  ["Membership", ["My gym", "Discover gyms", "Diet plans"]],
  ["Personal", ["Personal QR", "Account"]],
];

function DietCard({ d }: { d: Diet }) {
  return (
    <div className="detail diet-legacy-detail">
      <p className="muted">
        Effective{" "}
        {fmt(d.effective, { day: "numeric", month: "long", year: "numeric" })}
      </p>
      <div className="diet-legacy-meals">
        {d.meals.map((meal, i) => (
          <div key={i} className="meal">
            <b>{meal.name}</b>
            <p>{meal.portion}</p>
          </div>
        ))}
      </div>
      {d.notes && <p className="muted">{d.notes}</p>}
    </div>
  );
}

function Clubs({ gyms, open }: { gyms: Gym[]; open: (g: Gym) => void }) {
  return (
    <div className="photos">
      {gyms.map((g) => (
        <button
          key={g._id}
          type="button"
          className="card clubstrip sb-club-card"
          style={{ textAlign: "left" }}
          onClick={() => open(g)}
        >
          <img
            src={g.bannerUrl || g.photos[0] || "/photos/club.jpg"}
            alt={g.name + " training floor"}
          />
          <div className="grow">
            <p className="eyebrow">
              <i />
              {g.demo ? "Demo gym" : "Training club"}
            </p>
            <h3>{g.name}</h3>
            <small>
              <MapPin size={12} />
              {g.locality} · {g.city}
            </small>
          </div>
          <span className="sb-club-arrow" aria-hidden="true">
            <ChevronRight size={17} />
          </span>
        </button>
      ))}
    </div>
  );
}

function Membership({
  m,
  act,
  openGym,
}: {
  m: Me;
  act: Action;
  openGym: (id: string) => void;
}) {
  return (
    <div className="stack">
      {m.links.length === 0 && (
        <div className="card sb-empty-box">
          <span className="sb-empty-icon">
            <Building2 size={22} />
          </span>
          <Empty>
            Give your global user ID to reception to request a membership.
          </Empty>
        </div>
      )}
      {m.links.map((l) => (
        <section className="card mygym-card" key={l._id}>
          <div className="cardtop">
            <div>
              <p className="eyebrow">
                <i />
                Linked club
              </p>
              <h2>
                <button
                  type="button"
                  className="textbtn mygym-link-btn"
                  onClick={() => openGym(l.gym)}
                >
                  {l.gymName} <ArrowUpRight size={18} />
                </button>
              </h2>
              {l.gymMemberId && (
                <p className="muted sb-tabular">Gym member ID {l.gymMemberId}</p>
              )}
            </div>
            <span className="sq">
              <Building2 size={18} />
            </span>
          </div>
          <div className="mygym-periods">
            {l.periods.map((p) => (
              <div className="row mygym-period-row" key={p.id}>
                <div className="grow">
                  <div className="mygym-period-head">
                    <b>{p.plan}</b>
                    <span
                      className={
                        "mygym-status-pill is-" + p.status.toLowerCase()
                      }
                    >
                      {p.status}
                    </span>
                  </div>
                  <small className="sb-tabular">
                    {fmt(p.start)} – {fmt(p.end)}
                    {p.status === "active"
                      ? " · " +
                        p.daysRemaining +
                        (p.daysRemaining === 1
                          ? " day remaining"
                          : " days remaining")
                      : ""}
                  </small>
                </div>
                {p.state === "pending" && (
                  <div className="mygym-req-btns">
                    {["accepted", "declined"].map((s) => (
                      <button
                        type="button"
                        className={s === "accepted" ? "primary" : "secondary"}
                        key={s}
                        onClick={() =>
                          act(
                            () =>
                              api("/requests/" + p.id, "POST", { state: s }),
                            "Request " + s + ".",
                          )
                        }
                      >
                        {s === "accepted" ? "Accept" : "Decline"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function Workspace({
  page,
  detailId = "",
}: {
  page: string;
  detailId?: string;
}) {
  const router = useRouter();
  const { me: m, ready, refresh, act, logout, notice } = useAccount("users"),
    [gyms, clubs] = useState<Gym[]>([]),
    [problem, err] = useState(""),
    [scan, scanner] = useState<string | null>(null),
    [qr, show] = useState<{ name: string; token: string } | null>(null),
    [search, find] = useState(""),
    [amenity, filter] = useState(""),
    [copied, copy] = useState(false);
  const userId = m?.user._id;
  const [tour, setTour] = useState<number | null>(null);
  useEffect(() => {
    if (!userId || sessionStorage.getItem(tourKey) !== userId) return;
    if (page !== "Today") {
      router.replace("/today");
      return;
    }
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem(tourKey);
      setTour(0);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [userId, page, router]);

  useEffect(() => {
    if (!userId) return;
    api<Gym[]>("/discovery")
      .then(clubs)
      .catch((e) => err(e.message));
  }, [userId]);

  const [profile, setProfile] = useState<Gym | null>(null);
  const selected =
    gyms.find((gym) => gym._id === detailId) ||
    (profile?._id === detailId ? profile : null);

  useEffect(() => {
    if (!userId || !detailId || gyms.some((g) => g._id === detailId)) return;
    let live = true;
    api<Gym>("/gym-profile/" + encodeURIComponent(detailId))
      .then((g) => {
        if (live) setProfile(g);
      })
      .catch((e) => {
        if (live) err(e.message);
      });
    return () => {
      live = false;
    };
  }, [userId, detailId, gyms]);

  function open(gym: Gym | string | null) {
    const id = typeof gym === "string" ? gym : gym?._id;
    router.push("/discover-gyms" + (id ? "/" + encodeURIComponent(id) : ""));
  }

  if (!ready) return <Loading />;
  if (!m)
    return (
      <>
        <Auth app="users" onLogin={refresh} />
        {notice}
      </>
    );

  const activeDiet = m.diets.find((d) => d.effective <= m.day),
    near = gyms.filter(
      (g) => g.city.toLowerCase() === m.user.city.toLowerCase(),
    );
  const filteredGyms = gyms.filter(
    (g) =>
      (g.name + " " + g.city + " " + g.locality)
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!amenity || g.amenities.includes(amenity)),
  );
  const allAmenities = [...new Set(gyms.flatMap((g) => g.amenities))];
  const initials = m.user.name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
  const change = (next: string) => {
    const route = routes[next];
    if (route) router.push("/" + route);
  };

  async function copyUserId() {
    try {
      await navigator.clipboard.writeText(m!.user.userId);
      copy(true);
      window.setTimeout(() => copy(false), 2500);
    } catch {
      err("Select the ID and copy it manually.");
    }
  }

  const todayDone = m.session.items.filter((i) => i.done).length;
  const todayTotal = m.session.items.length;

  return (
    <Shell
      app="users"
      me={m}
      page={page}
      setPage={change}
      groups={groups}
      touringNav={tour !== null && tourSteps[tour].nav}
      logout={logout}
      action={<Notifications request={api} go={change} />}
    >
      {tour !== null && (
        <PortalTour guide="Member guide" tourSteps={tourSteps} index={tour} change={setTour} />
      )}
      <Title
        over={
          page === "Today"
            ? "Training overview"
            : groups.find((g) => g[1].includes(page))?.[0] || "Workspace"
        }
        title={
          selected
            ? selected.name
            : page === "Today"
              ? "Today’s dashboard"
              : page
        }
      >
        {page === "Account" && (
          <button type="button" className="primary" onClick={() => {
            sessionStorage.setItem(tourKey, m.user._id);
            change("Today");
          }}>
            <Info size={17} /> Start tour
          </button>
        )}
        {page === "Today" && (
          <>
            <button
              type="button"
              className="map-shortcut"
              aria-label="Open Muscle Map"
              onClick={() => change("Muscle Map")}
            >
              <span className="map-figure" aria-hidden="true">
                <BodyFigure female={m.user.gender === "Female"} back={false} />
              </span>
              <span className="map-shortcut-tag" aria-hidden="true">
                Muscle Map
              </span>
            </button>
            <span className="date today-date-pill">
              <CalendarDays size={15} />
              {fmt(m.day, {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </>
        )}
      </Title>

      {page === "Muscle Map" && (
        <MuscleMap initialFemale={m.user.gender === "Female"} />
      )}

      {/* ===================== /TODAY ===================== */}
      {page === "Today" && (
        <div className="today-page sb-enter">
          <section className="hero today-hero">
            <div>
              <p className="eyebrow today-hero-eyebrow">
                <Flame size={16} />
                Current visit streak
              </p>
              <h2 className="sb-tabular">
                {m.streak.current}-day <em>streak.</em>
              </h2>
              <p className="muted">
                Gym and personal check-ins both count toward your streak.
              </p>
              <div className="heroActions">
                <button
                  type="button"
                  className="primary today-scan-btn"
                  data-tour-id="Scan QR"
                  onClick={() => scanner("")}
                >
                  <QrCode size={17} />
                  Scan QR
                </button>
                <span className="today-best-pill sb-tabular">
                  <Award size={15} />
                  Personal best · {m.streak.best} days
                </span>
              </div>
            </div>
            <span className="heroTag">
              <MapPin size={11} />
              {near[0]?.name || "Training floor"}
            </span>
          </section>

          <section className="today-profile" aria-label="Body profile">
            <button
              type="button"
              className="profile-values"
              onClick={() => change("Account")}
              aria-label="Edit body profile"
            >
              <span>
                Height
                <strong className="sb-tabular">
                  {formatHeight(m.user)}
                </strong>
              </span>
              <span>
                Weight
                <strong className="sb-tabular">
                  {m.user.weightKg ? m.user.weightKg + " kg" : "Add"}
                </strong>
              </span>
              <span>
                Gender
                <strong>{m.user.gender || "Add"}</strong>
              </span>
              <span className="profile-values-cta" aria-hidden="true">
                {todayTotal > 0 ? (
                  <>
                    <Dumbbell size={14} />
                    {todayDone}/{todayTotal} done
                  </>
                ) : (
                  <>
                    Edit <ChevronRight size={14} />
                  </>
                )}
              </span>
            </button>
          </section>

          <div className="grid2 today-main-grid">
            <Calendar m={m} act={act} />
            <TodayList m={m} act={act} planner={() => change("Workouts")} />
          </div>

          <section className="today-gyms-section">
            <div className="sectionhead">
              <div>
                <p className="eyebrow">
                  <i />
                  Local clubs
                </p>
                <h2>Gyms near you</h2>
              </div>
              <button
                type="button"
                className="textbtn"
                onClick={() => change("Discover gyms")}
              >
                Explore gyms <ArrowUpRight size={15} />
              </button>
            </div>
            <Clubs gyms={near.slice(0, 2)} open={open} />
            {!near.length && (
              <div className="card sb-inline-empty">
                <Empty>{problem || "No approved gyms in your city yet."}</Empty>
              </div>
            )}
          </section>

          <div className="today-diet-section">
            <DietPlans act={act} overview={m.day} />
            {activeDiet && (
              <section className="card foot today-diet-card">
                <div className="between today-diet-head">
                  <div>
                    <p className="eyebrow">
                      <i />
                      Nutrition
                    </p>
                    <h2>Your diet plan</h2>
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => change("Diet plans")}
                  >
                    <UtensilsCrossed size={14} />
                    View plan <ChevronRight size={14} />
                  </button>
                </div>
                <DietCard d={activeDiet} />
              </section>
            )}
          </div>
        </div>
      )}

      {/* ===================== /ANALYTICS ===================== */}
      {page === "My Analytics" && <Analytics m={m} />}

      {/* ===================== /VISIT-CALENDAR ===================== */}
      {page === "Visit calendar" && <Calendar m={m} act={act} full />}

      {/* ===================== /WORKOUTS ===================== */}
      {page === "Workouts" && (
        <div className="plans-page sb-enter">
          <div className="card plans-intro-bar">
            <div>
              <p className="eyebrow">
                <i />
                Active date
              </p>
              <p className="plans-intro-text">
                Apply the schedule for{" "}
                <strong>
                  {fmt(m.day, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </strong>
                .
              </p>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => change("Today")}
            >
              <Dumbbell size={15} />
              View today’s workout
            </button>
          </div>
          <AssignedWorkouts m={m} act={act} />
          <Planner m={m} act={act} />
        </div>
      )}

      {/* ===================== /MY-GYM ===================== */}
      {page === "My gym" && (
        <div className="sb-enter stack">
          <div className="acct-id-banner">
            <div>
              <p className="eyebrow acct-id-eyebrow">Global user ID</p>
              <h3 className="sb-tabular">{m.user.userId}</h3>
            </div>
            <button
              type="button"
              className="primary"
              onClick={copyUserId}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
              {copied ? "Copied" : "Copy ID"}
            </button>
          </div>
          <Membership m={m} act={act} openGym={open} />
        </div>
      )}

      {/* ===================== /DIET-PLANS ===================== */}
      {page === "Diet plans" && (
        <div className="stack sb-enter">
          <DietPlans act={act} hasLegacy={!!m.diets.length}>
            {m.diets.map((d, i) => (
              <section key={d._id} className="card">
                <p className="eyebrow">
                  <i />
                  {d._id === activeDiet?._id
                    ? "Current plan"
                    : d.effective > m.day
                      ? "Upcoming"
                      : "Plan history"}
                </p>
                <h2>Diet plan {m.diets.length - i}</h2>
                <p className="muted">
                  {m.links.find((l) => l.gym === d.gym)?.gymName}
                </p>
                <DietCard d={d} />
              </section>
            ))}
          </DietPlans>
        </div>
      )}

      {/* ===================== /DISCOVER-GYMS ===================== */}
      {page === "Discover gyms" && !detailId && (
        <div className="disc-page sb-enter">
          <section className="card disc-search-card">
            <div className="disc-search-grid">
              <label className="field disc-search-input-wrap">
                <span>Search by city, locality or gym</span>
                <div className="diet-input-icon-wrap">
                  <Search size={16} className="diet-input-icon" aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(e) => find(e.target.value)}
                    placeholder="Search gyms"
                  />
                </div>
              </label>
              <label className="field">
                <span>Facility</span>
                <select
                  value={amenity}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">All facilities</option>
                  {allAmenities.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <div className="disc-result-meta">
                <span className="disc-count-pill sb-tabular">
                  {filteredGyms.length}{" "}
                  {filteredGyms.length === 1 ? "gym" : "gyms"}
                </span>
                {(search || amenity) && (
                  <button
                    type="button"
                    className="disc-clear-btn"
                    onClick={() => {
                      find("");
                      filter("");
                    }}
                  >
                    <X size={13} /> Clear
                  </button>
                )}
              </div>
            </div>
          </section>

          <div className="sectionhead disc-head">
            <div>
              <p className="eyebrow">
                <i />
                Explore nearby
              </p>
              <h2>Gym directory</h2>
            </div>
            <span className="sq">
              <Search size={17} />
            </span>
          </div>

          <Discovery gyms={filteredGyms} open={open} />

          {!filteredGyms.length && (
            <div className="card sb-empty-box">
              <span className="sb-empty-icon">
                <Building2 size={22} />
              </span>
              <Empty>{problem || "No matching gyms."}</Empty>
              {(search || amenity) && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    find("");
                    filter("");
                  }}
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {detailId && !selected && (
        <section className="card sb-enter stack">
          <button
            type="button"
            className="diet-back-btn"
            style={{ justifySelf: "start" }}
            onClick={() => open(null)}
          >
            <ArrowLeft size={15} />
            Back to directory
          </button>
          <p role="status" className="muted">
            {problem || "Loading gym profile…"}
          </p>
        </section>
      )}

      {selected && (
        <section className="card gymDetail sb-enter">
          <button
            type="button"
            className="diet-back-btn"
            onClick={() => open(null)}
          >
            <ArrowLeft size={15} />
            Back to directory
          </button>
          <div className="gymProfileBanner">
            <img
              className="photo"
              src={
                selected.bannerUrl || selected.photos[0] || "/photos/club.jpg"
              }
              alt={selected.name + " banner"}
            />
            {selected.logoUrl && (
              <img
                className="gymProfileLogo"
                src={selected.logoUrl}
                alt={selected.name + " logo"}
              />
            )}
          </div>
          <div className="gym-detail-grid">
            <div className="detail gym-detail-main">
              <p className="eyebrow">
                <i />
                {selected.demo ? "Hyderabad demo gym" : "Approved gym"}
              </p>
              {selected.bio && <p className="gym-bio-lead">{selected.bio}</p>}

              <div className="gym-info-cards">
                <div className="gym-info-tile">
                  <MapPin size={16} />
                  <div>
                    <small>Address</small>
                    <b>
                      {selected.address}, {selected.city}
                    </b>
                  </div>
                </div>
                {selected.hours && (
                  <div className="gym-info-tile">
                    <Clock size={16} />
                    <div>
                      <small>Opening hours</small>
                      <b>{selected.hours}</b>
                    </div>
                  </div>
                )}
                {selected.contact && (
                  <div className="gym-info-tile">
                    <Phone size={16} />
                    <div>
                      <small>Contact</small>
                      <b>{selected.contact}</b>
                    </div>
                  </div>
                )}
              </div>

              {selected.amenities.length > 0 && (
                <div className="gym-section-block">
                  <h3>Facilities</h3>
                  <div className="gym-amenity-chips">
                    {selected.amenities.map((a) => (
                      <span className="diet-badge" key={a}>
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selected.plans.length > 0 && (
                <div className="gym-section-block">
                  <h3>Available plans</h3>
                  <div className="gym-plan-list">
                    {selected.plans.map((p) => (
                      <div className="gym-plan-pill" key={p}>
                        <Sparkles size={14} />
                        <span>{p}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="gym-detail-map">
              <Discovery gyms={[selected]} open={open} profile />
            </div>
          </div>

          {!!(
            selected.photos.length > 1 || selected.ambiencePhotos?.length
          ) && (
            <section className="foot">
              <h2>Gym ambience</h2>
              <div className="gymGallery">
                {[
                  ...new Set([
                    ...selected.photos.slice(1),
                    ...(selected.ambiencePhotos || []),
                  ]),
                ].map((src, index) => (
                  <a href={src} key={src} target="_blank" rel="noreferrer">
                    <img
                      loading="lazy"
                      alt={`${selected.name} ambience photo ${index + 1}`}
                      src={src}
                    />
                  </a>
                ))}
              </div>
            </section>
          )}
        </section>
      )}

      {/* ===================== /ACCOUNT ===================== */}
      {page === "Account" && (
        <div className="acct-page sb-enter">
          <section className="acct-identity-card">
            <div className="acct-id-left">
              <span className="acct-avatar-lg">{initials}</span>
              <div>
                <p className="eyebrow acct-id-eyebrow">Streakbar Member</p>
                <h2>{m.user.name}</h2>
                <p className="acct-email">{m.user.email}</p>
              </div>
            </div>
            <div className="acct-id-right">
              <div className="acct-id-chip">
                <small>Global user ID</small>
                <strong className="sb-tabular">{m.user.userId}</strong>
              </div>
              <button
                type="button"
                className="primary acct-copy-btn"
                onClick={copyUserId}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy ID"}
              </button>
            </div>
          </section>

          <section className="card acct-form-card">
            <div className="cardtop">
              <div>
                <p className="eyebrow">
                  <i />
                  Profile settings
                </p>
                <h2>Manage your details</h2>
              </div>
              <span className="sq">
                <UserRound size={18} />
              </span>
            </div>

            <Form
              label="Save profile"
              submit={(f) =>
                act(() => api("/account", "PUT", Object.fromEntries(f)))
              }
            >
              <div className="acct-group">
                <h3>Personal details</h3>
                <div className="formgrid acct-grid">
                  <Field name="name" label="Full name" value={m.user.name} />
                  <label>
                    <span className="acct-lock-label">
                      Email <Lock size={12} />
                    </span>
                    <input type="email" value={m.user.email} readOnly />
                  </label>
                  <Field
                    name="phone"
                    label="Phone number"
                    type="tel"
                    value={m.user.phone}
                    required={false}
                  />
                </div>
              </div>

              <div className="acct-group">
                <h3>Body profile</h3>
                <p className="sb-section-sub">
                  Used on your dashboard and to personalize your Muscle Map view.
                </p>
                <div className="body-fields">
                  <HeightField user={m.user} />
                  <label>
                    Weight (kg)
                    <input
                      name="weightKg"
                      type="number"
                      inputMode="decimal"
                      min="0.1"
                      max="1000"
                      step="any"
                      placeholder="e.g. 72"
                      className="sb-tabular"
                      defaultValue={m.user.weightKg ?? ""}
                    />
                  </label>
                  <label>
                    Gender
                    <select name="gender" defaultValue={m.user.gender || ""}>
                      <option value="">Prefer not to say</option>
                      <option>Male</option>
                      <option>Female</option>
                      <option>Non-binary</option>
                      <option>Other</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="acct-group">
                <h3>Location & timezone</h3>
                <div className="formgrid acct-grid">
                  <Field name="city" label="City" value={m.user.city} />
                  <Field name="zone" label="Timezone" value={m.user.zone} />
                </div>
              </div>
            </Form>

            <div className="acct-danger-bar">
              <div>
                <b>Sign out of Streakbar</b>
                <small>You can sign back in anytime with your email or Google account.</small>
              </div>
              <button
                type="button"
                className="secondary acct-signout-btn"
                onClick={logout}
              >
                <LogOut size={15} />
                Sign out
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ===================== /PERSONAL-QR ===================== */}
      {page === "Personal QR" && (
        <div className="qr-page sb-enter">
          <div className="qr-layout">
            <section className="card qr-builder-card">
              <div className="cardtop">
                <div>
                  <p className="eyebrow">
                    <i />
                    Self check-in pass
                  </p>
                  <h2>New training location</h2>
                </div>
                <span className="sq qr-head-sq">
                  <QrCode size={19} />
                </span>
              </div>
              <p className="sb-section-sub">
                Create a printable QR for a home gym, park, or studio so every
                session counts toward your streak.
              </p>
              <Form
                label="Create personal QR"
                submit={(f) =>
                  act(
                    () =>
                      api("/locations", "POST", {
                        ...Object.fromEntries(f),
                        pin: JSON.parse(String(f.get("pin") || "null")),
                      }),
                    "Personal QR ready.",
                  )
                }
              >
                <Field name="name" label="Location name" />
                <Pin />
                <Field
                  name="zone"
                  label="Location timezone"
                  value={m.user.zone}
                />
              </Form>
            </section>

            <section className="card qr-deck-card">
              <div className="cardtop">
                <div>
                  <p className="eyebrow">
                    <i />
                    Active passes
                  </p>
                  <h2>Your locations</h2>
                </div>
                <span className="planner-count-pill sb-tabular">
                  {m.locations.length} saved
                </span>
              </div>

              {!m.locations.length && (
                <div className="sb-empty-box qr-empty-box">
                  <span className="sb-empty-icon">
                    <QrCode size={24} />
                  </span>
                  <Empty>Add a location to print your personal QR.</Empty>
                </div>
              )}

              <div className="qr-pass-list">
                {m.locations.map((l) => (
                  <article className="qr-pass-card" key={l._id}>
                    <div className="qr-pass-visual" aria-hidden="true">
                      <QrCode size={24} />
                    </div>
                    <div className="grow qr-pass-body">
                      <b>{l.name}</b>
                      <small className="sb-tabular qr-pass-code" title={l.token}>
                        Code · {l.token}
                      </small>
                    </div>
                    <div className="qr-pass-actions">
                      <button
                        type="button"
                        className="primary qr-open-btn"
                        onClick={() => show(l)}
                      >
                        Open QR
                      </button>
                      <button
                        type="button"
                        className="diet-card-delete-btn qr-revoke-btn"
                        onClick={() =>
                          act(
                            () => api("/locations/" + l._id, "DELETE"),
                            "QR revoked.",
                          )
                        }
                      >
                        <Trash2 size={14} />
                        Revoke
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {qr && (
        <Modal title={qr.name} className="qr-pass-dialog" close={() => show(null)}>
          <div className="qr-modal-pass">
            <Qr code={qr.token} />
            <div className="qr-code-badge sb-tabular">
              <small>Attendance code</small>
              <strong>{qr.token}</strong>
            </div>
            <p className="muted qr-modal-note">
              Personal check-in · Display with the facility’s permission.
            </p>
            <button
              type="button"
              className="primary qr-print-btn"
              onClick={() => window.print()}
            >
              <Printer size={16} />
              Print QR
            </button>
          </div>
        </Modal>
      )}

      {scan !== null && (
        <Scanner
          act={act}
          close={() => {
            scanner(null);
            if (new URLSearchParams(location.search).has("scan")) {
              const url = new URL(location.href);
              url.searchParams.delete("scan");
              router.replace(url.pathname + url.search + url.hash, {
                scroll: false,
              });
            }
          }}
        />
      )}

      {notice}
    </Shell>
  );
}
