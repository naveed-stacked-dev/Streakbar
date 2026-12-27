"use client";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  ChevronDown,
  Download as DownloadIcon,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { api, authorizedFetch } from "./api";
import { Form, Field } from "./UI";

type Row = Record<string, string | number>;

export function Download({ path }: { path: string }) {
  const [error, set] = useState("");
  async function download() {
    try {
      const r = await authorizedFetch(path);
      if (!r.ok) throw Error((await r.json()).error);
      const url = URL.createObjectURL(await r.blob()),
        a = document.createElement("a");
      a.href = url;
      a.download =
        "streakbar-" +
        path.split("?")[0].split("/").slice(-3, -1).join("-") +
        ".xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <div className="gp-download-wrap">
      <button type="button" className="primary gp-shadow-btn" onClick={download}>
        <DownloadIcon size={15} />
        Download Excel workbook
      </button>
      {error && (
        <p role="alert" className="gp-alert-error">
          <AlertCircle size={14} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export function Reports({
  path,
  canExport = true,
}: {
  path: string;
  canExport?: boolean;
}) {
  const [query, set] = useState(""),
    [data, load] = useState<Record<string, Row[] | string>>({}),
    [error, err] = useState("");

  useEffect(() => {
    let live = true;
    api<typeof data>(path + "/report" + query)
      .then((r) => {
        if (live) {
          load(r);
          err("");
        }
      })
      .catch((e) => {
        if (live) {
          err(e.message);
          load({});
        }
      });
    return () => {
      live = false;
    };
  }, [path, query]);

  const sections = Object.entries(data).filter(([, rows]) =>
    Array.isArray(rows),
  );

  return (
    <section className="card gp-card gp-reports-card">
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            Exports & audits
          </p>
          <h2>Membership reports</h2>
        </div>
        <span className="sq gp-sq-ink">
          <BarChart3 size={18} />
        </span>
      </div>

      <Form
        label="Filter report"
        submit={async (f) =>
          set(
            "?" +
              new URLSearchParams(
                [...f].filter(([, v]) => v).map(([k, v]) => [k, String(v)]),
              ).toString(),
          )
        }
      >
        <div className="formgrid gp-report-filters">
          <Field name="start" label="From" type="date" required={false} />
          <Field name="end" label="Through" type="date" required={false} />
          <label>
            Plan
            <select name="plan">
              <option value="">All plans</option>
              {Array.isArray(data.plans) &&
                data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </Form>

      {error && (
        <p role="alert" className="gp-alert-error">
          <AlertCircle size={15} />
          <span>{error}</span>
        </p>
      )}

      {(data.start || data.end) && (
        <div className="gp-report-range gp-tabular">
          <small>Selected period</small>
          <strong>
            {String(data.start || "")} – {String(data.end || "")}
          </strong>
        </div>
      )}

      <div className="gp-report-sections">
        {sections.map(([key, rows]) => {
          const list = rows as Row[],
            cols = [...new Set(list.flatMap(Object.keys))];
          return (
            <details key={key} className="gp-accordion">
              <summary>
                <span className="gp-accordion-title">
                  <b>{key}</b>
                  <span className="gp-badge gp-tabular">{list.length}</span>
                </span>
                <ChevronDown size={15} className="gp-chevron" />
              </summary>
              <div className="tablewrap gp-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {cols.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((r, i) => (
                      <tr key={i}>
                        {cols.map((c) => (
                          <td key={c} className="gp-tabular">
                            {r[c]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </div>

      {canExport && <Download path={path + "/export" + query} />}
    </section>
  );
}

type Role = { id: string; name: string; permissions: string[] };

export function RoleEditor({ path }: { path: string }) {
  const [data, load] = useState<{
      roles: Role[];
      staff: { user: string; role: string }[];
      accounts: { _id: string; name: string }[];
    }>(),
    [id, select] = useState(""),
    [keys, permissions] = useState<string[]>(["roster"]),
    [error, err] = useState("");

  useEffect(() => {
    api<NonNullable<typeof data>>(path + "/roles")
      .then(load)
      .catch((e) => err(e.message));
  }, [path]);

  async function write(route: string, b: unknown) {
    try {
      await api(path + route, "PUT", b);
      load(await api(path + "/roles"));
      err("");
    } catch (e) {
      err((e as Error).message);
    }
  }

  const role = data?.roles.find((r) => r.id === id);

  return (
    <section className="card gp-card gp-roles-card">
      <div className="cardtop">
        <div>
          <p className="eyebrow">
            <i />
            Access control
          </p>
          <h2>Staff roles</h2>
        </div>
        <span className="sq gp-sq-ink">
          <ShieldCheck size={18} />
        </span>
      </div>

      <div className="gp-roles-grid">
        <div className="gp-role-builder">
          <label className="field">
            Role to edit
            <select
              aria-label="Role to edit"
              value={id}
              onChange={(e) => {
                select(e.target.value);
                permissions(
                  data?.roles.find((r) => r.id === e.target.value)
                    ?.permissions || ["roster"],
                );
              }}
            >
              <option value="">New role</option>
              {data?.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <Form
            key={id}
            label="Save role"
            submit={(f) =>
              write("/roles/" + (id || crypto.randomUUID()), {
                name: f.get("name"),
                permissions: keys,
              })
            }
          >
            <Field name="name" label="Role name" value={role?.name} />
            <div className="gp-role-presets">
              <button
                type="button"
                className="chip"
                onClick={() => permissions(["roster"])}
              >
                Member data only
              </button>
              <button
                type="button"
                className="chip"
                onClick={() => permissions(["roster", "analytics"])}
              >
                Full gym analytics
              </button>
            </div>
            <div className="gp-perm-grid">
              {["roster", "analytics", "enroll", "plans", "staff", "export"].map(
                (k) => (
                  <label
                    key={k}
                    className={
                      "gp-perm-chip " + (keys.includes(k) ? "is-on" : "")
                    }
                  >
                    <input
                      type="checkbox"
                      checked={keys.includes(k)}
                      onChange={(e) =>
                        permissions(
                          e.target.checked
                            ? [...keys, k]
                            : keys.filter((x) => x !== k),
                        )
                      }
                    />
                    <span>{k}</span>
                  </label>
                ),
              )}
            </div>
          </Form>
        </div>

        <div className="gp-role-assign">
          <div className="gp-role-assign-head">
            <UserCog size={16} />
            <h3>Assign role to staff</h3>
          </div>
          <Form
            label="Assign role"
            submit={(f) => write("/staff-role", Object.fromEntries(f))}
          >
            <label>
              Staff
              <select name="user" required>
                {data?.staff
                  .filter((s) => !["owner", "trainer"].includes(s.role))
                  .map((s) => (
                    <option key={s.user} value={s.user}>
                      {data.accounts.find((a) => a._id === s.user)?.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Role
              <select name="role">
                {data?.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
                <option value="receptionist">Receptionist</option>
              </select>
            </label>
          </Form>
        </div>
      </div>

      {error && (
        <p role="alert" className="gp-alert-error">
          <AlertCircle size={15} />
          <span>{error}</span>
        </p>
      )}
    </section>
  );
}
