import type { Transaction } from 'firebase-admin/firestore';
import { adminFirestore } from '@/lib/firebase-admin';
import { ApiRequestError } from '@/lib/api-auth';
import { BaseRepository } from './BaseRepository';
import type { Trip } from '../types';

const transitions: Record<Trip['status'], readonly Trip['status'][]> = {
  scheduled: ['active', 'cancelled'],
  active: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export class TripRepository extends BaseRepository<Trip> {
  constructor() { super('trips'); }

  async getActiveForBus(busId: string) {
    return (await this.getForBus(busId)).find((trip) => trip.status === 'active') ?? null;
  }

  async getForBus(busId: string) {
    return this.list({ busId });
  }

  async list(filters: { busId?: string; driverId?: string }) {
    let query: FirebaseFirestore.Query = adminFirestore.collection('trips');
    if (filters.busId) query = query.where('busId', '==', filters.busId);
    if (filters.driverId) query = query.where('driverId', '==', filters.driverId);
    return (await query.get()).docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Trip)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  private async requireAssignment(transaction: Transaction, trip: Pick<Trip, 'busId' | 'routeId' | 'driverId'>) {
    const bus = await transaction.get(adminFirestore.collection('buses').doc(trip.busId));
    const internalDriverId = bus.get('driverId');
    if (!bus.exists || typeof internalDriverId !== 'string' || bus.get('routeId') !== trip.routeId) {
      throw new ApiRequestError(403, 'Trip assignment is not authorized');
    }
    const [driver, route] = await Promise.all([
      transaction.get(adminFirestore.collection('drivers').doc(internalDriverId)),
      transaction.get(adminFirestore.collection('routes').doc(trip.routeId)),
    ]);
    if (driver.get('userId') !== trip.driverId || driver.get('busId') !== trip.busId ||
        route.get('busId') !== trip.busId) {
      throw new ApiRequestError(403, 'Trip assignment is not authorized');
    }
  }

  private async requireNoActiveTrip(transaction: Transaction, trip: Pick<Trip, 'busId' | 'driverId'>) {
    const active = adminFirestore.collection('trips').where('status', '==', 'active');
    const [bus, driver] = await Promise.all([
      transaction.get(active.where('busId', '==', trip.busId).limit(1)),
      transaction.get(active.where('driverId', '==', trip.driverId).limit(1)),
    ]);
    if (!bus.empty || !driver.empty) throw new ApiRequestError(409, 'An active trip already exists');
  }

  async startTrip(data: Omit<Trip, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trip> {
    const ref = adminFirestore.collection('trips').doc();
    return adminFirestore.runTransaction(async (transaction) => {
      await this.requireAssignment(transaction, data);
      if (data.status === 'active') await this.requireNoActiveTrip(transaction, data);
      const now = Date.now();
      const trip = { ...data, id: ref.id, createdAt: now, updatedAt: now };
      transaction.create(ref, trip);
      return trip;
    });
  }

  async changeTrip(id: string, changes: Pick<Partial<Trip>, 'status' | 'studentCount'>, driverUid?: string) {
    const ref = adminFirestore.collection('trips').doc(id);
    return adminFirestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new ApiRequestError(404, 'Trip not found');
      const trip = { ...snapshot.data(), id } as Trip;
      if (driverUid) {
        if (trip.driverId !== driverUid || changes.status !== 'completed' || changes.studentCount !== undefined) {
          throw new ApiRequestError(403, 'Trip modification is not authorized');
        }
        await this.requireAssignment(transaction, trip);
      }
      const status = changes.status ?? trip.status;
      if (status !== trip.status && !transitions[trip.status]?.includes(status)) {
        throw new ApiRequestError(409, 'Invalid trip-state transition');
      }
      const now = Date.now();
      if (status === 'active' && trip.status !== 'active') {
        await this.requireAssignment(transaction, trip);
        await this.requireNoActiveTrip(transaction, trip);
      }
      const patch = {
        ...changes, updatedAt: now,
        ...(status === 'active' && trip.status !== 'active' ? { startTime: now } : {}),
        ...(status === 'completed' && trip.status !== 'completed' ? { endTime: now } : {}),
      };
      transaction.update(ref, patch);
      return { ...trip, ...patch };
    });
  }

  async completeTrip(tripId: string) {
    return this.changeTrip(tripId, { status: 'completed' });
  }
}
