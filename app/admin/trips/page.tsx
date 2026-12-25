'use client';
import { useState, useEffect, useRef } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { busApi } from '@/lib/api-client';
import { driverApi } from '@/lib/api-client';
import { routeApi } from '@/lib/api-client';
import { tripApi, apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { adminNav } from '@/components/admin/operations';



const statusColors: Record<string, string> = {
  scheduled: 'bg-blue-500/20 text-blue-400',
  active: 'bg-amber-500/20 text-amber-400',
  completed: 'bg-green-500/20 text-green-400',
  cancelled: 'bg-red-500/20 text-red-400',
};

export default function TripsPage() {
  const {currentUser} = useAuth();
  const [trips, setTrips] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError,setSyncError]=useState('');
  const mutations=useRef(0), revision=useRef(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<any>(null);
  const [form, setForm] = useState({
    busId: '',
    status: 'scheduled',
  });
  const [assignmentLoading,setAssignmentLoading]=useState(false);
  const [assignmentError,setAssignmentError]=useState('');
  const [creating,setCreating]=useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!currentUser?.uid) return;
    let disposed=false;let timer:ReturnType<typeof setTimeout>;let controller:AbortController|undefined;
    const refreshTrips=async()=>{
      if(disposed)return;
      try{
        if(!document.hidden&&!mutations.current){
          const before=revision.current;
          controller=new AbortController();
          const result=await apiRequest<{trips:any[]}>('/api/trips',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
          if(!disposed&&!mutations.current&&revision.current===before){
            const next=result.trips??[];setTrips(next);setSyncError('');
            setSelectedTrip((old:any)=>old?next.find(t=>t.id===old.id)??null:null);
          }
        }
      }catch{if(!disposed)setSyncError('Trip list synchronization unavailable. Retrying…');}
      finally{if(!disposed)timer=setTimeout(refreshTrips,5000);}
    };
    const loadData = async () => {
      try {
        const [tripsRes, busesRes, driversRes, routesRes] = await Promise.all([
          tripApi.getAll(), busApi.getAll(), driverApi.getAll(), routeApi.getAll(),
        ]);
        if(disposed)return;
        setTrips(tripsRes.trips || []);
        setBuses(busesRes.buses || []);
        setDrivers(driversRes.drivers || []);
        setRoutes(routesRes.routes || []);setSyncError('');
      } catch {
        if(!disposed)setSyncError('Trip list synchronization unavailable. Retrying…');
      } finally {
        if(!disposed){setLoading(false);timer=setTimeout(refreshTrips,5000);}
      }
    };
    void loadData();
    return()=>{disposed=true;clearTimeout(timer);controller?.abort();};
  }, [currentUser?.uid]);

  useEffect(()=>{
    if(!showCreateModal||!currentUser?.uid)return;
    let disposed=false;setAssignmentLoading(true);setAssignmentError('');
    void Promise.all([busApi.getAll(),driverApi.getAll(),routeApi.getAll()]).then(([b,d,r])=>{
      if(!disposed){setBuses(b.buses??[]);setDrivers(d.drivers??[]);setRoutes(r.routes??[]);}
    }).catch(()=>{if(!disposed)setAssignmentError('Cannot verify current assignments. Close and reopen the form to retry.');})
    .finally(()=>{if(!disposed)setAssignmentLoading(false);});
    return()=>{disposed=true;};
  },[showCreateModal,currentUser?.uid]);

  const selectedBus=buses.find(b=>b.id===form.busId);
  const assignedDrivers=selectedBus&&selectedBus.driverId?drivers.filter(d=>d.id===selectedBus.driverId&&d.busId===selectedBus.id&&typeof d.userId==='string'&&d.userId):[];
  const assignedRoutes=selectedBus&&selectedBus.routeId?routes.filter(r=>r.id===selectedBus.routeId&&r.busId===selectedBus.id):[];
  const assignedDriver=assignedDrivers.length===1?assignedDrivers[0]:null;
  const assignedRoute=assignedRoutes.length===1?assignedRoutes[0]:null;
  const activeConflict=form.status==='active'&&trips.some(t=>t.status==='active'&&(t.busId===form.busId||t.driverId===assignedDriver?.userId));
  const canCreate=!!selectedBus&&!!assignedDriver&&!!assignedRoute&&!assignmentLoading&&!assignmentError&&!activeConflict&&!creating;

  const getDriverName = (driverId: string) => {
    const driver = drivers.find(d => d.userId === driverId);
    return driver?.name || driverId;
  };

  const getBusNumber = (busId: string) => {
    const bus = buses.find(b => b.id === busId);
    return bus?.number || busId;
  };

  const getRouteName = (routeId: string) => {
    const route = routes.find(r => r.id === routeId);
    return route?.name || routeId;
  };

  const handleCreateTrip = async () => {
    if(!canCreate||!assignedDriver||!assignedRoute||mutations.current)return;
    mutations.current++;revision.current++;setCreating(true);setErrors({});
    try {
      const data=await tripApi.create({
        busId:form.busId,driverId:assignedDriver.userId,routeId:assignedRoute.id,status:form.status,
      });
      setTrips(prev=>[...prev,data.trip]);
      setShowCreateModal(false);setForm({busId:'',status:'scheduled'});
    }catch(error:any){
      setErrors({submit:error instanceof Error?error.message:'Failed to create trip. Check the bus assignment.'});
    }finally{mutations.current--;revision.current++;setCreating(false);}
  };

  const handleUpdateTrip = async (tripId: string, updates: any) => {
    mutations.current++;revision.current++;
    try {
      const data = await tripApi.update(tripId, updates);
      setTrips(prev => prev.map(t => t.id === tripId ? data.trip : t));
      if (selectedTrip && selectedTrip.id === tripId) {
        setSelectedTrip(data.trip);
      }
    } catch (error: any) {
      console.error('Failed to update trip:', error);
      alert(error.message || 'Failed to update trip');
    }finally{mutations.current--;revision.current++;}
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (!window.confirm('Are you sure you want to delete this trip?')) return;
    mutations.current++;revision.current++;
    try {
      await tripApi.delete(tripId);
      setTrips(prev => prev.filter(t => t.id !== tripId));
      if (selectedTrip && selectedTrip.id === tripId) {
        setSelectedTrip(null);
      }
    } catch (error: any) {
      console.error('Failed to delete trip:', error);
      alert(error.message || 'Failed to delete trip');
    }finally{mutations.current--;revision.current++;}
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <DashboardLayout role="admin" navItems={adminNav} userName="Admin">

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black">Trip Management 📅</h1>
            <p className="text-gray-400 text-sm mt-1">Manage trip records using existing bus assignments</p>
          </div>
          <button
            onClick={() => {setAssignmentLoading(true);setErrors({});setShowCreateModal(true);}}
            className="bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl text-sm transition-all"
          >
            + Schedule Trip
          </button>
        </div>

        {syncError&&<p role="status" className="text-sm text-gray-500">{syncError}</p>}
        {/* Stats */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { l:'Scheduled', v:trips.filter(t => t.status === 'scheduled').length, c:'blue' },
            { l:'Active', v:trips.filter(t => t.status === 'active').length, c:'amber' },
            { l:'Completed', v:trips.filter(t => t.status === 'completed').length, c:'green' },
            { l:'Cancelled', v:trips.filter(t => t.status === 'cancelled').length, c:'red' },
          ].map(s => (
            <div key={s.l} className={`${s.c==='blue'?'glass-blue':s.c==='amber'?'glass-amber':s.c==='green'?'glass-green':'glass-red'} rounded-2xl p-4 text-center`}>
              <div className={`text-3xl font-black ${s.c==='blue'?'text-blue-400':s.c==='amber'?'text-amber-400':s.c==='green'?'neon-text':'text-red-400'}`}>
                {s.v}
              </div>
              <div className="text-xs text-gray-400 mt-0.5">{s.l}</div>
            </div>
          ))}
        </div>

        {/* Trips List */}
        <div className="glass rounded-2xl p-6">
          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#00C853] mx-auto"></div>
              <p className="text-gray-400 mt-4">Loading trips...</p>
            </div>
          ) : trips.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-5xl mb-4">📅</div>
              <p className="text-gray-400">{syncError?'Trip list unavailable':'No trips scheduled'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {trips.map(trip => (
                <div key={trip.id} className={`glass rounded-xl p-4 hover-card ${selectedTrip?.id === trip.id ? 'border border-[#00C853]' : ''}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-[#00C853]/20 flex items-center justify-center text-2xl">
                        🚌
                      </div>
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <span className="font-bold text-white">{getRouteName(trip.routeId)}</span>
                          <span className={`text-xs px-2 py-1 rounded-full ${statusColors[trip.status] || 'bg-gray-500/20 text-gray-400'}`}>
                            {trip.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-xs text-gray-400">
                          <div>
                            <span className="block text-gray-600">Bus</span>
                            <span className="text-white font-medium">{getBusNumber(trip.busId)}</span>
                          </div>
                          <div>
                            <span className="block text-gray-600">Driver</span>
                            <span className="text-white font-medium">{getDriverName(trip.driverId)}</span>
                          </div>
                          <div>
                            <span className="block text-gray-600">Time</span>
                            <span className="text-white">{trip.startTime ? formatTime(trip.startTime) : 'Not started'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedTrip(trip)}
                        className="glass text-gray-400 hover:text-white px-3 py-1.5 rounded-lg text-xs transition-all"
                      >
                        Details
                      </button>
                      {trip.status !== 'completed' && trip.status !== 'cancelled' && (
                        <button
                          onClick={() => handleUpdateTrip(trip.id, { status: 'cancelled' })}
                          className="glass-red text-red-400 hover:text-white px-3 py-1.5 rounded-lg text-xs transition-all"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Create Trip Modal */}
        {showCreateModal && (
          <div role="dialog" aria-label="Schedule Trip" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="relative w-full max-w-lg glass rounded-2xl p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-black text-white">Schedule New Trip 🚌</h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                {/* Bus Selection */}
                <div>
                  <label htmlFor="trip-bus" className="block text-xs text-gray-400 mb-1.5">Bus</label>
                  <select id="trip-bus" disabled={assignmentLoading||creating}
                    value={form.busId}
                    onChange={e => {
                      setForm(prev => ({ ...prev, busId: e.target.value }));
                      setErrors({});
                    }}
                    className="w-full glass rounded-xl px-4 py-2.5 text-white focus:outline-none text-sm"
                  >
                    <option value="">Select Bus</option>
                    {buses.map(bus => (
                      <option key={bus.id} value={bus.id}>{bus.number}</option>
                    ))}
                  </select>
                  {errors.busId && <p className="text-red-400 text-xs mt-1">{errors.busId}</p>}
                </div>

                <div className="glass rounded-xl px-4 py-3 space-y-2 text-sm" aria-label="Assigned driver and route">
                  <p className="text-xs text-gray-400">Inherited from Bus Assignment</p>
                  <div className="flex justify-between gap-2"><span className="text-gray-400">Driver</span><strong>{assignedDriver?.name|| (assignedDriver?'Assigned driver (name not recorded)':'Not assigned')}</strong></div>
                  <div className="flex justify-between gap-2"><span className="text-gray-400">Route</span><strong>{assignedRoute?.name|| (assignedRoute?'Assigned route (name not recorded)':'Not assigned')}</strong></div>
                  {assignmentLoading?<p role="status" className="text-xs text-gray-400">Checking bus assignments…</p>:assignmentError?<p role="alert" className="text-xs text-red-400">{assignmentError}</p>:selectedBus&&(!assignedDriver||!assignedRoute)?<p role="alert" className="text-xs text-amber-400">Complete the bus's driver and route assignments under Bus Assignment before creating a trip.</p>:null}
                </div>
                {/* Status Selection */}
                <div>
                  <label htmlFor="trip-initial-status" className="block text-xs text-gray-400 mb-1.5">Initial Status</label>
                  <select id="trip-initial-status" disabled={creating}
                    value={form.status}
                    onChange={e => {
                      setForm(prev => ({ ...prev, status: e.target.value }));
                      setErrors({});
                    }}
                    className="w-full glass rounded-xl px-4 py-2.5 text-white focus:outline-none text-sm"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="active">Active (Start Immediately)</option>
                  </select>
                  {activeConflict && <p role="alert" className="text-red-400 text-xs mt-1">Bus or assigned driver already has an active trip.</p>}
                  <p className="text-xs text-gray-500 mt-1">Scheduled creates a pending trip record. Weekly operating windows are managed separately; no automatic start.</p>
                </div>
              </div>

              {errors.submit&&<p role="alert" className="text-red-400 text-xs mt-2">{errors.submit}</p>}
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 glass text-gray-400 hover:text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateTrip}
                  disabled={!canCreate}
                  className="flex-1 bg-[#00C853] hover:bg-[#009624] text-black px-4 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create Trip
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Trip Details Modal */}
        {selectedTrip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="relative w-full max-w-lg glass rounded-2xl p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-black text-white">Trip Details</h2>
                <button
                  onClick={() => setSelectedTrip(null)}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="glass rounded-xl p-4">
                    <div className="text-xs text-gray-400 mb-1">Bus</div>
                    <div className="text-white font-semibold">{getBusNumber(selectedTrip.busId)}</div>
                  </div>
                  <div className="glass rounded-xl p-4">
                    <div className="text-xs text-gray-400 mb-1">Driver</div>
                    <div className="text-white font-semibold">{getDriverName(selectedTrip.driverId)}</div>
                  </div>
                </div>
                <div className="glass rounded-xl p-4">
                  <div className="text-xs text-gray-400 mb-1">Route</div>
                  <div className="text-white font-semibold">{getRouteName(selectedTrip.routeId)}</div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="glass rounded-xl p-4">
                    <div className="text-xs text-gray-400 mb-1">Start Time</div>
                    <div className="text-white font-semibold">{selectedTrip.startTime ? formatTime(selectedTrip.startTime) : 'N/A'}</div>
                  </div>
                  <div className="glass rounded-xl p-4">
                    <div className="text-xs text-gray-400 mb-1">End Time</div>
                    <div className="text-white font-semibold">{selectedTrip.endTime ? formatTime(selectedTrip.endTime) : 'N/A'}</div>
                  </div>
                </div>
                <div className="glass rounded-xl p-4">
                  <div className="text-xs text-gray-400 mb-1">Status</div>
                  <div className={`inline-block px-2 py-1 rounded-full text-xs font-bold ${statusColors[selectedTrip.status] || 'bg-gray-500/20 text-gray-400'}`}>
                    {selectedTrip.status}
                  </div>
                </div>
                {selectedTrip.studentCount !== undefined && (
                  <div className="glass rounded-xl p-4">
                    <div className="text-xs text-gray-400 mb-1">Students</div>
                    <div className="text-white font-semibold">{selectedTrip.studentCount}</div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setSelectedTrip(null)}
                  className="flex-1 glass text-gray-400 hover:text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                >
                  Close
                </button>
                {selectedTrip.status === 'active' && (
                  <button
                    onClick={() => {
                      handleUpdateTrip(selectedTrip.id, { status: 'completed' });
                      setSelectedTrip(null);
                    }}
                    className="flex-1 bg-[#00C853] hover:bg-[#009624] text-black px-4 py-2.5 rounded-xl text-sm font-bold transition-all"
                  >
                    Complete Trip
                  </button>
                )}
                {selectedTrip.status !== 'completed' && selectedTrip.status !== 'cancelled' && (
                  <button
                    onClick={() => {
                      handleDeleteTrip(selectedTrip.id);
                      setSelectedTrip(null);
                    }}
                    className="flex-1 glass-red text-red-400 hover:text-white px-4 py-2.5 rounded-xl text-sm font-bold transition-all"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
