export interface DriverStop {
  id: string;
  name: string;
  scheduledTime: string | null;
}
export interface DriverTripSummary {
  id: string;
  busId: string;
  routeId: string;
  status: string;
  createdAt: number | null;
  startTime: number | null;
  endTime: number | null;
  pickups?: number;
  dropoffs?: number;
}
export interface DriverAttendanceEvent {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string | null;
  status: 'picked_up' | 'dropped_off';
  timestamp: number | null;
  stopName: string | null;
}
export type DutyStatus='driving'|'idle'|'break';
export type Availability='available'|'unavailable';
export interface DriverDuty {
  status:DutyStatus|null;
  availability:Availability|null;
  reported:boolean;
  tripId:string|null;
  updatedAt:number|null;
}
/** A status is self-reported, scoped to the trip at the time of reporting.
 * Never imply actual driving from an active trip, nor assign another trip while active or on break. */
export function effectiveDuty(record:Record<string,unknown>,tripId:string|null,busId:string):DriverDuty {
  const reported=record.dutyBusId===busId&&(record.dutyTripId??null)===tripId&&
    (record.dutyStatus==='driving'||record.dutyStatus==='idle'||record.dutyStatus==='break')&&
    (record.dutyStatus!=='driving'||!!tripId);
  const status=reported?record.dutyStatus as DutyStatus:tripId?null:'idle';
  const preference=record.availabilityPreference==='available'||record.availabilityPreference==='unavailable'?record.availabilityPreference:null;
  const availability=tripId||status==='break'?'unavailable':preference;
  return {status,availability,reported,tripId,updatedAt:typeof record.dutyUpdatedAt==='number'&&Number.isSafeInteger(record.dutyUpdatedAt)?record.dutyUpdatedAt:null};
}
export interface DriverOperations {
  bus: { id: string; number: string; capacity: number | null } | null;
  route: { id: string; name: string; stops: DriverStop[] } | null;
  trip: DriverTripSummary | null;
  students: { id: string; name: string; rollNo: string | null }[];
  attendance: DriverAttendanceEvent[];
  speedKmh: number | null;
  lastFixAt: number | null;
  duty?:DriverDuty;
}
export interface DriverHistory {
  trips: DriverTripSummary[];
  hasMore: boolean;
}
