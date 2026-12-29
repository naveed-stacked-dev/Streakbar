"use client";

import { useState } from "react";
import { Check, Crosshair, X } from "lucide-react";
import "./muscle-map.css";

export const muscles = {
  shoulders: "Shoulders",
  chest: "Chest",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  obliques: "Obliques",
  back: "Back",
  glutes: "Glutes",
  quadriceps: "Quadriceps",
  adductors: "Inner thighs",
  hamstrings: "Hamstrings",
  calves: "Calves",
  shins: "Shins",
} as const;

type Muscle = keyof typeof muscles;
type Regions = Partial<Record<Muscle, string>>;

// Each contour describes one side of the body, measured from the midline.
const outline = `M0 5 C22 5 27 20 24 36 Q30 31 26 46 L22 50
 L17 63 L18 77 Q32 87 56 91 C74 92 85 107 84 133
 Q92 149 97 180 C111 194 110 215 122 249
 L133 269 L135 280 Q132 284 126 272 L130 291 Q129 296 126 291 L122 278 L126 298 Q123 303 121 296 L117 280 L120 297 Q117 302 115 295 L111 279 L113 291 Q110 294 108 286 L105 267 L108 254 Q91 221 82 207 L76 186
 Q64 168 58 145 Q55 166 47 184 L42 211 L47 233
 C52 251 59 277 56 309 Q54 346 45 378 L43 404
 C49 427 51 446 42 477 L34 533 L37 554 L50 575
 Q55 585 44 588 L18 588 Q11 586 13 574 L17 551 L16 523
 C13 484 2 459 11 424 L12 409 Q7 393 9 375
 L2 320 L0 289`;

const front: Regions = {
  shoulders: "M52 93 Q82 92 83 132 L65 124 Q63 106 52 93Z",
  chest: "M2 104 Q22 94 51 95 L65 125 Q51 150 5 140 Q1 130 2 104Z",
  biceps:
    "M65 126 L83 135 Q94 154 93 181 Q67 174 65 126Z M60 140 L64 134 Q66 161 81 178 Q67 172 60 140Z",
  forearms:
    "M95 181 Q108 193 109 214 L121 248 L115 251 Q95 211 89 194Z M87 186 L80 187 Q84 212 109 250 L113 251Z",
  abs: `M2 145 L25 145 L26 164 L2 165Z M2 168 L26 167 L25 187 L2 188Z
    M2 191 L25 190 L22 211 L2 212Z M2 215 L22 214 Q18 244 2 259Z`,
  obliques: "M29 146 L54 139 L46 179 L40 212 L44 230 L18 249 Q32 203 29 146Z",
  adductors: "M2 272 Q15 259 33 255 L10 354 Q3 310 2 272Z",
  quadriceps: `M44 244 Q66 288 44 373 L34 381 Q41 330 44 244Z
    M40 249 Q46 305 30 380 Q18 332 40 249Z
    M23 307 Q20 349 27 380 Q9 396 11 360Z`,
  calves: "M14 418 Q1 452 21 499 L19 446Z",
  shins: "M40 413 Q52 453 32 517 L29 534 L25 491 Q23 447 40 413Z",
};
const rear: Regions = {
  shoulders: "M51 94 Q82 91 83 132 L61 125 L44 110Z",
  back: `M1 73 L16 71 Q23 85 54 92 L36 110 L2 164Z
    M5 166 L39 113 L59 128 Q52 167 39 186 L22 199Z
    M2 172 L20 205 L39 190 L42 228 L2 250Z`,
  triceps:
    "M63 128 L77 132 Q88 151 84 178 Q66 165 63 128Z M80 133 Q93 148 95 180 L87 175Z",
  forearms:
    "M80 188 L94 184 Q109 197 110 222 L121 249 L109 253 Q83 210 80 188Z",
  glutes: "M2 255 Q32 231 44 231 Q58 263 54 292 Q28 307 3 287Z",
  hamstrings: `M4 293 Q17 301 27 301 L19 365 L14 388Z
    M31 302 L54 295 Q54 335 42 389 L34 359Z M28 316 L32 368 L24 379Z`,
  calves: `M25 411 Q5 426 12 467 Q18 482 27 466Z
    M30 411 Q55 432 41 467 L31 477Z M15 478 L28 485 L40 475 L29 528 L24 528Z`,
};

// Shift the contours together so adjoining regions stay aligned at the waist and hips.
function femaleContour(path: string) {
  return path.replace(/(\d+) (\d+)/g, (_, x, y) => {
    const shoulder = Math.max(0, 1 - Math.abs(y - 120) / 75);
    const hip = Math.max(0, 1 - Math.abs(y - 282) / 86);
    const waist = Math.max(0, 1 - Math.abs(y - 204) / 44);
    const torso = Math.min(1, Math.max(0, (90 - x) / 32));
    const width = 1 - 0.15 * shoulder + torso * (0.16 * hip - 0.12 * waist);
    return String(x * width) + " " + y;
  });
}

