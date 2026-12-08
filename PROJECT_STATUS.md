# CampBus project status

## Release status

**Task 01G.1 release candidate.** The separate local branch `release/campbus-task01` starts at GitHub’s verified `Karthik` baseline `d0c23655343b8c65949302531d55f325ec2f0213`. The original checkout and checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca` are preserved. This task authorizes local preparation and validation only.

Task 01C implemented emulator isolation. Task 01D repaired Firestore rules and verified isolated Admin SDK read/write access. Task 01F.1 migrated to Next.js 16.5.1. `AGENTS.md` directs contributors to the installed version’s bundled documentation.

## Application

CampBus manages college transport across student, parent, driver, and administrator portals. It uses Next.js, React, TypeScript, Tailwind CSS, Firebase Authentication, Cloud Firestore, Mapbox, and Playwright.

The code contains portal pages, route and bus management, assignments, trip handling, attendance integration, reusable dashboard components, and fleet monitoring modules. Sign-in and authorization for all four roles have been verified in the isolated emulator environment. Real-time GPS, ETA, dynamic wake-up alarms, automated notifications, SOS, and geofencing remain open for runtime validation. Playwright fixtures and simulated fleet inputs cannot establish live service integration.

## Firebase configuration

The browser bundle and Admin SDK share the explicit `NEXT_PUBLIC_FIREBASE_EMULATOR_MODE` switch. The public project ID and both public and server endpoint settings must match the demo configuration. The validator rejects incomplete endpoints, conflicting projects, and production Firebase settings in emulator mode.

For emulator validation, use a clean source copy without dotenv or credential files, an allowlisted process environment, and Node 22. Enable the public emulator switch, set `NEXT_PUBLIC_FIREBASE_PROJECT_ID` for the isolated `demo-campbus` project, and configure `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` and `FIREBASE_AUTH_EMULATOR_HOST` for Auth at `127.0.0.1:9099`. Configure `NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` for Firestore at `127.0.0.1:8080`. Use `node --experimental-strip-types scripts/start-emulators.ts` to start the demo suite. It uses a temporary Firebase CLI configuration and starts Auth and Firestore with the UI at `127.0.0.1:4000`.

Run `npm run dev -- --hostname 127.0.0.1` for development. For a local production-mode check, enable the `CAMPBUS_LOCAL_EMULATOR_BUILD` opt-in with the documented value `1` at build and start, then run `npm run build` and `npm run start -- --hostname 127.0.0.1` in the same isolated copy. Use the identical public configuration for build and startup. This output is isolated in `.next-emulator` and is for local validation only.

The emulator SDKs use synthetic browser options and a project-scoped Admin app. The browser connects Auth and Firestore before callers can use them and bypasses Cloud Messaging. Outside emulator mode the Admin SDK uses explicitly configured credentials or Application Default Credentials. It rejects emulator hosts before initialization and uses normal Firebase signature verification.

## Task 01C validation

- Node 22.23.5, npm 10.9.9, Firebase CLI 15.37.0, and TypeScript each exited 0. The Firebase CLI check used a fresh writable config directory and an allowlisted environment.
- Auth and Firestore started on loopback with the demo project. The UI returned HTTP 200. The initial sandboxed startup exited 1 with loopback listen permission errors, and the approved retry reached ready.
- Application Admin initialization without credentials, synthetic Auth account creation and sign-in, and verification of its emulator-issued ID token passed. The client SDK reported the demo project and both local endpoints, suppressed Cloud Messaging, and reused its connection on reload.
- Incomplete configuration, a non-loopback address, an incorrect port, mismatched projects, mixed production settings, and unapproved emulator builds were rejected. The production SDK rejected the unsigned emulator ID token.
- Admin Firestore read/write is blocked. The first write caused the existing rules to fail compilation with `L45:9 Unexpected 'if'.` and `L72:9 Unexpected 'if'.`. The integration harness exited 1.
- The isolated production build exited 0. Both local Next.js start and dev served the login page with HTTP 200.
- Task-scoped tracked whitespace checks passed. The full unstaged diff still has prior trailing-whitespace errors. Three generated Playwright report files remain tracked under `playwright-report/` for later release cleanup.

## Task 01D Firestore access

`firebase.json` loads `firestore/rules.txt`, the authoritative Firestore policy. `firestore/rules.json` contains legacy Realtime Database-style policy text, has no configuration references, and is retained for history. Task 01D corrected both standalone `if` compiler errors using `diff(resource.data).affectedKeys().hasOnly(...)` and replaced map-style membership checks on lists.

Firebase UIDs identify trusted user documents and trip drivers. Student and driver documents can have separate repository IDs, with a `userId` ownership field. The bus's internal driver ID and the driver's bus ID must agree. Parent access requires an owned parent document and a `studentIds` list of internal student IDs. Direct lookups for parents and students use a trusted profile pointer if present, otherwise a UID-keyed candidate whose `userId` must match the caller. Self-service updates allow typed `name` and `phone` changes on own user and parent profiles. Roles, identity, email, permissions, account or verification status, student links, transport assignments, and safety scores cannot be self-edited.

### Collection access matrix

All client grants require authentication. Administrator means a trusted admin role in `users/{uid}`. Unlisted operations, deletes, and unknown collections are denied.

- **Users, students, parents, drivers** — Administrators read, create, and update. Users get their own user profile and may edit approved fields. Students read their own student record. Parents read their own parent record and linked students and may edit approved parent profile fields. Drivers read their own driver record and students on their bus.
- **Buses, routes, busSeatAvailability** — Administrators read and update, and may create buses and routes. Drivers and students read assigned buses, the bus's current route, and its seat aggregate. Anonymous reads are denied.
- **Trips, attendance** — Administrators read, create, and update. Drivers read their own trips on the assigned bus and attendance on that bus. Driver creates must match the driver UID, bus and route. Attendance creation also requires an active owned trip and a student on that bus. Students and parents read attendance for themselves and for linked students, respectively.
- **Seats, alerts, maintenances** — Administrators read, create, and update. Drivers read assigned-bus records. Students and parents read seats for themselves and linked students, respectively. Students read alerts for their assigned bus.
- **Notifications, SOS** — Administrators read, create, and update. Recipients read their own notifications or SOS records. Assigned drivers also read bus SOS records.
- **Chat messages, chat threads** — Administrators read and update. Message senders and recipients may read. Thread reads require membership in an explicit participant list. Direct client creation is denied.
- **Broadcasts, activityLogs, GPS** — Administrators read all three and can create and update broadcasts. Clients cannot write logs or GPS. Drivers and students read GPS for an assigned bus. Parents can read GPS only when it explicitly references a linked student whose current bus agrees with the record.

Bus-only GPS records cannot establish a specific parent's student relationship. The current chat thread type has only one participant field, so it cannot establish a complete participant list. Unlinked or malformed assignments fail closed, and non-admin direct writes for messaging, alerts, and SOS remain unavailable. These limitations apply to Firestore clients. The current portals use API, mock, or local-service paths for these operations.

### Task 01D validation

Run `npm run test:rules` with Node 22, Java and Firebase CLI on the path. It starts the configured demo Auth and Firestore services with the local UI and runs Firebase's rules-testing library against the same rules the CLI loaded. Only synthetic fixtures are seeded via the rules-disabled setup context. Permission checks use client calls and require `permission-denied` for denials. The application Admin read/write and real emulator sign-in checks run separately from those client policy assertions.

Task 01D passed all 38 test groups on the final run, with zero failed, skipped, cancelled, or blocked. Auth and Firestore started with the demo project, the UI returned HTTP 200, the configured rules compiled, and application Admin wrote and read a synthetic record. The application client signed in, verified the local token, read its own Firestore profile, and received a permission denial for another profile. The rules runner exited 0. Node, Firebase CLI, TypeScript, isolated Next.js build, Git status, and the task-scoped and staged diff checks exited 0. The full diff check exited 2 for existing trailing whitespace.

## Remaining release work

Task 01E addresses the middleware, role verification, attendance lookups, and trip ownership issues described in the Task 01D review. The full Playwright regression run and other release gates remain open.

## Task 01E API authorization

Reviewed 17 route paths and 39 explicit HTTP handlers. All API handlers verify a Firebase ID token, including the body-token verification endpoint. The Firestore `users/{uid}` profile is the role authority. Missing or invalid profiles are denied. A present custom role claim must agree with the profile. The Admin SDK verifies project identity, expiration, disabled status and revocation. Authenticated identity comes from the verified UID. Authorization headers carry only the bearer token and client identity or role headers confer no permissions. Required service errors fail closed.

Portal middleware checks for cookie presence only. The Node.js layouts for the four protected portal trees verify the token and role before rendering. Login and token refresh exchange the real ID token for an HTTP-only, same-site portal cookie via the same-origin verification endpoint. Logout clears Firebase client state and the cookie. Protected API mutations still require a bearer token, independent of the cookie. Portal cookie writes require same-origin browser fetch metadata. In deployment the cookie is Secure. The local emulator uses plain HTTP.

### Findings by severity

- **High** — The public root-prefix check skipped the old middleware gate for protected pages. A valid token's role could fall back to a claim even if its trusted profile was missing or invalid. Attendance used relative server fetches and checked trip ownership indirectly. Portal layouts, centralized role checks and scoped repository operations address these issues.
- **High** — Driver trip creation did not verify the route against both sides of the bus assignment. Concurrent requests could race the active-trip check. Combined assignment writes could leave partial records. The affected mutations now validate the relationships in the transaction.
- **Medium** — A trip update accepted a raw body patch, driver collection reads overfetched student and trip records, and several APIs could return raw fields or mask database failures as empty data. Explicit allowlists, scoped queries, response projections and error handling address these paths.

### Endpoint inventory and authorization

The roles and fields below describe the current implementation. All listed handlers are implemented and use Admin operations unless described as verification or cookie-only. Mutations validate JSON objects and IDs and reject unknown fields. The detailed reviewed behavior is listed for each method.

- **`/api/auth/me` GET** — All trusted roles, own profile only. Reads the verified UID's user profile and returns UID, email, name, phone and role. The legacy permissions key returns an empty array. Previously performed duplicate verification and returned raw stored permissions.
- **`/api/auth/verify` POST** — All trusted roles, verifies the body token and reads only the caller's authorization profile. Returns caller UID, role, email and expiration. Same-origin browser calls set the portal cookie. Previously used a different role lookup from the API helper.
- **`/api/auth/logout` POST** — All trusted roles for a successful bearer response. Same-origin requests clear the cookie even if the token expired or disappeared. No Firebase account deletion or revocation mutation.
- **`/api/buses` GET, POST, DELETE** — Admin. Lists buses, creates a bus with validated number/capacity/status/occupancy, or deletes by body ID. Full bus data is admin-only here. Linked buses cannot be deleted and linked-route creation is rejected in favor of the assignment endpoint.
- **`/api/buses/[id]` GET, PUT, DELETE** — GET allows admin and callers assigned to the bus through a driver record, a student record, or a verified parent link. Non-admin output includes operational fields and omits rider and driver identifiers. PUT and DELETE are admin-only, validate the path ID and metadata, and prevent unilateral reassignment or deletion of linked buses. Earlier driver reads returned the raw bus document.
- **`/api/routes` GET, POST, DELETE** — Admin. Lists routes, creates validated name/color with an empty stops list, or deletes by body ID. Full stops and assignment metadata are admin-only here. The assignments endpoint owns link changes.
- **`/api/routes/[id]` GET, PUT, DELETE** — GET allows admin and callers assigned to the current route. The bus and route must agree. Non-admin output projects route and stop fields and includes coordinates for the authorized route. PUT and DELETE require admin and validate IDs and metadata. Earlier driver reads did not verify the reverse route link or project the response.
- **`/api/drivers` GET, POST, DELETE** — Admin. Lists, creates, or deletes driver records by internal ID. License and safety score remain private to the driver or administrator. Creation validates license, counters and optional linked user role. Deletion refuses assigned drivers.
- **`/api/drivers/[id]` GET, PUT, DELETE** — Admin. Reads, updates allowed license/safety fields, or deletes by internal ID. Assignment mutation through the generic update is rejected.
- **`/api/drivers/me` GET** — Driver. Queries by the caller's Firebase UID, requires one matching driver record, returns that profile including license, safety score and bus ID. Ambiguous or missing records fail closed.
- **`/api/students` GET, POST, DELETE** — Admin can list, create, and delete by internal ID. Driver GET queries only the verified assigned bus and returns ID, name, roll number and bus ID. Parent and student collection enumeration is denied. Student creation validates roll number, optional student-role account and bus. Earlier driver listing retrieved the full collection and filtered in memory.
- **`/api/students/[id]` GET, PUT** — GET permits admin, the owning student, a parent with a verified link, or a driver assigned to the student's bus. Non-admin output is projected to roster fields. PUT requires admin, accepts roll number and verified bus, and uses the internal document ID. Previously only administrators could read the single-student route.
- **`/api/trips` GET, POST, PUT** — Admin and driver can list and create. Driver lists are queried by verified UID and bus. Driver creates must match UID, bus and route. POST validates IDs/status/count and transactionally checks for an active trip by driver and bus. PUT is admin-only and allows status/count changes through the transition transaction. Legacy end-time input is validated and ignored in favor of server time. Previous defects included reading all trips for drivers, non-atomic active checks, and raw body assignment in PUT.
- **`/api/trips/[id]` GET, PUT, DELETE** — Admin and assigned owner can read. Admin can change permitted status/count fields. Driver PUT permits only completion of an owned trip on the assigned route/bus. DELETE requires admin and rejects active trips. Timestamps come from the server.
- **`/api/assignments/bus` POST, DELETE** — Admin. Validated bus ID and at least one internal driver or route ID. Transaction checks entities, both assignment directions, and active trips, then writes both sides. Changes conflicting with existing assignments return 409. Earlier combined requests ran separate writes and could leave partial state.
- **`/api/assignments/driver` POST, DELETE** — Admin. Same transaction, restricted to bus and internal driver IDs. A bus-only clear derives the current driver ID inside the transaction. Earlier endpoint and repository paths did not consistently update or verify both sides.
- **`/api/attendance` GET, POST** — Driver. Direct UID-to-driver lookup, verified bus, and own active trip only. GET queries by trip, bus and driver. POST validates student ID, status, method, optional stop fields and scan ID, rejects arbitrary ownership/timestamp fields, and transactionally verifies student, driver, bus and route. A deterministic scan document and transactional duplicate lookup reject concurrent repeats. Responses contain only the authorized trip, driver or attendance data. Earlier code used unsupported relative server fetches, selected trips by bus, and checked duplicates outside the write.

### Test commands and release limitations

Use Node 22, Java and Firebase CLI. Run `npm run test:api`, `npm run test:portal`, and `npm run test:rules` serially because they share fixed loopback ports. If a browser is installed outside Playwright's temporary home, set `CAMPBUS_BROWSER_PATH` to its executable. Run `node scripts/test-firestore-rules.cjs --build` for an isolated production-mode build. The runner copies application source and selected configuration to a clean temporary directory, skips credential filenames, uses a fresh CLI home and starts only the demo services. Browser tests block non-loopback requests.

The student and parent dashboards and portions of the admin and driver workflows still use mock or local data. Legacy scanner helpers still need migration from the old attendance status and RFID identifier formats. Direct Firestore client write policies from Task 01D can authorize certain driver trip and attendance writes without passing through API transactions. API endpoint integrity tests therefore establish API behavior only. Release-wide validation still includes the Task 01F regression run, localhost-only build checks, cleanup of previous generated files, and review of duplicate legacy profiles and records that lack reciprocal links.

### Task 01E validation results

- API suite exited 0 with 48 passed, zero failed, skipped, cancelled or blocked. All 39 handlers have missing-auth and missing-profile rejection checks. The suite exercised permitted operations, role and ownership checks, response projections, malformed input, forged headers and cookie, revoked and disabled accounts, and the expiration path using a real emulator token and a test verifier clock. A simulated Firestore profile read failure returned 503 before mutation.
- Denied CRUD requests, parent/student relationship edits, a failing combined assignment and an unauthorized trip change were checked against independent Admin SDK reads. Concurrent active-trip requests and concurrent duplicate attendance submissions each returned one success and one conflict. The attendance collection grew by one record.
- Browser smoke passed for administrator, student, parent and driver. The tests used an isolated production-mode build, verified anonymous and wrong-role redirects, and repeated access after logout. The Driver portal sent a bearer token and received HTTP 200 from the real Driver profile endpoint.
- The Firestore regression suite exited 0 with 38 passed and zero failed, skipped, cancelled or blocked. It retained the production unsigned-token rejection and emulator configuration guards.
- Node 22.23.5, Firebase CLI 15.37.0, TypeScript, isolated Next.js build and Git status exited 0. The staged and task-scoped tracked diff checks exited 0. The full Git diff check exited 2 for pre-existing trailing whitespace in the Driver Trip page.
- No API exists for administrator authorization-profile creation or parent-link edits. The Firestore regression suite covers denial of unauthorized client profile creation and parent-link edits. Task 01E made no commits or remote changes.

### Task 01E changed files

- Updated the 17 handler files under `app/api/`, `lib/api-auth.ts`, `lib/firebase-admin.ts`, and `middleware.ts`.
- Added `app/api/entity-validation.ts`, `app/api/trips/validation.ts`, `lib/portal-auth.ts`, and one server layout each under `app/admin/`, `app/driver/`, `app/parent/`, and `app/student/`.
- Updated the login page, the four portal landing pages, the Driver attendance page, `components/layout/DashboardLayout.tsx`, `lib/auth-context.tsx`, and `lib/api-client.ts`.
- Updated the backend Base, Driver, Student and Trip repositories, the Assignment service, the attendance hook and both attendance API client services.
- Added `tests/api/security.test.cjs` and its emulator-only `tests/api/authorization-faults.cjs` fixture. Updated the existing emulator test runner and package commands.

## Task 01F security closure and release preparation

The last verified GitHub baseline remains `Karthik` at `d0c23655343b8c65949302531d55f325ec2f0213`. Task 01F started on `fix/backend-auth-security` with 42 modified tracked files, 34 untracked files and an empty index.

### Final mutation policy

The Firestore access matrix above records Task 01D's verified policy. The following Task 01F restrictions supersede its client write allowances:

- Authenticated server APIs are the authoritative mutation paths for trips, attendance, bus, route, driver and student transport assignments. Firestore client creates and updates for those collections are denied, including for signed-in administrators. The APIs verify roles and ownership independently and use the Admin SDK under their transaction and validation policies.
- The same restriction applies to seat records and bus seat availability. The parent client keeps its typed name and phone edits. User-profile administrator writes cannot create or change student or parent assignment pointers. Role and collection reads remain governed by the existing Firestore conditions.
- The Driver Trip page already calls the trip API for creation and state transitions. Attendance accepts one pickup and one drop-off per student per trip. Its transaction checks existing legacy rows and uses a server-derived event document ID, so changing the submitted scan identifier cannot duplicate a logical event.
- The legacy QR helper submits an authenticated pickup for the encoded student ID. The RFID helper first resolves exactly one matching roll number on the authorized roster. Both helpers submit through the secured HTTP API, and unknown or ambiguous values fail closed. These formats do not encode a drop-off event. Driver manual attendance still has an explicit pickup/drop-off choice.

### Session handling

Portal layouts continue server-side Firebase token and role verification. The cookie is HttpOnly, SameSite Strict, Secure in production, and bounded by the ID token expiry. Session cookie writes require browser same-origin fetch metadata. API mutations require a bearer token, and cookie-only submissions are denied. Portal and API routes explicitly serve private, no-store cache policy. Logout clears the browser session cookie and Firebase client state. Token revocation, disabled-account checks and unsigned-emulator-token production rejection stay in the existing verifier.

An initial root lint command allowed Next.js to load the local dotenv file automatically. The tool output contained no dotenv values, and the lint operation sent no Firebase service requests. The configured lint command now runs in the same clean, allowlisted temporary environment as build and emulator tests.

### Dependency and inventory findings

Next.js and its ESLint preset are now 14.2.35. Compatible transitive security updates reduced production package findings from 27 to 22. The final audit still reports one critical and six high production findings. The patch addresses the reported middleware bypass advisory, and the unsupported Next.js 14 line and remaining advisories block release. See [dependency paths, applicability and migration targets](DEPENDENCY_SECURITY.md).

[The complete proposed release inventory](RELEASE_INVENTORY.md) records source changes and exclusions. The three tracked Playwright outputs remain preserved locally and in the index for separate removal review in Task 01G. The redacted fallback scan covers eligible working text and reachable history. It checks recognizable credential patterns and cannot certify entropy-based, proprietary or binary-embedded credentials.

### Reproduction

Activate Node 22 with `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`. For manual demo service startup run `node --experimental-strip-types scripts/start-emulators.ts` from the repository. For manual Next.js startup use a dotenv-free source copy and the Task 01C loopback configuration above.

Run the automated suites serially because they share loopback ports:

1. `npm run test:rules`
2. `npm run test:api`
3. `CAMPBUS_BROWSER_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run test:portal`
4. `npm run test:e2e`

Run `npx tsc --noEmit`, `npm run lint`, `node scripts/test-firestore-rules.cjs --build`, `git diff --check`, and `git diff --cached --check`. Run `npm audit --json` and `npm audit --omit=dev --json` to refresh package findings. The isolated compiler output is stored under `.next-emulator` in a disposable workspace.

### Release limits

Live GPS, ETA, alarms, automated notifications, SOS, geofencing, and parts of fleet monitoring remain mock, simulated or unverified. The legacy browser suite covers those demonstrable UI behaviors and the existing public route checks. The dedicated smoke and API suites provide the evidence for actual Firebase Auth and backend integration. Task 01F does not approve release or Task 01G.

### Task 01F final validation

- Rules, API, and four-role portal suites exited 0 with 38 of 38, 50 of 50, and 4 of 4 passing. The rules suite demonstrated direct driver and administrator mutation denials, with independent Admin reads showing no changes. The API suite demonstrated atomic trip starts and attendance writes, duplicate rejection even when a scan ID changes, real scanner helper calls, cache headers, cross-site cookie restrictions, and revoked and disabled session rejection.
- Full Playwright regression exited 1. Its final full run executed 74 tests with 67 passed, 7 failed, 0 flaky, 0 skipped and 0 blocked. The first full run had 68 passed, 2 assertion failures and 4 network-idle timeouts. The suite still contains all 74 original tests. Readiness now waits for visible page content and retains the no-browser-errors assertion. The sidebar test waits for the intended URL and heading.
- The final failures were the mark-all-read count fixture and browser-error assertions on the Student Notifications, Parent, Parent Tracking, Parent Notifications, Admin and public Tracking routes. The pre-existing notification fixture seeds two unread entries before the test adds one and expects one. A focused diagnostic reproduced runtime exceptions on several mock routes and network errors on Admin. Full browser regression remains a release blocker, and the targeted portal login results remain separate.
- Node 22.23.5, npm 10.9.9, Firebase CLI 15.37.0, TypeScript, isolated lint, isolated build, both Git diff checks, and Git status exited 0. Lint emitted four existing warnings. Both final npm audit commands exited 1.
- The fallback secret scanner found zero matching detections in 276 eligible working text files and 335 reachable historical text blobs. Known credential paths were excluded. No production Firebase services were used during emulator, API, browser or build validation.

**Task 01F verdict: PARTIAL. Release and Task 01G are blocked by high and critical dependency findings and failed Playwright regressions.** HEAD is unchanged, with 62 modified tracked files, one tracked configuration deletion with a replacement, 39 untracked files, and an empty index.

## Task 01F.1 framework migration

Starting branch `fix/backend-auth-security`, checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca`, clean index and working tree. The local tracking baseline `origin/Karthik` remained `d0c23655343b8c65949302531d55f325ec2f0213`.

