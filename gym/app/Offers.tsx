"use client";
import { useEffect, useState } from "react";
import { Calendar, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { Modal, Field } from "./shared/UI";
import { api } from "./shared/api";
import type { Gym, Offer } from "./shared/types";

export function EnrollmentFields({
  gym,
  name,
  phone,
}: {
  gym: Gym;
  name?: string;
  phone?: string;
}) {
  const plans = (gym.offers || []).filter((p) => !p.archived),
    [id, select] = useState(plans[0]?.id || ""),
    [start, date] = useState(""),
    [end, expiry] = useState("");

  useEffect(() => {
    let live = true;
    expiry("");
    if (start && id)
      api<{ end: string }>(
        "/gyms/" + gym._id + "/expiry?planId=" + id + "&start=" + start,
      )
        .then((r) => {
          if (live) expiry(r.end);
        })
        .catch((e) => {
          if (live) expiry(e.message);
        });
    return () => {
      live = false;
    };
  }, [gym._id, id, start]);

  return (
    <div className="gp-enroll-fields">
      <div className="formgrid">
        <Field name="fullName" label="Enrollment full name" value={name} />
        <Field name="phone" type="tel" label="Enrollment phone" value={phone} />
      </div>
      <div className="formgrid">
        <label>
          Plan
          <select
            required
            name="planId"
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            {!plans.length && (
              <option value="">Ask an owner to configure a plan</option>
            )}
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.currency} {p.price}
              </option>
            ))}
          </select>
        </label>
        <label>
          Start date
          <input
            type="date"
            required
            name="start"
            value={start}
            onChange={(e) => date(e.target.value)}
          />
        </label>
      </div>
      <div className="gp-end-preview" aria-live="polite">
        <Calendar size={15} />
        <strong>Inclusive end date {end || "—"}</strong>
      </div>
    </div>
  );
}

