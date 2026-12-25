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

export default function DriverAnalyticsPage() {
 const {currentUser}=useAuth();
 const operations=usePortalPoll<DriverOperations>('/api/driver/operations',30000);
 const history=usePortalPoll<DriverHistory>('/api/driver/operations?view=history',30000);
 const myDriver=currentUser, myBus=operations.data?.bus, myRoute=operations.data?.route;
 const loading=operations.loading||history.loading, error=operations.error||history.error;
 const driverName=currentUser?.displayName||'Driver', routeName=myRoute?.name||'Route N/A', busNumber=myBus?.number||'Bus N/A';
 const trips=history.data?.trips||[];

  return (
    <DashboardLayout role="driver" navItems={navItems} userName={driverName}>
      <div className="space-y-6">
        {error && (
          <div className="bg-red-500/10 border border-red-500/50 rounded-2xl p-4">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
        
        {loading && !myDriver && !error && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#FFD700] mx-auto"></div>
            <p className="text-gray-400 mt-4">Loading driver profile...</p>
          </div>
        )}

        <div>
          <h1 className="text-2xl font-black">My Analytics 📊</h1>
          <p className="text-gray-400 text-sm mt-1">Performance insights and safety metrics</p>
          {!myDriver && <p className="text-xs text-gray-500 mt-1">Driver profile not available</p>}
          {myDriver && myBus && myRoute && (
            <p className="text-xs text-gray-400 mt-1">{driverName} · Bus {busNumber} · {routeName}</p>
          )}
          <p className="text-xs text-gray-500 mt-1">Up to 25 actual recorded trips; historical telemetry metrics unavailable.</p>
        </div>

        {/* Live ETA - Not available */}
        <div className="glass rounded-2xl p-6 text-center">
          <p className="text-gray-400">Live Trip Status</p>
          <p className="text-sm text-gray-500 mt-2">{operations.data?.trip?'Active trip':'No active trip'}</p>
          <p className="text-[10px] text-gray-600 mt-1">ETA requires validated location and destination data</p>
        </div>

        {/* Summary cards - All N/A */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { l:'Safety Score', v:'N/A', icon:'🛡️', c:'green' },
            { l:'Total Trips', v:history.data?String(trips.length):'N/A', icon:'🗺️', c:'gold' },
            { l:'Route Compliance', v:'N/A', icon:'⏱️', c:'green' },
            { l:'Avg Speed', v:'N/A', icon:'🚀', c:'gold' },
          ].map(s => (
            <div key={s.l} data-testid={s.l==='Total Trips'?'analytics-total-trips':undefined} className={`${s.c==='gold'?'glass-gold':'glass-green'} rounded-2xl p-4`}>
              <div className="text-2xl mb-2">{s.icon}</div>
              <div data-testid={s.l==='Total Trips'?'analytics-trip-count':undefined} className={`text-xl font-black ${s.c==='gold'?'gold-text':'neon-text'}`}>{s.v}</div>
              <div className="text-xs text-gray-400">{s.l}</div>
              <div className="text-[10px] text-gray-500 mt-1">{s.l==='Total Trips'&&history.data?'Latest 25':'Not available'}</div>
            </div>
          ))}
        </div>

        {/* Weekly safety chart - N/A */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold mb-4">Weekly Safety Score</h3>
          <p className="text-sm text-gray-500 mb-4">Weekly analytics data not connected yet</p>
          <div className="text-center py-8">
            <div className="text-4xl mb-2">📊</div>
            <p className="text-xs text-gray-500">Weekly safety metrics require driver behavior service</p>
          </div>
        </div>

        {/* Behavior events - N/A */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold mb-4">Driver Behavior Events</h3>
          <p className="text-gray-500 text-sm mb-4">
            Driver behavior tracking not available yet
          </p>
          <div className="text-center py-8">
            <div className="text-4xl mb-2">📋</div>
            <p className="text-xs text-gray-500">Behavior events require AI intelligence service</p>
          </div>
        </div>

        {/* Recent Trips - Use mock data since trip history exists */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold mb-4">Recent Trips</h3>
          <p className="text-xs text-gray-500 mb-4">
            {myDriver ? 'Trip history from your assignments' : 'Trip history not connected yet'}
          </p>
          <div className="space-y-3">
            {!trips.length && <p className="text-xs text-gray-500">No recorded trips.</p>}
            {trips.map(t=>({date:t.createdAt?new Date(t.createdAt).toLocaleString():'Date unavailable',route:t.routeId===myRoute?.id?routeName:t.routeId||'Route unavailable',duration:t.startTime!==null&&t.endTime!==null&&t.endTime>=t.startTime?Math.round((t.endTime-t.startTime)/60000)+' min':'Duration unavailable',score:'N/A',status:t.status})).map((t, i) => (
              <div key={i} className="flex items-center gap-4 p-4 glass rounded-xl">
                <div className="w-10 h-10 rounded-xl bg-[#00C853]/20 flex items-center justify-center text-lg">🚌</div>
                <div className="flex-1">
                  <div className="text-sm font-semibold text-white">{t.route}</div>
                  <div className="text-xs text-gray-400">{t.date} · {t.duration}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold neon-text">{t.score}</div>
                  <div className="text-xs text-gray-500">Safety</div>
                </div>
                <span className="text-xs glass-green text-[#00C853] px-2 py-1 rounded-full">{t.status==='completed'?'✓ Done':t.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
