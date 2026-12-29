export const routes: Record<string, string> = {
  "Overview": "overview",
  "Membership Plans": "membership-plans",
  "Enrollment": "enrollment",
  "Members": "members",
  "Reception QR": "reception-qr",
  "Workouts": "workouts",
  "Muscle Map": "muscle-map",
  "Diet Plans": "diet-plans",
  "Reports": "reports",
  "Staff": "staff",
  "Account": "account",
  "Assigned members": "assigned-members",
};

export function pageFor(section: string) {
  return Object.keys(routes).find((page) => routes[page] === section);
}
