import { requireUserRole, validateEntityFields, requireStudentBus } from '../entity-validation';
// Student API - CRUD operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { StudentRepository } from '@/features/backend/repositories/StudentRepository';

const repository = new StudentRepository();

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin', 'driver']);
    if (!authorization.ok) return authorization.response;
    let students;
    if (authorization.user.role === 'driver') {
      const [busId] = await assignedBusIds(authorization.user);
      if (!busId) return NextResponse.json({ error: 'Driver is not assigned to a bus' }, { status: 403 });
      students = (await repository.getByBus(busId)).map(({ id, name, rollNo, busId }) => ({ id, name, rollNo, busId }));
    } else {
      students = await repository.getAll();
    }

    return NextResponse.json(
      { students },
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
    const body = await readApiBody(request, ['rollNo', 'busId', 'userId', 'name']);
    validateEntityFields(body);
    const { rollNo, busId, userId, name } = body;

    if (!rollNo) {
      return NextResponse.json(
        { error: 'Roll number is required' },
        { status: 400 }
      );
    }

    await requireStudentBus(busId);
    await requireUserRole(userId, 'student');
    const student = await repository.create({
      userId: userId || '',
      name: name || 'Unknown Student',
      rollNo,
      busId: busId || '',
    });

    return NextResponse.json(
      { student },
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
    const body = await readApiBody(request, ['studentId']);
    const { studentId } = body;

    if (!studentId) {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      );
    }

    const success = await repository.delete(requireId(studentId));
    
    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete student' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: 'Student deleted successfully' },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}
