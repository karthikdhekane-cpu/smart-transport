# CampBus Backend Authentication and Authorization Requirements

## Overview

This specification defines the security requirements for Firebase Authentication and API Authorization in the CampBus application.

## 1. Authentication Requirements

### 1.1 Token Verification

- [ ] All protected API endpoints must verify Firebase ID tokens using Firebase Admin SDK
- [ ] Reject tokens that are:
  - Missing from the request
  - Malformed
  - Invalid (signature mismatch)
  - Expired
  - Revoked
- [ ] Fail closed when Firebase Admin SDK is unavailable (return HTTP 503)
- [ ] Never trust client-supplied identity headers (x-campbus-user)
- [ ] Always obtain authenticated UID from verified Firebase ID token

### 1.2 Session Management

- [ ] Store only the Firebase ID token on the client
- [ ] Token must be refreshed automatically before expiration
- [ ] Logout must clear all authentication state
- [ ] No localStorage or sessionStorage for sensitive credentials
- [ ] No hardcoded credentials in code

## 2. Authorization Requirements

### 2.1 Role Definitions

| Role | Permissions |
|------|-------------|
| admin | Full access to all resources, user management, system configuration |
| driver | Access to own profile, assigned bus, active trips, attendance records for assigned bus |
| student | Access to own profile, assigned bus, attendance records, GPS location (as passenger) |
| parent | Access to verified associated students, associated buses/routes, attendance records for children |

### 2.2 Authorization Rules

- [ ] Authorization must be checked BEFORE any database operations
- [ ] Reject requests with missing or conflicting role information (HTTP 403)
- [ ] Never allow users to modify their own role or permissions
- [ ] Authorization must be enforced at both:
  - Server-side API endpoints (Firebase Admin SDK operations)
  - Firestore security rules (client-side operations)
- [ ] Driver authorization must verify:
  - Driver is assigned to the bus in question
  - Trip belongs to the driver
  - Bus assignment matches the trip
- [ ] Student/parent authorization must verify relationship through bus assignment

### 2.3 Resource Ownership Verification

- [ ] Drivers can only access trips where they are the assigned driver
- [ ] Students can only access their own records
- [ ] Parents can only access their verified associated students
- [ ] Bus assignments must be verified before allowing operations
- [ ] Attendance records must verify bus assignment matches driver's assignment

## 3. API Endpoint Authorization Matrix

| Endpoint | admin | driver | student | parent |
|----------|-------|--------|---------|--------|
| /api/auth/me | ✓ | ✓ | ✓ | ✓ |
| /api/auth/logout | ✓ | ✓ | ✓ | ✓ |
| /api/students | ✓ | ✓ (own bus only) | ✓ (own) | - |
| /api/students/[id] | ✓ | - | ✓ (own) | - |
| /api/drivers | ✓ | ✓ (own only) | - | - |
| /api/drivers/[id] | ✓ | - | - | - |
| /api/drivers/me | ✓ | ✓ | - | - |
| /api/buses | ✓ | - | ✓ | ✓ (children's bus) |
| /api/buses/[id] | ✓ | - | ✓ | ✓ |
| /api/routes | ✓ | ✓ | ✓ | ✓ |
| /api/routes/[id] | ✓ | ✓ | ✓ | ✓ |
| /api/trips | ✓ | ✓ (own only) | - | - |
| /api/trips/[id] | ✓ | ✓ (own only) | - | - |
| /api/assignments/bus | ✓ | - | - | - |
| /api/assignments/driver | ✓ | - | - | - |
| /api/attendance | ✓ | ✓ (assigned bus only) | ✓ (own) | ✓ (children) |

## 4. Security Constraints

### 4.1 Credential Protection

- [ ] Never log or expose Firebase credentials
- [ ] Never commit service-account JSON to Git
- [ ] Never expose private keys in responses or logs
- [ ] Never store credentials in localStorage

### 4.2 Error Handling

- [ ] Return appropriate HTTP status codes:
  - 401: Unauthenticated (missing or invalid token)
  - 403: Authenticated but unauthorized
  - 400: Invalid request data
  - 404: Resource not found (where appropriate)
  - 409: Conflict
  - 500: Internal server error
  - 503: Service unavailable (Firebase Admin SDK unavailable)
- [ ] Do not expose stack traces in API responses
- [ ] Do not expose database details in error messages

### 4.3 Identity Resolution

- [ ] Firebase Authentication UID is the authoritative user identifier
- [ ] User document ID in Firestore must match Firebase UID
- [ ] Driver document ID must match Firebase UID
- [ ] Student document may reference Firebase UID or有自己的 document ID
- [ ] Parent documents reference student IDs

## 5. Firestore Security Rules

### 5.1 Required Rules

- [ ] Default-deny access (explicit allow required)
- [ ] Prevent unauthorized role changes
- [ ] Prevent unauthorized assignment changes
- [ ] Restrict student and parent data access
- [ ] Restrict driver access to authorized records
- [ ] Restrict trip and attendance operations
- [ ] Validate permitted fields during updates
- [ ] Consistent with server-side authorization

### 5.2 Rule Syntax

- [ ] Use Firestore rules syntax (not Realtime Database)
- [ ] Define helper functions for role checking
- [ ] Use get() for cross-document references
- [ ] Use request.auth.uid for ownership verification

## 6. Acceptance Criteria

The implementation is acceptable when:

1. ✓ Every protected API rejects unauthenticated requests
2. ✓ Invalid and expired tokens are rejected
3. ✓ Missing Firebase Admin configuration cannot bypass authentication
4. ✓ Students cannot perform administrative mutations
5. ✓ Parents cannot access unrelated students' records
6. ✓ Drivers cannot modify another driver's trips
7. ✓ Drivers cannot record attendance for unauthorized buses or students
8. ✓ Caller-supplied identity headers cannot grant access
9. ✓ Unauthorized assignment requests are rejected
10. ✓ Invalid role claims do not cause account deletion
11. ✓ Protected portals enforce authenticated role access
12. ✓ All API consumers use consistent Firebase token retrieval
13. ✓ Firestore rules compile successfully
14. ✓ Existing authorized workflows remain functional
15. ✓ No new credentials or sensitive information are committed
16. ✓ No unrelated functionality is removed or rewritten

## 7. Non-Functional Requirements

- [ ] No breaking changes to existing UI components
- [ ] No changes to dashboard layouts
- [ ] No changes to GPS tracking or simulation
- [ ] No changes to mapbox integration
- [ ] No changes to notification generation
- [ ] No changes to existing API response contracts (where compatible)
- [ ] Maintain modular architecture
- [ ] Preserve test suites