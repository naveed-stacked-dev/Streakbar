# Gym Platform Master Implementation Prompt

You are the coding agent responsible for building Phase 1 of this gym platform in the target repository. Build three responsive web apps (`admin/`, `gym/`, and `users/`) with a shared backend (`backend/`). Mobile app development is deferred to a separate phase after the web platform is delivered. Start with the enrollment and attendance workflow, then complete discovery, workout planning, trainer diet plans, and independent check-ins. Deliver working screens backed by persistent data and server-enforced permissions.

## 1. Follow the Veedly project layout

Use Veedly as a reference for the stack, app boundaries, and deployment workflow. The saved deployment notes show `backend/`, `user/`, `vendor/`, and `admin/` at the root. Each app installs independently with npm, and the web apps use Next.js standalone builds behind Nginx and PM2.

If an authorized Veedly checkout is available, inspect it read-only before scaffolding. Check its manifests, lockfiles, frontend routing and styling, backend conventions, auth and API patterns, and dev commands. Use the checkout to settle details such as module format and compatible package versions. If the checkout is unavailable, proceed with the baseline below. In your handoff, identify assumptions you could not verify. Use separate app credentials, databases, buckets, and environment configuration for the gym platform.

```text
gym-platform/
├── admin/                      # Platform administration web app
├── gym/                        # Owner, receptionist, and trainer web app
├── users/                      # Member and independent user web app
├── backend/                    # Shared Express API for the three web apps
└── README.md
```

- **Web** — Next.js App Router, React, TypeScript, and Tailwind CSS. Give each web app its own manifest, lockfile, environment example, and dev/build scripts. Enable standalone output.
- **Backend** — Node.js with Express, MongoDB with Mongoose, and a versioned REST API under `/api/v1`. Use JavaScript ESM as the fallback if the Veedly checkout is unavailable. Follow a clear routes, validation, authorization, controllers, services, and models layout. Keep domain rules in the backend.
- **Infrastructure** — Use Redis for shared rate-limit state and short-lived scan data where needed, with MongoDB as the durable source of truth. Use S3 and CloudFront for gym photos when storage is configured. Document local development and Veedly-style production setup using AWS EC2, Nginx, PM2, and separate Next.js standalone processes. Add Socket.IO only if a shipped workflow needs live updates. Introduce BullMQ only if a shipped feature needs durable background jobs.
- Use independent npm installs. Default dev ports are `5000` for the API, `3000` for users, `3001` for gym, and `3002` for admin. Document actual commands and port overrides.

## 2. Implement the product by role

| Role | Access and workflows |
| --- | --- |
| Platform admin | Platform-wide gyms and users, listing approval and suspension, membership and attendance summaries, gym and account detail, and audit history for administrative actions. |
| Gym owner | Own gym profile and listing, plans, staff and their roles, member roster, membership status, attendance analytics, upcoming renewals, and trainer assignments. |
| Receptionist | Own gym's front-desk dashboard, member search, enrollment and renewal, opening the check-in screen, permitted attendance corrections, and daily visit and expiry summaries. |
| Trainer | Assigned members in their gym, and creating, publishing, and updating those members' diet plans. |
| Member | Own account, city gym discovery, linked gym and membership details, check-ins, attendance and leave calendar, workout planning and Today checklist, and published diet plans assigned to them. |
| Independent user | Same login and personal workout, calendar, and streak features. Can create and print a personal QR without an active gym membership. |

Use one platform identity per person. Bootstrap the first platform admin through an explicit setup command. Let owners invite and revoke staff for their own gym. Derive roles from stored grants and keep public signup member-only. Scope staff permission to an explicit gym and support an account belonging to multiple gyms. Scope trainer access by both gym and member assignment. Enforce permissions on every API action and query, including exports and analytics if present. Provide admins with platform-wide operational records. Keep private workout and diet content accessible only where it serves an authorized workflow. Use a distinct, non-sequential public member ID for enrollment. It must never grant account access.

## 3. Build the end-to-end workflows

### Enrollment and subscription

1. A user signs up, chooses a city, and can copy their member ID. Independent mode is available immediately.
2. An owner or receptionist enters the member ID into the gym's enrollment form, selects a plan, supplies the membership start and end dates and necessary enrollment details, and sends a link request. Show only the minimum identity information needed to confirm the match.
3. The user accepts or declines. Acceptance creates or activates the gym membership and exposes it under **My Gym**. Preserve past subscriptions when a plan is renewed. Make retries safe and prevent overlapping active periods for the same member and gym.
4. Show upcoming, active, expired, and cancelled memberships clearly. Use the gym's configured timezone for membership start and end dates, with both dates included. The current plan, start and expiry dates, days remaining, and past records must agree across the apps.

### Gym QR, personal QR, and calendar

