import { NextRequest, NextResponse } from 'next/server';
import { ApiRequestError, apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { TripRepository } from '@/features/backend/repositories/TripRepository';

import { tripChanges } from './validation';

const repository = new TripRepository();

export async function GET(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['admin', 'driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const filters = request.nextUrl.searchParams;
    let busId = filters.has('busId') ? requireId(filters.get('busId')) : undefined;
    let driverId = filters.has('driverId') ? requireId(filters.get('driverId')) : undefined;
    if (authorization.user.role === 'driver') {
      const [assignedBus] = await assignedBusIds(authorization.user);
      if (!assignedBus || (busId && busId !== assignedBus) ||
          (driverId && driverId !== authorization.user.uid)) {
        throw new ApiRequestError(403, 'Trip access is not authorized');
      }
      busId = assignedBus;
      driverId = authorization.user.uid;
    }
    return NextResponse.json({ trips: await repository.list({ busId, driverId }) });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['admin', 'driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const body = await readApiBody(request, ['busId', 'driverId', 'routeId', 'status', 'studentCount']);
    const busId = requireId(body.busId);
    const driverId = requireId(body.driverId);
    const routeId = requireId(body.routeId);
    const status = body.status ?? 'scheduled';
    const studentCount = body.studentCount ?? 0;
    if (!['scheduled', 'active'].includes(status) || !Number.isSafeInteger(studentCount) || studentCount < 0) {
      throw new ApiRequestError(400, 'Invalid trip fields');
    }
    if (authorization.user.role === 'driver' && (driverId !== authorization.user.uid || status !== 'active')) {
      throw new ApiRequestError(403, 'Trip creation is not authorized');
    }
    const trip = await repository.startTrip({
      busId, driverId, routeId, status, studentCount,
      ...(status === 'active' ? { startTime: Date.now() } : {}),
    });
    return NextResponse.json({ trip }, { status: 201 });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PUT(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['admin']);
  if (!authorization.ok) return authorization.response;
  try {
    const body = await readApiBody(request, ['tripId', 'status', 'studentCount', 'endTime']);
    const trip = await repository.changeTrip(requireId(body.tripId), tripChanges(body));
    return NextResponse.json({ trip });
  } catch (error) {
    return apiFailure(error);
  }
}
