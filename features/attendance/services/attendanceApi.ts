import { apiRequest } from '@/lib/api-client';
import type { AttendanceRecord } from '../types';

export async function getAttendanceRecords(): Promise<AttendanceRecord[]> {
  const { attendance } = await apiRequest<{ attendance: AttendanceRecord[] }>('/api/attendance');
  return attendance.map((record) => ({ ...record, studentName: record.studentName ?? '' }));
}

export async function createAttendanceRecord(data: {
  studentId: string;
  status: 'picked_up' | 'dropped_off';
  method: 'qr' | 'rfid' | 'manual';
  scanId: string;
  stopId?: string;
  stopName?: string;
}) {
  try {
    const result = await apiRequest<{ attendance: AttendanceRecord }>('/api/attendance', {
      method: 'POST', body: data,
    });
    return { success: true as const, attendance: result.attendance };
  } catch (error) {
    return { success: false as const, error: error instanceof Error ? error.message : 'Failed to create attendance record' };
  }
}
