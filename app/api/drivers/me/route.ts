// Driver API - Get current driver profile

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, authorizeRequest } from '@/lib/api-auth';
import { DriverRepository } from '@/features/backend/repositories/DriverRepository';

const repository = new DriverRepository();

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['driver']);
    if (!authorization.ok) return authorization.response;

    // Driver documents use generated document IDs; Firebase UID is stored in userId.
    const driver = await repository.getByUserId(authorization.user.uid);
    
    if (!driver) {
      return NextResponse.json(
        { error: 'Driver profile not found' },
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
