# Gym Platform master prompt for updates and fixes

Implement these changes in the existing Gym Platform repository. The first web release is already implemented. Work in `admin/`, `gym/`, `users/`, and the shared backend. Mobile development is a later phase. Inspect the current routes, models, indexes, role grants, enrollment flow, QR scanner, analytics, and UI before editing. Extend existing components and API conventions. Preserve existing accounts, linked memberships, attendance records, and workout history through any schema changes.

## 1. Platform admin

- Add an **Add gym** action to the admin gym list. Let the admin create the gym, enter its profile details, and link or invite the owner through the existing identity flow. Generate a unique, stable, shareable **Gym ID**. Show and copy it from the gym details page. A Gym ID identifies a gym and carries no authorization. Prevent duplicate creation on retry.
- From the gym and user lists, make **View details** open a dedicated route that supports refresh and direct navigation.
  - **Gym details** includes the profile and listing status, Gym ID, owner contact and account status, total and active member counts, membership statuses, staff and role counts, role definitions and assignments, attendance trends, upcoming expiries, and membership plan analytics. Label counts clearly and show the selected date range.
  - **User details** includes account and contact details, status, linked gyms, gym-scoped member IDs, current and past subscriptions, relevant attendance summaries, and administrative history where available. Use the platform admin's existing authorized access to operational data.
- Allow a platform admin to create and manage custom roles for a specific gym and assign those roles to eligible staff at that gym. Use the same permission definitions and audit trail as the gym-side role editor.
- Provide downloadable Excel workbooks from the admin gym and user views. On gym details, include the profile, members, memberships, plans, staff roles, and analytics the admin can see. On user details, include that user's permitted account, membership, and attendance records.

## 2. Gym portal

### Gym setup and staff access

- Let the designated owner receive the admin-generated Gym ID and use it to open or complete onboarding for the gym assigned to their account. Reuse the existing owner invitation or claim flow. Verify the signed-in owner or an authorized invitation on the server.
- Give gym owners a staff role editor for their own gym. Include a **Member data only** preset for permitted roster and membership records and a **Full gym analytics** preset that adds aggregate reports and drill-downs. Make write actions such as enrollment, plan management, staff management, and Excel exports explicit permissions. Keep trainer assignment and member access restrictions in force. Check permissions and gym scope on every relevant API, including exports and aggregate queries. Changes to a role or assignment must take effect for subsequent authorized requests.

### Membership plans and enrollment

- Let authorized gym staff manually create gym-specific membership plans with a name, price, currency, and duration with a clear unit. Include an active or archived state. Select a plan and start date during enrollment and renewal, and display the calculated end date immediately. Use the gym timezone and existing inclusive membership date semantics. Derive the date on the server from the saved plan and confirm it in the UI. Cover month-end, leap-year, and renewal boundaries. Snapshot the plan name, price, currency, duration, and dates on each subscription so later plan edits leave existing subscriptions and reports consistent.
- Require full name and phone number during enrollment. Validate both and save them to the authorized gym enrollment record. Keep the existing account lookup and user acceptance flow, where present. Enrollment contact fields must neither overwrite the user's account profile nor create an extra account for a linked member.
- Generate a gym-scoped member ID on successful enrollment using a recognizable gym name prefix and a random numeric suffix, for example `IRON-HUB-604821`. Enforce uniqueness with a database constraint and retry collisions safely. Keep the ID stable on renewals or gym name changes. Retain the existing platform-wide member ID for account lookup and support older memberships. Display the gym member ID in the roster and **My Gym**.
- Add plan-level analytics for authorized staff with a plan and date filter. Show enrollments, renewals, active and expired subscriptions, upcoming expiries, and membership amounts based on subscription price snapshots. If payment data exists, report collected payments separately. Label configured subscription amounts accurately when the system does not record payments.

### Gym location and map

- **Before implementing the map, review the Veedly checkout at `C:\Users\SYED NAVEEDULLAH\Desktop\Veedly`** or its authorized mounted equivalent. Review its map component and provider, location permission flow, pin picker, address lookup, API proxy, and environment setup where present. Reuse applicable patterns while using Gym Platform credentials. If the path is unavailable in the execution environment, report that in the handoff and proceed using the existing Gym Platform map stack or the simplest compatible integration.
- Add **Use current location** to gym setup and profile editing. Show the captured position on the map, let authorized staff adjust the pin, and require confirmation before saving. Persist validated latitude and longitude on the gym record and show the saved pin when reopening the form. Handle denied permissions and missing coordinates. Use the saved, confirmed coordinates for gym QR validation.

### Diet and workout plan templates

- Allow authorized gym staff to create, edit, publish, archive, and assign multiple reusable diet and workout templates to members of their gym. Let authorized trainers assign plans to members they are permitted to manage. Support assignment and replacement with an effective date and show the current assignment on the member record.
- **Diet templates** include name, description, goal tags for bulking, lean, and weight loss, weight category or range, meals, portions, and notes.
- **Workout templates** include name, description, difficulty (beginner, intermediate, advanced), training focus (cardio, strength, or both), goal tags such as bulk, lean, and weight loss, weight category or range, and a schedule of exercises with sets, reps, or duration as applicable. Reuse the existing exercise library and workout structure.
- Users can see and use published assignments from a gym while their subscription to that gym is active. Enforce that rule on the backend and evaluate the existing subscription state in the gym timezone. Keep previous assignments and completed workout history. Editing a draft or archiving a template must not silently rewrite an active assignment or a completed session.

