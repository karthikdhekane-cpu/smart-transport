// Server-side configuration shared by Next.js startup and the Admin SDK.
const demoProject = 'demo-campbus';
const authHost = '127.0.0.1:9099';
const firestoreHost = '127.0.0.1:8080';

function firebaseEnvironment(env) {
  const flag = env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE;
  if (flag !== undefined && flag !== 'true' && flag !== 'false') {
    throw new Error('Invalid Firebase emulator mode flag');
  }

  const emulator = flag === 'true';
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const projectSettings = [
    env.FIREBASE_PROJECT_ID, env.FIREBASE_PROJECT, env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT,
  ].filter((value) => value !== undefined);
  const endpoints = [
    env.FIREBASE_AUTH_EMULATOR_HOST, env.FIRESTORE_EMULATOR_HOST,
    env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST, env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST,
  ];
  const otherEmulators = Object.keys(env).some((key) =>
    /^(?:FIREBASE_.*|FIRESTORE|STORAGE|DATABASE|PUBSUB)_EMULATOR_HOST$/.test(key) &&
    key !== 'FIREBASE_AUTH_EMULATOR_HOST' && key !== 'FIRESTORE_EMULATOR_HOST');

  if (otherEmulators) throw new Error('Unsupported Firebase emulator settings');

  if (emulator) {
    const approvedEndpoints = [authHost, firestoreHost, authHost, firestoreHost];
    if (endpoints.some((host, index) => host !== approvedEndpoints[index])) {
      throw new Error('Firebase emulator endpoints must match the approved loopback configuration');
    }
    const productionSettings = [
      'FIREBASE_ADMIN_SDK_JSON', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_CONFIG',
      'GOOGLE_APPLICATION_CREDENTIALS', 'GOOGLE_OAUTH_ACCESS_TOKEN', 'FIREBASE_TOKEN',
      'NEXT_PUBLIC_FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
      'NEXT_PUBLIC_FIREBASE_APP_ID', 'NEXT_PUBLIC_FIREBASE_DATABASE_URL',
      'NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID',
    ];
    if (productionSettings.some((key) => env[key] !== undefined)) {
      throw new Error('Production Firebase settings are forbidden in emulator mode');
    }
  } else if (endpoints.some((host) => host !== undefined) || projectId?.startsWith('demo-')) {
    throw new Error('Firebase emulator settings are forbidden outside emulator mode');
  }

  if (!projectId || (emulator && projectId !== demoProject) ||
      projectSettings.some((value) => value !== projectId)) {
    throw new Error('Firebase project configuration is missing or inconsistent');
  }

  return { emulator, projectId };
}

module.exports = { firebaseEnvironment };