- Next.js and its ESLint preset moved from 14.2.35 to 16.5.1. React and React DOM moved from 18.3.1 to 19.3.1. Firebase moved from 10.14.1 to 12.19.0, Firebase Admin from 12.7.0 to 14.5.1, and rules-unit-testing from 3.0.4 to 5.0.0. The Firebase 12 pair preserves Node 22 compatibility. Firebase 13's current rules-test peer requires Node 24. ESLint moved from 8.57.1 to 9.39.5 for the current Next preset and legacy plugin compatibility. React and Node types were aligned. TypeScript 5.9.3, Mapbox GL 3.23.1, react-map-gl 7.1.9, Recharts 2.15.4, Framer Motion 11.18.2 and Playwright 1.62.1 were retained.
- Portal cookies and the five dynamic API route files use async request data. The Next.js proxy preserves the navigation matcher while the Node layouts continue verifying roles and the signed token. Cache headers, token settings, Firestore rules and the transaction paths were preserved. Webpack is selected explicitly to preserve the established bundling path, including the isolated linked dependency directory. Next's supported remote image patterns replace the deprecated domains setting.
- ESLint runs through its CLI in the dotenv-free workspace. Newly enforced React Compiler diagnostics for legacy effects, render purity and immutability remain visible as warnings. The real conditional hook issue was removed from the breadcrumb component. ESLint 9's registry deprecation is a remaining tooling support consideration.
- The production audit went from 23 findings on the refreshed checkpoint audit to zero. The full audit retains one development-only moderate package finding. The [dependency report](DEPENDENCY_SECURITY.md) records advisories, installed paths and exposure.
- The four-role runtime smoke suite and the application security suites use the loopback demo environment with synthetic credentials. Real dotenv files and service-account files were excluded from launcher copies. The framework did not run from the repository root for lint, builds, or browser tests.

