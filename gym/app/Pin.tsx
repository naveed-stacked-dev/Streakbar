"use client";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, LocateFixed, MapPin } from "lucide-react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import LocationSearch from "./shared/LocationSearch";
import { mapLocation } from "./shared/mapLocation";
import { gymMarkerOptions } from "./shared/gymMarker";

type Point = { latitude: number; longitude: number };

export default function Pin({ saved }: { saved?: Point }) {
  const root = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    marker = useRef<Marker | null>(null);
  const latitude = saved?.latitude,
    longitude = saved?.longitude;
  const [point, pick] = useState<Point | undefined>(saved),
    [confirmed, confirm] = useState(Boolean(saved)),
    [locating, setLocating] = useState(false),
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
      marker.current = L.marker(m.getCenter(), {
        icon: L.divIcon(gymMarkerOptions),
        title: "Gym location",
        alt: "Gym location",
      });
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
    <section className="gp-pin-picker">
      <LocationSearch
        onPick={(p) => {
          pick(p);
          confirm(false);
          map.current?.setView([p.latitude, p.longitude], 16);
        }}
      />
      <div className="gp-pin-frame">
        <div
          ref={root}
          className="gp-pin-canvas"
          aria-label="Gym map pin picker"
        />
        <button
          type="button"
          className="secondary gp-pin-locate"
          data-tour-id="Location"
          disabled={locating}
          onClick={async () => {
            setLocating(true);
            try {
              const { latitude, longitude } = await mapLocation(true);
              pick({ latitude, longitude });
              confirm(false);
              map.current?.setView([latitude, longitude], 17);
              setMessage("");
            } catch (error) {
              setMessage((error as Error).message);
            } finally {
              setLocating(false);
            }
          }}
        >
          <LocateFixed size={15} />
          {locating ? "Locating…" : "Use current location"}
        </button>
      </div>
      {message && (
        <p className="gp-alert-error" role="status">
          <AlertCircle size={14} />
          <span>{message}</span>
        </p>
      )}
      {point ? (
        <label className={"gp-pin-confirm " + (confirmed ? "is-confirmed" : "")}>
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          <span className="gp-pin-confirm-text">
            <b>
              {confirmed ? (
                <>
                  <Check size={13} /> Pin confirmed
                </>
              ) : (
                "Confirm gym pin location"
              )}
            </b>
            <small className="gp-tabular">
              Confirm pin at {point.latitude.toFixed(5)},{" "}
              {point.longitude.toFixed(5)}
            </small>
          </span>
        </label>
      ) : (
        <p className="gp-pin-hint">
          <MapPin size={14} />
          Search an address, tap the map, or use current location to place your gym pin.
        </p>
      )}
      <input
        type="hidden"
        name="pin"
        value={confirmed ? JSON.stringify(point) : ""}
      />
    </section>
  );
}
