import { validateEntityFields, requireAssignmentEndpoint } from '../../entity-validation';
import { adminFirestore } from '@/lib/firebase-admin';
// Route API - Single route operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { RouteRepository } from '@/features/backend/repositories/RouteRepository';

const repository = new RouteRepository();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin', 'driver', 'student', 'parent']);
    if (!authorization.ok) return authorization.response;
    const routeId = requireId((await params).id);
    const route = await repository.getById(routeId);
    
    if (!route) {
      return NextResponse.json(
        { error: 'Route not found' },
        { status: 404 }
      );
    }

    if (authorization.user.role !== 'admin') {
      const assigned = await assignedBusIds(authorization.user);
      if (!route.busId || !assigned.includes(route.busId) ||
          (await adminFirestore.collection('buses').doc(route.busId).get()).get('routeId') !== routeId) {
        return NextResponse.json({ error: 'Route not found' }, { status: 404 });
      }
      const { id, name, color, busId, stops } = route;
      const safeStops = Array.isArray(stops)
        ? stops.map(({ id, name, lat, lng, scheduledTime, order }) => ({ id, name, lat, lng, scheduledTime, order }))
        : [];
      return NextResponse.json({ route: { id, name, color, busId, stops: safeStops } });
    }

    return NextResponse.json(
      { route },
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
    const routeId = requireId((await params).id);
    const body = await readApiBody(request, ['name', 'color', 'busId']);
    validateEntityFields(body);
    const { name, color, busId } = body;

    const existingRoute = await repository.getById(routeId);
    
    if (!existingRoute) {
      return NextResponse.json(
        { error: 'Route not found' },
        { status: 404 }
      );
    }

    requireAssignmentEndpoint(busId, existingRoute.busId);
    const route = await repository.update(routeId, {
      name: name || existingRoute.name,
      color: color || existingRoute.color,
    });

    if (!route) {
      return NextResponse.json(
        { error: 'Failed to update route' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { route },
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
    const routeId = requireId((await params).id);
    const success = await repository.delete(requireId(routeId));
    
    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete route' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: 'Route deleted successfully' },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}