export function OfferEditor({
  gym,
  write,
}: {
  gym: Gym;
  write: (
    path: string,
    method: string,
    b: unknown,
    msg: string,
  ) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<Offer | null | undefined>();
  const [deleting, setDeleting] = useState<string>();
  async function deletePlan(plan: Offer) {
    if (deleting || !window.confirm(
      `Permanently delete “${plan.name}”? Existing memberships and their history will be preserved.`,
    )) return;
    setDeleting(plan.id);
    try {
      await write("/plans/" + encodeURIComponent(plan.id), "DELETE", undefined, "Plan deleted.");
    } finally {
      setDeleting(undefined);
    }
  }
  const offers = gym.offers || [];
  return (
    <section className="gp-offers-list-panel">
      <div className="cardtop">
        <p className="eyebrow">
          <i />
          Catalog
        </p>
        <button
          type="button"
          className="primary gp-shadow-btn"
          onClick={() => setEditing(null)}
        >
          <Plus size={15} /> Create Plan
        </button>
      </div>
      <div className="gp-offer-grid">
        {offers.map((plan) => (
          <article
            className={"gp-offer-card" + (plan.archived ? " is-archived" : "")}
            key={plan.id}
            onClick={() => !deleting && setEditing(plan)}
          >
            <div className="gp-offer-card-top">
              <span
                className={
                  "gp-status-pill " +
                  (plan.archived ? "is-expired" : "is-active")
                }
              >
                {plan.archived ? "Archived" : "Active"}
              </span>
              <span className="gp-offer-duration">
                {plan.duration}{" "}
                {plan.duration === 1 ? plan.unit.replace(/s$/, "") : plan.unit}
              </span>
            </div>
            <h3>{plan.name}</h3>
            <strong className="gp-offer-price gp-tabular">
              <span>{plan.currency}</span>{" "}
              {plan.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </strong>
            {plan.description && (
              <p className="gp-offer-desc">{plan.description}</p>
            )}
            {!!plan.inclusions?.length && (
              <ul className="gp-benefits">
                {plan.inclusions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            <div className="gp-offer-actions">
              <button type="button" className="secondary gp-offer-edit-btn" disabled={!!deleting}>
                <Pencil size={14} /> Edit
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Delete ${plan.name}`}
                disabled={!!deleting}
                onClick={(event) => {
                  event.stopPropagation();
                  void deletePlan(plan);
                }}
              >
                <Trash2 size={14} /> {deleting === plan.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </article>
        ))}
        {!offers.length && (
          <div className="gp-empty-box">
            <Tag size={22} />
            Create your first membership plan.
          </div>
        )}
      </div>
      {editing !== undefined && (
        <PlanModal
          plan={editing}
          close={() => setEditing(undefined)}
          save={(body) =>
            write(
              editing ? "/plans/" + editing.id : "/plans",
              editing ? "PUT" : "POST",
              body,
              "Plan saved.",
            )
          }
        />
      )}
    </section>
  );
}

const presets = [
  "Cardio",
  "Strength training",
  "Spa",
  "Group classes",
  "Personal training",
  "Locker access",
];

function PlanModal({
  plan,
  close,
  save,
}: {
  plan: Offer | null;
  close: () => void;
  save: (body: unknown) => Promise<boolean>;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(plan?.inclusions || []);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const options = Array.from(new Set([...presets, ...selected]));
  function addBenefit() {
    const name = custom.trim();
    if (!name) return selected;
    const existing = options.find(
      (item) => item.toLowerCase() === name.toLowerCase(),
    );
    const next = Array.from(new Set([...selected, existing || name]));
    setSelected(next);
    setCustom("");
    return next;
  }
  return (
    <Modal
      title={plan ? "Edit plan" : "Create plan"}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const data = new FormData(event.currentTarget);
          const inclusions = addBenefit();
          if (inclusions.length > 40) {
            setError("Choose up to 40 inclusions.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            const saved = await save({
              ...(!plan && { requestId }),
              name: String(data.get("name")).trim(),
              description: String(data.get("description")).trim(),
              currency: "INR",
              price: Number(data.get("price")),
              duration: Number(data.get("duration")),
              unit: plan?.unit || "months",
              archived: data.get("status") === "archived",
              inclusions,
            });
            if (saved) close();
            else
              setError(
                "Could not save this plan. Check the details and retry.",
              );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Plan name
          <input
            name="name"
            required
            maxLength={160}
            pattern=".*\S.*"
            defaultValue={plan?.name}
          />
        </label>
        <label>
          Short description (optional)
          <textarea
            name="description"
            rows={2}
            maxLength={1500}
            defaultValue={plan?.description}
          />
        </label>
        <div className="formgrid">
          <label>
            Price (INR)
            <input
              name="price"
              type="number"
              min="0"
              max="100000000"
              step="0.01"
              required
              defaultValue={plan?.price}
            />
          </label>
          <label>
            Duration ({plan?.unit || "months"})
            <input
              name="duration"
              type="number"
              min="1"
              max="120"
              required
              defaultValue={plan?.duration ?? 1}
            />
          </label>
        </div>
        <label>
          Status
          <select
            name="status"
            defaultValue={plan?.archived ? "archived" : "active"}
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <fieldset className="gp-inclusions">
          <legend>Plan inclusions</legend>
          <div className="gp-benefits">
            {options.map((item) => (
              <button
                key={item}
                type="button"
                className="chip"
                aria-pressed={selected.includes(item)}
                onClick={() =>
                  setSelected(
                    selected.includes(item)
                      ? selected.filter((value) => value !== item)
                      : [...selected, item],
                  )
                }
              >
                {item}
              </button>
            ))}
          </div>
          <div className="gp-custom-benefit">
            <input
              aria-label="Custom benefit"
              placeholder="Custom benefit"
              value={custom}
              maxLength={80}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addBenefit();
                }
              }}
            />
            <button
              className="secondary"
              type="button"
              disabled={!custom.trim()}
              onClick={addBenefit}
            >
              Add
            </button>
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Saving?" : "Save plan"}
        </button>
      </form>
    </Modal>
  );
}
