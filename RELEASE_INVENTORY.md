# Task 01F proposed release inventory

Baseline is the last verified `origin/Karthik` commit `d0c23655343b8c65949302531d55f325ec2f0213`. This inventory describes candidate changes for a future release review. The index remains empty.

## Modified tracked files (62)

- `.gitignore`
- `AGENTS.md`
- `app/admin/page.tsx`
- `app/api/assignments/bus/route.ts`
- `app/api/assignments/driver/route.ts`
- `app/api/attendance/route.ts`
- `app/api/auth/logout/route.ts`
- `app/api/auth/me/route.ts`
- `app/api/buses/[id]/route.ts`
- `app/api/buses/route.ts`
- `app/api/drivers/[id]/route.ts`
- `app/api/drivers/me/route.ts`
- `app/api/drivers/route.ts`
- `app/api/routes/[id]/route.ts`
- `app/api/routes/route.ts`
- `app/api/students/[id]/route.ts`
- `app/api/students/route.ts`
- `app/api/trips/[id]/route.ts`
- `app/api/trips/route.ts`
- `app/driver/attendance/page.tsx`
- `app/driver/page.tsx`
- `app/driver/trip/page.tsx`
- `app/login/page.tsx`
- `app/parent/tracking/page.tsx`
- `app/student/eta/page.tsx`
- `app/student/page.tsx`
- `app/student/safety/page.tsx`
- `components/driver-status/DriverStatusCard.tsx`
- `components/layout/DashboardLayout.tsx`
- `components/sos/SOSModal.tsx`
- `e2e/mark-all-read.spec.ts`
- `e2e/notification-filters.spec.ts`
- `e2e/parent-dashboard.spec.ts`
- `e2e/parent-notifications.spec.ts`
- `e2e/parent-tracking.spec.ts`
- `e2e/persistence.spec.ts`
- `e2e/regression.spec.ts`
- `e2e/route-change.spec.ts`
- `e2e/smart-alarm.spec.ts`
- `e2e/status-deduplication.spec.ts`
- `e2e/student-eta.spec.ts`
- `e2e/student-notifications.spec.ts`
- `e2e/student-sidebar-navigation.spec.ts`
- `e2e/student-status.spec.ts`
- `features/attendance/hooks/useAttendance.ts`
- `features/attendance/services/AttendanceService.ts`
- `features/attendance/services/attendanceApi.ts`
- `features/backend/repositories/BaseRepository.ts`
- `features/backend/repositories/DriverRepository.ts`
- `features/backend/repositories/StudentRepository.ts`
- `features/backend/repositories/TripRepository.ts`
- `features/backend/services/AssignmentService.ts`
- `features/backend/types/index.ts`
- `firestore/rules.txt`
- `lib/api-client.ts`
- `lib/auth-context.tsx`
- `lib/firebase-admin.ts`
- `lib/firebase.ts`
- `next.config.js`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`

## New release files (39)

- `.eslintrc.json`
- `.firebaserc`
- `.kiro/specs/backend-auth-security/FINAL_VERIFICATION_REPORT.md`
- `.kiro/specs/backend-auth-security/FIREBASE_EMULATOR_CONFIG.md`
- `.kiro/specs/backend-auth-security/IMPLEMENTATION_REPORT.md`
- `.kiro/specs/backend-auth-security/VERIFICATION_REPORT.md`
- `.kiro/specs/backend-auth-security/design.md`
- `.kiro/specs/backend-auth-security/requirements.md`
- `.kiro/specs/backend-auth-security/tasks.md`
- `DEPENDENCY_SECURITY.md`
- `PROJECT_STATUS.md`
- `RELEASE_INVENTORY.md`
- `app/admin/layout.tsx`
- `app/api/auth/verify/route.ts`
- `app/api/entity-validation.ts`
- `app/api/trips/validation.ts`
- `app/driver/layout.tsx`
- `app/parent/layout.tsx`
- `app/student/layout.tsx`
- `components/ui/MetricCard.tsx`
- `components/ui/PageHeader.tsx`
- `e2e/fixtures.ts`
- `features/fleet-monitoring/driverBehaviourScoreService.ts`
- `features/fleet-monitoring/index.ts`
- `features/fleet-monitoring/speedMonitoringService.ts`
- `features/fleet-monitoring/vehicleHealthService.ts`
- `firebase.json`
- `firestore/indexes.json`
- `lib/api-auth.ts`
- `lib/firebase-environment.js`
- `lib/portal-auth.ts`
- `middleware.ts`
- `scripts/setup-test-users.ts`
- `scripts/start-emulators.ts`
- `scripts/test-firestore-rules.cjs`
- `tests/api/authorization-faults.cjs`
- `tests/api/security.test.cjs`
- `tests/e2e/run.cjs`
- `tests/firestore/rules.test.cjs`

## Tracked source or configuration replacements (1)

- `eslint.config.mjs`

## Generated report removals (3)

- `playwright-report/data/1213bd164fbbbb6b5bce7b4b30eaa225fd5220c9.png`
- `playwright-report/data/2569724382791011ba3e31fd2f3c6f12ea43d3f5.md`
- `playwright-report/index.html`

## Excluded local files

- Environment credentials, Firebase credential JSON and private key files.
- Firebase and Firestore debug logs, emulator exports, dependencies, build outputs, Playwright output, coverage, temporary state and machine metadata.
- The three reports above remain on disk. Their index removals were staged in Task 01G.


## Task 01F.1 changes after the local checkpoint

Checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca` contains the 102 Task 01F paths listed above. The migration is unstaged. Generated reports and credential exclusions stay as previously documented.

