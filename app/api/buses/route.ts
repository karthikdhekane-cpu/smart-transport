import { validateEntityFields, requireAssignmentEndpoint } from '../entity-validation';
// Bus API - CRUD operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { BusRepository } from '@/features/backend/repositories/BusRepository';

const repository = new BusRepository();

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const buses = await repository.getAll();
    
    return NextResponse.json(
      { buses },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const body = await readApiBody(request, ['number', 'capacity', 'status', 'occupancy', 'routeId']);
    validateEntityFields(body);
    const { number, capacity, status, occupancy, routeId } = body;

    if (!number || !capacity) {
      return NextResponse.json(
        { error: 'Number and capacity are required' },
        { status: 400 }
      );
    }

    requireAssignmentEndpoint(routeId);
    const bus = await repository.create({
      number,
      capacity,
      status: status || 'idle',
      occupancy: occupancy || 0,
      routeId: routeId || '',
    });

    return NextResponse.json(
      { bus },
      { status: 201 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const body = await readApiBody(request, ['busId']);
    const { busId } = body;

    if (!busId) {
      return NextResponse.json(
        { error: 'Bus ID is required' },
        { status: 400 }
      );
    }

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