### Recover the checkpoint without changing this branch

Export the checkpoint to a new directory while retaining the current migration for review:

```sh
checkpoint_dir=$(mktemp -d /tmp/campbus-checkpoint.XXXXXX)
git archive --format=tar --output="$checkpoint_dir/checkpoint.tar" a72d853488fdfb0f73a3577abb8812e034ccf5ca
tar -xf "$checkpoint_dir/checkpoint.tar" -C "$checkpoint_dir"
```

Use the checkpoint lockfile in that isolated copy. Its older dependency findings and browser failures still apply. The current index and HEAD were not changed by the migration.

### Task 01F.1 final results

- Node 22.23.5, npm 10.9.9, Firebase CLI 15.37.0, `npm ls`, TypeScript, isolated lint and isolated Webpack build all exited 0. The lockfile-only dependency tree contains no invalid peers or extraneous entries. Local `npm ls` listed two extraneous optional Sharp/WASM packages. Lint reported 30 warnings and no errors.
- Firestore rules 38/38, API security 50/50, and Chrome portal smoke 4/4 all exited 0. The checks exercise production rejection of unsigned emulator tokens, client write restrictions, transaction races, role and ownership checks, protected cookies and no-store behavior while keeping all Firebase requests on the approved loopback endpoints.
- Playwright executed all 74 tests with 68 passed, 6 failed, 0 flaky, 0 skipped, and 0 blocked. Exit 1. All six failures match Task 01F test names. The previously failing Parent Tracking route passed this run. No browser assertions, test inventory, or error collection were changed in 01F.1.
- Production audit exited 0 with 0 critical, high, moderate or low findings. Full audit exited 1 with one moderate development-only package finding. Git working and staged diff checks and Git status exited 0.