- Replaced `.eslintrc.json`
- Modified `.kiro/specs/backend-auth-security/FIREBASE_EMULATOR_CONFIG.md`
- Modified `DEPENDENCY_SECURITY.md`
- Modified `PROJECT_STATUS.md`
- Modified `RELEASE_INVENTORY.md`
- Modified `app/api/buses/[id]/route.ts`
- Modified `app/api/drivers/[id]/route.ts`
- Modified `app/api/routes/[id]/route.ts`
- Modified `app/api/students/[id]/route.ts`
- Modified `app/api/trips/[id]/route.ts`
- Modified `features/gps-tracking/components/ui/BreadcrumbTrail.tsx`
- Modified `lib/portal-auth.ts`
- Replaced `middleware.ts`
- Modified `next.config.js`
- Modified `package-lock.json`
- Modified `package.json`
- Modified `scripts/test-firestore-rules.cjs`
- Modified `tests/api/security.test.cjs`
- Modified `tsconfig.json`
- Added `eslint.config.mjs`
- Added `proxy.ts`

## Task 01F.2 changes

- `app/admin/page.tsx` removes navigation to absent routes.
- `app/parent/page.tsx`, `app/parent/notifications/page.tsx`, `app/student/notifications/page.tsx`, and `components/layout/DashboardLayout.tsx` stabilize hydration.
- `app/tracking/page.tsx` separates public simulation content from the authenticated admin shell.
- `e2e/mark-all-read.spec.ts` normalizes the seeded unread state through the UI and keeps exact count assertions.
- `package-lock.json` updates the development-only selector parser within its existing dependency constraints.
- `PROJECT_STATUS.md`, `DEPENDENCY_SECURITY.md`, and this inventory record the migration follow-up and evidence.


## Task 01G candidate inventory against Karthik

Compared with `d0c23655343b8c65949302531d55f325ec2f0213`. The index contains only the three generated report deletions.

