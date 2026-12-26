"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Gym } from "./shared/types";
export default function Discovery({
  gyms,
  open,
}: {
  gyms: Gym[];
  open: (g: Gym) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    layer = useRef<LayerGroup | null>(null);
  const [view, setView] = useState("List"),
    [id, select] = useState(""),
    [ready, setReady] = useState(false),
    [retry, attempt] = useState(0),
    [error, err] = useState("");
  const chosen = gyms.find((g) => g._id === id),
    pins = gyms.filter(
      (g) =>
        g.pin &&
        Number.isFinite(g.pin.latitude) &&
        Number.isFinite(g.pin.longitude) &&
        Math.abs(g.pin.latitude) <= 90 &&
        Math.abs(g.pin.longitude) <= 180,
    );
  const signature = JSON.stringify(
    pins.map((g) => [g._id, g.name, g.pin!.latitude, g.pin!.longitude]),
  );
  useEffect(() => {
    if (!ready || !root.current) return;
    const highlight = () => {
      root.current?.querySelectorAll<HTMLElement>(".gymMarker").forEach((pin) => {
        pin.classList.toggle("activeGym", pin.dataset.gym === id);
      });
    };
    highlight();
    const observer = new MutationObserver(highlight);
    observer.observe(root.current, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [id, ready]);
  useEffect(() => {
    let live = true;
    setReady(false);
    err("");
    import("leaflet")
      .then((L) => {
        if (!root.current || !live) return;
        const m = L.map(root.current).setView([17.385, 78.4867], 11);
        map.current = m;
        L.tileLayer(
          process.env.NEXT_PUBLIC_MAP_TILES ||
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          { attribution: "© OpenStreetMap contributors" },
        )
          .on("tileerror", () => live && err("Map tiles unavailable."))
          .addTo(m);
        layer.current = L.layerGroup().addTo(m);
        setReady(true);
      })
      .catch(() => live && err("Map unavailable."));
    return () => {
      live = false;
      map.current?.remove();
      map.current = null;
    };
  }, [retry]);
  useEffect(() => {
    if (!ready || !map.current || !layer.current) return;
    let live = true;
    const m = map.current,
      group = layer.current;
    import("leaflet").then((L) => {
      if (!live) return;
      group.clearLayers();
      m.invalidateSize();
      const bounds = L.latLngBounds([]);
      for (const [key, name, lat, lon] of JSON.parse(signature) as [
        string,
        string,
        number,
        number,
      ][]) {
        bounds.extend([lat, lon]);
        const marker = L.marker([lat, lon], {
          title: name,
          alt: name,
          icon: L.divIcon({
            className: "gymMarker",
            html: "<span>●</span>",
            iconSize: [28, 28],
          }),
        }).addTo(group);
        const element = marker.getElement();
        if (element) element.dataset.gym = key;
        marker.on("click", () => select(key));
      }
      if (bounds.isValid())
        m.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    });
    return () => {
      live = false;
    };
  }, [signature, view, ready]);
  return (
    <>
      <div className="mapSwitch" aria-label="Discovery view">
        {["List", "Map"].map((v) => (
          <button key={v} aria-pressed={v === view} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
      </div>
      <div className={"discoveryLayout mode" + view}>
        <div className="discoveryList">
          {gyms.map((g) => (
            <article
              className={
                "clubResult " + (chosen?._id === g._id ? "selected" : "")
              }
              key={g._id}
            >
              <img alt="" src={g.photos[0] || "/photos/club.jpg"} />
              <div>
                <button
                  aria-pressed={id === g._id}
                  onClick={() => {
                    select(g._id);
                    if (g.pin) {
                      setView("Map");
                      map.current?.panTo([g.pin.latitude, g.pin.longitude]);
                    }
                  }}
                >
                  {g.name}
                </button>
                <small>
                  {g.locality} · {g.city}
                </small>
                <button className="textbtn" onClick={() => open(g)}>
                  Gym details ↗
                </button>
              </div>
            </article>
          ))}
        </div>
        <section className="mapPanel">
          <div ref={root} className="mapCanvas" aria-label="Gym locations" />
          {!pins.length && <p>No saved locations for these results.</p>}
          {error && (
            <p role="status">
              {error}{" "}
              <button onClick={() => attempt((n) => n + 1)}>Retry map</button>
            </p>
          )}
          {chosen && (
            <div className="mapPreview">
              <strong>{chosen.name}</strong>
              <p>{chosen.address}</p>
              <button className="textbtn" onClick={() => open(chosen)}>
                View gym details ↗
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