Remaining browser failures for Task 01F.2:

- `mark-all-read.spec.ts` — “should mark all notifications as read.” The fixture expects one unread notification and receives three, including the two existing seed entries.
- `regression.spec.ts` — “should load /student/notifications without errors.” One browser error observed.
- `regression.spec.ts` — “should load /parent without errors.” One browser error observed.
- `regression.spec.ts` — “should load /parent/notifications without errors.” One browser error observed.
- `regression.spec.ts` — “should load /admin without errors.” Two browser errors observed. The checkpoint's focused diagnostic classified these as network errors.
- `regression.spec.ts` — “should load /tracking without errors.” One browser error observed. The checkpoint's diagnostic also recorded browser/runtime errors on this route.

**Task 01F.1 verdict: PASS.** The migration introduced no new failed test names. The six legacy Playwright failures remain release blockers, and this task does not authorize release.

## Task 01F.2 browser regression repairs

Task 01F.2 started on `fix/backend-auth-security` at checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca`, with 17 modified tracked files, two tracked deletions, two untracked files, and an empty index. The installed stack remains Next.js 16.5.1, React and React DOM 19.3.1, Firebase 12.19.0 and Firebase Admin 14.5.1.

All six selected cases failed in the initial isolated diagnostic run (exit 1). The existing fixture signed into verified Student, Parent and Admin emulator roles before visiting protected routes. Public Tracking ran without an authenticated role. The diagnostic recorded React error codes, HTTP statuses, and resource categories without headers, credentials, cookies, or URL query parameters.

- **Mark all notifications as read.** The fresh browser storage loads two unread demo notifications. The test generated a third and asserted one. It now marks the seeded entries read through the real UI before producing one route event. The assertions require exactly one unread item before clearing and exactly zero afterward. The existing refresh test continues to check persistence.
- **Student Notifications and Parent Notifications.** Both reproduced React hydration error #418. Their first client render read the browser's persisted notification list, while server rendering had no browser storage. Both now start with the same empty snapshot on server and client, then read the existing store after hydration.
- **Parent Dashboard.** The targeted check also reproduced #418. This route read notifications and student status from browser state during its first render. It now loads them after hydration while retaining polling and existing mock pickup/drop actions.
- **Administrator Dashboard.** Local prefetches for `/admin/speed` and `/admin/driver-behaviour` returned 404. Neither route existed. The sidebar no longer advertises those or the other three absent fleet destinations. The existing dashboard metrics remain.
- **Public Tracking.** The route reproduced #418 and was using the protected admin dashboard shell, which also attempted role-based navigation on an intentionally public simulation. The public route now uses its own main region without the admin shell and retains the existing simulated tracking content. The actual admin and other portal layouts still enforce server-side authentication.
- **Shared portal clock.** The server and browser previously formatted independent live times during initial rendering. The clock starts from the same text in both and updates after hydration.

The notification store persists simulated notifications in browser storage. Fresh Playwright contexts isolate tests, but Student and Parent demonstration views deliberately share events and read state when used in the same browser context. Per-account recipient isolation and real notifications are not implemented by this mock. Live Mapbox and other external resources were outside the loopback validation. GPS, ETA, alarms, SOS, and geofencing remain simulated or unverified as previously recorded.

Run the security suites, portal smoke, and two complete browser runs serially in the existing dotenv-free runner:

```sh
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
npm run test:rules
npm run test:api
CAMPBUS_BROWSER_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run test:portal
npm run test:e2e
npm run test:e2e
npx tsc --noEmit
npm run lint
node scripts/test-firestore-rules.cjs --build
npm audit --json
npm audit --omit=dev --json
npm ls
git diff --check
git diff --cached --check
git status --short
```

### Task 01F.2 final validation

- Two consecutive full Playwright runs each executed 74 tests, with 74 passed, zero failed, flaky, skipped, or blocked. Each exited 0 with retries disabled. All six targeted cases and Parent Tracking passed in both runs.
- Firestore rules 38/38, authenticated API 50/50 and four-role portal smoke 4/4 each exited 0. These checks retained direct client-write denial, role and ownership enforcement, trip and attendance transactions, and production rejection of emulator credentials. The applications and synthetic fixtures used only the isolated demo Firebase services.
- TypeScript, lint, isolated build, npm dependency listing, both npm audits, both Git diff checks and Git status exited 0. Lint has 31 warnings and zero errors, covering effect state synchronization, render purity, hook dependencies, a legacy Hook closure warning, font loading and relative navigation. The hydration changes add one post-mount state-sync warning compared with 01F.1. No production or development dependency findings remain in the npm audit.
- The final unstaged workspace has 24 modified tracked files, two tracked deletions, and two untracked files, including the earlier migration. The index is empty. HEAD remains the original checkpoint.

**Task 01F.2 verdict: PASS. The workspace is ready to begin the separately authorized Task 01G release review.** No Git publication or deployment occurred.

## Task 01G initial release review

Local branch `fix/backend-auth-security` remains at checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca`. A fresh fetch from the verified GitHub origin returned `Karthik` at `d0c23655343b8c65949302531d55f325ec2f0213`, an ancestor of local HEAD. The original 24 tracked edits, two tracked deletions and two untracked additions were preserved. The replacement of legacy ESLint configuration and the switch from middleware to Proxy are intentional. The candidate inventory describes the full remote-baseline comparison.