- Added `.firebaserc`
- Modified `.gitignore`
- Added `.kiro/specs/backend-auth-security/FINAL_VERIFICATION_REPORT.md`
- Added `.kiro/specs/backend-auth-security/FIREBASE_EMULATOR_CONFIG.md`
- Added `.kiro/specs/backend-auth-security/IMPLEMENTATION_REPORT.md`
- Added `.kiro/specs/backend-auth-security/VERIFICATION_REPORT.md`
- Added `.kiro/specs/backend-auth-security/design.md`
- Added `.kiro/specs/backend-auth-security/requirements.md`
- Added `.kiro/specs/backend-auth-security/tasks.md`
- Modified `AGENTS.md`
- Added `DEPENDENCY_SECURITY.md`
- Added `PROJECT_STATUS.md`
- Added `RELEASE_INVENTORY.md`
- Added `app/admin/layout.tsx`
- Modified `app/admin/page.tsx`
- Modified `app/api/assignments/bus/route.ts`
- Modified `app/api/assignments/driver/route.ts`
- Modified `app/api/attendance/route.ts`
- Modified `app/api/auth/logout/route.ts`
- Modified `app/api/auth/me/route.ts`
- Added `app/api/auth/verify/route.ts`
- Modified `app/api/buses/[id]/route.ts`
- Modified `app/api/buses/route.ts`
- Modified `app/api/drivers/[id]/route.ts`
- Modified `app/api/drivers/me/route.ts`
- Modified `app/api/drivers/route.ts`
- Added `app/api/entity-validation.ts`
- Modified `app/api/routes/[id]/route.ts`
- Modified `app/api/routes/route.ts`
- Modified `app/api/students/[id]/route.ts`
- Modified `app/api/students/route.ts`
- Modified `app/api/trips/[id]/route.ts`
- Modified `app/api/trips/route.ts`
- Added `app/api/trips/validation.ts`
- Modified `app/driver/attendance/page.tsx`
- Added `app/driver/layout.tsx`
- Modified `app/driver/page.tsx`
- Modified `app/driver/trip/page.tsx`
- Modified `app/login/page.tsx`
- Added `app/parent/layout.tsx`
- Modified `app/parent/notifications/page.tsx`
- Modified `app/parent/page.tsx`
- Modified `app/parent/tracking/page.tsx`
- Modified `app/student/eta/page.tsx`
- Added `app/student/layout.tsx`
- Modified `app/student/notifications/page.tsx`
- Modified `app/student/page.tsx`
- Modified `app/student/safety/page.tsx`
- Modified `app/tracking/page.tsx`
- Modified `components/driver-status/DriverStatusCard.tsx`
- Modified `components/layout/DashboardLayout.tsx`
- Modified `components/sos/AdminSOSAlert.tsx`
- Modified `components/sos/SOSModal.tsx`
- Added `components/ui/MetricCard.tsx`
- Added `components/ui/PageHeader.tsx`
- Added `e2e/fixtures.ts`
- Modified `e2e/mark-all-read.spec.ts`
- Modified `e2e/notification-filters.spec.ts`
- Modified `e2e/parent-dashboard.spec.ts`
- Modified `e2e/parent-notifications.spec.ts`
- Modified `e2e/parent-tracking.spec.ts`
- Modified `e2e/persistence.spec.ts`
- Modified `e2e/regression.spec.ts`
- Modified `e2e/route-change.spec.ts`
- Modified `e2e/smart-alarm.spec.ts`
- Modified `e2e/status-deduplication.spec.ts`
- Modified `e2e/student-eta.spec.ts`
- Modified `e2e/student-notifications.spec.ts`
- Modified `e2e/student-sidebar-navigation.spec.ts`
- Modified `e2e/student-status.spec.ts`
- Replaced or removed `eslint.config.mjs`
- Modified `features/attendance/hooks/useAttendance.ts`
- Modified `features/attendance/services/AttendanceService.ts`
- Modified `features/attendance/services/attendanceApi.ts`
- Removed `features/backend/auth/AuthService.ts`
- Modified `features/backend/index.ts`
- Modified `features/backend/repositories/BaseRepository.ts`
- Modified `features/backend/repositories/DriverRepository.ts`
- Modified `features/backend/repositories/StudentRepository.ts`
- Modified `features/backend/repositories/TripRepository.ts`
- Modified `features/backend/services/AssignmentService.ts`
- Modified `features/backend/services/UserService.ts`
- Modified `features/backend/types/index.ts`
- Modified `features/eta/mock/vehicles.ts`
- Added `features/fleet-monitoring/driverBehaviourScoreService.ts`
- Added `features/fleet-monitoring/index.ts`
- Added `features/fleet-monitoring/speedMonitoringService.ts`
- Added `features/fleet-monitoring/vehicleHealthService.ts`
- Modified `features/gps-tracking/components/ui/BreadcrumbTrail.tsx`
- Modified `features/gps-tracking/mock/passengers.ts`
- Modified `features/gps-tracking/mock/vehicles.ts`
- Added `firebase.json`
- Added `firestore/indexes.json`
- Modified `firestore/rules.txt`
- Added `lib/api-auth.ts`
- Modified `lib/api-client.ts`
- Modified `lib/auth-context.tsx`
- Modified `lib/firebase-admin.ts`
- Added `lib/firebase-environment.js`
- Modified `lib/firebase.ts`
- Modified `lib/mockData.ts`
- Added `lib/portal-auth.ts`
- Modified `next.config.js`
- Modified `package-lock.json`
- Modified `package.json`
- Modified `playwright.config.ts`
- Added `scripts/setup-test-users.ts`
- Added `scripts/start-emulators.ts`
- Added `scripts/test-firestore-rules.cjs`
- Added `tests/api/authorization-faults.cjs`
- Added `tests/api/security.test.cjs`
- Added `tests/e2e/run.cjs`
- Added `tests/firestore/rules.test.cjs`
- Modified `tsconfig.json`
- Added `eslint.config.mjs`
- Added `proxy.ts`

