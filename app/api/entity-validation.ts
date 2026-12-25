import { ApiRequestError, requireId } from '@/lib/api-auth';
import { adminFirestore } from '@/lib/firebase-admin';

export function validateEntityFields(body: Record<string, unknown>) {
  for (const [key, value] of Object.entries(body)) {
    switch (key) {
      case 'busId':
      case 'routeId':
      case 'userId':
        if (value !== '' && value !== null) requireId(value);
        break;
      case 'number':
      case 'name':
      case 'color':
      case 'licenseNumber':
      case 'rollNo':
        if (typeof value !== 'string' || !value.trim() || value.length > 120) {
          throw new ApiRequestError(400, 'Invalid ' + key);
        }
        break;
      case 'capacity':
      case 'occupancy':
      case 'safetyScore':
      case 'totalTrips':
        if (typeof value !== 'number' || !Number.isSafeInteger(value) ||
            value < (key === 'capacity' ? 1 : 0) || (key === 'safetyScore' && value > 100)) {
          throw new ApiRequestError(400, 'Invalid ' + key);
        }
        break;
      case 'status':
        if (typeof value !== 'string' || !['idle', 'moving', 'completed'].includes(value)) {
          throw new ApiRequestError(400, 'Invalid status');
        }
        break;
    }
  }
}

export function requireAssignmentEndpoint(input: unknown, existing?: unknown) {
  if (input !== undefined && (input || null) !== (existing || null)) {
    throw new ApiRequestError(409, 'Use the assignment endpoint to update linked resources');
  }
}

export async function requireStudentBus(busId: unknown) {
  if (busId && !(await adminFirestore.collection('buses').doc(requireId(busId)).get()).exists) {
    throw new ApiRequestError(404, 'Bus not found');
  }
}

export async function requireUserRole(userId: unknown, role: 'driver' | 'student') {
  if (!userId) return;
  const profile = await adminFirestore.collection('users').doc(requireId(userId)).get();
  if (profile.get('role') !== role) throw new ApiRequestError(400, 'User account has the wrong role');
}