**PUSH BLOCKED in the initial review.** At that point, the tree and reachable history included hardcoded credential-like literals in `features/backend/auth/AuthService.ts`. Review found the exported legacy mock login compares a hardcoded password and can create database user records. It predates the checkpoint. No active route caller was identified. Release approval also requires verification or replacement of unverified contact-number literals in `lib/mockData.ts`, `features/gps-tracking/mock/passengers.ts`, `features/gps-tracking/mock/vehicles.ts`, `components/sos/SOSModal.tsx`, and `app/student/safety/page.tsx`. No literal values are included in this report. No history rewrite, staging, commit or push was performed.

The fallback scanner checked recognizable key, token, credential and personal-data patterns in 276 current candidate text files and 435 reachable historical text blobs, excluding known credential paths and binary content. It did not match a private key or production-token pattern. The scanner marked historical generated `test-results` paths for exclusion. The review still flagged the legacy login and unverified contact literals above. The scan cannot certify arbitrary secrets, anonymization, or binary content.

The lint run reported 31 warnings and zero errors. Nineteen effect-state warnings are performance and scheduling concerns. Four dependency warnings, one closure/immutability warning and five render-purity warnings are correctness or maintainability concerns. The font and relative navigation warnings concern maintenance. No lint warning directly identified an authentication or authorization defect.

