import { api, tokenKey } from "./api";

type Choice = "asked" | "granted" | "denied";
type BrowserPreference = { browserId: string; choice?: Choice };
const storageKey = "streakbar-map-location";
const settingsMessage =
  "Enable location in your browser settings, or continue using the map.";
let preference: BrowserPreference | undefined;
let pending: Promise<GeolocationCoordinates> | undefined;
let lastSaved: { token: string; choice: Choice } | undefined;

function browserPreference() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) preference = JSON.parse(raw) as BrowserPreference;
  } catch {
    // An in-memory preference still prevents repeat prompts during this visit.
  }
  return (preference ??= { browserId: crypto.randomUUID() });
}

function remember(stored: BrowserPreference, choice: Choice) {
  stored.choice = choice;
  let token: string | null = null;
  try {
    localStorage.setItem(storageKey, JSON.stringify(stored));
    token = sessionStorage.getItem(tokenKey);
  } catch {
    // The current page retains the preference even with storage blocked.
  }
  if (choice === "asked") return;
  if (!token || (lastSaved?.token === token && lastSaved.choice === choice))
    return;
  void api("/account/location-permission", "PUT", {
    browserId: stored.browserId,
    choice,
  })
    .then(() => {
      lastSaved = { token, choice };
    })
    .catch(() => {
      // A subsequent map interaction can sync the local choice after a network failure.
    });
}

async function requestLocation(
  interactive: boolean,
): Promise<GeolocationCoordinates> {
  if (!navigator.geolocation)
    throw new Error("Location is unavailable in this browser.");

  const permission = await navigator.permissions
    ?.query({ name: "geolocation" })
    .catch(() => undefined);
  const stored = browserPreference();
  if (
    permission?.state === "denied" ||
    (!permission && stored.choice === "denied" && !interactive)
  ) {
    remember(stored, "denied");
    throw new Error(settingsMessage);
  }
  if (permission?.state !== "granted" && stored.choice && !interactive) {
    remember(stored, stored.choice);
    throw new Error(
      "Use Current location to center the map, or search by city or locality.",
    );
  }

  if (!stored.choice) remember(stored, "asked");
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        remember(stored, "granted");
        resolve(coords);
      },
      (error) => {
        if (error.code === 1 && permission?.state !== "prompt")
          remember(stored, "denied");
        reject(
          new Error(
            error.code === 1
              ? settingsMessage
              : "Could not get your location. Try again.",
          ),
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  });
}

export function mapLocation(interactive = false) {
  pending ??= requestLocation(interactive).finally(() => {
    pending = undefined;
  });
  return pending;
}
