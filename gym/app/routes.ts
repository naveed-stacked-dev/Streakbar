export const routes: Record<string, string> = {
  "Overview": "overview",
  "Membership Plans": "membership-plans",
  "Enrollment": "enrollment",
  "Members": "members",
  "Reception QR": "reception-qr",
  "Diet Plans": "diet-plans",
  "Reports": "reports",
  "Staff": "staff",
  "Listing": "listing",
  "Assigned members": "assigned-members",
};

export function pageFor(section: string) {
  return Object.keys(routes).find((page) => routes[page] === section);
}
