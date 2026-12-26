# Streakbar follow-up implementation prompt

Continue in the existing Streakbar web repository. Use the current implementation and the two supplied screenshots. The screenshot of Plans shows scheduled exercises, while Today shows an empty checklist. Reproduce the reported workflow on the running app, trace it through the API and database, fix it, then verify it with real data. Complete the three workstreams below. Redesign the entire `users/` web app. Use the existing backend and gym setup where the workout and map fixes require changes. The visual redesign applies exclusively to `users/`.

## 1. Make Plans and Today's workout work together

### Reproduce the reported bug

Sign in as a member with exercises scheduled in today's personal plan. Open Today, delete every exercise, go to Plans, click **Use personal plan for Today**, and return to Today. The expected result is the scheduled exercises for today, including when today's saved checklist already exists with zero rows. Investigate how an empty session is stored, how plan selection populates it, and how the Plans mutation refreshes Today. Identify the actual cause in the handoff.

### Implement the required behavior

- **Use personal plan for Today** explicitly applies today's personal schedule to the daily checklist, including restoring previously removed plan exercises. Use the member's existing local-date and weekday rules. The weekday tabs control the planner preview. Make the day being applied clear so a preview of a different weekday cannot silently import that schedule.
- **Use assigned plan for Today** shows the exercises scheduled for today by the chosen active gym assignment. Show the gym and plan name, mark the active source in both Plans and Today, and verify assignment eligibility on the server. Use an actual active gym assignment when testing. If no assignment or no scheduled workout is available, show the matching message.
- Each plan row's **Add to Today** adds that exact exercise, carrying over sets, reps, or duration. It must be visible in Today's workout immediately after a successful save and after a reload. It should add a single entry without reapplying the entire source plan. Give the member a clear **View today's workout** action after applying a plan or adding a row. Refresh the read model from the mutation result or invalidate the correct Today query. Handle failed saves without showing a false success.
- Exercises added directly on **Today's workout** are independent daily entries. Display a small **Custom for today** label. Keep each of these entries, along with its completion state, when the member switches between their personal and assigned plans. Persist them for that workout date only, including across navigation and refresh. They belong to that day's history and should never carry into the next day automatically. Removing one from Today removes it from that daily checklist immediately.
- A source switch replaces the source-plan exercise rows shown in Today and retains the independently added custom rows. Preserve completion and edits for unchanged exercise entries. If a source is switched away and then reapplied on the same date, restore its applicable saved progress using stable source-entry IDs. An explicit reapply can restore removed plan rows. Passive reads, a refresh, and navigation must leave intentional deletions in place until an explicit reapply or individual add.
- Keep workout templates, the weekly planner, and past sessions independent of the Today checklist. Where possible, extend the existing persisted daily session with entry provenance and stable IDs. Handle legacy sessions, intentional repeated exercises, and fast repeated clicks without duplicating the same source entry or merging different exercises by display name. Derive progress from the active checklist.

### Verify these cases in the browser

- Delete every exercise, apply the personal plan again, and confirm that Today repopulates after navigation and refresh.
- Add one exercise from a plan row and confirm that just that entry appears with its prescription.
- Add a custom exercise directly in Today, check it off, switch **Personal → Assigned → Personal**, and verify the correct plan rows and the same completed custom entry throughout.
- Remove a Today exercise, reload, and verify it stays removed until intentionally added or restored. Check the next date to confirm the custom exercise does not appear in the new session.
- Test a scheduled rest day, an expired or missing assignment, and switching with a mix of completed and incomplete exercises. Check the persisted records and confirm the templates and prior history still match their expected data.

## 2. Put the interactive map on Explore Gyms

First inspect the Veedly checkout at `C:\Users\SYED NAVEEDULLAH\Desktop\Veedly` on the development machine, or the authorized mounted equivalent. Open the actual discovery map implementation and trace its provider, client component, stylesheet, tiles or style URL, search and places integration, markers, API proxy, and environment settings. Record the specific Veedly files reviewed and the patterns reused. If the path is inaccessible, report that limitation explicitly and continue with the existing Streakbar map integration where available. Use Streakbar's own credentials and configuration.