### Gym Excel export

- Let authorized gym staff download a real `.xlsx` workbook for their gym using the relevant date and plan filters. Include only permitted sheets and fields, such as roster, memberships, plans, attendance, and analytics. Staff with member-data permissions cannot export restricted analytics. Derive row scope and field scope on the server and write user-provided values as inert text cells. Use clear headers, currency and date formats, and scope-appropriate filenames. Audit export requests without copying entire records into logs.

## 3. User web app

### Camera-only QR check-in within 1 km

- Remove the **Scanned code or QR link** field and any member-facing manual text, paste, or link submission for check-in. Use the existing authenticated in-app browser camera scanner. Preserve the independent personal check-in workflow through in-app camera scanning, and apply the 1 km rule to registered-gym check-ins. Keep any existing, separately authorized staff attendance correction audited.
- When the user taps **Scan QR**, request a fresh browser location fix from that interaction, then open the camera scanner automatically once the fix is available. Show progress and handle permission denial, location timeout, poor accuracy, and unavailable camera with clear retry instructions. Release the camera when closing the scanner or leaving the screen.
- On the server, validate the authenticated user, rotating QR and expiry, the encoded gym, active membership, location freshness and accuracy, and the gym's saved coordinates. Compute geodesic distance using the gym coordinates from the database and the user's current location fix. Accept a distance at or below **1,000 metres** and reject a distance above it. Define explicit freshness and accuracy limits and require a fresh fix when the scan takes too long. If the gym location is missing or cannot be verified, fail the check-in with a clear message. Do not store the member's precise location beyond what the validation needs.
- Use the existing attendance uniqueness rule for concurrent or repeated scans. Show a successful visit only after the API confirms it. Treat browser location as a reported position when documenting verification.

### Today's workout, Plans, and My Analytics

- In **Plans**, show **Assigned plans** and **My plans**, with the source gym and applicable membership status for assigned content. Let users choose their own or a gym-assigned workout as the source for **Today**. If multiple gyms have active assignments, label each gym and let the user choose. Switching sources must avoid silent loss of the day's edits or completion progress.
- In **Today's workout**, let the user add or delete individual exercises and toggle completion. Save changes to the day's session. Keep gym templates, personal weekly plans, and previously completed sessions intact. Show the eligible assigned diet plan in the Plans area and keep the existing Today entry point if available.
- Add a **My Analytics** tab. Include visits over time, current and best visit streak, and workout activity such as completed sessions and exercises. Add a date filter and clearly distinguish gym visits from personal check-ins when both exist. Reuse existing attendance and streak semantics. Scope all results to the signed-in user.

## 4. In-platform notifications for users and gyms

- Add a bell in the header of `users/` and `gym/` with an unread count, notifications list, timestamps, links to relevant screens, and **Mark as read** and **Mark all as read** actions. Refresh the count and list through the existing data-fetching pattern.
- Persist notifications in a dedicated database collection or table with recipient account ID, optional gym ID, event type, title, message, destination, creation time, read time, expiry time, and an event key for deduplication. Scope gym notifications to authorized recipients for the relevant gym and keep read state per recipient. Recheck access when listing and opening notifications.
- Create user notifications for enrollment requests, membership activation or renewal, upcoming expiry, and assigned or updated diet and workout plans. Create gym notifications for enrollment responses, relevant renewals or expiries, and staff role changes. Reuse existing job or event processing if available. Emit notifications from successful workflow transitions and deduplicate retries and scheduled reminders.
- Expire every notification **one calendar month after creation**, using UTC and clamping to the last valid day of the target month. Hide expired records from all queries and unread counts immediately. Delete them automatically using a MongoDB TTL index on the expiry field or the existing scheduled cleanup if the database uses a different mechanism.

## 5. Implementation and verification

1. Inspect the existing implementation and data model, then ship backward-compatible schema and index changes. Implement admin gym creation, detail routes, shared permissions, and gym onboarding.
2. Complete membership plans, renewal dates, gym member IDs, plan analytics, map setup, and geofenced scanning. Wire the template assignment, Today, notifications, and export flows through the real apps and API.
3. Verify with two gyms, a platform admin, gym owners, limited staff, analytics staff, a trainer, and members. Cover cross-gym access denial, member-data versus analytics access in the API and Excel, legacy enrollments, date calculations, plan price snapshots, assignment access after expiry, and retention of workout history. Open the exported workbooks and check that their rows and totals match the authorized views.
4. Test both sides of the 1 km boundary, exactly 1 km, missing gym coordinates, stale or inaccurate fixes, denied permissions, expired or wrong-gym QR codes, and duplicate scans. Exercise the camera flow in a phone browser with a secure origin when available. Verify notification deduplication, role and recipient isolation, unread counts, expiry, and cleanup.
5. Run the repository's relevant lint, type checks, builds, and tests. Apply new configuration examples and document migration or setup steps where needed. Summarize what was implemented, what you exercised in each app, any unverified device or map behavior, and any concrete blockers.