Notification and transport dashboards still use simulated state in several views. Live Mapbox and other external services remain unverified. Historical ETA accuracy values are hardcoded pending measurements. The removed sidebar links are not implemented features. Live GPS, intelligent ETA, dynamic alarms, notifications, SOS, and geofencing still require production integration evidence. The isolated setup and reproduction commands above are for synthetic emulator validation.

The final 01G validation independently passed Firestore 38/38, API 50/50, four-role portal 4/4, and two separate Playwright runs at 74/74 each. There were zero failed, flaky, skipped, or blocked required tests. All required commands exited 0, including TypeScript, lint, build, both dependency audits, and both Git diff checks. Each audit reported zero findings. Node 22.23.5, npm 10.9.9, Firebase CLI 15.37.0, Next.js 16.5.1, React and React DOM 19.3.1, Firebase 12.19.0, and Firebase Admin 14.5.1 were verified. The runner used fresh synthetic accounts and isolated loopback services. No production Firebase access or deployment occurred. The content-review blockers above remain open despite the passing validation.


## Task 01G security corrections and publication gate

**PUSH BLOCKED.** GitHub’s verified `Karthik` tip remains `d0c23655343b8c65949302531d55f325ec2f0213`. Local `fix/backend-auth-security` remains at checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca`, the only unpublished commit. The verified remote tip is an ancestor of that checkpoint.

The candidate removes the unused `features/backend/auth/AuthService.ts` login and its barrel export, removes unused user-provisioning helpers, and drops the misleading demo login controls. Firebase Authentication and server-side token and role verification remain the login path. The isolated regression exercises the retired login path and rejects a credential-shaped request to the token endpoint. It checks for a session cookie and unchanged Firestore and Firebase Auth state.

Demo phone fields now use non-dialable labels. Student and administrator SOS views label the local alarm, notifications, and response states as simulated. No phone link or outbound dispatch is wired to these demo entries. Names, trip and route details in the mock dashboards illustrate the UI. Release review still requires confirmation of fixture provenance where source history leaves it uncertain. The isolated login seed script uses reserved email domains and is guarded by the demo emulator configuration.

A redacted scan confirmed that the published baseline and unpublished checkpoint both contain the retired login comparison and unverified dialable fixture numbers. Whether the literal password was reused outside the project remains unknown and requires incident follow-up. No exact quoted reuse of the retired comparison value was found in eligible current files. The candidate removes the flagged login and dialable fixtures from source. The fallback scanner matches known textual patterns and cannot establish fixture provenance or certify binary files. The three generated Playwright report removals are staged, with local copies preserved. The index otherwise retains the checkpoint source. See `RELEASE_INVENTORY.md` for paths and remediation status.

Preserve the checkpoint. With separate authorization, prepare a sanitized changeset directly on the verified release baseline, independently scan and validate its complete tree, and verify that no unpublished commit with unresolved sensitive content is reachable. Investigate the existing published exposure separately. No release commit, push or deployment was performed.

For local verification, use the dotenv-free demo setup above and the repository's isolated runner. Notifications remain simulated. Historical ETA accuracy values are hardcoded. Live GPS, Mapbox and external services remain incomplete or unverified. Intelligent ETA, dynamic alarms, real notifications, SOS dispatch and geofencing require implementation and runtime validation.

### Task 01G follow-up validation

Node 22.23.5, npm 10.9.9, Firebase CLI 15.37.0 and the installed dependency tree were checked. TypeScript, lint, the isolated build, both Git diff checks and both dependency audits exited 0. Lint reported 31 warnings and zero errors. The audits each reported zero findings. Firestore passed 38/38, API passed 51/51 including the new legacy-login regression, and four-role portal authentication passed 4/4. These three suites reported zero failures, skips or cancellations.

With three browser workers, the first sequence reported 74 passed and then 62 passed with 12 failures. The repeat sequence on the final application source reported 68 passed with 6 failures in each run. Failures included timeouts during login, navigation and click stability. Playwright retries remained disabled, and those failures remain part of this validation record. The isolated runner now uses one worker with the same 74 tests, timeout and retry policy.

Both final one-worker Playwright runs passed 74/74. Each exited 0 with zero failed, flaky, skipped or blocked tests. TypeScript was rerun after the Playwright configuration change and exited 0. The redacted scan covered 275 candidate text files, 276 indexed text files, 238 published baseline files, 276 unpublished checkpoint files and 435 reachable historical text blobs. No recognizable private key or token signature matched. The unpublished history and pre-existing published exposure still require the separate review above.


## Task 01G.1 isolated release worktree

The reviewed source was transferred onto the verified public baseline without bringing the unpublished checkpoint into the release branch ancestry. The candidate retains the Firebase authorization changes, emulator isolation, Next.js migration, regression tests, and previous browser fixes. Demo contacts are non-dialable. Person-like fixture labels and realistic enrollment, vehicle registration, and driver license identifiers were replaced with explicitly synthetic labels in the affected sources and browser assertions. Public place and route labels remain simulation inputs.

The release-tree scan and the incident reviews use separate scopes. The published baseline already contains the former hardcoded login comparison and unverified phone fixtures. The unpublished checkpoint separately contains the same categories and remains local. The comparison value has no detected exact quoted reuse in eligible candidate files. External reuse and the provenance of historical personal data remain unverified. No active credential was identified in the redacted review. The report lists paths and categories only. See `RELEASE_INVENTORY.md`.

A local sanitized commit preserves the public baseline as its parent. Published history remains available and needs separate incident review. A future push requires separate authorization. The isolated test procedures and simulated-feature limitations above still apply.


### Independent release validation

The locked dependencies were installed in the release worktree with a clean home directory. Node, npm, Firebase CLI, dependency tree, TypeScript, lint, and the isolated build all exited 0 on the final candidate. An earlier TypeScript run rejected the reduced-motion configuration property. The fixture now uses the supported page API. Lint reported 31 warnings and zero errors. Both npm audits exited 0 with zero vulnerabilities. All three Git diff checks exited 0.

Firestore passed 38/38, API passed 51/51 including the retired-login regression, and four-role portal authentication passed 4/4. The initial browser attempts passed 66 and 73 tests, with eight and one failures respectively. The failures involved browser timeouts or aborted navigation. At 45 seconds the first run passed 74/74 and the second passed 73/74. After adding navigation-commit waits and a 75-second budget, a browser run passed 74/74 and the next passed 73/74. The failing trace showed an animated submit button failing to stabilize. The final regression fixture uses the app’s reduced-motion preference and keyboard submission, with explicit Firebase token verification and role navigation. The four-role smoke tests retain click-based login. Both final consecutive one-worker runs passed 74/74 with zero failed, flaky, skipped or blocked tests. The full inventory, assertions and zero-retry policy were retained.

The release candidate is ready for push review. This task made no push, merge, or deployment. Review of previously published exposure remains a separate incident action before any authorized publication.
