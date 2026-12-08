const { parseArgs } = require('node:util');
const { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } = require('next/constants');
const { firebaseEnvironment } = require('./lib/firebase-environment');

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return ['api', 'admin', 'driver', 'parent', 'student'].map((route) => ({
      source: '/' + route + '/:path*',
      headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
    }));
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'api.mapbox.com' },
      { protocol: 'https', hostname: 'randomuser.me' },
    ],
  },
};

module.exports = (phase) => {
  const { emulator } = firebaseEnvironment(process.env);
  const localBuild = process.env.CAMPBUS_LOCAL_EMULATOR_BUILD;
  if (!emulator) {
    if (localBuild !== undefined) throw new Error('Emulator build setting is forbidden in production');
    return nextConfig;
  }

  if (process.env.VERCEL || process.env.NETLIFY ||
      (phase !== PHASE_DEVELOPMENT_SERVER &&
        (localBuild !== '1' || ![PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER].includes(phase)))) {
    throw new Error('Firebase emulator builds are restricted to explicit local validation');
  }

  if (phase === PHASE_PRODUCTION_SERVER) {
    const { values } = parseArgs({
      options: { hostname: { type: 'string', short: 'H' } },
      strict: false,
      allowPositionals: true,
    });
    if (values.hostname !== '127.0.0.1') {
      throw new Error('Start the emulator build with --hostname 127.0.0.1');
    }
  }

  return { ...nextConfig, distDir: '.next-emulator' };
};
