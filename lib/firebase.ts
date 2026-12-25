import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { getMessaging, isSupported } from 'firebase/messaging';

const flag = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE;
const emulator = flag === 'true';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const authHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST;

if (flag !== undefined && flag !== 'true' && flag !== 'false') {
  throw new Error('Invalid Firebase emulator mode flag');
}
if (emulator && (projectId !== 'demo-campbus' ||
    authHost !== '127.0.0.1:9099' || firestoreHost !== '127.0.0.1:8080')) {
  throw new Error('Invalid browser Firebase emulator configuration');
}
if (!emulator && (!projectId || projectId.startsWith('demo-') ||
    authHost !== undefined || firestoreHost !== undefined)) {
  throw new Error('Invalid browser Firebase production configuration');
}

const options: FirebaseOptions = emulator ? {
  apiKey: 'campbus-local-emulator',
  projectId,
} : {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
if (!options.apiKey) throw new Error('Firebase browser API key is required');

const appName = emulator ? 'campbus-emulator' : '[DEFAULT]';
const clientState = globalThis as typeof globalThis & {
  campbusClientApp?: ReturnType<typeof initializeApp>;
};
const existing = getApps().find((candidate) => candidate.name === appName);
if (existing && existing !== clientState.campbusClientApp) {
  throw new Error('Incompatible existing CampBus Firebase browser app');
}
// The SDK rejects a same-name app with different options.
const app = initializeApp(options, appName);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (emulator && clientState.campbusClientApp !== app) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
clientState.campbusClientApp = app;

export const getFirebaseApp = () => app;

export const getMessagingInstance = async () => {
  if (emulator || !(await isSupported())) return null;
  return getMessaging(app);
};

export default app;
