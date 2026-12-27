"use client";
import { useState, useEffect } from "react";
import { UserPlus } from "lucide-react";
import { Reports } from "./shared/Reports";
import { Templates } from "./shared/Templates";
import Enrollment from "./Enrollment";
import { OfferEditor } from "./Offers";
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
    <div className="stack gp-enter">
      {can("roster") && <Reports path={path} canExport={can("export")} />}
      {data && can("enroll") && (
        <Enrollment
          key={path}
          gym={data.gym}
          submit={(body, direct) =>
            write(
              "/enroll",
              "POST",
              body,
              direct ? "Enrollment recorded." : "Request sent.",
            )
          }
        />
      )}
      {data && can("plans") && (
        <>
          <section className="card gp-card">
            <OfferEditor gym={data.gym} write={write} />
          </section>
          <Templates gym={data.gym._id} />
        </>
      )}
      {can("staff") && (
        <section className="card gp-card">
          <div className="cardtop">
            <div>
              <p className="eyebrow">
                <i />
                Team
              </p>
              <h2>Invite staff</h2>
            </div>
            <span className="sq">
              <UserPlus size={18} />
            </span>
          </div>
          <Form
            label="Invite staff"
            submit={(f) =>
              write("/staff", "POST", Object.fromEntries(f), "Invitation sent.")
            }
          >
            <div className="formgrid">
              <Field name="email" label="Registered email" type="email" />
              <label>
                Role
                <select name="role">
                  <option>trainer</option>
                  <option>receptionist</option>
                </select>
              </label>
            </div>
          </Form>
        </section>
      )}
      {msg && (
        <p role="status" className="gp-status-msg">
          {msg}
        </p>
      )}
    </div>
  );
}
