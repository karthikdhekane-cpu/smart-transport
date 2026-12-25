export type IncidentStatus = 'open' | 'acknowledged' | 'resolved';
export interface SafetyIncident {
  id: string;
  reporterUid: string;
  reporterRole: 'student' | 'driver';
  reporterName: string;
  busId: string | null;
  busNumber?: string | null;
  tripId: string | null;
  kind: 'sos';
  message: string;
  status: IncidentStatus;
  createdAt: number;
  updatedAt: number;
  acknowledgedAt?: number;
  resolvedAt?: number;
}

export function safetyReporterLabel(incident: Pick<SafetyIncident,'reporterName'|'reporterRole'>) {
  const name=typeof incident.reporterName==='string'&&incident.reporterName.trim()&&incident.reporterName.trim()!=='Reporter'?incident.reporterName.trim():'Name unavailable';
  const role=incident.reporterRole==='student'?'Student':incident.reporterRole==='driver'?'Driver':'Reporter';
  return name+' · '+role;
}
export function safetyVehicleLabel(incident: Pick<SafetyIncident,'busId'|'busNumber'>, knownNumber?:string) {
  if(!incident.busId)return 'No assigned vehicle';
  const number=incident.busNumber?.trim()||knownNumber?.trim();
  return number?'Bus '+number:'Assigned vehicle · number unavailable';
}
