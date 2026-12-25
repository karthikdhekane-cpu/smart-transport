// Loaded only by the isolated HTTP test server to inject a profile read failure.
const assert = require('node:assert/strict');
const { DocumentReference } = require('firebase-admin/firestore');

assert.equal(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, 'demo-campbus');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
const getDocument = DocumentReference.prototype.get;
DocumentReference.prototype.get = function () {
  if (process.env.CAMPBUS_TEST_OUTAGE_UID && this.path === 'users/' + process.env.CAMPBUS_TEST_OUTAGE_UID) {
    return Promise.reject(Object.assign(new Error('Synthetic profile lookup unavailable'), { code: 14 }));
  }
  return getDocument.apply(this, arguments);
};

// Verify a real emulator-issued token with the verifier's clock past its expiry.
const jwt = require(require.resolve('jsonwebtoken', { paths: [require.resolve('firebase-admin/app')] }));
const verify = jwt.verify;
jwt.verify = function (token, key, options, callback) {
  const claims = process.env.CAMPBUS_TEST_EXPIRED_UID ? jwt.decode(token) : null;
  if (claims?.sub === process.env.CAMPBUS_TEST_EXPIRED_UID && Number.isSafeInteger(claims?.exp)) {
    return verify.call(this, token, key, { ...options, clockTimestamp: claims.exp + 1 }, callback);
  }
  return verify.call(this, token, key, options, callback);
};
