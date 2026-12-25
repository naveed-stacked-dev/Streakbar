"use client";
import { useState, useEffect } from "react";
import { Reports } from "./shared/Reports";
import { Templates } from "./shared/Templates";
import { EnrollmentFields, OfferEditor } from "./Offers";
import { Form, Field } from "./shared/UI";
import { api } from "./shared/api";
import type { Gym } from "./shared/types";
export default function Limited({ path }: { path: string }) {
  const [data, load] = useState<{ permissions: string[]; gym: Gym }>(),
    [msg, set] = useState("");
  useEffect(() => {
    api<NonNullable<typeof data>>(path + "/access")
      .then(load)
      .catch((e) => set(e.message));
  }, [path]);
  async function write(
    route: string,
    method: string,
    b: unknown,
    message: string,
  ) {
    try {
      await api(path + route, method, b);
      load(await api(path + "/access"));
      set(message);
      return true;
    } catch (e) {
      set((e as Error).message);
      return false;
    }
  }
  const can = (key: string) => data?.permissions.includes(key);
  return (
    <div className="stack">
      {can("roster") && <Reports path={path} canExport={can("export")} />}{" "}
      {data && can("enroll") && (
        <section className="card">
          <Form
            label="Request enrollment or renewal"
            submit={(f) =>
              write("/enroll", "POST", Object.fromEntries(f), "Request sent.")
            }
          >
            <Field name="memberId" label="Platform member ID" />
            <EnrollmentFields gym={data.gym} />
          </Form>
        </section>
      )}
      {data && can("plans") && (
        <>
          <OfferEditor gym={data.gym} write={write} />
          <Templates gym={data.gym._id} />
        </>
      )}
      {can("staff") && (
        <Form
          label="Invite staff"
          submit={(f) =>
            write("/staff", "POST", Object.fromEntries(f), "Invitation sent.")
          }
        >
          <Field name="email" label="Registered email" type="email" />
          <select name="role">
            <option>trainer</option>
            <option>receptionist</option>
          </select>
        </Form>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
