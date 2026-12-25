import { adminFirestore } from '@/lib/firebase-admin';
import { ApiRequestError } from '@/lib/api-auth';
import type { BaseEntity, IRepository } from '../types';

export class BaseRepository<T extends BaseEntity> implements IRepository<T> {
  constructor(protected collectionName: string) {}

  private get documents() {
    return adminFirestore.collection(this.collectionName);
  }

  async getAll(): Promise<T[]> {
    return (await this.documents.get()).docs.map((doc) => ({ ...doc.data(), id: doc.id }) as T);
  }

  async getById(id: string): Promise<T | null> {
    const doc = await this.documents.doc(id).get();
    return doc.exists ? ({ ...doc.data(), id: doc.id } as T) : null;
  }

  async create(data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>): Promise<T> {
    const ref = this.documents.doc();
    const now = Date.now();
    const record = { ...data, id: ref.id, createdAt: now, updatedAt: now } as T;
    await ref.create(record);
    return record;
  }

  async update(id: string, data: Partial<T>): Promise<T | null> {
    const ref = this.documents.doc(id);
    return adminFirestore.runTransaction(async (transaction) => {
      const doc = await transaction.get(ref);
      if (!doc.exists) return null;
      const patch = Object.fromEntries(Object.entries(data)
        .filter(([key, value]) => key !== 'createdAt' && key !== 'id' && value !== undefined));
      patch.updatedAt = Date.now();
      transaction.update(ref, patch);
      return { ...doc.data(), ...patch, id } as T;
    });
  }

  async delete(id: string): Promise<boolean> {
    const ref = this.documents.doc(id);
    return adminFirestore.runTransaction(async (transaction) => {
      const record = await transaction.get(ref);
      if (!record.exists) return false;
      if ((this.collectionName === 'buses' && (record.get('driverId') || record.get('routeId'))) ||
          (['drivers', 'routes'].includes(this.collectionName) && record.get('busId'))) {
        throw new ApiRequestError(409, 'Clear assignments before deleting this resource');
      }
      if (this.collectionName === 'buses') {
        const dependencies = await Promise.all(['drivers', 'routes', 'students'].map((name) =>
          transaction.get(adminFirestore.collection(name).where('busId', '==', id).limit(1))));
        if (dependencies.some((query) => !query.empty)) {
          throw new ApiRequestError(409, 'Clear assignments before deleting this bus');
        }
      }
      if (this.collectionName === 'trips' && record.get('status') === 'active') {
        throw new ApiRequestError(409, 'Complete or cancel the active trip before deleting it');
      }
      transaction.delete(ref);
      return true;
    });
  }

  async findByField(fieldName: keyof T, fieldValue: unknown): Promise<T[]> {
    const snapshot = await this.documents.where(String(fieldName), '==', fieldValue).get();
    return snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as T);
  }
}
