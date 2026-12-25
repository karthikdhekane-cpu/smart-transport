const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { copyFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync } = require('node:fs');
const { homedir, tmpdir } = require('node:os');
const { basename, join } = require('node:path');

const root = join(__dirname, '..');
const config = require('../firebase.json');
const project = 'demo-campbus';
const host = '127.0.0.1';

assert.equal(process.versions.node.split('.')[0], '22', 'Use Node 22');
assert.equal(config.projectId, project);
assert.equal(config.firestore.rules, 'firestore/rules.txt');
assert.equal(config.firestore.indexes, 'firestore/indexes.json');
for (const [service, port] of [['auth', 9099], ['firestore', 8080], ['ui', 4000]]) {
  assert.equal(config.emulators[service].port, port);
  assert.equal(config.emulators[service].host, host);
}

// The CLI only sees these project files and a fresh home directory.
const workspace = mkdtempSync(join(tmpdir(), 'campbus-rules-'));
const state = join(workspace, 'cli-state');
mkdirSync(state);
mkdirSync(join(workspace, 'firestore'));
for (const path of ['firebase.json', config.firestore.rules, config.firestore.indexes]) {
  copyFileSync(join(root, path), join(workspace, path));
}
const lint = process.argv.includes('--lint');
const build = process.argv.includes('--build');
const api = process.argv.includes('--api');
const smoke = process.argv.includes('--smoke');
const e2e = process.argv.includes('--e2e');
const manual = process.argv.includes('--manual');
if (api || build || e2e || lint || manual) {
  for (const path of ['app', 'components', 'features', 'lib', 'public', 'proxy.ts',
    'next.config.js', 'eslint.config.mjs', 'package.json', 'tsconfig.json', 'postcss.config.js', 'tailwind.config.ts']) {
    cpSync(join(root, path), join(workspace, path), {
      recursive: true,
      filter: (entry) => !/^(?:\.env|firebase-config\.json)|service[-_]?account|adminsdk|\.(?:key|pem)$/i.test(basename(entry)),
    });
  }
  if (e2e) {
    for (const path of ['e2e', 'playwright.config.ts']) {
      cpSync(join(root, path), join(workspace, path), { recursive: true });
    }
  }
  symlinkSync(join(root, 'node_modules'), join(workspace, 'node_modules'));
}
console.log('CampBus test workspace:', workspace);
const emulatorEnvironment = {
  NEXT_PUBLIC_FIREBASE_EMULATOR_MODE: 'true',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: host + ':9099',
  NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST: host + ':8080',
};
if (build || smoke || e2e || lint) {
  const result = lint
    ? spawnSync(process.execPath, ['node_modules/eslint/bin/eslint.js', 'app', 'components', 'features', 'lib', 'proxy.ts'], localOptions())
    : spawnSync('npm', ['run', 'build'], localOptions());
  if (build || lint || result.status !== 0) process.exit(result.status ?? 1);
}

function localOptions() {
  return {
    cwd: workspace,
    stdio: 'inherit',
    env: {
      ...emulatorEnvironment,
      PATH: process.env.PATH,
      HOME: state,
      NEXT_TELEMETRY_DISABLED: '1',
      CAMPBUS_LOCAL_EMULATOR_BUILD: '1',
      FIREBASE_AUTH_EMULATOR_HOST: host + ':9099',
      FIRESTORE_EMULATOR_HOST: host + ':8080',
    },
  };
}
const result = spawnSync('firebase', [
  'emulators:exec', '--ui', '--only', 'auth,firestore', '--project', project,
  // Firebase CLI injects its own demo FIREBASE_CONFIG into exec children.
  manual
    ? 'env -u FIREBASE_CONFIG node -r sucrase/register/ts "$CAMPBUS_RULES_TEST_FILE" && exec env -u FIREBASE_CONFIG npm run dev -- --hostname 127.0.0.1 --port 3137'
    : e2e ? 'env -u FIREBASE_CONFIG node "$CAMPBUS_RULES_TEST_FILE"' : 'env -u FIREBASE_CONFIG node --test "$CAMPBUS_RULES_TEST_FILE"',
], {
  cwd: workspace,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    HOME: state,
    XDG_CONFIG_HOME: state,
    CI: 'true',
    CAMPBUS_RULES_TEST_FILE: join(root, manual ? 'scripts/setup-test-users.ts' :
      e2e ? 'tests/e2e/run.cjs' : api ? 'tests/api/security.test.cjs' : 'tests/firestore/rules.test.cjs'),
    CAMPBUS_PORTAL_SMOKE: smoke ? '1' : '0',
    ...(e2e && process.env.CAMPBUS_E2E_JOURNEY_ONLY === '1' ? { CAMPBUS_E2E_JOURNEY_ONLY: '1' } : {}),
    ...(e2e && process.env.CAMPBUS_E2E_FILES ? { CAMPBUS_E2E_FILES: process.env.CAMPBUS_E2E_FILES } : {}),
    ...(smoke || e2e || manual ? { CAMPBUS_LOCAL_EMULATOR_BUILD: '1' } : {}),
    ...((smoke || e2e) ? { CAMPBUS_BROWSER_PATH: process.env.CAMPBUS_BROWSER_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' } : {}),
    NEXT_TELEMETRY_DISABLED: '1',
    FIREBASE_EMULATORS_PATH: process.env.FIREBASE_EMULATORS_PATH ??
      join(homedir(), '.cache', 'firebase', 'emulators'),
    ...emulatorEnvironment,
  },
});
if (result.error) console.error('Unable to start the Firebase CLI:', result.error.code);
process.exitCode = result.status ?? 1;
