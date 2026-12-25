// Mock Attendance Data

import { AttendanceRecord, AttendanceStatus, AttendanceType } from '../types/index';

export const mockAttendanceRecords: AttendanceRecord[] = [
  {
    id: 'ATT-001',
    studentId: 'S001',
    studentName: 'Demo Student 09',
    rollNo: 'DEMO-ROLL-01',
    busId: 'BUS-01',
    tripId: 'TRIP-001',
    stopId: 'stop-a1',
    stopName: 'Gandhipuram Bus Stand',
    timestamp: Date.now() - 7200000, // 2 hours ago
    status: 'picked_up',
    scannedBy: 'rfid',
    scanId: 'RFID-S001-001',
  },
  {
    id: 'ATT-002',
    studentId: 'S002',
    studentName: 'Demo Student 03',
    rollNo: 'DEMO-ROLL-02',
    busId: 'BUS-01',
    tripId: 'TRIP-001',
    stopId: 'stop-a2',
    stopName: 'Town Hall',
    timestamp: Date.now() - 7000000,
    status: 'picked_up',
    scannedBy: 'rfid',
    scanId: 'RFID-S002-001',
  },
  {
    id: 'ATT-003',
    studentId: 'S001',
    studentName: 'Demo Student 09',
    rollNo: 'DEMO-ROLL-01',
    busId: 'BUS-01',
    tripId: 'TRIP-001',
    stopId: 'stop-a5',
    stopName: 'College Main Gate',
    timestamp: Date.now() - 3600000, // 1 hour ago
    status: 'dropped_off',
    scannedBy: 'qr',
    scanId: 'QR-S001-001',
  },
  {
    id: 'ATT-004',
    studentId: 'S003',
    studentName: 'Demo Student 05',
    rollNo: 'DEMO-ROLL-03',
    busId: 'BUS-02',
    tripId: 'TRIP-002',
    stopId: 'stop-b1',
    stopName: 'RS Puram',
    timestamp: Date.now() - 5400000,
    status: 'picked_up',
    scannedBy: 'manual',
    scanId: 'MANUAL-S003-001',
  },
  {
    id: 'ATT-005',
    studentId: 'S004',
    studentName: 'Demo Student 11',
    rollNo: 'DEMO-ROLL-04',
    busId: 'BUS-02',
    tripId: 'TRIP-002',
    stopId: 'stop-b3',
    stopName: 'College Main Gate',
    timestamp: Date.now() - 1800000,
    status: 'dropped_off',
    scannedBy: 'rfid',
    scanId: 'RFID-S004-001',
  },
  {
    id: 'ATT-006',
    studentId: 'S005',
    studentName: 'Demo Student 14',
    rollNo: 'DEMO-ROLL-05',
    busId: 'BUS-03',
    tripId: 'TRIP-003',
    stopId: 'stop-c2',
    stopName: 'Peelamedu Junction',
    timestamp: Date.now() - 4200000,
    status: 'picked_up',
    scannedBy: 'qr',
    scanId: 'QR-S005-001',
  },
];

// Helper function to generate unique scan IDs
export const generateScanId = (studentId: string, type: AttendanceType, stopId?: string): string => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substr(2, 9);
  const stopSuffix = stopId ? `-${stopId}` : '';
  return `${type.toUpperCase()}-${studentId}-${timestamp}${stopSuffix}`;
};

// Helper to simulate student data
export const getStudentByRollNo = (rollNo: string) => {
  const students: Record<string, { id: string; name: string; rollNo: string; busId: string; stop: string }> = {
    'DEMO-ROLL-01': { id: 'S001', name: 'Demo Student 09', rollNo: 'DEMO-ROLL-01', busId: 'BUS-01', stop: 'Town Hall' },
    'DEMO-ROLL-02': { id: 'S002', name: 'Demo Student 03', rollNo: 'DEMO-ROLL-02', busId: 'BUS-01', stop: 'Gandhipuram Bus Stand' },
    'DEMO-ROLL-03': { id: 'S003', name: 'Demo Student 05', rollNo: 'DEMO-ROLL-03', busId: 'BUS-02', stop: 'RS Puram' },
    'DEMO-ROLL-04': { id: 'S004', name: 'Demo Student 11', rollNo: 'DEMO-ROLL-04', busId: 'BUS-02', stop: 'Race Course' },
    'DEMO-ROLL-05': { id: 'S005', name: 'Demo Student 14', rollNo: 'DEMO-ROLL-05', busId: 'BUS-03', stop: 'Peelamedu Junction' },
  };
  return students[rollNo];
};
