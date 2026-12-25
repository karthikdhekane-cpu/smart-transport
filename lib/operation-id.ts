/** Web Crypto random bytes work even when randomUUID is unavailable on an insecure LAN origin. */
export function newOperationId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
}
