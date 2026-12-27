"use client";

import { useEffect, useState } from "react";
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
  const [mode, setMode] = useState(renewalId ? "gymMemberId" : "userId");
  const [input, setInput] = useState(renewalId);
  const [lookup, setLookup] = useState(renewalId);
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!lookup) return;
    let current = true;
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
    <section className="card">
      <h2>Enrollment and renewal</h2>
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
      {mode !== "manual" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setLookup(input.trim());
          }}
        >
          <label className="field">
            {mode === "userId" ? "Global user ID" : "Gym member ID"}
            <input
              required
              value={input}
              onChange={(e) => reset(e.target.value)}
            />
          </label>
          <button className="textbtn">Look up member</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {(details || mode === "manual") && (
        <>
          {details && <p>{details.name}</p>}
          {mode === "gymMemberId" && details && (
            <section>
              <h3>Membership history</h3>
              <p>
                Total accepted membership duration: {details.totalDays} days
              </p>
              {details.periods.map((p, i) => (
                <p key={i}>
                  {p.plan} · {p.start} – {p.end} · {p.status}
                </p>
              ))}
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
        </>
      )}
    </section>
  );
}
