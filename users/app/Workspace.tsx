"use client";
import { useRouter } from "next/navigation";
import { routes } from "./routes";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Award,
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  Flame,
  MapPin,
  QrCode,
  Search,
} from "lucide-react";
import { AssignedPlans } from "./shared/Templates";
import DietPlans from "./DietPlans";
import MuscleMap from "./MuscleMap";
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
  ["Workspace", ["Today", "Visit calendar", "Plans", "Muscle Map", "My Analytics"]],
  ["Membership", ["My gym", "Discover gyms", "Diet plans"]],
  ["Personal", ["Personal QR", "Account"]],
];
function DietCard({ d }: { d: Diet }) {
  return (
    <div className="detail">
      <p className="muted">
        Effective{" "}
        {fmt(d.effective, { day: "numeric", month: "long", year: "numeric" })}
      </p>
      {d.meals.map((meal, i) => (
        <div key={i} className="meal">
          <b>{meal.name}</b>
          <p>{meal.portion}</p>
        </div>
      ))}
      {d.notes && <p>{d.notes}</p>}
    </div>
  );
}
function Clubs({ gyms, open }: { gyms: Gym[]; open: (g: Gym) => void }) {
  return (
    <div className="photos">
      {gyms.map((g) => (
        <button
          key={g._id}
          className="card clubstrip"
          style={{ textAlign: "left" }}
          onClick={() => open(g)}
        >
          <img
            src={g.bannerUrl || g.photos[0] || "/photos/club.jpg"}
            alt={g.name + " training floor"}
          />
          <div className="grow">
            <p className="eyebrow">{g.demo ? "Demo gym" : "Training club"}</p>
            <h3>{g.name}</h3>
            <small>
              {g.locality} · {g.city}
            </small>
          </div>
          <ChevronRight size={16} />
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
        <div className="card">
          <Empty>
            Give your global user ID to reception to request a membership.
          </Empty>
        </div>
      )}
      {m.links.map((l) => (
        <section className="card" key={l._id}>
          <h2>
            <button className="textbtn" onClick={() => openGym(l.gym)}>
              {l.gymName}
            </button>
          </h2>
          {l.gymMemberId && <p>Gym member ID {l.gymMemberId}</p>}
          {l.periods.map((p) => (
            <div className="row" key={p.id}>
              <div className="grow">
                <b>{p.plan}</b>
                <small>
                  {fmt(p.start)} – {fmt(p.end)} · {p.status}
                  {p.status === "active"
                    ? " · " +
                      p.daysRemaining +
                      (p.daysRemaining === 1
                        ? " day remaining"
                        : " days remaining")
                    : ""}
                </small>
              </div>
              {p.state === "pending" &&
                ["accepted", "declined"].map((s) => (
                  <button
                    className="secondary"
                    key={s}
                    onClick={() =>
                      act(
                        () => api("/requests/" + p.id, "POST", { state: s }),
                        "Request " + s + ".",
                      )
                    }
                  >
                    {s === "accepted" ? "Accept" : "Decline"}
                  </button>
                ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
export default function Workspace({ page, detailId = "" }: { page: string; detailId?: string }) {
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
  const change = (next: string) => {
    const route = routes[next];
    if (route) router.push("/" + route);
  };
  return (
    <Shell
      app="users"
      me={m}
      page={page}
      setPage={change}
      groups={groups}
      logout={logout}
      action={<Notifications go={change} />}
    >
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
        {page === "Today" && (
          <span className="date">
            <CalendarDays size={15} />
            {fmt(m.day, {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </Title>
      {page === "Muscle Map" && <MuscleMap />}
      {page === "Today" && (
        <>
          <section className="hero">
            <div>
              <p className="eyebrow">
                <Flame size={16} />
                Current visit streak
              </p>
              <h2>
                {m.streak.current}-day <em>streak.</em>
              </h2>
              <p className="muted">
                Gym and personal check-ins both count toward your streak.
              </p>
              <div className="heroActions">
                <button className="primary" onClick={() => scanner("")}>
                  <QrCode size={17} />
                  Scan QR
                </button>
                <small>
                  <Award size={15} />
                  Personal best · {m.streak.best} days
                </small>
              </div>
            </div>
            <span className="heroTag">
              <MapPin size={11} />
              {near[0]?.name || "Training floor"}
            </span>
          </section>
          <div className="grid2">
            <Calendar m={m} act={act} />
            <TodayList m={m} act={act} planner={() => change("Plans")} />
          </div>
          <div className="sectionhead">
            <h2>Gyms near you</h2>
            <button className="textbtn" onClick={() => change("Discover gyms")}>
              Explore gyms <ArrowUpRight size={15} />
            </button>
          </div>
          <Clubs gyms={near.slice(0, 2)} open={open} />
          {!near.length && (
            <Empty>{problem || "No approved gyms in your city yet."}</Empty>
          )}
          <DietPlans act={act} overview={m.day} />
          {activeDiet && (
            <section className="card foot">
              <DietCard d={activeDiet} />
              <div className="between">
                <h2>Your diet plan</h2>
                <button className="textbtn" onClick={() => change("Diet plans")}>
                  View plan <ChevronRight size={14} />
                </button>
              </div>
            </section>
          )}
        </>
      )}
      {page === "My Analytics" && <Analytics m={m} />}
      {page === "Visit calendar" && <Calendar m={m} act={act} full />}
      {page === "Plans" && (
        <>
          <div className="between sectionhead">
            <p>
              Apply the schedule for{" "}
              {fmt(m.day, { weekday: "long", day: "numeric", month: "long" })}.
            </p>
            <button className="secondary" onClick={() => change("Today")}>
              View today’s workout
            </button>
          </div>
          <AssignedPlans m={m} act={act} />
          <Planner m={m} act={act} />
        </>
      )}
      {page === "My gym" && (
        <>
          <div className="card between" style={{ marginBottom: 15 }}>
            <div>
              <p className="eyebrow">Global user ID</p>
              <h3>{m.user.userId}</h3>
            </div>
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(m.user.userId);
                  copy(true);
                } catch {
                  err("Select the ID and copy it manually.");
                }
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
              {copied ? "Copied" : "Copy ID"}
            </button>
          </div>
          <Membership m={m} act={act} openGym={open} />
        </>
      )}
      {page === "Diet plans" && (
        <div className="stack">
          <DietPlans act={act} hasLegacy={!!m.diets.length}>
            {m.diets.map((d, i) => (
              <section key={d._id} className="card">
                <p className="eyebrow">
                  {d._id === activeDiet?._id
                    ? "Current plan"
                    : d.effective > m.day
                      ? "Upcoming"
                      : "Plan history"}
                </p>
                <h2>Diet plan {m.diets.length - i}</h2>
                <p>{m.links.find((l) => l.gym === d.gym)?.gymName}</p>
                <DietCard d={d} />
              </section>
            ))}
          </DietPlans>
        </div>
      )}
      {page === "Discover gyms" && !detailId && (
        <>
          <div className="card formgrid">
            <label className="field">
              Search by city, locality or gym
              <input
                value={search}
                onChange={(e) => find(e.target.value)}
                placeholder="Search gyms"
              />
            </label>
            <label className="field">
              Facility
              <select value={amenity} onChange={(e) => filter(e.target.value)}>
                <option value="">All facilities</option>
                {[...new Set(gyms.flatMap((g) => g.amenities))].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="sectionhead">
            <h2>Gym directory</h2>
            <Search size={17} />
          </div>
          <Discovery
            gyms={gyms.filter(
              (g) =>
                (g.name + " " + g.city + " " + g.locality)
                  .toLowerCase()
                  .includes(search.toLowerCase()) &&
                (!amenity || g.amenities.includes(amenity)),
            )}
            open={open}
          />
          {!gyms.some(
            (g) =>
              (g.name + " " + g.city + " " + g.locality)
                .toLowerCase()
                .includes(search.toLowerCase()) &&
              (!amenity || g.amenities.includes(amenity)),
          ) && <Empty>{problem || "No matching gyms."}</Empty>}
        </>
      )}
      {detailId && !selected && (
        <section className="card">
          <button onClick={() => open(null)}>Back to directory</button>
          <p role="status">{problem || "Loading gym profile?"}</p>
        </section>
      )}
      {page === "Account" && (
        <section className="card">
          <p className="muted">
            {m.user.email} · {m.user.userId}
          </p>
          <Form
            label="Save profile"
            submit={(f) =>
              act(() => api("/account", "PUT", Object.fromEntries(f)))
            }
          >
            <Field name="name" label="Full name" value={m.user.name} />
            <label>
              Email
              <input type="email" value={m.user.email} readOnly />
            </label>
            <Field
              name="phone"
              label="Phone number"
              type="tel"
              value={m.user.phone}
              required={false}
            />
            <Field name="city" label="City" value={m.user.city} />
            <Field name="zone" label="Timezone" value={m.user.zone} />
          </Form>
          <button className="secondary" onClick={logout}>
            Sign out
          </button>
        </section>
      )}
      {page === "Personal QR" && (
        <div className="grid2">
          <section className="card">
            <h2>New training location</h2>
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
          <section className="card">
            <h2>Your locations</h2>
            {!m.locations.length && (
              <Empty>Add a location to print your personal QR.</Empty>
            )}
            {m.locations.map((l) => (
              <div className="row" key={l._id}>
                <b className="grow">{l.name}</b>
                <button className="textbtn" onClick={() => show(l)}>
                  Open QR
                </button>
                <button
                  className="chip"
                  onClick={() =>
                    act(
                      () => api("/locations/" + l._id, "DELETE"),
                      "QR revoked.",
                    )
                  }
                >
                  Revoke
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
      {selected && (
        <section className="card gymDetail">
          <button className="secondary" onClick={() => open(null)}>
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
          <div className="detail">
            {selected.bio && <p>{selected.bio}</p>}
            <Discovery gyms={[selected]} open={open} profile />
            <p className="eyebrow">
              {selected.demo ? "Hyderabad demo gym" : "Approved gym"}
            </p>
            <p>
              {selected.address}, {selected.city}
            </p>
            {selected.hours && (
              <p>
                <b>Opening hours</b>
                <br />
                {selected.hours}
              </p>
            )}
            {selected.contact && (
              <p>
                <b>Contact</b>
                <br />
                {selected.contact}
              </p>
            )}
            <p>{selected.amenities.join(" · ")}</p>
            <h3>Available plans</h3>
            {selected.plans.map((p) => (
              <p key={p}>{p}</p>
            ))}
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
      {qr && (
        <Modal title={qr.name} close={() => show(null)}>
          <Qr code={qr.token} />
          <p>
            Attendance code <strong>{qr.token}</strong>
          </p>
          <p className="muted">
            Personal check-in · Display with the facility’s permission.
          </p>
          <button className="primary" onClick={() => window.print()}>
            Print QR
          </button>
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
              router.replace(url.pathname + url.search + url.hash, { scroll: false });
            }
          }}
        />
      )}
      {notice}
    </Shell>
  );
}
