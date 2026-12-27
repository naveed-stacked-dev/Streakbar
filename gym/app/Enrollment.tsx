"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "./shared/api";
import { Field, Form } from "./shared/UI";
import type { Gym, Period } from "./shared/types";
import { EnrollmentFields } from "./Offers";

type Details = {
  name: string;
  phone?: string;
  manual?: boolean;
  address?: string;
  periods: Pick<Period, "plan" | "start" | "end" | "status">[];
  totalDays: number;
};

export default function Enrollment({
  gym,
  renewalId = "",
  submit,
}: {
  gym: Gym;
  renewalId?: string;
  submit: (body: Record<string, unknown>, direct: boolean) => Promise<boolean>;
}) {
  const [mode, setMode] = useState(renewalId ? "gymMemberId" : "manual");
  const [input, setInput] = useState(renewalId);
  const [lookup, setLookup] = useState(renewalId);
  const [details, setDetails] = useState<Details>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!lookup) return;
    let current = true;
    setLoading(true);
    api<Details>(
      "/gyms/" + gym._id + "/lookup?" + new URLSearchParams({ [mode]: lookup }),
    )
      .then((result) => {
        if (current) setDetails(result);
      })
      .catch((e) => {
        if (current) {
          setError(e.message);
          setLookup("");
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [gym._id, mode, lookup]);

  function reset(value: string) {
    setInput(value);
    setLookup("");
    setDetails(undefined);
    setError("");
  }

  const direct = mode === "manual" || details?.manual === true;

  return (
    <section className="card gp-card gp-enroll-card">
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            Member intake
          </p>
          <h2>Enrollment and renewal</h2>
        </div>
        <span className="sq gp-sq-orange">
          <UserPlus size={18} />
        </span>
      </div>

      <label className="field">
        Request type
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            reset("");
          }}
        >
          <option value="userId">New enrollment with global user ID</option>
          <option value="manual">Manual enrollment (walk-in)</option>
          <option value="gymMemberId">Returning member</option>
        </select>
      </label>

      <div className="gp-mode-pills" aria-hidden="true">
        {[
          { val: "manual", label: "Walk-in" },
          { val: "userId", label: "Global user ID" },
          { val: "gymMemberId", label: "Returning" },
        ].map((item) => (
          <button
            type="button"
            tabIndex={-1}
            key={item.val}
            className={"gp-mode-pill " + (mode === item.val ? "is-active" : "")}
            onClick={() => {
              setMode(item.val);
              reset("");
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode !== "manual" && (
        <form
          className="gp-lookup-form"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setLookup(input.trim());
          }}
        >
          <label className="field grow">
            {mode === "userId" ? "Global user ID" : "Gym member ID"}
            <input
              required
              placeholder={
                mode === "userId" ? "e.g. ARJ-944770" : "e.g. GM-1001"
              }
              value={input}
              onChange={(e) => reset(e.target.value)}
            />
          </label>
          <button className="secondary gp-lookup-btn" disabled={loading}>
            <Search size={15} />
            {loading ? "Searching…" : "Look up member"}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="gp-alert-error">
          <AlertCircle size={15} />
          <span>{error}</span>
        </p>
      )}

      {(details || mode === "manual") && (
        <div className="gp-enroll-body">
          {details && (
            <div className="gp-member-found">
              <span className="gp-member-found-icon">
                <CheckCircle2 size={18} />
              </span>
              <div>
                <small>Member verified</small>
                <strong>{details.name}</strong>
              </div>
              {direct && <span className="gp-badge is-dark">Walk-in</span>}
            </div>
          )}

          {mode === "gymMemberId" && details && (
            <section className="gp-history-box">
              <div className="gp-history-head">
                <Users size={15} />
                <h3>Membership history</h3>
                <span className="gp-badge is-orange gp-tabular">
                  {details.totalDays} days total
                </span>
              </div>
              <p className="gp-history-sub">
                Total accepted membership duration: {details.totalDays} days
              </p>
              <div className="gp-history-list">
                {details.periods.map((p, i) => (
                  <div className="gp-history-row" key={i}>
                    <b>{p.plan}</b>
                    <span className="gp-tabular">
                      <Calendar size={12} />
                      {p.start} – {p.end}
                    </span>
                    <em className={"gp-status-pill is-" + p.status.toLowerCase()}>
                      {p.status}
                    </em>
                  </div>
                ))}
              </div>
            </section>
          )}

          <Form
            key={mode + lookup}
            label={direct ? "Record enrollment" : "Send request"}
            submit={(f) =>
              submit(
                {
                  ...Object.fromEntries(f),
                  [mode]: mode === "manual" ? true : lookup,
                },
                direct,
              )
            }
          >
            <EnrollmentFields
              gym={gym}
              name={details?.name}
              phone={details?.phone}
            />
            <Field
              name="address"
              label="Member address"
              value={details?.address}
            />
            <Field name="details" label="Enrollment notes" required={false} />
          </Form>
        </div>
      )}
    </section>
  );
}
