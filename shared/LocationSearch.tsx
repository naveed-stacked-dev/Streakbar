"use client";
import { useState } from "react";
export default function LocationSearch({
  onPick,
}: {
  onPick: (p: { latitude: number; longitude: number }) => void;
}) {
  const [query, search] = useState(""),
    [hits, results] = useState<
      { place_id: number; display_name: string; lat: string; lon: string }[]
    >([]);
  const [message, setMessage] = useState("");
  return (
    <>
      <label className="field">
        Find a location
        <input
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Address, locality or city"
        />
      </label>
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          try {
            const response = await fetch(
              "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=" +
                encodeURIComponent(query),
            );
            if (!response.ok) throw Error();
            const hits = await response.json();
            results(hits);
            setMessage(hits.length ? "" : "No matching locations.");
          } catch {
            setMessage("Search unavailable. Select a point on the map.");
          }
        }}
      >
        Search location
      </button>
      {hits.map((h) => (
        <button
          type="button"
          key={h.place_id}
          onClick={() => {
            onPick({ latitude: Number(h.lat), longitude: Number(h.lon) });
            search(h.display_name);
            results([]);
          }}
        >
          {h.display_name}
        </button>
      ))}
      {message && <p role="status">{message}</p>}
    </>
  );
}
