// Firebase Admin SDK. Import only in the Node.js server runtime.
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { firebaseEnvironment } from './firebase-environment';

const { emulator, projectId } = firebaseEnvironment(process.env);
const appName = emulator ? 'campbus-emulator' : 'campbus-production';

const existing = getApps().find((candidate) => candidate.name === appName);
const adminState = globalThis as typeof globalThis & {
  campbusAdminApp?: ReturnType<typeof initializeApp>;
};

if (existing && (existing !== adminState.campbusAdminApp || existing.options.projectId !== projectId)) {
  throw new Error('Incompatible existing CampBus Firebase Admin app');
}

function initializeCampBusAdmin() {
  if (emulator) return initializeApp({ projectId }, appName);

  const json = process.env.FIREBASE_ADMIN_SDK_JSON;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if ((clientEmail !== undefined || privateKey !== undefined) && (!clientEmail || !privateKey)) {
    throw new Error('Incomplete Firebase Admin credential configuration');
  }
  if (json !== undefined) {
    if (clientEmail || privateKey) throw new Error('Multiple Firebase Admin credential configurations');
    let account;
    try {
      account = JSON.parse(json);
      if (account.project_id !== projectId) throw new Error();
      return initializeApp({ projectId, credential: cert(account) }, appName);
    } catch {
      throw new Error('Invalid or mismatched Firebase Admin service account configuration');
    }
  }
  const credential = clientEmail && privateKey
    ? cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') })
    : applicationDefault();
  return initializeApp({ projectId, credential }, appName);
}

const app = existing ?? initializeCampBusAdmin();
adminState.campbusAdminApp = app;

export const adminFirestore = getFirestore(app);
export const adminAuth = getAuth(app);

export function verifyIdToken(token: string, checkRevoked = false): Promise<DecodedIdToken> {
  return adminAuth.verifyIdToken(token, checkRevoked);
}
