import { validateEntityFields, requireStudentBus } from '../../entity-validation';
// Student API - Single student operations

import { NextRequest, NextResponse } from 'next/server';
import { apiFailure, assignedBusIds, authorizeRequest, linkedStudentIds, readApiBody, requireId } from '@/lib/api-auth';
import { StudentRepository } from '@/features/backend/repositories/StudentRepository';

const repository = new StudentRepository();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const authorization = await authorizeRequest(request, ['admin', 'driver', 'parent', 'student']);
    if (!authorization.ok) return authorization.response;
    const studentId = requireId((await params).id);
    const student = await repository.getById(studentId);
    
    if (!student) {
      return NextResponse.json(
        { error: 'Student not found' },
        { status: 404 }
      );
    }

    const { user } = authorization;
    const permitted = user.role === 'admin'
      || (user.role === 'student' && student.userId === user.uid)
      || (user.role === 'parent' && (await linkedStudentIds(user)).includes(studentId))
      || (user.role === 'driver' && (await assignedBusIds(user)).includes(student.busId));
    if (!permitted) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    if (user.role !== 'admin') {
      const { id, name, rollNo, busId } = student;
      return NextResponse.json({ student: { id, name, rollNo, busId } });
    }

    return NextResponse.json(
      { student },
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
    const studentId = requireId((await params).id);
    const body = await readApiBody(request, ['rollNo', 'busId']);
    validateEntityFields(body);
    const { rollNo, busId } = body;

    const existingStudent = await repository.getById(studentId);
    
    if (!existingStudent) {
      return NextResponse.json(
        { error: 'Student not found' },
        { status: 404 }
      );
    }

    await requireStudentBus(busId);
    const student = await repository.update(studentId, {
      rollNo: rollNo || existingStudent.rollNo,
      busId: busId !== undefined ? busId : existingStudent.busId,
    });

    if (!student) {
      return NextResponse.json(
        { error: 'Failed to update student' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { student },
      { status: 200 }
    );
  } catch (error: any) {
    return apiFailure(error);
  }
}
