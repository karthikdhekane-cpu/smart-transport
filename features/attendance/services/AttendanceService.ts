// Attendance Service - Centralized attendance tracking
// Uses the /api/attendance endpoint for all persistence (Firestore-backed)

import { apiRequest, studentApi } from '@/lib/api-client';
import { getAttendanceRecords } from './attendanceApi';
import { IAttendanceService, AttendanceRecord } from '../types/index';

class AttendanceService implements IAttendanceService {
  async getAllAttendanceRecords(): Promise<AttendanceRecord[]> {
    return getAttendanceRecords();
  }

  async getAttendanceByBus(busId: string): Promise<AttendanceRecord[]> {
    const all = await this.getAllAttendanceRecords();
    return all.filter(r => r.busId === busId);
  }

  async getAttendanceByStudent(studentId: string): Promise<AttendanceRecord[]> {
    const all = await this.getAllAttendanceRecords();
    return all.filter(r => r.studentId === studentId);
  }

  async getAttendanceByTrip(tripId: string): Promise<AttendanceRecord[]> {
    const all = await this.getAllAttendanceRecords();
    return all.filter(r => r.tripId === tripId);
  }

  async createAttendanceRecord(record: Omit<AttendanceRecord, 'id' | 'timestamp'>): Promise<string> {
    const { attendance } = await apiRequest<{ attendance: AttendanceRecord }>('/api/attendance', {
      method: 'POST',
      body: {
        studentId: record.studentId,
        status: record.status,
        method: record.scannedBy,
        scanId: record.scanId,
        stopId: record.stopId,
        stopName: record.stopName,
      },
    });
    return attendance.id;
  }

  checkDuplicateScan(scanId: string): boolean {
    // This check happens server-side in the API
    // For local UI feedback, we return false (let server handle it)
    return false;
  }

  private async submitScan(studentId: string, method: 'qr' | 'rfid', stopId?: string) {
    const { trip } = await apiRequest<{ trip?: { id: string } }>('/api/attendance');
    if (!trip?.id) throw new Error('An authorized active trip is required');
    const event = JSON.stringify([trip.id, studentId, method, stopId ?? '', 'picked_up']);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(event));
    const scanId = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const { attendance } = await apiRequest<{ attendance: AttendanceRecord }>('/api/attendance', {
      method: 'POST', body: { studentId, tripId:trip.id, status: 'picked_up', method, scanId, stopId },
    });
    return { success: true, message: 'Pickup recorded', recordId: attendance.id };
  }

  async processQRScan(data: string) {
    const match = /^ATTENDANCE:([A-Za-z0-9_-]{1,128}):([A-Za-z0-9_-]{1,128})$/.exec(data);
    if (!match) return { success: false, message: 'Invalid QR format' };
    try {
      return await this.submitScan(match[1], 'qr', match[2]);
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'QR scan failed' };
    }
  }

  async processRFIDScan(tagId: string) {
    const match = /^RFID:([A-Za-z0-9_-]{1,120})$/.exec(tagId);
    if (!match) return { success: false, message: 'Invalid RFID format' };
    try {
      const { students } = await studentApi.getAll();
      const matches = students.filter((student) => student.rollNo === match[1]);
      if (matches.length !== 1) return { success: false, message: 'RFID tag has no unique assigned student' };
      return await this.submitScan(matches[0].id, 'rfid');
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'RFID scan failed' };
    }
  }

  // === Mock Data Helpers (legacy - should not be used) ===

  getMockAttendanceRecords(): AttendanceRecord[] {
    return [];
  }

  // Cleanup
  cleanup(): void {
    // No-op - server-side only
  }
}

// Export singleton instance
let attendanceServiceInstance: AttendanceService | null = null;

export const attendanceService = (() => {
  if (!attendanceServiceInstance) {
    attendanceServiceInstance = new AttendanceService();
  }
  return attendanceServiceInstance;
})();
