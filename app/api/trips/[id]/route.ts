import { NextRequest, NextResponse } from 'next/server';
import { ApiRequestError, apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { TripRepository } from '@/features/backend/repositories/TripRepository';
import { tripChanges } from '../validation';

const repository = new TripRepository();
type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const authorization = await authorizeRequest(request, ['admin', 'driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const trip = await repository.getById(requireId((await params).id));
    if (!trip) throw new ApiRequestError(404, 'Trip not found');
    if (authorization.user.role === 'driver') {
      const [assignedBus] = await assignedBusIds(authorization.user);
      if (trip.driverId !== authorization.user.uid || !assignedBus || assignedBus !== trip.busId) {
        throw new ApiRequestError(403, 'Trip access is not authorized');
      }
    }
    return NextResponse.json({ trip });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const authorization = await authorizeRequest(request, ['admin', 'driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const body = await readApiBody(request, ['status', 'studentCount', 'endTime']);
    const trip = await repository.changeTrip(requireId((await params).id), tripChanges(body),
      authorization.user.role === 'driver' ? authorization.user.uid : undefined);
    return NextResponse.json({ trip });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const authorization = await authorizeRequest(request, ['admin']);
  if (!authorization.ok) return authorization.response;
  try {
    const id = requireId((await params).id);
    if (!await repository.getById(id)) throw new ApiRequestError(404, 'Trip not found');
    if (!await repository.delete(id)) throw new ApiRequestError(503, 'Unable to delete trip');
    return NextResponse.json({ message: 'Trip deleted successfully' });
  } catch (error) {
    return apiFailure(error);
  }
}
