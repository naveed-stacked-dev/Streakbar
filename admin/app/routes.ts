export const routes: Record<string, string> = {
  "Overview": "overview",
  "Gyms": "gyms",
  "Users": "users",
  "Pricing": "pricing",
  "Account": "account",
};

export function pageFor(section: string) {
  return Object.keys(routes).find((page) => routes[page] === section);
}

export const adminGroups: [string, string[]][] = [
  ["Platform", ["Overview", "Gyms", "Users", "Pricing"]],
  ["Personal", ["Account"]],
];