- Diagnose the current missing map on the actual **Explore Gyms / Discover gyms** user route. Check whether it is mounted there, has a visible height, initializes in the browser, can load its styles and tiles, and receives valid gym coordinates from the discovery API. Confirm the cause from route code, browser console and network activity, and actual approved gym records. Verify coordinate order at the API-to-map boundary.
- Render a real interactive map alongside the results on desktop. Provide an accessible **List / Map** control on narrow screens. Render pins for approved gyms in the current results with valid saved coordinates. Selecting a pin highlights the matching gym and opens a useful preview with a route to details. Selecting a gym in the list selects its pin. City, locality, and amenity filters update both views.
- Fit the map to the available result pins. If a gym has no valid pin, keep its listing usable and show a clear map state when no results in scope have coordinates. Reuse the gym portal's saved and confirmed location and verify that it reaches the user discovery endpoint. Keep location permission optional for discovery. Map errors should show a retry state with the result list still available.
- Verify with at least two approved gyms with saved locations. Test map loading, pin/list synchronization, filters, navigation, reload, the mobile map control, and denied device location. Document any required Streakbar configuration and the evidence for the original failure.

## 3. Redesign the entire Streakbar user app

Open and inspect the [21st.dev Story Scroll reference](https://21st.dev/@boudjadjasamira/components/story-scroll), including its preview. Apply the same palette through shared theme tokens. The published demo uses **orange `#FD5200`**, **black `#000000`**, **white `#FFFFFF`**, **warm ivory `#F5F0E8`**, and **electric blue `#1A3DE8`**. Use ivory and black for the main surfaces and typography, orange for prominent actions and selected states, and blue for intentional secondary emphasis or chart series. Choose accessible foregrounds for buttons, badges, and labels in their actual combinations.

Create a distinct Streakbar design with confident typography, purposeful whitespace, a clear grid, and strong color blocks. Build one coherent design system in `users/` and apply it to the full member journey. Use expressive composition where it helps orientation, and keep checklists, settings, and forms quick to operate. Rework layout, hierarchy, navigation, controls, and responsive behavior alongside the palette.

Start by inventorying every reachable `users/` route and shared view, including signed-out routes, nested screens, menus, drawers, dialogs, and full-page error states. Use the list below as a minimum. Cover additional screens found in the route inventory. Keep existing URLs, role and membership checks, and real data flows working.

| Area | Redesign requirements |
| --- | --- |
| Sign-in and onboarding | Redesign sign-in, sign-up, account recovery, verification, and city or profile setup wherever those flows already exist. Give each step clear inputs, validation, progress where needed, and a direct next action. |
| App shell and navigation | Give the member area a consistent desktop shell and mobile navigation. Make Today, Plans, and gym discovery easy to reach. Keep account and notifications accessible and show the active destination across nested routes. |
| Today and check-in | Give workouts, check-in, and visit progress a clear visual hierarchy. Show the workout source, compact progress, exercise prescriptions, and **Custom for today** labels. Redesign add/remove exercise, the QR scanner, camera/location permission states, and check-in confirmation and errors. |
| Plans and workout editor | Redesign personal weekly planning, assigned-plan details, exercise browsing and editing, and source selection. Make **Add to Today** and whole-plan application distinct, with visible confirmation and a path back to Today. |
| Visit calendar and analytics | Make visit, personal visit, rest, and leave states legible with text or symbols as well as color. Give date filters, streaks, and workout activity consistent charts, units, and empty states. |
| My Gym and memberships | Show the gym, plan, dates, current status, and member ID with a clear hierarchy. Redesign existing enrollment acceptance, renewals, and past membership views. |
| Explore Gyms and gym details | Redesign discovery search, filters, gym cards, the list-and-map layout, pin previews, and the full details page. Use existing gym photography where available. Make visit and contact information easy to find. |
| Diet plans | Redesign assigned plan summaries, meals, portions, and notes. Make the active plan and assigning gym easy to identify, with clear empty or expired states. |
| Personal QR | Redesign existing creation, preview, print, and management flows. Give the QR preview sufficient contrast and verify the printed result. |
| Notifications and account | Redesign the bell, unread counter, list, and read states where available. Refresh profile, account settings, preferences, confirmations, and sign-out controls. |

Use shared tokens and reusable components for typography, spacing, surfaces, buttons, links, inputs, selectors, tabs, status chips, charts, focus states, and feedback. Include loading, empty, error, and success states within each workflow. Verify contrast, keyboard focus, reduced motion, touch targets, and layouts at narrow phone and desktop widths. Keep recurring actions accessible without excessive scrolling or decorative motion.

Verify signed-out, independent-user, and active gym-member journeys with real data. Review every route in the inventory at desktop and phone widths, including dialogs and error states. Capture representative before-and-after screens and return a route coverage checklist identifying what was redesigned and verified.

## Completion

Continue through implementation and end-to-end checks for all three workstreams. Run the repository's relevant checks and exercise the changed flows with a real development API and database. In your handoff, give the cause of the workout and map issues, the Veedly files inspected or specific access limitation, the browser scenarios verified and their results, and any concrete blocker. If an environment dependency blocks a check, continue the independent work and give the exact verification that remains.
