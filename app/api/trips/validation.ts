import { ApiRequestError } from '@/lib/api-auth';

export function tripChanges(body: Record<string, any>) {
  const { status, studentCount } = body;
  if ((status !== undefined && !['scheduled', 'active', 'completed', 'cancelled'].includes(status)) ||
      (studentCount !== undefined && (!Number.isSafeInteger(studentCount) || studentCount < 0)) ||
      (body.endTime !== undefined && !Number.isSafeInteger(body.endTime))) {
    throw new ApiRequestError(400, 'Invalid trip fields');
  }
  return { ...(status === undefined ? {} : { status }), ...(studentCount === undefined ? {} : { studentCount }) };
}