export default function MuscleMap({ initialFemale = false }) {
  const [female, setFemale] = useState(initialFemale);
  const [back, setBack] = useState(false);
  const [selected, select] = useState<Muscle | null>(null);
  const [hovered, hover] = useState<Muscle | null>(null);
  const regions = back ? rear : front;
  const active = hovered || selected;
  const groups = Object.keys(regions) as Muscle[];
  function changeView(next: boolean) {
    setBack(next);
    hover(null);
    if (selected && !(next ? rear : front)[selected]) select(null);
  }
  return (
    <section className="muscle-map">
      <div className="map-stage">
        <div className="map-canvas">
          <div className="map-controls">
            <div className="map-toggle" role="group" aria-label="Body type">
              <button aria-pressed={!female} onClick={() => setFemale(false)}>
                Male
              </button>
              <button aria-pressed={female} onClick={() => setFemale(true)}>
                Female
              </button>
            </div>
            <div className="map-toggle" role="group" aria-label="Body view">
              <button aria-pressed={!back} onClick={() => changeView(false)}>
                Front
              </button>
              <button aria-pressed={back} onClick={() => changeView(true)}>
                Back
              </button>
            </div>
          </div>
          <div className="map-dial" aria-hidden="true" />
          <BodyFigure
            female={female}
            back={back}
            selected={hovered && hovered !== selected ? null : selected}
            hovered={hovered}
            hover={hover}
            select={select}
          />
        </div>
        <div className="map-readout">
          <Crosshair aria-hidden="true" size={26} />
          <div>
            <p>{hovered && hovered !== selected ? "Preview" : selected ? "Selected muscle" : "Tap the body"}</p>
            <strong aria-live="polite">{active ? muscles[active] : "Select a muscle"}</strong>
          </div>
          {selected && <button aria-label="Clear selection" onClick={() => select(null)}><X size={20} /></button>}
        </div>
      </div>
      <div className="map-index">
        <p className="eyebrow"><i />{back ? "Back" : "Front"} view</p>
        <h2>Muscle groups</h2>
        <div className="map-options">
          {groups.map((id, index) => (
            <button
              key={id}
              aria-pressed={selected === id}
              onClick={() => {
                hover(null);
                select(id);
              }}
              onFocus={() => hover(id)}
              onBlur={() => hover(null)}
              onMouseEnter={() => hover(id)}
              onMouseLeave={() => hover(null)}
            >
              <span>{selected === id ? <Check size={16} /> : String(index + 1).padStart(2,"0")}</span>
              {muscles[id]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function BodyFigure({
  female,
  back,
  selected,
  hovered,
  hover,
  select,
}: {
  female: boolean;
  back: boolean;
  selected?: Muscle | null;
  hovered?: Muscle | null;
  hover?: (id: Muscle | null) => void;
  select?: (id: Muscle) => void;
}) {
  const regions = back ? rear : front;
  const chestContour = "M3 104 Q22 94 51 95 L63 123 C61 151 16 153 4 137Z";
  const contour = (path: string) => (female ? femaleContour(path) : path);
  return (
    <svg
      viewBox="-144 -16 288 612"
      role="img"
      aria-label={`${female ? "Female" : "Male"} body, ${back ? "back" : "front"} view`}
      onPointerLeave={() => hover?.(null)}
    >
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path className="map-skin" d={contour(outline)} />
          <path
            className="map-detail"
            d={contour(
              back
                ? "M0 60 Q14 59 19 54 M0 65 L0 248 M14 401 Q26 395 41 402 M18 555 Q27 562 37 554"
                : "M0 69 Q8 70 17 61 L23 46 M16 72 L5 94 L40 91 M1 267 L44 237 M17 389 Q29 381 39 389 L33 405 L23 405Z M17 551 L35 551",
            )}
          />
          {(Object.keys(regions) as Muscle[]).map((id) => (
            <path
              key={id}
              data-muscle={id}
              d={contour(
                female && id === "chest" ? chestContour : regions[id]!,
              )}
              className={
                selected === id ? "picked" : hovered === id ? "preview" : ""
              }
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch") hover?.(id);
              }}
              onPointerLeave={() => hover?.(null)}
              onClick={() => {
                hover?.(null);
                select?.(id);
              }}
            >
              <title>{muscles[id]}</title>
            </path>
          ))}
        </g>
      ))}
      {female && (
        <g
          fill="#39332f"
          stroke="#292420"
          pointerEvents="none"
          aria-hidden="true"
        >
          <path d="M-13 9 C-24 -7 -6 -16 5 -12 C18 -11 20 1 13 10Z" />
          <path
            d={
              back
                ? "M-25 35 C-31 -9 30 -9 25 35 Q21 57 0 59 Q-21 57 -25 35Z"
                : "M-24 38 C-33 -10 32 -10 24 38 L20 28 Q7 25 -5 15 Q-12 25 -20 27Z"
            }
          />
          <path
            fill="none"
            stroke="#81736a"
            strokeWidth="1.5"
            d={
              back
                ? "M-19 28 Q-17 14 -5 8 M17 44 Q5 32 4 10 M-10 51 Q-17 35 -9 20 M-10 0 Q-5 -10 7 -7"
                : "M-19 21 Q-13 10 -5 8 M1 10 Q9 19 20 21 M-10 0 Q-5 -10 7 -7"
            }
          />
        </g>
      )}
    </svg>
  );
}
