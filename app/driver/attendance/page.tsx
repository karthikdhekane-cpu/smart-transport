'use client';
import { useState, useEffect } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { usePortalPoll } from '@/components/driver/useDriverData';
import type { DriverOperations, DriverHistory } from '@/lib/driver-operations';
import { useAuth } from '@/lib/auth-context';
const navItems = [
  { href:'/driver', icon:'🏠', label:'Dashboard' },
  { href:'/driver/trip', icon:'🚌', label:'Trip Control' },
  { href:'/driver/analytics',icon:'📊', label:'My Analytics' },
  { href:'/driver/safety', icon:'🛡️', label:'Safety Score' },
  { href:'/driver/trip-history', icon:'📅', label:'Trip History' },
  { href:'/driver/attendance', icon:'📋', label:'Attendance' },
];
import { apiRequest } from '@/lib/api-client';
import { newOperationId } from '@/lib/operation-id';
export default function AttendancePage() {
 const {currentUser}=useAuth();
 const feed=usePortalPoll<DriverOperations>('/api/driver/operations?view=attendance');
 const [search,setSearch]=useState(''),[filterStatus,setFilterStatus]=useState<'all'|'picked_up'|'dropped_off'>('all'),[stopId,setStopId]=useState(''),[busy,setBusy]=useState(false);
 const [manualScanResult,setManualScanResult]=useState<{success:boolean;message:string}|null>(null);
 const data=feed.data,myBus=data?.bus,myTrip=data?.trip,error=feed.error,isLoading=feed.loading,driverName=currentUser?.displayName||'Driver';
 const availableStudents=data?.students||[],records=data?.attendance||[];
 const selected=data?.route?.stops.find(s=>s.id===stopId);
 const filteredRecords=records.filter(r=>(r.studentName+' '+(r.rollNo||'')).toLowerCase().includes(search.toLowerCase())&&(filterStatus==='all'||r.status===filterStatus));
 const picked=(id:string)=>records.some(e=>e.studentId===id&&e.status==='picked_up');
 const dropped=(id:string)=>records.some(e=>e.studentId===id&&e.status==='dropped_off');
 async function handleManualAttendance(studentId:string,status:'picked_up'|'dropped_off'){
  if(!myTrip||busy)return;setBusy(true);setManualScanResult(null);
  try{await apiRequest('/api/attendance',{method:'POST',body:{studentId,tripId:myTrip.id,status,method:'manual',scanId:newOperationId(),...(selected?{stopId:selected.id,stopName:selected.name}:{})}});setManualScanResult({success:true,message:'Attendance recorded successfully'});}
  catch(e){setManualScanResult({success:false,message:e instanceof Error?e.message:'Attendance not confirmed'})}
  finally{feed.refresh();setBusy(false)}
 }
 const getStatusColor=(status:string)=>status==='picked_up'?'bg-[#2196F3]/20 text-[#2196F3]':'bg-[#00C853]/20 text-[#00C853]';

  return (
    <DashboardLayout role="driver" navItems={navItems} userName={driverName}>
      <div className="space-y-6">
        {error && (
          <div className="bg-red-500/10 border border-red-500/50 rounded-2xl p-4">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
        
        {myBus && <p className="text-xs text-gray-500">{driverName} · Bus {myBus.number}</p>}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-black">Attendance Records 📋</h1>
            <p className="text-gray-400 text-sm mt-1">Student attendance tracking</p>
            {myTrip ? (
              <p className="text-xs text-[#00C853] mt-1">Active trip: {myTrip.id} · {myTrip.status}</p>
            ) : (
              <p className="text-xs text-gray-500 mt-1">No active trip - attendance recording unavailable</p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              disabled
              className="bg-[#00C853]/20 hover:bg-[#00C853]/30 text-gray-400 font-bold px-4 py-2 rounded-xl text-sm transition-all cursor-not-allowed"
              title="QR scanning requires attendance backend"
            >
              📱 QR Scan
            </button>
            <button
              disabled
              className="bg-[#FFD700]/20 hover:bg-[#FFD700]/30 text-gray-400 font-bold px-4 py-2 rounded-xl text-sm transition-all cursor-not-allowed"
              title="RFID scanning requires attendance backend"
            >
              📡 RFID Scan
            </button>
          </div>
        </div>

        {/* Scan result message */}
        {manualScanResult && (
          <div role="status" className={`p-4 rounded-xl text-sm font-semibold ${manualScanResult.success ? 'glass-green text-[#00C853]' : 'glass-red text-[#FF5722]'}`}>
            {manualScanResult.message}
          </div>
        )}

        {/* Search and filter */}
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search students..."
            className="flex-1 min-w-[200px] glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm"
          />
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as any)}
            className="glass rounded-xl px-4 py-3 text-white focus:outline-none text-sm"
          >
            <option value="all">All Status</option>
            <option value="picked_up">Picked Up</option>
            <option value="dropped_off">Dropped Off</option>
          </select>
        </div>

        {/* Attendance list */}
        <div className="glass rounded-2xl p-6">
          {isLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#FFD700] mx-auto"></div>
              <p className="text-gray-400 mt-4">Loading attendance records...</p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-5xl mb-4">📋</div>
              <p className="text-gray-400">No attendance records found</p>
              {!myTrip && <p className="text-xs text-gray-500 mt-2">Start a trip to begin attendance tracking</p>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-xs text-gray-500 border-b border-white/10">
                  <tr>
                    <th className="py-3 px-2">Student</th>
                    <th className="py-3 px-2">Roll No</th>
                    <th className="py-3 px-2">Bus</th>
                    <th className="py-3 px-2">Trip</th>
                    <th className="py-3 px-2">Stop</th>
                    <th className="py-3 px-2">Time</th>
                    <th className="py-3 px-2">Status</th>
                    <th className="py-3 px-2">Method</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {filteredRecords.map((record) => (
                    <tr key={record.id} className="border-b border-white/5 hover:bg-white/5">
                      <td className="py-3 px-2">
                        <div className="font-semibold text-white">{record.studentName}</div>
                        <div className="text-xs text-gray-500">{record.studentId}</div>
                      </td>
                      <td className="py-3 px-2 text-gray-400">{record.rollNo}</td>
                      <td className="py-3 px-2 text-gray-400">{myBus?.number||"Unavailable"}</td>
                      <td className="py-3 px-2 text-gray-400">{myTrip?.id||"Unavailable"}</td>
                      <td className="py-3 px-2 text-gray-400">{record.stopName}</td>
                      <td className="py-3 px-2 text-gray-400">
                        {record.timestamp?new Date(record.timestamp).toLocaleString():"Unavailable"}
                      </td>
                      <td className="py-3 px-2">
                        <span className={`text-xs px-2 py-1 rounded-full ${getStatusColor(record.status)}`}>
                          {record.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`text-xs font-semibold $text-gray-400`}>
                          Not recorded
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        
        {/* Manual attendance test */}
        {myTrip && availableStudents.length > 0 && (
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold text-white mb-4">Manual Attendance</h3>
            <p className="text-xs text-gray-500 mb-3">
              Confirm actual pickup and drop-off only.
            </p>
            {data?.route?.stops.length?<label className="block text-xs text-gray-400 mb-4">Actual stop <select aria-label="Actual stop" className="glass rounded-xl px-3 py-2" value={selected?.id||''} onChange={e=>setStopId(e.target.value)}><option value="">Not recorded</option>{data.route.stops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>:null}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {availableStudents.map((student) => (
                <div key={student.id} className="glass rounded-xl p-3 hover:bg-white/10 transition-colors">
                  <div className="text-sm font-semibold text-white">{student.name} ({student.rollNo})</div>
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => handleManualAttendance(student.id, 'picked_up')} disabled={busy||picked(student.id)||dropped(student.id)}
                      className="flex-1 disabled:opacity-50 bg-[#00C853]/20 hover:bg-[#00C853]/30 text-[#00C853] font-bold px-3 py-2 rounded-lg text-xs transition-colors"
                    >
                      Pick Up
                    </button>
                    <button
                      onClick={() => handleManualAttendance(student.id, 'dropped_off')} disabled={busy||!picked(student.id)||dropped(student.id)}
                      className="flex-1 disabled:opacity-50 bg-[#FF5722]/20 hover:bg-[#FF5722]/30 text-[#FF5722] font-bold px-3 py-2 rounded-lg text-xs transition-colors"
                    >
                      Drop Off
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
