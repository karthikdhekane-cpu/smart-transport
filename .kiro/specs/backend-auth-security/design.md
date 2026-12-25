# CampBus Backend Authentication and Authorization Design

## 1. Architecture Overview

### 1.1 Authentication Flow

```
Client → Firebase Auth → Get ID Token → Include in Authorization Header
     → API Route → Verify Token with Admin SDK → Extract UID
     → Authorize based on role → Execute operation
```

### 1.2 Authorization Flow

```
Request → Middleware/API → Verify Token
     → Get user document from Firestore (UID = doc ID)
     → Extract role from token claims or user document
     → Validate role against allowed roles
     → Check resource ownership if applicable
     → Execute operation or return error
```

### 1.3 Role Authority

**Authoritative Source:** Firebase custom claims (`role` claim in ID token)

**Fallback Source:** Firestore `users/{uid}/role` field

**Conflict Resolution:**
- If both exist and match → use the value
- If both exist and differ → log warning, use token claims (server-side verified)
- If only one exists → use that value
- If neither exists → reject with 403 Forbidden

## 2. Server-Side Authentication

### 2.1 Centralized Authentication Service

**Location:** `lib/api-auth.ts`

**Function:** `authorizeRequest(request, allowedRoles)`

**Returns:**
```typescript
{ ok: true, user: { uid, email, role } }
{ ok: false, response: NextResponse }
```

**Behavior:**
1. Extract Bearer token from Authorization header
2. Verify token using Firebase Admin SDK
3. Get user document from `users/{uid}`
4. Extract role from token claims or user document
5. Validate role against allowedRoles
6. Return authorized user or error response

### 2.2 Token Verification

**Use:** `adminAuth.verifyIdToken(token)`

**Errors handled:**
- Invalid token → 401 Unauthorized
- Expired token → 401 Unauthorized
- Revoked token → 401 Unauthorized
- Missing Admin SDK → 503 Service Unavailable

### 2.3 Role Extraction

```typescript
const role = isUserRole(storedRole)
  ? storedRole  // From Firestore user document
  : isUserRole(claimedRole)
    ? claimedRole  // From Firebase custom claims
    : null;  // Neither available
```

## 3. Authorization Policy

### 3.1 Role Permissions Matrix

