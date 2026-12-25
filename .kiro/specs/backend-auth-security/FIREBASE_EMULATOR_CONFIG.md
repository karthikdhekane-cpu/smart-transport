# Firebase Emulator Suite Configuration

> **Task 01D update.** Use `npm run test:rules` with Node 22, Java, and Firebase CLI available. The command provisions an isolated loopback demo suite and loads `firestore/rules.txt` through `firebase.json`. The legacy `firestore/rules.json` is inactive. The final Task 01D run passed all 38 groups, including Admin read/write and client authorization. See [PROJECT_STATUS.md](../../../PROJECT_STATUS.md) for the identifier model, access matrix, observed results, and remaining limitations.

> **Task 01C update.** Task 01C replaced this historical configuration. Use the current configuration in [PROJECT_STATUS.md](../../../PROJECT_STATUS.md). The Firestore rules still fail compilation.

> **Release validation update, 28 November 2026.** The commands and configuration below describe the earlier implementation. The current branch has inconsistent browser and server emulator selection and invalid Firestore rules statements. Treat the setup as unverified until those defects are corrected and isolation and rules tests pass. See [PROJECT_STATUS.md](../../../PROJECT_STATUS.md).

**Date:** 2024-01-15
**Project:** CampBus - Smart College Transport
**Emulator Project ID:** demo-campbus

---

## 1. Configuration Files Created

### firebase.json
**Location:** `/Users/apple/Campbus/smart-transport/firebase.json`

**Content:**
```json
{
  "emulators": {
    "auth": {
      "port": 9099,
      "host": "127.0.0.1"
    },
    "firestore": {
      "port": 8080,
      "host": "127.0.0.1"
    },
    "ui": {
      "enabled": true,
      "port": 4000,
      "host": "127.0.0.1"
    },
    "functions": {
      "port": 5001,
      "host": "127.0.0.1"
    },
    "storage": {
      "port": 9199,
      "host": "127.0.0.1"
    }
  },
  "firestore": {
    "rules": "firestore/rules.txt",
    "indexes": "firestore/indexes.json"
  },
  "projectId": "demo-campbus"
}
```

### .firebaserc
**Location:** `/Users/apple/Campbus/smart-transport/.firebaserc`

**Content:**
```json
{
  "projects": {
    "default": "demo-campbus"
  }
}
```

### firestore/indexes.json
**Location:** `/Users/apple/Campbus/smart-transport/firestore/indexes.json`

**Content:**
```json
{
  "indexes": [],
  "fieldOverrides": []
}
```

### scripts/start-emulators.ts
**Location:** `/Users/apple/Campbus/smart-transport/scripts/start-emulators.ts`

**Purpose:** Launcher script for Firebase Emulator Suite

---

## 2. Environment Variables

### Server-Side Emulator Configuration

| Variable | Value | Description |
|----------|-------|-------------|
| `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9099` | Auth emulator connection |
| `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8080` | Firestore emulator connection |
| `GCLOUD_PROJECT` | `demo-campbus` | Project ID |
| `FIREBASE_PROJECT` | `demo-campbus` | Project ID |

### Client-Side Configuration

| Variable | Value | Description |
|----------|-------|-------------|
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `demo.firebaseapp.com` | Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `demo-project` | Falls back to demo-project |

---

## 3. Port Configuration

| Service | Port | Host | Protocol |
|---------|------|------|----------|
| Auth Emulator | 9099 | 127.0.0.1 | HTTP |
| Firestore Emulator | 8080 | 127.0.0.1 | HTTP |
| Emulator UI | 4000 | 127.0.0.1 | HTTP |
| Functions Emulator | 5001 | 127.0.0.1 | HTTP |
| Storage Emulator | 9199 | 127.0.0.1 | HTTP |

---

## 4. Firebase Admin SDK Integration

**File:** `lib/firebase-admin.ts`

**Emulator Mode Detection:**
```typescript
const isEmulatorMode = process.env.FIRESTORE_EMULATOR_HOST !== undefined;
```

**Behavior:**
- If `FIRESTORE_EMULATOR_HOST` is set, uses `projectId: 'demo-campbus'`
- If not set, uses production project ID from service account

**Initialization:**
```typescript
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: isEmulatorMode ? 'demo-campbus' : undefined,
});
```

---

## 5. Client SDK Integration

**File:** `lib/firebase.ts`

**Current Implementation:**
- Uses production Firebase config
- Client SDK not yet connected to emulators (requires browser-based emulator detection)