Generated artifacts staged for removal from the Git index:

- `playwright-report/data/1213bd164fbbbb6b5bce7b4b30eaa225fd5220c9.png`
- `playwright-report/data/2569724382791011ba3e31fd2f3c6f12ea43d3f5.md`
- `playwright-report/index.html`

The report files are generated HTML, screenshot, and error-context Markdown. Their local copies remain in the ignored report directory. Git history still contains the original artifacts. The source, browser configuration and Playwright tests are preserved.


### Task 01G redacted history review

The following paths are flagged in both the published baseline and the unpublished checkpoint. Working-tree remediation is complete for these findings.

- `features/backend/auth/AuthService.ts` — hardcoded authentication and unverified phone literals. Service removed. Credential provenance and possible reuse require incident follow-up.
- `features/backend/services/UserService.ts` — unverified phone literal. Unused provisioning methods removed.
- `app/student/safety/page.tsx`, `components/sos/SOSModal.tsx`, `features/eta/mock/vehicles.ts`, `features/gps-tracking/mock/passengers.ts`, `features/gps-tracking/mock/vehicles.ts`, `lib/mockData.ts` — unverified dialable fixture literals. Replaced with non-dialable demo labels.
- `app/login/page.tsx` — example login addresses with non-reserved domains in a form hint. Replaced with reserved-domain placeholders. Removed misleading demo shortcut controls.

The staged snapshot includes the original checkpoint source because application changes remain unstaged. The history finding blocks publication regardless of the final working-tree scan. No release staging set or release commit was created.


## Task 01G.1 release inventory against the verified Karthik baseline

This inventory supersedes the Task 01G working-tree comparison for the local `release/campbus-task01` candidate. `A` indicates added, `M` modified, and `D` removed. Generated Playwright files appear only as removals. The original checkout retains its local copies and staged removals. Only the sanitized dot-env example is eligible. Credential files, debug logs, dependencies, and build/test output remain excluded.

