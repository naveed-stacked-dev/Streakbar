"use client";
import NextLink from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../shared/api";
import { useAccount, Auth, Loading, Title } from "../../shared/UI";
import { RoleEditor, Reports, Download } from "../../shared/Reports";
import type { Gym, Person, Link, Visit } from "../../shared/types";
export default function Detail() {
  const { kind, id } = useParams<{ kind: string; id: string }>(),
    path = "/admin/" + kind + "/" + id,
    a = useAccount("admin");
  const [data, set] = useState<{
      gym?: Gym;
      user?: Person;
      links: Link[];
      visits: Visit[];
      owners?: Person[];
    }>(),
    [error, err] = useState("");
  const allowed = a.me?.user.admin;
  useEffect(() => {
    if (allowed && ["users", "gyms"].includes(kind))
      api<NonNullable<typeof data>>(path)
        .then(set)
        .catch((e) => err(e.message));
  }, [allowed, path, kind]);
  if (!a.ready) return <Loading />;
  if (!a.me) return <Auth app="admin" onLogin={a.refresh} />;
  if (!allowed) return <p>Platform administrator access required.</p>;
  return (
    <main className="content stack">
      <NextLink className="textbtn" href="/">
        Back to administration
      </NextLink>
      <Title
        over="Platform administration"
        title={data?.gym?.name || data?.user?.name || "Details"}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {data?.gym && (
        <>
          <section className="card">
            <p>
              {data.gym.address} · {data.gym.city} · {data.gym.status}
            </p>
            <button
              className="secondary"
              onClick={() => navigator.clipboard.writeText(id)}
            >
              Copy Gym ID {id}
            </button>
            <p>
              {data.gym.locality} · {data.gym.hours} · {data.gym.contact}
            </p>
            <p>{data.gym.amenities.join(" · ")}</p>
            <p>
              {data.gym.staff.length} staff ·{" "}
              {new Set(data.gym.staff.map((s) => s.role)).size} assigned roles
            </p>
            {data.owners?.map((o) => (
              <p key={o._id}>
                Owner {o.name} · {o.email} · Registered
              </p>
            ))}
            <p>
              {
                data.links.filter((l) =>
                  l.periods.some((p) => p.state === "accepted"),
                ).length
              }{" "}
              linked members ·{" "}
              {
                data.links.filter((l) =>
                  l.periods.some((p) => p.status === "active"),
                ).length
              }{" "}
              active members
            </p>
            {["approved", "suspended"].map((status) => (
              <button
                className="secondary"
                key={status}
                onClick={async () => {
                  try {
                    await api(path, "PUT", { status });
                    set(await api(path));
                  } catch (e) {
                    err((e as Error).message);
                  }
                }}
              >
                {status === "approved" ? "Approve listing" : "Suspend listing"}
              </button>
            ))}
          </section>
          <Reports path={path} />
          <RoleEditor path={path} />
        </>
      )}
      {data?.user && (
        <section className="card">
          <p>
            {data.user.email} · {data.user.city} · Registered ·{" "}
            {data.user.memberId}
          </p>
          <p>{data.visits?.length || 0} recorded gym visits</p>
          <Download path={path + "/export"} />
        </section>
      )}
      {data?.links.map((l) => (
        <section key={l._id} className="card">
          <h2>
            {l.gymName} · {l.name}
          </h2>
          <p>{l.gymMemberId || l.memberId}</p>
          {l.periods.map((p) => (
            <p key={p.id}>
              {p.plan} · {p.start} – {p.end} · {p.status}
            </p>
          ))}
          {l.audit.map((e, i) => (
            <small key={i}>
              {e.at} · {e.action}
              <br />
            </small>
          ))}
        </section>
      ))}
      {data?.user?.audit?.map((e, i) => (
        <p key={i}>
          {e.at} · {e.action}
        </p>
      ))}
      {data?.gym?.audit.map((e, i) => (
        <p key={i}>
          {e.at} · {e.action}
        </p>
      ))}
    </main>
  );
}
