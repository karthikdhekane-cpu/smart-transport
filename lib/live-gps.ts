export const GPS_INTERVAL_MS = 5_000;
export const GPS_STALE_MS = 20_000;
export const GPS_REQUEST_TIMEOUT_MS = 5_000;

export interface LocationFix {
  lat: number;
  lng: number;
  accuracy: number;
  capturedAt: number;
}

export type StudentTracking = {
  busId: string | null;
  stale?: true;
  location: LiveLocation | null;
};


export type LiveLocation = LocationFix & { receivedAt: number; validForMs: number; headingDeg?:number };
export type BusTracking = StudentTracking & { busNumber?: string; active: boolean;awaitingFirstFix?:true };
export type ParentTracking = {
  students: { id: string; name: string }[];
  studentId: string | null;
  bus: BusTracking;
};
export type FleetTracking = { buses: BusTracking[]; nextCursor: string | null };
