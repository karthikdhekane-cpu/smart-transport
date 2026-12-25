// Student Repository - Manages student data

import { BaseRepository } from './BaseRepository';
import { Student } from '../types';
import { adminFirestore } from '@/lib/firebase-admin';
import { safeStops } from '@/lib/live-eta';
import { ApiRequestError, validId } from '@/lib/api-auth';

export class StudentRepository extends BaseRepository<Student> {
  constructor() { super('students'); }
  async updateAssignment(id: string, changes: { rollNo?: string; busId?: string | null; pickupStopId?: string | null; pickupRouteId?:string|null }): Promise<Student | null> {
    return adminFirestore.runTransaction(async tx => {
      const ref = adminFirestore.collection('students').doc(id);
      const record = await tx.get(ref);
      if (!record.exists) return null;
      const before = record.get('busId') || null;
      const after = changes.busId === undefined ? before : changes.busId || null;
      const oldStop=record.get('pickupStopId')||null, oldRoute=record.get('pickupRouteId')||null;
      let nextStop=before===after?oldStop:null, nextRoute=before===after?oldRoute:null;
      if(changes.pickupStopId!==undefined){
        nextStop=changes.pickupStopId; nextRoute=nextStop?changes.pickupRouteId:null;
      }
      if (before !== after || changes.pickupStopId!==undefined) {
        const ids = Array.from(new Set([before, after].filter(validId)));
        const bus=after?await tx.get(adminFirestore.collection('buses').doc(after)):null;
        if(after&&!bus?.exists)throw new ApiRequestError(404,'Bus not found');
        if(nextStop){
          if(!bus||!validId(nextStop)||!validId(nextRoute)||bus.get('routeId')!==nextRoute)
            throw new ApiRequestError(409,'Pickup stop must belong to the assigned bus route');
          const route=await tx.get(adminFirestore.collection('routes').doc(nextRoute));
          if(!route.exists||route.get('busId')!==after||!safeStops(route.get('stops')).some(stop=>stop.id===nextStop))
            throw new ApiRequestError(409,'Pickup stop must belong to the assigned bus route');
        }
        if(before!==after||oldStop!==nextStop||oldRoute!==nextRoute){
          for(const busId of ids){
            const active=await tx.get(adminFirestore.collection('trips').where('busId','==',busId).where('status','==','active').limit(1));
            if(!active.empty)throw new ApiRequestError(409,'Complete active trips before changing student assignments');
          }
        }
      }
      const patch = { ...(changes.rollNo !== undefined ? {rollNo: changes.rollNo} : {}),
        ...(changes.busId !== undefined ? {busId: after} : {}),
        ...(before!==after||changes.pickupStopId!==undefined?{pickupStopId:nextStop,pickupRouteId:nextRoute}:{}), updatedAt: Date.now() };
      tx.update(ref, patch);
      return { ...record.data(), ...patch, id } as Student;
    });
  }
  async getByBus(busId: string): Promise<Student[]> {
    return this.findByField('busId', busId);
  }
}
