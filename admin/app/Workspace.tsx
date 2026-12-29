"use client";
import Notifications from "../../users/app/shared/Notifications";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { adminGroups, routes } from "./routes";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Users,
  CalendarDays,
  Check,
  UserCheck,
  Footprints,
  Plus,
  Search,
  MapPin,
  ClipboardCheck,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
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

const benefits = [
  "Manage memberships and track renewals",
  "Record attendance with QR check-ins",
  "Assign workout routines and diet plans",
  "Manage staff access and view gym reports",
];

function GymPricing() {
  return (
    <section className="ad-pricing" aria-label="Gym subscription plans">
      {[1, 3].map((months) => {
        const price = months === 1 ? 1399 : 3000;
        const savings = months * 1399 - price;
        return (
          <article className="ad-plan" key={months}>
            <div className="ad-plan-heading">
              <h2>{months === 1 ? "1 month" : "3 months"}</h2>
              {savings > 0 && <span>Save ₹{savings.toLocaleString("en-IN")}</span>}
            </div>
            <strong>₹{price.toLocaleString("en-IN")}</strong>
            <p>{months === 1 ? "For one month" : "Equivalent to ₹1,000 per month"}</p>
            <ul>
              {benefits.map((benefit) => (
                <li key={benefit}>
                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}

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
    if (allowed && page !== "Account" && page !== "Pricing")
      reload().catch((e) => err(e.message));
  }, [allowed, page, reload]);
  if (!a.ready) return <Loading />;
  if (!a.me)
    return (
      <>
        <Auth app="admin" onLogin={a.refresh} />
        {a.notice}
      </>
    );
  const isUsers = page === "Users";
  const term = q.trim().toLowerCase();
  const gyms = (d?.gyms || []).filter(
      (g) =>
        [g.name, g.city].join(" ").toLowerCase().includes(term) &&
        (!status || g.status === status),
    ),
    users = (d?.users || []).filter((u) =>
      [u.name, u.email, u.memberId, u.city]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  const pending = d?.gyms.filter((g) => g.status === "pending") || [];
  const count = isUsers ? users.length : gyms.length;
  const reset = () => {
    filter("");
    search("");
  };
  function review() {
    if (pending.length === 1)
      return router.push("/gyms/" + encodeURIComponent(pending[0]._id));
    search("");
    filter(pending.length ? "pending" : "");
    document.getElementById("directory")?.scrollIntoView({ block: "start" });
  }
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
      groups={adminGroups}
      action={
        allowed && (
          <Notifications
            admin
            request={api}
            go={(id) => router.push("/gyms/" + encodeURIComponent(id))}
          />
        )
      }
      logout={() => {
        load(null);
        a.logout();
      }}
    >
      <Title title={page === "Pricing" ? "Gym pricing" : page} over="Platform administration">
        {page === "Pricing" ? null : allowed && page === "Gyms" ? (
          <button
            className="primary ad-primary"
            onClick={() => create(crypto.randomUUID())}
          >
            <Plus size={17} />
            Add gym
          </button>
        ) : (
          <span className="ad-date">
            <CalendarDays size={16} />
            {new Date().toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </Title>
      {!allowed ? (
        <Empty>
          Platform admin access required. Sign in with your administrator
          account.
        </Empty>
      ) : page === "Pricing" ? (
        <GymPricing />
      ) : page === "Account" ? (
        <div className="ad-stack">
          <section className="ad-profile">
            <span className="ad-profile-initials" aria-hidden="true">
              {a.me.user.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase()}
            </span>
            <div>
              <p className="eyebrow">
                <ShieldCheck size={16} />
                Platform administrator
              </p>
              <h2>{a.me.user.name}</h2>
              <p>{a.me.user.email}</p>
            </div>
          </section>
          <section className="card ad-panel">
            <h2>
              <UserRound size={22} />
              Admin profile
            </h2>
            <Form
              label="Save changes"
              submit={(form) =>
                a.act(
                  () => api("/account", "PUT", Object.fromEntries(form)),
                  "Profile updated.",
                )
              }
            >
              <div className="ad-form-grid">
                <Field name="name" label="Full name" value={a.me.user.name} />
                <label>
                  Email
                  <input type="email" readOnly value={a.me.user.email} />
                </label>
                <Field
                  name="phone"
                  label="Phone number"
                  type="tel"
                  value={a.me.user.phone}
                  required={false}
                />
                <Field name="city" label="City" value={a.me.user.city} />
                <Field name="zone" label="Timezone" value={a.me.user.zone} />
              </div>
            </Form>
          </section>
          <section className="card ad-panel">
            <h2>Create administrator</h2>
            <Form label="Create administrator" submit={(form) => a.act(
              () => api("/admin/accounts", "POST", Object.fromEntries(form)),
              "Administrator created.",
            )}>
              <div className="ad-form-grid">
                <Field name="name" label="Full name" />
                <Field name="email" label="Administrator email" type="email" />
                <Field name="password" label="Password (at least 10 characters)" type="password" />
                <Field name="city" label="City" />
                <Field name="zone" label="Timezone" value={a.me.user.zone} />
              </div>
            </Form>
          </section>
        </div>
      ) : !d ? (
        <Empty>{error || "Loading platform records…"}</Empty>
      ) : (
        <div className="ad-stack">
          {page === "Overview" && (
            <>
              <section className="ad-hero">
                <div>
                  <p className="eyebrow">
                    <ClipboardCheck size={17} />
                    Gym approvals
                  </p>
                  <h2>
                    {pending.length
                      ? pending.length.toLocaleString() +
                        " " +
                        (pending.length === 1
                          ? "gym needs review"
                          : "gyms need review")
                      : "All caught up"}
                  </h2>
                  <p>
                    {pending.length
                      ? "Review gym details before they appear in discovery."
                      : "No gyms are waiting for approval."}
                  </p>
                  <button className="primary" onClick={review}>
                    {pending.length ? "Review requests" : "Browse gyms"}
                    <ArrowUpRight size={17} />
                  </button>
                </div>
              </section>
              <div className="ad-metrics">
                {(
                  [
                    [d.gyms.length, "Registered gyms", Building2],
                    [d.users.length, "Platform users", Users],
                    [d.active, "Active subscriptions", UserCheck],
                    [d.visits, "Recorded gym visits", Footprints],
                  ] as const
                ).map(([n, label, Icon]) => (
                  <div className="card" key={label}>
                    <span>
                      <Icon size={17} />
                      {label}
                    </span>
                    <strong>{n.toLocaleString()}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
          {requestId && (
            <Modal
              className="ad-create"
              title="Add gym"
              close={() => create("")}
            >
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
                  ) {
                    reset();
                    create("");
                  }
                }}
              >
                <div className="ad-form-grid">
                  {[
                    "name",
                    "city",
                    "locality",
                    "address",
                    "hours",
                    "contact",
                  ].map((key) => (
                    <Field
                      key={key}
                      name={key}
                      label={key[0].toUpperCase() + key.slice(1)}
                    />
                  ))}
                  <Field
                    name="ownerEmail"
                    label="Registered owner email"
                    type="email"
                  />
                  <Field name="zone" label="Timezone" value="Asia/Kolkata" />
                  <Field name="plans" label="Plan names (comma separated)" />
                  <Field
                    name="amenities"
                    label="Facilities (comma separated)"
                  />
                </div>
              </Form>
            </Modal>
          )}
          <section id="directory" className="card ad-directory">
            <div className="ad-directory-top">
              <h2>
                {isUsers ? "Platform users" : "Gym directory"}{" "}
                <span className="ad-count">{count}</span>
              </h2>
              <div className="ad-filters">
                <label className="ad-search">
                  <Search size={17} />
                  <input
                    type="search"
                    aria-label="Search records"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                    placeholder={
                      isUsers
                        ? "Name, email, city or user ID"
                        : "Search gym or city"
                    }
                  />
                </label>
                {!isUsers && (
                  <select
                    aria-label="Listing status"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {["pending", "approved", "suspended"].map((value) => (
                      <option key={value} value={value}>
                        {value[0].toUpperCase() + value.slice(1)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="ad-records">
              <div className="ad-record ad-columns" aria-hidden="true">
                <span>{isUsers ? "User" : "Gym"}</span>
                <span>City</span>
                <span>{isUsers ? "Global user ID" : "Status"}</span>
                <span />
              </div>
              {(isUsers ? users : gyms).map((record) => {
                const person = "email" in record;
                return (
                  <Link
                    key={record._id}
                    href={
                      (person ? "/users/" : "/gyms/") +
                      encodeURIComponent(record._id)
                    }
                    className="ad-record"
                  >
                    <span className="ad-identity">
                      <span className="ad-avatar" aria-hidden="true">
                        {person ? (
                          record.name
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join("")
                            .toUpperCase()
                        ) : (
                          <Building2 size={19} />
                        )}
                      </span>
                      <span>
                        <b>{record.name}</b>
                        {person ? (
                          <small>{record.email}</small>
                        ) : (
                          record.demo && <small>Demo gym</small>
                        )}
                      </span>
                    </span>
                    <span className="ad-city">
                      <MapPin size={14} />
                      {record.city}
                    </span>
                    {person ? (
                      <span className="ad-code">{record.memberId}</span>
                    ) : (
                      <span className={"ad-state " + record.status}>
                        {record.status}
                      </span>
                    )}
                    <span className="ad-details">
                      Details <ArrowUpRight size={15} />
                    </span>
                  </Link>
                );
              })}
              {!count && (
                <div className="ad-empty">
                  <Search size={22} />
                  <h3>
                    {q || status
                      ? "No matching records"
                      : isUsers
                        ? "No users yet"
                        : "No gyms yet"}
                  </h3>
                  {(q || status) && (
                    <button className="secondary" onClick={reset}>
                      <X size={15} />
                      Clear filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
      {error && d && <p className="error">{error}</p>}
      {a.notice}
    </Shell>
  );
}
