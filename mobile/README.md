# StreakBar member app

Flutter for Android and iOS. Run from the StreakBar repository using Flutter with Dart 3.12.2 or later, Node.js, MongoDB and a configured backend/.env. The development defaults use port 5000 for the API and port 3000 for the Users site. Run each service in its own terminal. Existing running services can be reused.

```powershell
npm --prefix backend ci
npm --prefix backend start
```

```powershell
npm --prefix users ci
npm --prefix users run dev
```

```powershell
Set-Location mobile
flutter pub get
flutter devices
flutter run -d emulator-5554 --dart-define=API_URL=http://10.0.2.2:5000/api/v1 --dart-define=WEB_URL=http://10.0.2.2:3000
```

On macOS with Xcode, CocoaPods and an iOS simulator installed, run from mobile.

```sh
open -a Simulator
flutter pub get
flutter run -d "$(xcrun simctl list devices booted | awk -F '[()]' '/Booted/{print $(NF-3);exit}')" --dart-define=API_URL=http://localhost:5000/api/v1 --dart-define=WEB_URL=http://localhost:3000
flutter build ios --simulator --debug
```

On a physical device set API_URL and WEB_URL to reachable origins, including /api/v1 for API_URL. Use HTTPS for release. WEB_URL supplies the Users origin embedded in printed QR links. The scanner accepts both the URL and the printed token. Local HTTP on Android is enabled for debug builds. Configure the backend USER_PORTAL_URL for the actual reset website, and the website NEXT_PUBLIC_API_URL for the same API. Set SMTP_HOST, SMTP_PORT, SMTP_FROM and the provider's authentication and TLS settings for email. Recovery uses the website's /reset-password#token route. The member returns to the app to sign in.

DEFAULT_ZONE defaults to Asia/Kolkata and can be edited during registration and in Account. MAP_TILES accepts a tile URL template. DEMO=true enables the seeded member shortcut. Google sign-in requires Firebase Google provider setup, backend FIREBASE_PROJECT_ID, an Android OAuth registration for com.streakbar.streakbar_member and its signing certificate, and these Flutter build defines.

- FIREBASE_API_KEY for the Firebase token exchange
- GOOGLE_SERVER_CLIENT_ID for the web OAuth client
- GOOGLE_IOS_CLIENT_ID for com.streakbar.streakbarMember on iOS

Set GOOGLE_REVERSED_CLIENT_ID in ios/Flutter/Google.xcconfig to the reversed iOS client ID. Select an Apple signing team before device distribution. Android release builds require a production signing configuration.

## Verification

Run these commands in mobile. The Android integration test uses the local seeded member and opens all member sections. On this Windows machine, start the StreakBar_Test AVD from Android Studio or run the following command from the repository root if it is stopped.

    Start-Process -FilePath 'C:\Android\Sdk\emulator\emulator.exe' -ArgumentList '-avd','StreakBar_Test' -WindowStyle Hidden

The browser smoke harness needs Chrome, the running Users website and a local MongoDB. It starts the existing Express app with an isolated database and local SMTP inbox, routes the web reset form to that instance and cleans up the test database afterward. AUTH_TEST_MONGO_URI overrides the local test MongoDB address. The backend smoke test is enabled by this harness and skipped in the standalone widget suite.

```powershell
flutter analyze
flutter test
node tool/backend_smoke.cjs
flutter test -d emulator-5554 --dart-define=API_URL=http://10.0.2.2:5000/api/v1 integration_test/member_test.dart
flutter build apk --debug
npm --prefix ../backend test
```

## Journey checklist

The Flutter client uses the users portal header and the member-specific refresh cookie. Test-only gym fixture calls live in tool/backend_smoke.cjs. The reference was Veedly-Mobile/user_mobile. The app follows its core, features and shared structure, Riverpod provider scope, GoRouter redirects, Dio networking, secure storage and build defines. The member API keeps access tokens in memory and restores the secure refresh cookie on startup.

| Website journey | Flutter screen and API | Evidence |
| --- | --- | --- |
| Welcome, how it works, email registration and sign-in | Welcome, AuthScreen · POST /signup, /login | Client smoke including same email in gym |
| Google member login | AuthScreen · Firebase exchange and POST /login/google | Backend test with mocked Google verification. Real credentials pending |
| Forgot and reset | AuthScreen · POST /forgot-password, Users web /reset-password | Local SMTP, Chrome reset and Flutter login with new password. Existing gym login and session remain valid |
| Restore, renew, revoke and logout | MemberApi · /session/refresh, /me, /session/logout | Client smoke and backend tests |
| Today, current and best streak, body profile, nearby gyms, diet and shortcuts | Workspace · GET /me, /discovery, /templates/mine, /templates/personal | Client reads and dashboard navigation |
| Add library or custom exercise, complete, undo, delete | TodayList · POST /today, PUT and DELETE /today/:id | Client mutation smoke and widget toggle |
| Weekly schedule, copy, remove, send individual exercises, assigned source and history | Workouts · PUT /workouts/:day, /templates/source, GET /templates/mine, POST /today | Client plan save and source switching with completion retention. Backend assignment tests |
| Male and female front and rear views, touch and chip selection | MuscleMap · local website geometry and /me gender | Touch hit testing, view changes and selection widget tests |
| Visit calendar, detail, membership periods, rest, leave and clear | VisitCalendar · /me, PUT /calendar | Date navigation widget and client calendar write |
| Analytics, date presets, range selection, completion and visits | Analytics · /me history, session, streak and visits | Data read and screen navigation |
| ID copy, membership periods, accept and decline | Workspace · /me, POST /requests/:id | Client exercised both decisions |
| Discovery, amenities, distance ordering, map, profile and gallery | Discovery, ClubMap, GymProfile · /discovery, /gym-profile/:id, /account/location-permission | Directory and profile smoke, city filters and empty-result reset widget test. External map tiles, geocoding and physical GPS pending |
| Personal and assigned nutrition, legacy plans, targets, copy and meal editing | DietPlans · /templates/personal CRUD, /templates/mine, /templates/nutrition, /me | Personal plan CRUD, grouped food editing, assigned list, food lookup and backend portion tests |
| Pinned locations, QR preview, print and revoke | Passes · POST /locations, DELETE /locations/:id | Create and revoke smoke. Physical print pending |
| Camera or typed check-in, precise location and feedback | CheckIn · POST /scan | URL parsing and server acceptance with a test location fix. Physical camera and location pending |
| Notifications, unread filter, individual and bulk read, destinations | Inbox · GET /notifications, PUT /notifications/:id or /all | Client list and both read actions |
| Account, ID, contact and body measurements, timezone and logout | Workspace · PUT /account, /session/logout | Client update, restore and logout |

The Android API 30 emulator completed sign-in, the dashboard, Muscle Map body and view selection, each drawer destination, and sign-out against the development API. Static analysis passed, eight Flutter widget and unit tests passed, the separate browser smoke suite passed, and the backend suite passed 28 tests.

The listed evidence covers specific actions in each row. External services, all error permutations and all individual UI controls have partial coverage. iOS compilation and device checks require macOS.
