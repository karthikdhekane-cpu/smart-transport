import { NextRequest, NextResponse } from 'next/server';
import { ApiRequestError, apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { AssignmentService } from '@/features/backend/services/AssignmentService';

const service = new AssignmentService();

async function change(request: NextRequest, clearing: boolean) {
  const authorization = await authorizeRequest(request, ['admin']);
  if (!authorization.ok) return authorization.response;
  try {
    const body = await readApiBody(request, ['busId', 'driverId', 'routeId']);
    const busId = requireId(body.busId);
    const driverId = body.driverId === undefined ? undefined : requireId(body.driverId);
    const routeId = body.routeId === undefined ? undefined : requireId(body.routeId);
    if (!driverId && !routeId) throw new ApiRequestError(400, 'Assignment resource required');
    await service.updateBusLinks(busId, { driverId, routeId }, clearing);
    return NextResponse.json({ message: clearing ? 'Assignment cleared successfully' : 'Assignment successful' });
  } catch (error) {
    return apiFailure(error);
  }
}

export function POST(request: NextRequest) { return change(request, false); }
export function DELETE(request: NextRequest) { return change(request, true); }
