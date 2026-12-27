"use client";

import { useState } from "react";
import type { Person } from "./shared/types";

const cmPerInch = 2.54;

function imperial(cm: string) {
  if (!cm) return { feet: "", inches: "" };
  const tenths = Math.round((Number(cm) / cmPerInch) * 10);
  return {
    feet: String(Math.floor(tenths / 120)),
    inches: String((tenths % 120) / 10),
  };
}

export function formatHeight(user: Person) {
  if (!user.heightCm) return "Add";
  if (user.heightUnit !== "ft") return user.heightCm + " cm";
  const { feet, inches } = imperial(String(user.heightCm));
  return feet + " ft " + inches + " in";
}

export function HeightField({ user }: { user: Person }) {
  const [unit, setUnit] = useState(user.heightUnit ?? "cm");
  const [cm, setCm] = useState(String(user.heightCm ?? ""));
  const [parts, setParts] = useState(() => imperial(cm));

  // Keep the original metric value until the user edits a measurement.
  function update(feet: string, inches: string) {
    setParts({ feet, inches });
    const total = Number(feet) * 12 + Number(inches);
    setCm(feet || inches ? String(Number((total * cmPerInch).toFixed(5))) : "");
  }

  return (
    <div className="height-fields">
      {unit === "cm" ? (
        <label>
          Height (cm)
          <input
            name="heightCm"
            type="number"
            inputMode="decimal"
            min="0.1"
            max="300"
            step="any"
            placeholder="e.g. 176"
            value={cm}
            onChange={(e) => {
              setCm(e.target.value);
              setParts(imperial(e.target.value));
            }}
          />
        </label>
      ) : (
        <>
          <input type="hidden" name="heightCm" value={cm} />
          <label>
            Height (ft)
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="9"
              step="1"
              value={parts.feet}
              placeholder="5"
              onChange={(e) => update(e.target.value, parts.inches)}
            />
          </label>
          <label>
            Inches
            <input
              type="number"
              inputMode="decimal"
              step="any"
              placeholder="0"
              min={Number(parts.feet) ? 0 : 0.1 / cmPerInch}
              required={parts.feet !== "" && !Number(parts.feet)}
              max={Math.min(11.999, 300 / cmPerInch - Number(parts.feet) * 12)}
              value={parts.inches}
              onChange={(e) => update(parts.feet, e.target.value)}
            />
          </label>
        </>
      )}
      <label>
        Unit
        <select
          aria-label="Height unit"
          name="heightUnit"
          value={unit}
          onChange={(e) => setUnit(e.target.value === "ft" ? "ft" : "cm")}
        >
          <option value="cm">cm</option>
          <option value="ft">ft</option>
        </select>
      </label>
    </div>
  );
}
