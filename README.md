# Streakbar

Three responsive training-club web apps share a versioned Express API and a dedicated MongoDB database.

| Workspace | Local address | Main workflows |
| --- | --- | --- |
| Member | http://localhost:3000 | Today, attendance calendar, discovery, subscriptions, workout planner, diet history, personal QR |
| Gym | http://localhost:3001 | Owner onboarding, reception, enrollment, gym QR, analytics, staff invitations and trainer assignments |
| Admin | http://localhost:3002 | Approval, suspension, account and gym search, operational details and audit history |
| API | http://localhost:5000/api/v1/health | Health endpoint |

## Local startup

Use Node 22.18 or newer in the Node 22 series, npm, and a running MongoDB instance. Run commands from the repository root unless another directory is specified.

1. Run `npm run install:apps` to install the four independent package locks. Each directory also supports `npm ci`.
2. Copy `backend/.env.example` to `backend/.env`. Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and set `JWT_SECRET` in that file. The default database is `streakbar`. Use a dedicated database account in deployed environments.
3. Copy each web app’s `.env.example` to its own `.env.local`. Set `NEXT_PUBLIC_DEMO=true` only for a local seeded demonstration. This exposes demo account shortcuts and opens the seeded member dashboard automatically on the first visit. Sign out to register an account or choose a different role.
4. Run `npm --prefix backend run seed` to create the Hyderabad demo gyms, grants, member, visit history, weekly exercises, and published diet plan. The seed preserves existing subscriptions and checklists on repeat runs.
5. Create the first platform administrator with the explicit setup command below.
6. Run `npm run dev` or run the four per-app commands in separate terminals. Open the member, gym, or admin address above.

```powershell
$env:ADMIN_EMAIL = 'admin@streakbar.test'
$env:ADMIN_PASSWORD = 'StreakbarDemo1!'
npm --prefix backend run setup:admin
Remove-Item Env:ADMIN_PASSWORD
Remove-Item Env:ADMIN_EMAIL
```

Use your own administrator email and password for an actual installation. The setup command creates a new identity and checks for an existing administrator.

```sh
npm --prefix backend run dev
npm --prefix users run dev
npm --prefix gym run dev
npm --prefix admin run dev
```

Set backend `PORT` to override 5000. For example, use `npm --prefix users run dev -- -p 3100` to override the member dev port. Update `ORIGINS`, `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_MEMBER_URL` where appropriate. Public Next.js environment variables are baked into production builds.

## Demo sign-in

The local seed accounts use **StreakbarDemo1!**. The admin shortcut uses the separate bootstrap account above. Demo gyms and attendance data are fictional.

| Email | Workspace and scope |
| --- | --- |
| member@streakbar.test | Member dashboard, Iron District membership and trainer diet |
| independent@streakbar.test | Member dashboard, independent workouts and printable location QR |
| owner@streakbar.test | Gym owner, Iron District in Jubilee Hills |
| reception@streakbar.test | Gym reception, Iron District |
| trainer@streakbar.test | Trainer, assigned Iron District member |
| secondowner@streakbar.test | Gym owner, Forma Athletics in Banjara Hills |
| admin@streakbar.test | Platform administration, after explicit bootstrap |

## Using the workflows

- **Enroll or renew.** Copy the public member ID in My gym. At the gym, open Enrollment, look up the ID, select a plan and date range, and send a request. The member accepts or declines in My gym. Refresh an already-open workspace to fetch changes made in another portal. A renewal creates a separate subscription period.
- **Check in.** Open Reception QR on the front-desk screen, then Check in on Today. Tap Scan QR, grant location and camera access, scan the code and confirm. Codes rotate every 30 seconds and expire after 45 seconds. Reception can record a manual visit with a reason and correct its time within the same local visit date.
- **Train independently.** Open Personal QR, create a named location with its timezone, then open and print its QR. The owner can revoke it at any time. Use the authenticated in-app camera for personal check-ins. Browser camera access requires HTTPS or localhost. A phone needs a reachable HTTPS member URL and API URL.
- **Calendar and workouts.** Select a calendar date for visits, subscriptions, and separate rest or leave notes. The visit streak uses distinct dates in the account timezone and allows today to remain open until midnight. The weekly planner supports library and custom exercises, copying days, and adding planned exercises to Today. Opening the day creates an independent daily checklist.
- **Staff and diet plans.** An owner invites a registered account by email from Staff. The invitee signs into the gym portal to accept. Owners assign trainers in Members. Trainers select an assigned member, enter effective dates and meal/portion pairs, then save a draft or publish. Editing a version creates another version. Members see published history and the latest currently effective plan.
- **Listings.** A member identity can submit a gym from the gym portal and gains owner access to the submitted gym. Admin approval exposes the listing in discovery. Owners can then update the gym profile immediately without further approval. Profile edits preserve pending and suspended statuses. Suspension removes the gym from discovery and disables registered-gym check-ins.
- **Metrics.** Active subscriptions count accepted periods covering today in the gym timezone, inclusive of both boundary dates. Expiries cover active periods ending within 30 days. Visits count durable gym attendance rows within the selected date range. Personal visits stay outside gym and admin visit totals.