- A `.firebaserc`
- M `.gitignore`
- A `.kiro/specs/backend-auth-security/FINAL_VERIFICATION_REPORT.md`
- A `.kiro/specs/backend-auth-security/FIREBASE_EMULATOR_CONFIG.md`
- A `.kiro/specs/backend-auth-security/IMPLEMENTATION_REPORT.md`
- A `.kiro/specs/backend-auth-security/VERIFICATION_REPORT.md`
- A `.kiro/specs/backend-auth-security/design.md`
- A `.kiro/specs/backend-auth-security/requirements.md`
- A `.kiro/specs/backend-auth-security/tasks.md`
- M `AGENTS.md`
- A `DEPENDENCY_SECURITY.md`
- A `PROJECT_STATUS.md`
- A `RELEASE_INVENTORY.md`
- A `app/admin/layout.tsx`
- M `app/admin/page.tsx`
- M `app/api/assignments/bus/route.ts`
- M `app/api/assignments/driver/route.ts`
- M `app/api/attendance/route.ts`
- M `app/api/auth/logout/route.ts`
- M `app/api/auth/me/route.ts`
- A `app/api/auth/verify/route.ts`
- M `app/api/buses/[id]/route.ts`
- M `app/api/buses/route.ts`
- M `app/api/drivers/[id]/route.ts`
- M `app/api/drivers/me/route.ts`
- M `app/api/drivers/route.ts`
- A `app/api/entity-validation.ts`
- M `app/api/routes/[id]/route.ts`
- M `app/api/routes/route.ts`
- M `app/api/students/[id]/route.ts`
- M `app/api/students/route.ts`
- M `app/api/trips/[id]/route.ts`
- M `app/api/trips/route.ts`
- A `app/api/trips/validation.ts`
- M `app/driver/attendance/page.tsx`
- A `app/driver/layout.tsx`
- M `app/driver/page.tsx`
- M `app/driver/trip/page.tsx`
- M `app/login/page.tsx`
- A `app/parent/layout.tsx`
- M `app/parent/notifications/page.tsx`
- M `app/parent/page.tsx`
- M `app/parent/tracking/page.tsx`
- M `app/student/eta/page.tsx`
- A `app/student/layout.tsx`
- M `app/student/lost-found/page.tsx`
- M `app/student/notifications/page.tsx`
- M `app/student/page.tsx`
- M `app/student/safety/page.tsx`
- M `app/student/tracking/page.tsx`
- M `app/tracking/page.tsx`
- M `components/driver-status/DriverStatusCard.tsx`
- M `components/landing/LandingSections.tsx`
- M `components/layout/DashboardLayout.tsx`
- M `components/sos/AdminSOSAlert.tsx`
- M `components/sos/SOSModal.tsx`
- A `components/ui/MetricCard.tsx`
- A `components/ui/PageHeader.tsx`
- A `e2e/fixtures.ts`
- M `e2e/mark-all-read.spec.ts`
- M `e2e/notification-filters.spec.ts`
- M `e2e/parent-dashboard.spec.ts`
- M `e2e/parent-notifications.spec.ts`
- M `e2e/parent-tracking.spec.ts`
- M `e2e/persistence.spec.ts`
- M `e2e/regression.spec.ts`
- M `e2e/route-change.spec.ts`
- M `e2e/smart-alarm.spec.ts`
- M `e2e/status-deduplication.spec.ts`
- M `e2e/student-eta.spec.ts`
- M `e2e/student-notifications.spec.ts`
- M `e2e/student-sidebar-navigation.spec.ts`
- M `e2e/student-status.spec.ts`
- M `eslint.config.mjs`
- M `features/activity-log/services/ActivityLogService.ts`
- M `features/attendance/hooks/useAttendance.ts`
- M `features/attendance/mock/data.ts`
- M `features/attendance/services/AttendanceService.ts`
- M `features/attendance/services/attendanceApi.ts`
- D `features/backend/auth/AuthService.ts`
- M `features/backend/index.ts`
- M `features/backend/repositories/BaseRepository.ts`
- M `features/backend/repositories/DriverRepository.ts`
- M `features/backend/repositories/StudentRepository.ts`
- M `features/backend/repositories/TripRepository.ts`
- M `features/backend/services/AssignmentService.ts`
- M `features/backend/services/UserService.ts`
- M `features/backend/types/index.ts`
- M `features/chat/services/ChatService.ts`
- M `features/driver-state/mock/data.ts`
- M `features/eta/mock/vehicles.ts`
- A `features/fleet-monitoring/driverBehaviourScoreService.ts`
- A `features/fleet-monitoring/index.ts`
- A `features/fleet-monitoring/speedMonitoringService.ts`
- A `features/fleet-monitoring/vehicleHealthService.ts`
- M `features/gps-tracking/components/ui/BreadcrumbTrail.tsx`
- M `features/gps-tracking/mock/passengers.ts`
- M `features/gps-tracking/mock/vehicles.ts`
- M `features/maintenance/services/MaintenanceService.ts`
- M `features/notifications/services/NotificationService.ts`
- A `firebase.json`
- A `firestore/indexes.json`
- M `firestore/rules.txt`
- A `lib/api-auth.ts`
- M `lib/api-client.ts`
- M `lib/auth-context.tsx`
- M `lib/firebase-admin.ts`
- A `lib/firebase-environment.js`
- M `lib/firebase.ts`
- M `lib/mockData.ts`
- A `lib/portal-auth.ts`
- M `next.config.js`
- M `package-lock.json`
- M `package.json`
- D `playwright-report/data/1213bd164fbbbb6b5bce7b4b30eaa225fd5220c9.png`
- D `playwright-report/data/2569724382791011ba3e31fd2f3c6f12ea43d3f5.md`
- D `playwright-report/index.html`
- M `playwright.config.ts`
- A `proxy.ts`
- A `scripts/setup-test-users.ts`
- A `scripts/start-emulators.ts`
- A `scripts/test-firestore-rules.cjs`
- A `tests/api/authorization-faults.cjs`
- A `tests/api/security.test.cjs`
- A `tests/e2e/run.cjs`
- A `tests/firestore/rules.test.cjs`
- M `tsconfig.json`