- **Registered gym.** Give the gym a reception QR screen in its authenticated portal. The member scans its short-lived, rotating QR from the `users/` web app using their browser camera. Validate the code, gym, and active membership on the server before recording attendance. Show success with the gym and local check-in time. Give reception an audited manual check-in option for members without a working camera.
- **Independent user.** Generate a revocable, printable QR for a named personal training location. The user can put it up with the facility's permission and scan it through their signed-in account. If opened through a phone camera, route to sign-in if needed and ask the user to confirm before recording. Mark these visits **Personal check-in** and keep them out of gym analytics. A personal QR should contain an opaque reference with no personal data.
- Save the event time in UTC and derive the attendance date on the server from the gym or personal location timezone. Enforce one attendance row per user, gym or personal location, and local date with a database constraint. Repeated scans should return the existing check-in, even if requests arrive together.
- Display attended, personal check-in, rest, leave, and blank days, with subscription dates visible on the same calendar. A missing scan leaves the day blank. A user can explicitly mark rest or leave without deleting a recorded visit. Treat these calendar notes separately from membership suspension.
- Show a current and best **visit streak**, based on consecutive visit dates in the member's configured timezone. Both check-in sources count. Count a calendar date once across locations. Rest and leave remain visible, and a day without a visit ends the visit streak once that day is complete. Put this rule in the UI.
- Handle expired codes, expired memberships, camera denial, duplicate scans, and network failures with clear next actions. Only display a successful check-in after the API confirms it.

### Workout planner and Today

- Give members a weekly planner with an exercise library and custom exercises. Support copying a scheduled day and adding sets, reps, or duration where applicable.
- Prefill **Today** from today's plan. Let the user select planned exercises, add an exercise for today, and check off or undo items. Keep that day's checklist independent so edits to the weekly plan never change completed sessions. Persist the plan, daily checklist, and completion history across sessions and devices.
- Put **Check in**, the day's exercises, and the streak in the main Today view. Surface the user's published diet plan when one exists. Give independent users the same planner and checklist.

### Trainer diet plans

- Owners assign trainers to linked members. A trainer can look up assigned members by their member ID and save drafts or publish a plan with an effective date, meals, portions, and notes.
- Show the published plan to the intended user in the `users/` web app. Retain the last published version when a trainer edits a new draft and keep the plan history. Restrict access to the member and staff explicitly authorized for that workflow.

### Discovery and analytics

- Support browsing and searching approved gyms by city, locality, or name, with filters for relevant amenities. Gym details show photos, address, hours, facilities, contact, and available plans. Keep public listing fields separate from internal gym and member data. Use clearly labeled Hyderabad demo data with at least two gyms.
- Gym owner and reception dashboards should show the metrics each role can act on. Include active memberships, visits by day, and upcoming expiries, with a date filter and drill-down where helpful. Define whether each figure counts visits, distinct members, or subscriptions.
- Give platform admins cross-gym totals and searchable lists, with a details view for a gym or account. Calculate metrics from persisted data. Use clear empty states for periods with no activity.

## 4. Design the premium chocolaty experience

Aim for a high-end training club. Use a deep espresso background (`#1B120E`), cocoa surfaces (`#2A1D17`), warm cream text (`#F6E9D9`), and caramel accents (`#D39A64`). Verify text and control contrast in actual screens. Use expressive headings and highly legible body text. Define semantic theme tokens and use them consistently across all three web apps.

- **Member web app (`users/`)** — Design for phone browsers first and make it easy to operate one-handed. Make the calendar the signature visual. Keep the check-in action prominent and provide immediate feedback after confirmation. Use realistic gym photography in discovery where it helps users choose.
- **Gym portal** — Desktop-first and tablet-friendly. Make enrollment, member search, renewals, and the reception QR screen quick to reach. Show owners trends and drill-downs they can use. Give trainers a distraction-free plan editor.
- **Admin app** — Use readable tables, clear filters, status indicators, and descriptive detail views. Use chart labels and accessible summaries.
- Design loading, empty, success, offline, and error states. Support keyboard navigation, visible focus, reduced motion, and accessible touch targets. Mark calendar states with text or symbols in addition to color. Keep copy focused on what the user needs to do.

## 5. Execute and verify

1. **Foundation** — Read local project instructions, inspect the reference if available, scaffold the independent apps, and implement identity, permissions, gym onboarding, listing approval, and development seed data.
2. **First complete workflow** — Implement front-desk enrollment, member acceptance, subscriptions, gym QR check-in, attendance calendar, and basic dashboard metrics. Verify this from actual UI actions in admin, gym, and users.
3. **Complete the feature set** — Implement gym discovery, the workout planner, Today, trainer diet plans, the personal printable QR, and streaks.
4. **Final verification** — Run lint, type checks, builds, and automated tests for the web apps and backend as applicable. Exercise all three responsive web apps with real API data. Verify QR scanning in a phone browser with camera access when available, and report the exact limits of your verification.

Test with at least two gyms and separate accounts for platform admin, owner, receptionist, trainer, gym member, and independent user. Cover cross-gym access denial, trainer assignment, ID linking and acceptance, renewal date boundaries, invalid and expired QR codes, simultaneous check-ins, personal check-ins excluded from gym analytics, calendar state and streak calculations, workout history across edits, and draft versus published diet visibility. Check that the key workflows survive signing out and back in.

Ship app-specific environment examples, local startup and seed commands, demo sign-in instructions for every role, and deployment instructions. Keep real credentials out of the repository. Follow established authentication libraries and validate requests at the server boundary. Rate-limit login, enrollment lookups, and check-ins. Log role, membership, and manual-attendance changes without logging private plan contents or token values.

Continue beyond scaffolding and visual mockups. When a local dependency fails, diagnose it and continue with independent work. In the final handoff, list what runs, the key workflows you verified, any reference or environment assumptions, and any concrete blocker still affecting a feature. Deploy to a live environment only with explicit authorization.
