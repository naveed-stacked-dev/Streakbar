"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  LocateFixed,
  MapPin,
  RefreshCw,
  AlertCircle,
  Map as MapIcon,
  List as ListIcon,
} from "lucide-react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import { mapLocation } from "./shared/mapLocation";
import { gymMarkerOptions } from "./shared/gymMarker";
import type { Gym } from "./shared/types";

export default function Discovery({
  gyms,
  open,
  profile = false,
}: {
  profile?: boolean;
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
  const [gps, locate] = useState<{
      latitude: number;
      longitude: number;
    }>(),
    [locationMessage, message] = useState("");
  const recenter = useRef(false);
  const [finding, setFinding] = useState(false);

  async function currentLocation() {
    setFinding(true);
    try {
      const coords = await mapLocation(true);
      recenter.current = true;
      locate({ latitude: coords.latitude, longitude: coords.longitude });
      select("");
      message("");
    } catch (error) {
      message((error as Error).message);
    } finally {
      setFinding(false);
    }
  }

  const [seed] = useState(() => Math.random().toString(36));
  function rank(key: string) {
    let hash = 0;
    for (const ch of key + seed)
      hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
    return hash >>> 0;
  }

  useEffect(() => {
    if (profile) return;
    let live = true;
    mapLocation().then(
      (coords) => {
        if (live) locate((current) => current ?? coords);
      },
      (error: Error) => {
        if (live) message(error.message);
      },
    );
    return () => {
      live = false;
    };
  }, [profile]);

  function distance(g: Gym) {
    if (
      !gps ||
      !g.pin ||
      !Number.isFinite(g.pin.latitude) ||
      !Number.isFinite(g.pin.longitude)
    )
      return Infinity;
    const rad = (v: number) => (v * Math.PI) / 180;
    const a =
      Math.sin(rad(g.pin.latitude - gps.latitude) / 2) ** 2 +
      Math.cos(rad(gps.latitude)) *
        Math.cos(rad(g.pin.latitude)) *
        Math.sin(rad(g.pin.longitude - gps.longitude) / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  const chosen = gyms.find((g) => g._id === id),
    pins = gyms.filter(
      (g) =>
        g.pin &&
        Number.isFinite(g.pin.latitude) &&
        Number.isFinite(g.pin.longitude) &&
        Math.abs(g.pin.latitude) <= 90 &&
        Math.abs(g.pin.longitude) <= 180,
    );
  const nearest = gps
    ? [...pins].sort((a, b) => distance(a) - distance(b)).slice(0, 10)
    : [];
  const others = gyms
    .filter((g) => !nearest.includes(g))
    .map((g) => ({ gym: g, order: rank(g._id) }))
    .sort((a, b) => a.order - b.order);
  const ordered = [...nearest, ...others.map((r) => r.gym)];
  const signature = JSON.stringify(
    pins.map((g) => [g._id, g.name, g.pin!.latitude, g.pin!.longitude]),
  );

  useEffect(() => {
    if (!ready || !root.current) return;
    const highlight = () => {
      root.current
        ?.querySelectorAll<HTMLElement>(".gymMarker")
        .forEach((pin) => {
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
      function addLocation(
        point: NonNullable<typeof gps>,
        label: string,
        className: string,
      ) {
        const coords: [number, number] = [point.latitude, point.longitude];
        bounds.extend(coords);
        const dot = L.marker(coords, {
          title: label,
          alt: label,
          zIndexOffset: 1000,
          icon: L.divIcon({ className, iconSize: [18, 18] }),
        }).addTo(group);
        dot.bindTooltip(label, {
          permanent: true,
          direction: "bottom",
          offset: [0, 10],
        });
      }
      if (gps) addLocation(gps, "You are here", "currentPosition");
      for (const [key, name, lat, lon] of JSON.parse(signature) as [
        string,
        string,
        number,
        number,
      ][]) {
        bounds.extend([lat, lon]);
        const pin = document.createElement("div");
        pin.className = "pinFace";
        pin.innerHTML = gymMarkerOptions.html;
        const label = document.createElement("span");
        label.className = "pinName";
        label.textContent = name;
        pin.append(label);
        const marker = L.marker([lat, lon], {
          title: name,
          alt: name,
          icon: L.divIcon({
            className: "gymMarker namedGym",
            html: pin,
            iconSize: [46, 46],
            iconAnchor: [23, 53],
          }),
        }).addTo(group);
        const element = marker.getElement();
        if (element) {
          element.dataset.gym = key;
          element.setAttribute("aria-label", name);
        }
        marker.on("click", () => select(key));
      }
      if (recenter.current && gps) {
        recenter.current = false;
        m.setView([gps.latitude, gps.longitude], 15, { animate: false });
      } else if (bounds.isValid())
        m.fitBounds(bounds, { padding: [72, 64], maxZoom: 15 });
    });
    return () => {
      live = false;
    };
  }, [signature, view, ready, gps]);

  return (
    <div className={profile ? "disc-profile-map" : "disc-wrap"}>
      {locationMessage && (
        <p role="status" className="disc-location-banner">
          <AlertCircle size={15} />
          <span>{locationMessage}</span>
        </p>
      )}
      {!profile && (
        <div className="mapSwitch" aria-label="Discovery view">
          {[
            { label: "List", Icon: ListIcon },
            { label: "Map", Icon: MapIcon },
          ].map(({ label, Icon }) => (
            <button
              type="button"
              key={label}
              aria-pressed={label === view}
              onClick={() => setView(label)}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={profile ? "modeMap" : "discoveryLayout mode" + view}>
        {!profile && (
          <div className="discoveryList">
            {ordered.map((g, index) => {
              const dist = distance(g);
              return (
                <div key={g._id}>
                  {index === 0 && (
                    <h3 className="disc-group-head">
                      {nearest.length ? "Nearest to you" : "All gyms"}
                      <span className="sb-tabular">{ordered.length}</span>
                    </h3>
                  )}
                  {index === nearest.length && index > 0 && (
                    <h3 className="disc-group-head disc-group-more">More gyms</h3>
                  )}
                  <article
                    className={
                      "clubResult " + (chosen?._id === g._id ? "selected" : "")
                    }
                  >
                    <img
                      alt=""
                      src={g.bannerUrl || g.photos[0] || "/photos/club.jpg"}
                    />
                    <div className="clubResult-body">
                      <div className="clubResult-head">
                        <button
                          type="button"
                          className="clubResult-name"
                          aria-pressed={id === g._id}
                          onClick={() => {
                            select(g._id);
                            if (g.pin && pins.includes(g)) {
                              setView("Map");
                              map.current?.panTo([
                                g.pin.latitude,
                                g.pin.longitude,
                              ]);
                            }
                          }}
                        >
                          {g.name}
                        </button>
                        {Number.isFinite(dist) && (
                          <span className="club-dist-pill sb-tabular">
                            {dist.toFixed(1)} km
                          </span>
                        )}
                      </div>
                      <small className="clubResult-loc">
                        <MapPin size={12} />
                        {g.locality} · {g.city}
                      </small>
                      {g.amenities.length > 0 && (
                        <div className="club-amenity-row">
                          {g.amenities.slice(0, 3).map((a) => (
                            <span key={a}>{a}</span>
                          ))}
                          {g.amenities.length > 3 && (
                            <span className="is-more">
                              +{g.amenities.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        className="textbtn clubResult-cta"
                        onClick={() => open(g)}
                      >
                        Gym details <ArrowUpRight size={14} />
                      </button>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        )}
        <section className="mapPanel">
          <div className="mapViewport">
            <div ref={root} className="mapCanvas" aria-label="Gym locations" />
            {!profile && (
              <button
                type="button"
                className="secondary centerMap"
                disabled={!ready || finding}
                onClick={currentLocation}
              >
                <LocateFixed size={16} />
                {finding ? "Locating…" : "Current location"}
              </button>
            )}
          </div>
          {!pins.length && (
            <p className="map-empty-msg">No saved locations for these results.</p>
          )}
          {error && (
            <p role="status" className="map-error-bar">
              <AlertCircle size={15} />
              <span>{error}</span>
              <button
                type="button"
                className="secondary"
                onClick={() => attempt((n) => n + 1)}
              >
                <RefreshCw size={13} />
                Retry map
              </button>
            </p>
          )}
          {chosen && !profile && (
            <div className="mapPreview">
              <div className="mapPreview-info">
                <strong>{chosen.name}</strong>
                <p>
                  <MapPin size={13} />
                  {chosen.address}
                </p>
              </div>
              <button
                type="button"
                className="primary mapPreview-btn"
                onClick={() => open(chosen)}
              >
                View gym details
                <ArrowUpRight size={15} />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
