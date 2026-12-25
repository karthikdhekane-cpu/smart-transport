import Link from 'next/link';

export default function TrackingPage() {
  return <main className="mx-auto min-h-screen max-w-screen-xl bg-[#f6f8fb] px-4 py-10 sm:px-6">
    <section className="rounded-3xl bg-white shadow-sm p-8 max-w-3xl mx-auto space-y-5 text-[#0f172a]">
      <h1 className="text-3xl font-black">CampBus tracking</h1>
      <p>Live bus tracking is available to authorized CampBus users only. Student and parent accounts see their assigned vehicle, while drivers and administrators have role-specific transport controls.</p>
      <p>Live location requires an active trip, a driver who has enabled GPS sharing, and a current location fix. ETA is available only with valid route stops and sufficiently reliable moving GPS data.</p>
      <p className="text-sm text-gray-600">No private bus locations, student records, or fabricated fleet metrics are shown on this public page.</p>
      <div className="flex flex-wrap gap-4">
        <Link href="/login" className="btn-primary">Sign in to track your bus</Link>
        <Link href="/" className="btn-ghost">Return home</Link>
      </div>
    </section>
  </main>;
}
