export const base =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";
export const tokenKey = "streakbar-session";
export const tourKey = "streakbar-gym-tour";
const portal = "gym";
export const sessionMarker = "streakbar-login-" + portal;
let pending: { marker: string; promise: Promise<string | null> } | undefined;

export function hasSession() {
  return Boolean(
    sessionStorage.getItem(tokenKey) || localStorage.getItem(sessionMarker),
  );
}

function forget() {
  sessionStorage.removeItem(tokenKey);
  localStorage.removeItem(sessionMarker);
  window.dispatchEvent(new Event("session-ended"));
}

async function sessionRequest(path: string) {
  return fetch(base + "/session/" + path, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "X-Streakbar-Portal": portal },
  });
}
export async function endSession() {
  if (localStorage.getItem(sessionMarker)) {
    const response = await sessionRequest("logout");
    if (!response.ok) throw Error("Sign-out failed. Please retry.");
  }
  forget();
}

function renew() {
  const marker = localStorage.getItem(sessionMarker);
  if (!marker) return Promise.resolve(null);
  if (pending?.marker === marker) return pending.promise;
  const promise = (async () => {
    const response = await sessionRequest("refresh");
    if (localStorage.getItem(sessionMarker) !== marker) return null;
    if (response.status === 401) {
      forget();
      return null;
    }
    if (!response.ok) throw Error("Unable to renew the session. Please retry.");
    const { token } = await response.json();
    if (localStorage.getItem(sessionMarker) !== marker) return null;
    sessionStorage.setItem(tokenKey, token);
    return token as string;
  })().finally(() => {
    if (pending?.marker === marker) pending = undefined;
  });
  pending = { marker, promise };
  return promise;
}

export async function authorizedFetch(path: string, init: RequestInit = {}) {
  const marker = localStorage.getItem(sessionMarker);
  const original = sessionStorage.getItem(tokenKey) || (await renew());
  const send = (token: string | null) =>
    fetch(base + path, {
      ...init,
      cache: "no-store",
      headers: {
        ...init.headers,
        "X-Streakbar-Portal": portal,
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
    });
  const response = await send(original);
  if (
    response.status !== 401 ||
    !original ||
    marker !== localStorage.getItem(sessionMarker)
  )
    return response;
  if (!marker) {
    if (sessionStorage.getItem(tokenKey) === original) forget();
    return response;
  }
  const current = sessionStorage.getItem(tokenKey);
  const replacement = current && current !== original ? current : await renew();
  return replacement && localStorage.getItem(sessionMarker) === marker
    ? send(replacement)
    : response;
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const login = ["/login", "/signup", "/login/google"].includes(path);
  const options: RequestInit = {
    method,
    signal,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(login ? { "X-Streakbar-Portal": portal } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  const response = await (login
    ? fetch(base + path, { ...options, credentials: "include" })
    : authorizedFetch(path, options));
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Request failed. Try again.");
  if (login) {
    localStorage.removeItem(sessionMarker + "-signed-out");
    sessionStorage.setItem(tokenKey, data.token);
    const marker = String(Date.now()) + Math.random();
    localStorage.setItem(sessionMarker, marker);
    if (path === "/signup") sessionStorage.setItem(tourKey, marker);
    else sessionStorage.removeItem(tourKey);
  }
  return data;
}
export const fmt = (
  day: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    ...options,
    timeZone: "UTC",
  });
export const library = [
  "Barbell squat",
  "Dumbbell bench press",
  "Lat pulldown",
  "Incline walk",
  "Deadlift",
  "Romanian deadlift",
  "Cable row",
  "Overhead press",
  "Plank",
  "Cycling",
  "Running",
  "Push-up",
];
export function field(form: FormData, key: string) {
  return String(form.get(key) || "").trim();
}
