import { requireUserRole, validateEntityFields } from '../entity-validation';
// Driver API - CRUD operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { DriverRepository } from '@/features/backend/repositories/DriverRepository';

const repository = new DriverRepository();

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin']);
    if (!authorization.ok) return authorization.response;
    const drivers = await repository.getAll();
    
    return NextResponse.json(
      { drivers },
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
    const body = await readApiBody(request, ['licenseNumber', 'safetyScore', 'userId', 'totalTrips']);
    validateEntityFields(body);
    const { licenseNumber, safetyScore, userId, totalTrips } = body;

    if (!licenseNumber) {
      return NextResponse.json(
        { error: 'License number is required' },
        { status: 400 }
      );
    }

    await requireUserRole(userId, 'driver');
    const driver = await repository.create({
      userId: userId || '',
      licenseNumber,
      safetyScore: safetyScore || 0,
      totalTrips: totalTrips || 0,
    });

    return NextResponse.json(
      { driver },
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
    const body = await readApiBody(request, ['driverId']);
    const { driverId } = body;

    if (!driverId) {
      return NextResponse.json(
        { error: 'Driver ID is required' },
        { status: 400 }
      );
    }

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
