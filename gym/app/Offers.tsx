"use client";
import { useEffect, useState } from "react";
import { Form, Field } from "./shared/UI";
import { api } from "./shared/api";
import type { Gym } from "./shared/types";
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
    <>
      <Field name="fullName" label="Enrollment full name" value={name} />
      <Field name="phone" type="tel" label="Enrollment phone" value={phone} />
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
      <p className="pill" aria-live="polite">
        <strong>Inclusive end date {end || "—"}</strong>
      </p>
    </>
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
  const [id, select] = useState("");
  const plan = gym.offers?.find((p) => p.id === id);
  return (
    <section>
      <h2>Membership plans</h2>
      {gym.offers?.map((p) => (
        <div className="row" key={p.id}>
          <div className="grow">
            <b>{p.name}</b>
            <small>
              {p.duration} {p.unit} · {p.currency} {p.price} ·{" "}
              {p.archived ? "Inactive" : "Active"}
            </small>
            {p.description}
          </div>
          <button onClick={() => select(p.id)}>Edit</button>
        </div>
      ))}
      <button className="primary" onClick={() => select("")}>
        + Create Plan
      </button>
      <label>
        Edit plan
        <select value={id} onChange={(e) => select(e.target.value)}>
          <option value="">New plan</option>
          {gym.offers?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <Form
        key={id}
        label="Save plan"
        submit={(f) =>
          write(
            plan ? "/plans/" + id : "/plans",
            plan ? "PUT" : "POST",
            {
              ...Object.fromEntries(f),
              price: Number(f.get("price")),
              duration: Number(f.get("duration")),
              archived: f.get("state") === "archived",
            },
            "Plan saved.",
          )
        }
      >
        <Field
          name="description"
          label="Description"
          value={plan?.description}
          required={false}
        />
        <Field name="name" label="Plan name" value={plan?.name} />
        <label>
          Price
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={plan?.price}
          />
        </label>
        <Field
          name="currency"
          label="Currency"
          value={plan?.currency || "INR"}
        />
        <Field
          name="duration"
          label="Duration"
          type="number"
          value={String(plan?.duration || 1)}
        />
        <label>
          Unit
          <select
            aria-label="Unit"
            name="unit"
            defaultValue={plan?.unit || "months"}
          >
            <option>days</option>
            <option>weeks</option>
            <option>months</option>
          </select>
        </label>
        <label>
          Status
          <select
            name="state"
            defaultValue={plan?.archived ? "archived" : "active"}
          >
            <option>active</option>
            <option>archived</option>
          </select>
        </label>
      </Form>
    </section>
  );
}
