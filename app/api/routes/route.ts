import { validateEntityFields, requireAssignmentEndpoint } from '../entity-validation';
// Route API - CRUD operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { RouteRepository } from '@/features/backend/repositories/RouteRepository';

const repository = new RouteRepository();

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const routes = await repository.getAll();
    
    return NextResponse.json(
      { routes },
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
    const body = await readApiBody(request, ['name', 'color', 'busId']);
    validateEntityFields(body);
    const { name, color, busId } = body;

    if (!name || !color) {
      return NextResponse.json(
        { error: 'Name and color are required' },
        { status: 400 }
      );
    }

    // Default empty stops array - UI will populate
    requireAssignmentEndpoint(busId);
    const route = await repository.create({
      name,
      color,
      stops: [],
      busId: busId || '',
    });

    return NextResponse.json(
      { route },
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
    const body = await readApiBody(request, ['routeId']);
    const { routeId } = body;

    if (!routeId) {
      return NextResponse.json(
        { error: 'Route ID is required' },
        { status: 400 }
      );
    }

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
