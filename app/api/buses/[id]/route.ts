import { validateEntityFields, requireAssignmentEndpoint } from '../../entity-validation';
// Bus API - Single bus operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { BusRepository } from '@/features/backend/repositories/BusRepository';

const repository = new BusRepository();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin', 'driver', 'student', 'parent']);
    if (!authorization.ok) return authorization.response;
    const busId = requireId((await params).id);
    const bus = await repository.getById(busId);
    
    if (!bus) {
      return NextResponse.json(
        { error: 'Bus not found' },
        { status: 404 }
      );
    }

    if (authorization.user.role !== 'admin') {
      if (!(await assignedBusIds(authorization.user)).includes(busId)) {
        return NextResponse.json({ error: 'Bus not found' }, { status: 404 });
      }
      const { id, number, routeId, capacity, occupancy, status } = bus;
      return NextResponse.json({ bus: { id, number, routeId, capacity, occupancy, status } });
    }

    return NextResponse.json(
      { bus },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const busId = requireId((await params).id);
    const body = await readApiBody(request, ['number', 'capacity', 'status', 'occupancy', 'routeId']);
    validateEntityFields(body);
    const { number, capacity, status, occupancy, routeId } = body;

    const existingBus = await repository.getById(busId);
    
    if (!existingBus) {
      return NextResponse.json(
        { error: 'Bus not found' },
        { status: 404 }
      );
    }

    requireAssignmentEndpoint(routeId, existingBus.routeId);
    const bus = await repository.update(busId, {
      number: number || existingBus.number,
      capacity: capacity !== undefined ? capacity : existingBus.capacity,
      status: status !== undefined ? status : existingBus.status,
      occupancy: occupancy !== undefined ? occupancy : existingBus.occupancy,
    });

    if (!bus) {
      return NextResponse.json(
        { error: 'Failed to update bus' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { bus },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const busId = requireId((await params).id);
    const success = await repository.delete(requireId(busId));
    
    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete bus' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: 'Bus deleted successfully' },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}
