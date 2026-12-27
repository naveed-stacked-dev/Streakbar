export const routes: Record<string, string> = {
  "Today": "today",
  "Visit calendar": "visit-calendar",
  "Muscle Map": "muscle-map",
  "Workouts": "workouts",
  "My Analytics": "analytics",
  "My gym": "my-gym",
  "Discover gyms": "discover-gyms",
  "Diet plans": "diet-plans",
  "Personal QR": "personal-qr",
  "Account": "account",
};

export function pageFor(section: string) {
  return Object.keys(routes).find((page) => routes[page] === section);
}
