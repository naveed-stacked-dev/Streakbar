"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import "leaflet/dist/leaflet.css";
type Point = { latitude: number; longitude: number };
export default function Pin({ saved }: { saved?: Point }) {
  const root = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    marker = useRef<CircleMarker | null>(null);
  const latitude = saved?.latitude,
    longitude = saved?.longitude;
  const [point, pick] = useState<Point | undefined>(saved),
    [confirmed, confirm] = useState(Boolean(saved)),
    [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    import("leaflet").then((L) => {
      if (!live || !root.current) return;
      const m = L.map(root.current).setView(
        latitude !== undefined && longitude !== undefined
          ? [latitude, longitude]
          : [17.385, 78.4867],
        latitude !== undefined ? 16 : 11,
      );
      map.current = m;
      L.tileLayer(
        process.env.NEXT_PUBLIC_MAP_TILES ||
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        { attribution: "© OpenStreetMap contributors" },
      ).addTo(m);
      marker.current = L.circleMarker(m.getCenter(), { radius: 7 });
      if (latitude !== undefined) marker.current.addTo(m);
      m.on("click", (e) => {
        pick({ latitude: e.latlng.lat, longitude: e.latlng.lng });
        confirm(false);
      });
    });
    return () => {
      live = false;
      map.current?.remove();
      map.current = null;
    };
  }, [latitude, longitude]);
  useEffect(() => {
    if (point && map.current)
      marker.current
        ?.setLatLng([point.latitude, point.longitude])
        .addTo(map.current);
  }, [point]);
  return (
    <section>
      <div ref={root} style={{ height: 240 }} aria-label="Gym map pin picker" />
      <button
        type="button"
        className="secondary"
        onClick={() =>
          navigator.geolocation.getCurrentPosition(
            (p) => {
              const { latitude, longitude } = p.coords;
              pick({ latitude, longitude });
              confirm(false);
              map.current?.setView([latitude, longitude], 17);
            },
            () =>
              setMessage(
                "Location unavailable. Click the map to place the pin.",
              ),
            { enableHighAccuracy: true, timeout: 15000 },
          )
        }
      >
        Use current location
      </button>
      {message && <p>{message}</p>}
      {point && (
        <label>
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          Confirm pin at {point.latitude.toFixed(5)},{" "}
          {point.longitude.toFixed(5)}
        </label>
      )}
      <input
        type="hidden"
        name="pin"
        value={confirmed ? JSON.stringify(point) : ""}
      />
    </section>
  );
}
