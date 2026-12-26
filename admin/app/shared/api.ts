export const base =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";
export const tokenKey = "streakbar-session";
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const token = sessionStorage.getItem(tokenKey);
  const response = await fetch(base + path, {
    method,
    signal,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw Error("Unable to reach the API. Check your connection and retry.");
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token) {
      sessionStorage.removeItem(tokenKey);
      window.dispatchEvent(new Event("session-ended"));
    }
    throw Error(data.error || "Request failed. Try again.");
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
