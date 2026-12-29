export const tourSteps = [
  [
    "Scan QR",
    "Welcome to Streakbar",
    "On Today, tap Scan QR at the gym or scan your personal code to log a visit and build your streak.",
  ],
  [
    "Today",
    "Return to your dashboard",
    "Choose Today to see your streak and daily workout. On a phone, open this menu from the top left.",
  ],
  [
    "Visit calendar",
    "Check your visits",
    "Open Visit calendar to see which days you checked in.",
  ],
  [
    "Workouts",
    "Plan your week",
    "Build a workout routine here. On Today, tick off each exercise as you finish it.",
  ],
  [
    "Muscle Map",
    "Explore muscle groups",
    "Tap the front or back of the body to identify a muscle, or choose its name to highlight it.",
  ],
  [
    "My Analytics",
    "Track your progress",
    "Review your training and attendance trends over time.",
  ],
  [
    "My gym",
    "Manage your membership",
    "Review enrollment requests from your gym and check your membership details.",
  ],
  [
    "Discover gyms",
    "Find a gym",
    "Search by location and filter by amenities to compare gyms near you.",
  ],
  [
    "Diet plans",
    "View your diet plans",
    "Open plans shared by your gym to see what to eat each day.",
  ],
  [
    "Personal QR",
    "Train on your own",
    "Create a QR code for a place you train, print it, and scan it from Today when you visit.",
  ],
  [
    "Account",
    "Your account",
    "Copy your user ID for gym enrollment or update your profile. Choose Start tour here to see this guide again.",
  ],
].map(([target, title, description]) => ({
  target,
  title,
  description,
  nav: target !== "Scan QR",
}));
