// Demonstration fixtures. Contact labels are non-dialable.
// Mock Student and Passenger Data

// Mock students assigned to buses
export interface Student {
  id: string;
  name: string;
  rollNo: string;
  busId: string;
  stopId: string;
  stopName: string;
  phone: string;
  parentName: string;
  parentPhone: string;
  boardingTime: string;
}

export const mockStudents: Student[] = [
  { id: 'S001', name: 'Demo Student 09', rollNo: 'DEMO-ROLL-01', busId: 'BUS-01', stopId: 'stop-a2', stopName: 'Town Hall', phone: 'Demo contact (no number)', parentName: 'Demo Parent 07', parentPhone: 'Demo contact (no number)', boardingTime: '7:05 AM' },
  { id: 'S002', name: 'Demo Student 03', rollNo: 'DEMO-ROLL-02', busId: 'BUS-01', stopId: 'stop-a1', stopName: 'Gandhipuram Bus Stand', phone: 'Demo contact (no number)', parentName: 'Demo Parent 11', parentPhone: 'Demo contact (no number)', boardingTime: '7:00 AM' },
  { id: 'S003', name: 'Demo Student 05', rollNo: 'DEMO-ROLL-03', busId: 'BUS-02', stopId: 'stop-b1', stopName: 'RS Puram', phone: 'Demo contact (no number)', parentName: 'Demo Parent 15', parentPhone: 'Demo contact (no number)', boardingTime: '6:45 AM' },
  { id: 'S004', name: 'Demo Student 11', rollNo: 'DEMO-ROLL-04', busId: 'BUS-02', stopId: 'stop-b2', stopName: 'Race Course', phone: 'Demo contact (no number)', parentName: 'Demo Parent 10', parentPhone: 'Demo contact (no number)', boardingTime: '6:55 AM' },
  { id: 'S005', name: 'Demo Student 14', rollNo: 'DEMO-ROLL-05', busId: 'BUS-03', stopId: 'stop-c3', stopName: 'Tiruchi Road', phone: 'Demo contact (no number)', parentName: 'Demo Parent 02', parentPhone: 'Demo contact (no number)', boardingTime: '7:30 AM' },
  { id: 'S006', name: 'Demo Student 15', rollNo: 'DEMO-ROLL-06', busId: 'BUS-04', stopId: 'stop-d2', stopName: 'Singanallur Police Station', phone: 'Demo contact (no number)', parentName: 'Demo Parent 04', parentPhone: 'Demo contact (no number)', boardingTime: '7:10 AM' },
  { id: 'S007', name: 'Demo Student 02', rollNo: 'DEMO-ROLL-07', busId: 'BUS-04', stopId: 'stop-d3', stopName: 'Six Feet Road', phone: 'Demo contact (no number)', parentName: 'Demo Parent 09', parentPhone: 'Demo contact (no number)', boardingTime: '7:15 AM' },
  { id: 'S008', name: 'Demo Student 12', rollNo: 'DEMO-ROLL-08', busId: 'BUS-01', stopId: 'stop-a3', stopName: 'Peelamedu Junction', phone: 'Demo contact (no number)', parentName: 'Demo Parent 03', parentPhone: 'Demo contact (no number)', boardingTime: '7:15 AM' },
  { id: 'S009', name: 'Demo Student 10', rollNo: 'DEMO-ROLL-09', busId: 'BUS-02', stopId: 'stop-b3', stopName: 'Coimbatore Junction', phone: 'Demo contact (no number)', parentName: 'Demo Parent 12', parentPhone: 'Demo contact (no number)', boardingTime: '7:05 AM' },
  { id: 'S010', name: 'Demo Student 01', rollNo: 'DEMO-ROLL-10', busId: 'BUS-03', stopId: 'stop-c2', stopName: 'Coimbatore Medical College', phone: 'Demo contact (no number)', parentName: 'Demo Parent 06', parentPhone: 'Demo contact (no number)', boardingTime: '7:20 AM' },
  { id: 'S011', name: 'Demo Student 08', rollNo: 'DEMO-ROLL-11', busId: 'BUS-04', stopId: 'stop-d4', stopName: 'Chinnavedampatti', phone: 'Demo contact (no number)', parentName: 'Demo Parent 13', parentPhone: 'Demo contact (no number)', boardingTime: '7:20 AM' },
  { id: 'S012', name: 'Demo Student 06', rollNo: 'DEMO-ROLL-12', busId: 'BUS-01', stopId: 'stop-a4', stopName: 'Avinashi Road', phone: 'Demo contact (no number)', parentName: 'Demo Parent 14', parentPhone: 'Demo contact (no number)', boardingTime: '7:22 AM' },
  { id: 'S013', name: 'Demo Student 04', rollNo: 'DEMO-ROLL-13', busId: 'BUS-02', stopId: 'stop-b4', stopName: 'Gandhipuram', phone: 'Demo contact (no number)', parentName: 'Demo Parent 08', parentPhone: 'Demo contact (no number)', boardingTime: '7:18 AM' },
  { id: 'S014', name: 'Demo Student 13', rollNo: 'DEMO-ROLL-14', busId: 'BUS-03', stopId: 'stop-c4', stopName: 'Hosur Road', phone: 'Demo contact (no number)', parentName: 'Demo Parent 05', parentPhone: 'Demo contact (no number)', boardingTime: '7:40 AM' },
  { id: 'S015', name: 'Demo Student 07', rollNo: 'DEMO-ROLL-15', busId: 'BUS-04', stopId: 'stop-d5', stopName: 'College Main Gate', phone: 'Demo contact (no number)', parentName: 'Demo Parent 01', parentPhone: 'Demo contact (no number)', boardingTime: '7:28 AM' },
];

// Get students by bus ID
export const getStudentsByBus = (busId: string): Student[] => 
  mockStudents.filter(s => s.busId === busId);

// Get students by stop ID
export const getStudentsByStop = (stopId: string): Student[] => 
  mockStudents.filter(s => s.stopId === stopId);

// Student count by bus
export const getStudentCountByBus = (): Record<string, number> => {
  const counts: Record<string, number> = {};
  mockStudents.forEach(s => {
    counts[s.busId] = (counts[s.busId] || 0) + 1;
  });
  return counts;
};

// Student count by stop
export const getStudentCountByStop = (): Record<string, number> => {
  const counts: Record<string, number> = {};
  mockStudents.forEach(s => {
    counts[s.stopId] = (counts[s.stopId] || 0) + 1;
  });
  return counts;
};

// Get boarding students at a stop
export interface BoardingStudent {
  student: Student;
  boardingTime: string;
  status: 'boarding' | 'waiting' | 'boarded';
}

export const getBoardingStudents = (stopId: string): BoardingStudent[] => {
  const students = mockStudents.filter(s => s.stopId === stopId);
  return students.map(s => ({
    student: s,
    boardingTime: s.boardingTime,
    status: 'waiting',
  }));
};
