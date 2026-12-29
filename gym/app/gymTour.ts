import type { TourStep } from "../../users/app/shared/PortalTour";

const descriptions: Record<string, string> = {
  Overview:
    "Check attendance, active memberships and upcoming renewals. On a phone, open this menu from the top left.",
  "Membership Plans":
    "Set a price and duration for each plan before enrolling members.",
  Enrollment:
    "Use the member’s Streakbar user ID to start an enrollment or renew an existing membership.",
  Members: "Find a member, check their membership and review their attendance.",
  "Reception QR":
    "Display this rotating QR code at reception so members can scan it to check in.",
  "Assigned members":
    "Select a member assigned to you to review their details and manage their training.",
  Workouts: "Build weekly workout routines and assign them to members.",
  "Muscle Map":
    "Choose a muscle to see its location on the front or back of the body.",
  "Diet Plans": "Create diet plans and assign them to members.",
  Reports: "Review gym activity and export reports.",
  Staff:
    "Invite staff by email, manage roles and revoke access when someone leaves.",
  Account:
    "Update your gym details, photos and map pin. Choose Start tour here to replay this guide.",
};

function step(
  target: string,
  title: string,
  description: string,
  nav = false,
): TourStep {
  return { target, title, description, nav };
}

export function gymTour(
  links: string[],
  hasGym: boolean,
  invited: boolean,
): TourStep[] {
  const steps = invited
    ? [
        step(
          "Invitation",
          "Join your team",
          "Check the gym name and your role. Accept the invitation to join the existing gym without registering it again.",
        ),
      ]
    : [];
  if (!hasGym) {
    return [
      ...steps,
      step(
        "Account",
        "Welcome to Streakbar",
        "Owners register their gym here. If you’re joining staff, ask the owner to invite your account email. Choose Start tour here to replay this guide.",
        true,
      ),
      step(
        "Club details",
        "Introduce your gym",
        "Enter the gym name, address, opening hours and contact details. Add a short bio for members.",
      ),
      step(
        "Location",
        "Place your gym pin",
        "Use your current location at the gym, search for an address or tap the map. Confirm the pin and check the time zone.",
      ),
      step(
        "Plans",
        "List your plans",
        "Separate plan names with commas. You can set prices and durations in Membership Plans after registration.",
      ),
      step(
        "Facilities",
        "Add facilities",
        "List amenities such as lockers, showers and parking, separated by commas.",
      ),
      step(
        "Submit gym",
        "Send for approval",
        "When the details are ready, submit your gym for review. You’ll then get a tour of the owner dashboard.",
      ),
    ];
  }
  steps.push(
    step(
      "Active gym",
      "Your gym workspace",
      "Check the active gym here. If you work at several gyms, use this menu to switch between them.",
    ),
  );
  for (const link of links) {
    const description =
      links.length === 1 && link === "Reports"
        ? "Use the tools your gym owner has enabled for your role."
        : descriptions[link];
    steps.push(step(link, link, description, true));
  }
  if (!links.includes("Account")) {
    steps.push(
      step(
        "Replay",
        "Need a reminder?",
        "Choose Start tour on " + links[0] + " to see this guide again.",
      ),
    );
  }
  return steps;
}
