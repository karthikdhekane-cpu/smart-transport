import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { authorizeRequest, apiFailure } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['admin']);
  if (!authorization.ok) return authorization.response;
  try {
    const summary = await db.runTransaction(async tx => {
      const [buses, students, routes, activeTrips] = await Promise.all([
        tx.get(db.collection('buses').count()),
        tx.get(db.collection('students').count()),
        tx.get(db.collection('routes').count()),
        tx.get(db.collection('trips').where('status', '==', 'active').count()),
      ]);
      return { buses: buses.data().count, students: students.data().count, routes: routes.data().count, activeTrips: activeTrips.data().count };
    }, { readOnly: true });
    return NextResponse.json(summary, {headers: {'Cache-Control':'private, no-store'}});
  } catch(error) {
    return apiFailure(error);
  }
}
