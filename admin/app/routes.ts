export const routes: Record<string, string> = {
  "Overview": "overview",
  "Gyms": "gyms",
  "Accounts": "accounts",
};

export function pageFor(section: string) {
  return Object.keys(routes).find((page) => routes[page] === section);
}
