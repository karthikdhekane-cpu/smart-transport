import { adminFirestore } from '@/lib/firebase-admin';
import { ApiRequestError, validId } from '@/lib/api-auth';
// Assignment Service - Business logic for atomic assignment operations

import { BusRepository } from '../repositories/BusRepository';
import { DriverRepository } from '../repositories/DriverRepository';
import { RouteRepository } from '../repositories/RouteRepository';
import { Bus, Driver, Route } from '../types';

export class AssignmentService {
  private busRepository = new BusRepository();
  private driverRepository = new DriverRepository();
  private routeRepository = new RouteRepository();

  async updateBusLinks(busId: string, links: { driverId?: string; routeId?: string }, clearing: boolean, inferDriver = false) {
    const ref = adminFirestore.collection('buses').doc(busId);
    await adminFirestore.runTransaction(async (transaction) => {
      const bus = await transaction.get(ref);
      if (!bus.exists) throw new ApiRequestError(404, 'Bus not found');
      const driverId = inferDriver ? bus.get('driverId') : links.driverId;
      if (inferDriver && !validId(driverId)) throw new ApiRequestError(409, 'Bus has no driver assignment');
      const requested = [
        { field: 'driverId', collection: 'drivers', id: driverId },
        { field: 'routeId', collection: 'routes', id: links.routeId },
      ].filter((link) => link.id !== undefined);
      const records = await Promise.all(requested.map(async (link) => ({
        ...link, record: await transaction.get(adminFirestore.collection(link.collection).doc(link.id!)),
      })));
      const active = await transaction.get(adminFirestore.collection('trips')
        .where('busId', '==', busId).where('status', '==', 'active').limit(1));
      const routeChanging=records.some(link=>link.field==='routeId'&&(clearing||bus.get('routeId')!==link.id||link.record.get('busId')!==busId));
      const affected=routeChanging?await transaction.get(adminFirestore.collection('students').where('busId','==',busId).limit(451)):null;
      if(affected&&affected.size>450)throw new ApiRequestError(409,'Too many assigned students; clear student assignments first');
      const patch: Record<string, string | number | null> = { updatedAt: Date.now() };
      for (const link of records) {
        if (!link.record.exists) throw new ApiRequestError(404, 'Assignment resource not found');
        const busLink = bus.get(link.field) || null;
        const reverse = link.record.get('busId') || null;
        if (clearing ? busLink !== link.id || reverse !== busId :
          (busLink !== null && busLink !== link.id) || (reverse !== null && reverse !== busId)) {
          throw new ApiRequestError(409, 'Conflicting assignment');
        }
        if (!active.empty && (clearing || busLink !== link.id || reverse !== busId)) {
          throw new ApiRequestError(409, 'Complete the active trip before changing assignments');
        }
        patch[link.field] = clearing ? null : link.id!;
        transaction.update(link.record.ref, { busId: clearing ? null : busId, updatedAt: patch.updatedAt });
      }
      for(const student of affected?.docs??[])if(student.get('pickupStopId')||student.get('pickupRouteId'))transaction.update(student.ref,{pickupStopId:null,pickupRouteId:null,updatedAt:patch.updatedAt});
      transaction.update(ref, patch);
    });
  }

  // Assign driver to bus atomically
  async assignDriverToBus(driverId: string, busId: string): Promise<boolean> {
    return this.busRepository.assignDriverToBus(busId, driverId);
  }

  // Clear driver assignment from bus
  async clearDriverAssignment(busId: string): Promise<boolean> {
    return this.busRepository.assignDriverToBus(busId, null);
  }

  // Assign bus to route atomically
  async assignBusToRoute(busId: string, routeId: string): Promise<boolean> {
    return this.routeRepository.assignBus(routeId, busId);
  }

  // Clear bus assignment from route
  async clearBusAssignment(busId: string): Promise<boolean> {
    return this.routeRepository.assignBus(busId, null);
  }

  // Assign route to bus atomically (alias for assignBusToRoute)
  async assignRouteToBus(routeId: string, busId: string): Promise<boolean> {
    return this.routeRepository.assignBus(routeId, busId);
  }

  // Get all assignments for a bus
  async getBusAssignments(busId: string): Promise<{
    bus: Bus | null;
    driver: Driver | null;
    route: Route | null;
  }> {
    const bus = await this.busRepository.getById(busId);
    let driver: Driver | null = null;
    let route: Route | null = null;

    // Find driver by busId (since Driver has busId, not Bus has driverId)
    const drivers = await this.driverRepository.getAll();
    driver = drivers.find(d => d.busId === busId) || null;

    if (bus?.routeId) {
      route = await this.routeRepository.getById(bus.routeId);
    }

    return { bus, driver, route };
  }

  // Get all assignments for a driver
  async getDriverAssignments(driverId: string): Promise<{
    driver: Driver | null;
    bus: Bus | null;
  }> {
    const driver = await this.driverRepository.getById(driverId);
    let bus: Bus | null = null;

    if (driver?.busId) {
      bus = await this.busRepository.getById(driver.busId);
    }

    return { driver, bus };
  }

  // Get all assignments for a route
  async getRouteAssignments(routeId: string): Promise<{
    route: Route | null;
    bus: Bus | null;
  }> {
    const route = await this.routeRepository.getById(routeId);
    let bus: Bus | null = null;

    if (route?.busId) {
      bus = await this.busRepository.getById(route.busId);
    }

    return { route, bus };
  }
}