### Task 01G.1 redacted incident inventory

- Published `Karthik` baseline and its ancestry. `features/backend/auth/AuthService.ts` contains a retired hardcoded comparison and an unverified dialable contact. `features/backend/services/UserService.ts`, `app/student/safety/page.tsx`, `components/sos/SOSModal.tsx`, `features/eta/mock/vehicles.ts`, `features/gps-tracking/mock/passengers.ts`, `features/gps-tracking/mock/vehicles.ts`, and `lib/mockData.ts` contain unverified dialable fixtures. The candidate removes those values, including an exact-match fallback in `app/parent/page.tsx`. Copies already in public Git history remain available. Investigate provenance and any possible external credential reuse separately.
- Unpublished checkpoint `a72d853488fdfb0f73a3577abb8812e034ccf5ca`. The same paths and categories are present in that snapshot. Both snapshots returned 29 distinct dialable contact literals and one literal password comparison in the reviewed paths. The checkpoint stays on the original branch and is excluded from release ancestry.
- Published artifacts. The three `playwright-report/` entries listed above and older `test-results/` objects are generated output. Their candidate copies are excluded and previously published objects remain in history.
- Candidate scan. Remaining textual matches are non-dialable demo labels, reserved-domain examples, emulator-only seeded credentials, and public emulator configuration. No active credential was identified. The redacted fallback checked 334 textual blobs reachable from the verified public branch, 238 public baseline text files, 276 checkpoint text files, and 275 candidate index text files. An exact comparison confirmed the historical literals are absent from the candidate index. The sole indexed binary asset is the unchanged baseline favicon. It cannot prove external credential status or establish the provenance of previously published records or arbitrary binary content.
