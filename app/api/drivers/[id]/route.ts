import { validateEntityFields, requireAssignmentEndpoint } from '../../entity-validation';
// Driver API - Single driver operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { DriverRepository } from '@/features/backend/repositories/DriverRepository';

const repository = new DriverRepository();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const driverId = requireId((await params).id);
    const driver = await repository.getById(driverId);
    
    if (!driver) {
      return NextResponse.json(
        { error: 'Driver not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { driver },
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
    const driverId = requireId((await params).id);
    const body = await readApiBody(request, ['licenseNumber', 'safetyScore', 'busId']);
    validateEntityFields(body);
    const { licenseNumber, safetyScore, busId } = body;

    const existingDriver = await repository.getById(driverId);
    
    if (!existingDriver) {
      return NextResponse.json(
        { error: 'Driver not found' },
        { status: 404 }
      );
    }

    requireAssignmentEndpoint(busId, existingDriver.busId);
    const driver = await repository.update(driverId, {
      licenseNumber: licenseNumber || existingDriver.licenseNumber,
      safetyScore: safetyScore !== undefined ? safetyScore : existingDriver.safetyScore,
    });

    if (!driver) {
      return NextResponse.json(
        { error: 'Failed to update driver' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { driver },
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
    const driverId = requireId((await params).id);
    const success = await repository.delete(requireId(driverId));
    
    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete driver' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: 'Driver deleted successfully' },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}