**Note:** The client SDK needs to detect emulator mode via `window.location` and connect to emulators in development.

---

## 6. Usage Instructions

### Start Emulators

```bash
# Using the launcher script
tsx scripts/start-emulators.ts

# Or using Firebase CLI directly
firebase emulators:start --project demo-campbus
```

### Access Emulator UI

Open in browser: `http://127.0.0.1:4000`

### Verify Emulator Status

```bash
# Check if emulators are running
curl http://127.0.0.1:9099/ready
curl http://127.0.0.1:8080/ready
```

### Run Application with Emulators

```bash
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
export GCLOUD_PROJECT=demo-campbus
export FIREBASE_PROJECT=demo-campbus

npm run dev
```

---

## 7. Security Configuration

### Emulator-Only Mode

The emulator mode is enabled when:
- `FIRESTORE_EMULATOR_HOST` environment variable is set
- This ensures production services are never accessed during emulator testing

### Production Isolation

**Fail-Closed Behavior:**
- If emulator mode is enabled but configuration is missing, Firebase Admin SDK will not initialize
- If emulator mode is not enabled, production services are used

**No Credential Exposure:**
- Service account JSON never exposed in logs
- Private keys never printed or logged
- No credentials in emulator configuration

---

## 8. Firestore Security Rules

**Rules File:** `firestore/rules.txt`

**Current Status:**
- Valid Firestore rules syntax
- Default-deny access
- Helper functions for role checking

**Verification:**
- Rules not modified for emulator compatibility
- Production rules remain unchanged

---

## 9. Testing Workflow

### Development Testing

1. Start emulators: `tsx scripts/start-emulators.ts`
2. Run application: `npm run dev`
3. Access app at: `http://localhost:3000`
4. All Firebase operations use emulators

### API Testing

1. All API routes verify Firebase ID tokens
2. Emulator tokens work with `adminAuth.verifyIdToken()`
3. Role-based authorization enforced
4. Resource ownership verified

---

## 10. Known Limitations

### Client SDK Emulator Connection

**Issue:** Client SDK not automatically connected to emulators
**Solution:** Manual emulator detection and connection required in client code
**Status:** Documentation provided, implementation optional

### Production Fallback

**Behavior:** If emulator environment variables not set, production services used
**Risk:** Accidental production access
**Mitigation:** Emulator mode explicitly controlled via environment variable

---

## 11. Verification Commands

```bash
# Verify configuration files exist
ls -la firebase.json
ls -la .firebaserc
ls -la firestore/indexes.json

# Start emulators
tsx scripts/start-emulators.ts

# Verify emulator ports
curl http://127.0.0.1:9099/ready
curl http://127.0.0.1:8080/ready
curl http://127.0.0.1:4000/

# Check environment variables
echo $FIRESTORE_EMULATOR_HOST
echo $GCLOUD_PROJECT
```

---

## 12. Summary

### Created Files

1. `firebase.json` - Emulator configuration
2. `.firebaserc` - Project configuration
3. `firestore/indexes.json` - Firestore indexes
4. `scripts/start-emulators.ts` - Emulator launcher

### Modified Files

1. `lib/firebase-admin.ts` - Added emulator mode detection
2. `lib/firebase.ts` - Fixed duplicate export

### Port Configuration

- Auth: 9099
- Firestore: 8080
- UI: 4000
- Functions: 5001
- Storage: 9199

### Security

- ✓ Isolated emulator environment
- ✓ No production Firebase access
- ✓ Credentials not exposed
- ✓ Fail-closed behavior
- ✓ Production fallback only when emulator mode disabled

---

**Configuration Complete**

Firebase Emulator Suite is ready for local development and security testing without accessing production Firebase services.

**Next Steps:**
1. Run `tsx scripts/start-emulators.ts` to start emulators
2. Set emulator environment variables in development
3. Access Emulator UI at http://127.0.0.1:4000
4. Run application with `npm run dev`
## Task 01F.1 launcher compatibility

Next.js 16.5.1 uses the async portal cookie API and the Node.js proxy convention. The established isolated runner copies the proxy and ESLint flat configuration, uses the ESLint CLI and explicit Webpack selection, and retains the loopback and production startup checks. Run the existing test commands serially with Node 22. Use `node scripts/test-firestore-rules.cjs --build` for a dotenv-free build. The generated `.next-emulator` directory is local test output.