| Permission | admin | driver | student | parent |
|-----------|-------|--------|---------|--------|
| User management | ✓ | ✗ | ✗ | ✗ |
| Bus management | ✓ | ✗ | ✗ | ✗ |
| Driver assignment | ✓ | ✗ | ✗ | ✗ |
| Trip creation | ✓ | ✓ (own only) | ✗ | ✗ |
| Trip modification | ✓ | ✗ | ✗ | ✗ |
| Attendance recording | ✓ | ✓ (assigned bus only) | ✓ (own) | ✓ (children) |
| Route access | ✓ | ✓ | ✓ | ✓ |
| Bus access | ✓ | ✓ (assigned) | ✓ (assigned) | ✓ (children's) |

### 3.2 Driver Authorization Rules

**Before allowing operation, verify:**
1. Driver is authenticated
2. Driver document exists
3. Driver has assigned busId
4. Requested bus matches driver's assigned busId
5. Requested trip belongs to driver

### 3.3 Student Authorization Rules

**Before allowing operation, verify:**
1. Student is authenticated
2. Student document exists
3. Requested resource belongs to student OR is their assigned bus/route

### 3.4 Parent Authorization Rules

**Before allowing operation, verify:**
1. Parent is authenticated
2. Parent document exists with studentIds array
3. Requested student is in parent's studentIds
4. Bus/route assignment matches child's assignment

## 4. Firestore Security Rules

### 4.1 Rules File Location

**Primary:** `firestore/rules.txt` (Firestore syntax)

**Legacy:** `firestore/rules.json` (Realtime Database syntax - deprecated)

### 4.2 Rules Design Principles

- Default-deny: Explicit allow required
- Helper functions for role checking
- Cross-document references with get()
- Request validation with resource.diff()

### 4.3 Key Rules

**Users:**
- Admin creates, user updates own (limited fields)
- Admin reads all, user reads own

**Students:**
- Admin creates, authorized users read
- Parent reads own children's records
- Driver reads students on assigned bus

**Drivers:**
- Admin creates, driver reads own
- Admin updates all, driver updates own (limited)

**Buses/Routes:**
- Admin create/update
- All read (buses may have restrictions)

**Trips:**
- Admin create/update, driver create (own only)
- Admin read all, driver read own

**Attendance:**
- Admin create/update, driver create (assigned bus only)
- Admin/parent/student read (appropriate scope)

## 5. API Route Implementation

### 5.1 Template

```typescript
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    // 1. Authorize
    const auth = await authorizeRequest(request, ['admin', 'driver']);
    if (!auth.ok) return auth.response;

    // 2. Extract authorization context
    const { uid, role } = auth.user;

    // 3. Perform authorization check if needed
    if (role === 'driver') {
      const driver = await driverRepository.getByUserId(uid);
      if (!driver?.busId) {
        return NextResponse.json({ error: 'Driver not assigned' }, { status: 403 });
      }
    }

    // 4. Execute operation
    const result = await repository.getAll();

    // 5. Return response
    return NextResponse.json({ result }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
```

### 5.2 POST/PUT Operations

```typescript
export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await authorizeRequest(request, ['admin']);
  if (!auth.ok) return auth.response;

  const body = await request.json();

  // Validate fields
  if (!body.requiredField) {
    return NextResponse.json({ error: 'Missing required field' }, { status: 400 });
  }

  // Authorization check
  if (auth.user.role === 'driver') {
    // Verify driver is allowed to create this resource
    const driver = await driverRepository.getByUserId(auth.user.uid);
    if (!driver?.busId) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
    }
  }

  // Create resource
  const result = await repository.create(body);

  return NextResponse.json({ result }, { status: 201 });
}
```

## 6. Error Responses

### 6.1 Standard Errors

| Status | Error Code | Message | Description |
|--------|------------|---------|-------------|
| 401 | NO_AUTH_TOKEN | "No authorization token provided" | Missing Authorization header |
| 401 | INVALID_TOKEN | "Invalid or expired token" | Token verification failed |
| 401 | TOKEN_EXPIRED | "Token expired" | Token is expired |
| 401 | TOKEN_REVOKED | "Token revoked" | Token has been revoked |
| 403 | UNAUTHORIZED_ROLE | "Forbidden" | Role not in allowed list |
| 403 | RESOURCE_OWNER | "Resource ownership required" | User doesn't own the resource |
| 403 | NOT_ASSIGNED | "Not assigned to this bus" | Driver not assigned to bus |
| 400 | MISSING_FIELD | "Field is required" | Missing required field |
| 400 | INVALID_FIELD | "Invalid field value" | Field validation failed |
| 404 | NOT_FOUND | "Resource not found" | Requested resource doesn't exist |
| 500 | INTERNAL_ERROR | "Internal server error" | Unexpected error |
| 503 | SERVICE_UNAVAILABLE | "Authentication service unavailable" | Firebase Admin SDK not initialized |

## 7. Login Flow Fix

### 7.1 Problem

Previously, accounts without valid role claims were deleted:

```typescript
// ❌ WRONG
if (!role) {
  await user.delete(); // Don't delete accounts!
  return;
}
```

### 7.2 Solution

```typescript
// ✓ CORRECT
if (!role) {
  alert('Access denied: Role not assigned');
  setLoading(false);
  return;
}
```

### 7.3 Implementation

1. Remove `user.delete()` from invalid role check
2. Show user-friendly error message
3. Keep account in Firebase (admin can assign role later)
4. Return to login screen

## 8. Identity Mapping

### 8.1 Primary Key

**Firebase Authentication UID** is the authoritative user identifier

### 8.2 Document Structure

**users/{uid}**
```json
{
  "uid": "{uid}",
  "email": "user@example.com",
  "name": "User Name",
  "role": "admin|driver|student|parent",
  "createdAt": 1234567890,
  "updatedAt": 1234567890
}
```

**drivers/{uid}** (same as Firebase UID)
```json
{
  "userId": "{uid}",
  "licenseNumber": "DL123456789",
  "safetyScore": 95,
  "totalTrips": 1240,
  "createdAt": 1234567890
}
```

**students/{id}** (may be different from Firebase UID)
```json
{
  "userId": "{firebaseUid}",
  "name": "Student Name",
  "rollNo": "DEMO-ROLL-01",
  "busId": "BUS-01",
  "createdAt": 1234567890
}
```

## 9. Testing Strategy

### 9.1 Authentication Tests

1. Missing token → 401
2. Invalid token → 401
3. Expired token → 401
4. Missing role → 403
5. Invalid role → 403
6. Missing Firebase Admin → 503

### 9.2 Authorization Tests

1. Student accessing admin route → 403
2. Driver accessing other driver's trip → 403
3. Parent accessing unrelated student → 403
4. Unauthorized assignment request → 403

### 9.3 Integration Tests

1. Complete login → proper redirect
2. Dashboard access → correct data
3. Profile update → authorized fields only
4. Assignment creation → authorized operation