## Architecture and configuration

The Veedly sibling checkout was inspected read-only. This implementation follows its separate Next.js App Router frontends, Tailwind styling, CommonJS Express backend, bearer authentication pattern and standalone output. It uses independent npm locks as specified in the master prompt. No Veedly credentials, databases or buckets are required.

Each portal keeps its theme, API client and components in its own `app/` directory, and its photos in `public/photos`. To deploy a single portal, use `users/`, `gym/` or `admin/` as the project root. Set its environment variables, then run `npm ci`, `npm run build` and `npm start` from that directory. Stock images for the fictional gym listings come from [training floor](https://images.unsplash.com/photo-1534438327276-14e5300c3a48), [strength training](https://images.unsplash.com/photo-1534258936925-c58bed479fcb), and [gym interior](https://images.unsplash.com/photo-1540497077202-7c8a3999166f) photographs on Unsplash.

MongoDB holds membership periods, attendance, diet versions, checklists, grants and operational audit history. Conditional single-document updates protect enrollment transitions. Unique attendance and snapshot indexes are initialized before the API listens. Redis stores counters and expiring gym scan references. Development uses an in-process fallback when `REDIS_URL` is empty. Production requires Redis.

Gym owners can publish a profile logo, a banner, and up to 20 ambience photos from Listing. The gym portal requests a short-lived signed PUT, uploads directly to S3, and confirms the object with the API before it appears on the profile. Existing photos still supply the banner and gallery for older listings.

Configure `S3_BUCKET`, `AWS_REGION` and `CLOUDFRONT_URL` on the Streakbar API. Use a role with `s3:PutObject` and `s3:GetObject` for `gyms/*` and allow CloudFront to read that prefix from the private S3 origin. The bucket CORS rule must allow `PUT` from the gym portal origin with the `Content-Type` and `If-None-Match` headers. Local demo photos load without AWS. Photo-only edits publish to the existing listing while its approval status controls discovery.

## Verification

Each portal has independent credentials, sessions and reset links. A password change ends sessions for that account in that portal. Reset links expire after 30 minutes. Set `USER_PORTAL_URL`, `GYM_PORTAL_URL` and `ADMIN_PORTAL_URL` to trusted HTTPS origins in production. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASS` in the backend environment. Use `SMTP_SECURE=true` for implicit TLS (normally port 465) or `false` for STARTTLS (normally port 587). SMTP failures are logged without recipient details or reset links. Users can request a fresh link after a delivery failure.

For the authentication browser suite, build all three portals with the default local API URL, then run `npm --prefix backend run test:auth-browser`. The suite starts the built portals on ports 43100, 43101 and 43102 and drives them with Chrome through an isolated local proxy. It starts a loopback SMTP inbox and uses a temporary MongoDB database on localhost. Set `AUTH_TEST_MONGO_URI` for a different test MongoDB instance or `CHROME_BIN` for another installed Chromium executable.

```sh
npm --prefix backend run lint
npm --prefix backend test
npm --prefix users run lint
npm --prefix users run typecheck
npm --prefix gym run lint
npm --prefix gym run typecheck
npm --prefix admin run lint
npm --prefix admin run typecheck
npm run build
```

API tests use a randomly named temporary database on the configured MongoDB instance. They exercise access scope, acceptance, overlapping and adjacent dates, simultaneous scans, QR expiry, personal attendance, streaks, notes, assignment, diet publication, and login persistence. For the browser smoke test start all four services with the local demo configuration and bootstrap admin. From `backend/`, run `node scripts/browser-smoke.js`. Set `BROWSER_PATH` to an installed Chromium executable if using a different location. The test creates disposable owner and member identities, drives the three UIs, decodes a generated location QR through a synthetic browser-camera stream, verifies draft and published diet visibility, and removes its own records.

## EC2, Nginx and PM2 deployment

1. Provision a dedicated MongoDB database, Redis, EC2 host, and separate DNS names for the API, member, gym, and admin apps. Restrict MongoDB and Redis to private network access.
2. Install Node, npm, Nginx and PM2. Check out the repository, run `npm run install:apps`, and configure production environments. Use a fresh JWT secret and production service credentials. Leave demo mode disabled and omit the demo seed. Set `NODE_ENV=production`, `REDIS_URL`, the three HTTPS frontend origins, and `TRUST_LOOPBACK_PROXY=true` when Nginx proxies from loopback.
3. Build with `npm run build`. Each web postbuild copies public files and static chunks into its standalone directory. Run the explicit admin bootstrap in the backend environment.
4. Start each process under PM2 from the repository root, with the backend environment in its own directory.

```sh
NODE_ENV=production pm2 start server.js --cwd backend --name streakbar-api
PORT=3000 HOSTNAME=127.0.0.1 pm2 start server.js --cwd users/.next/standalone --name streakbar-users
PORT=3001 HOSTNAME=127.0.0.1 pm2 start server.js --cwd gym/.next/standalone --name streakbar-gym
PORT=3002 HOSTNAME=127.0.0.1 pm2 start server.js --cwd admin/.next/standalone --name streakbar-admin
pm2 save
```

5. Configure one TLS Nginx virtual host per public origin. Proxy the member, gym, admin and API hostnames to loopback ports 3000, 3001, 3002 and 5000 respectively. Preserve the API path, including `/api/v1`. Set `Host`, `X-Forwarded-Proto`, and overwrite `X-Forwarded-For` with the client IP at the trusted edge. Restrict direct access to internal ports with the EC2 security group. Configure PM2 startup using the host’s init system.
6. Verify the health endpoint, login, membership acceptance, and camera check-in from the deployed HTTPS origins. Rebuild the frontend when changing its public configuration.


## Upgrade existing installations

The `users`, `gyms` and `admins` collections each enforce their own unique email index. Gym businesses, staff assignments and invitations live in `gymprofiles`. Gym staff and owners register through the Gym Portal. Enrollment uses the User Portal member ID. Bootstrap the first administrator with `setup:admin`. Signed-in administrators can create additional administrators from Account. Google sign-in belongs to the User Portal.

Before upgrading, stop API instances and account writers, back up MongoDB, install dependencies and run `npm --prefix backend run migrate:accounts` once. The API checks for the completed migration at startup. Rerunning the command after completion is safe. Existing sessions require a fresh login.

The migration prioritizes the latest split records over the previous `users` snapshot. For older installations, administrator status, gym staffing, invitations and gym session history identify the primary portal. Credentials stay in the primary portal. Where legacy activity requires a second portal, the migration creates a separate account with a fresh ID and moves that portal?s references. Use Forgot password in that portal to set its first password. The previous collections and the renamed `legacy_users` and `legacy_accountkeys` are sensitive migration snapshots. The application reads only the new collections after cutover.

Run `npm run install:apps` and then `npm --prefix backend run migrate:members`. Run the migration before serving enrollment traffic. It replaces legacy account codes with permanent global user IDs and assigns any missing gym member IDs on existing links. It is safe to repeat. The existing unique account field stores the global user ID. Account and gym database keys remain stable. Existing visits, weekly plans, subscriptions and prices recorded on new subscriptions retain their history. Historical subscriptions without price data appear as unpriced.

Owners confirm the gym pin under Listing before registered-gym camera check-in. Use current location or click the map and confirm the selected point before saving. The gym frontend uses OpenStreetMap tiles by default. Set `NEXT_PUBLIC_MAP_TILES` to a compatible tile URL before building to configure another tile service. Each new gym check-in validates the rotating code, membership and browser-reported location. The limit is 1,000 metres inclusive, maximum reported accuracy radius 100 metres, and maximum fix age 60 seconds. The API discards the reported member coordinates after validation. Previously printed personal codes remain usable through the in-app camera.

Configure priced membership offers in Listing before enrolling or renewing. Named legacy plans remain visible on historical records. A month runs until the day before its anniversary, or through the last day of the target month when the anniversary day is missing. Reports use inclusive gym-local dates and configured subscription amounts. They do not measure collected payments.

Custom roles are gym-specific. Grant roster and export together for a roster workbook and add analytics to include visits and plan totals. Trainers retain assignment restrictions. Admin gym creation links an existing registered owner. Owners access their gyms through the Gym Portal?s gym switcher. Published template assignments retain their own version and Today preserves a separate checklist per selected source.

Notification expiry uses a UTC calendar month with month-end clamping. MongoDB removes expired documents asynchronously through the TTL index. Reads exclude expired documents immediately. The API creates upcoming expiry reminders at startup and hourly. It also refreshes reminders when an authorized recipient checks notifications within seven days of the end date.

## Member Google sign-in

Enable Google in Firebase Authentication and add the member site's hostname to Authorized domains (include localhost for local development). Copy the Firebase web app settings into the four NEXT_PUBLIC_FIREBASE variables listed in users/.env.example. Set FIREBASE_PROJECT_ID in backend/.env to the same project ID. Restart the API and rebuild the member app after configuring them. NEXT_PUBLIC_GYM_URL controls the homepage Gym Portal button.

All three portals use one-hour bearer access tokens and separate persistent HTTP-only refresh cookies. Admin sessions expire one calendar month after login. Member and gym sessions expire after three calendar months. Sign-out immediately revokes the current portal session. Serve the API and portals over HTTPS on the same site (for example, sibling subdomains) and list the exact portal origins in ORIGINS for credentialed requests.
