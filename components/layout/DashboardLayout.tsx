'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import DashboardBg from '@/components/ui/DashboardBg';
import AdminSidebarNavigation from '@/components/admin/AdminSidebarNavigation';
import { useLiveNotifications } from '@/features/notifications/live/useLiveNotifications';
import { useAuth } from '@/lib/auth-context';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { beginPortalSignOut, clearPortalSession, readPortalSession, finishPortalSignOut } from '@/lib/portal-session';

interface NavItem { href: string; icon: string; label: string }
interface DashboardLayoutProps {
  children: React.ReactNode;
  role: 'student' | 'driver' | 'admin' | 'parent';
  navItems: NavItem[];
  userName?: string;
}

const roleColors = { student: '#059669', driver: '#d97706', admin: '#3b82f6', parent: '#9C27B0' };
const roleIcons  = { student: '🎓', driver: '🚌', admin: '⚙️', parent: '👨‍👩‍👧' };
// Keep the original visual clock without re-rendering the entire dashboard each second.
function PortalClock({ connected }: { connected: boolean }) {
  const [clock, setClock] = useState('');
  useEffect(() => {
    const update = () => setClock(new Date().toLocaleTimeString());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="text-xs text-[#64748b] font-medium">{connected ? 'Live' : 'Verifying session'}{clock ? ' · ' + clock : ''}</span>;
}

const notificationAppearance = (type:string) => {
  if (type === 'STUDENT_PICKED_UP') return {icon:'🚌',color:'text-[#059669]'};
  if (type === 'STUDENT_DROPPED_OFF') return {icon:'✓',color:'text-[#059669]'};
  if (type === 'ADMIN_BROADCAST') return {icon:'📢',color:'text-[#d97706]'};
  if (type === 'LOST_FOUND_UPDATE') return {icon:'📦',color:'text-[#3b82f6]'};
  return {icon:'🔔',color:'text-[#0f172a]'};
};

export default function DashboardLayout({ children, role, navItems }: DashboardLayoutProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [logoutError,setLogoutError] = useState<string|null>(null);
  const [signingOutNow,setSigningOutNow] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const signingOut = useRef(false);
  const color = roleColors[role];
  const { role: userRole, displayName, roleLoaded, idToken, authError, retryVerification } = useAuth();
  const visibleName = displayName || role[0].toUpperCase() + role.slice(1);
  const { items, loading: notificationsLoading, error: notificationsError, unreadCount, mark, markAll } = useLiveNotifications(role, notificationsOpen);

  // Close notifications when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };

    if (notificationsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  // Role verification - redirect if unauthorized
  useEffect(() => {
    if (redirecting || signingOut.current) return;

    // If role is loaded and doesn't match current dashboard role, redirect
    if (roleLoaded && userRole !== role) {
      setRedirecting(true);
      console.warn(`Role mismatch: user has ${userRole}, dashboard requires ${role}. Redirecting to /${userRole || 'login'}...`);
      window.location.replace(`/${userRole || 'login'}`);
    }
  }, [roleLoaded, userRole, role, redirecting]);

  const handleLogout = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    setSigningOutNow(true);
    setLogoutError(null);
    beginPortalSignOut();
    try {
      // Stop local Firebase auth first, then clear the cookie *after* all older
      // observer writes. Verify the clear before returning to the role chooser.
      await signOut(auth);
      await clearPortalSession(idToken);
      let check = await readPortalSession();
      if (check.status!==401) {
        await clearPortalSession(idToken);
        check = await readPortalSession();
      }
      if (check.status!==401) throw new Error('Browser session clear was not confirmed.');
      window.location.replace('/login');
    } catch {
      finishPortalSignOut();
      signingOut.current = false;
      setSigningOutNow(false);
      setLogoutError('Sign-out could not be confirmed. Retry to clear the browser session.');
    }
  };

  // A transient backend or local persistence error is not a logout. Hide all
  // operational portal content until its identity is verified again.
  if (!roleLoaded || userRole!==role || redirecting || signingOutNow || logoutError) {
    return <main className="min-h-screen flex items-center justify-center bg-[#f6f8fb] p-6"><section className="glass rounded-2xl p-6 max-w-md text-center space-y-4">
      <h1 className="text-xl font-bold text-[#0f172a]">{logoutError?'Sign-out needs confirmation':authError?'Session verification unavailable':'Verifying CampBus session'}</h1>
      <p className="text-sm text-[#64748b]" role="status">{logoutError||authError||'Please wait…'}</p>
      {logoutError?<button type="button" className="btn-primary px-4 py-2" onClick={handleLogout}>Retry sign out</button>:authError?<div className="flex flex-wrap gap-2 justify-center"><button type="button" className="btn-primary px-4 py-2" onClick={retryVerification}>Retry verification</button><button type="button" className="btn-ghost px-4 py-2" onClick={()=>window.location.replace('/login')}>Sign in again</button></div>:null}
    </section></main>;
  }

  return (
    <div className="dashboard-shell min-h-[100dvh] bg-[#f6f8fb] flex relative overflow-x-clip">


      <DashboardBg/>

      {/* Ambient overlay */}
      <div className="fixed inset-0 pointer-events-none z-0" style={{
        background: 'radial-gradient(ellipse 80% 50% at 20% 20%, rgba(5,150,105,0.04) 0%, transparent 60%), radial-gradient(ellipse 60% 40% at 80% 80%, rgba(59,130,246,0.03) 0%, transparent 55%)',
      }} />

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[min(18rem,calc(100vw-3rem))] lg:w-64 flex flex-col transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
        style={{background:'rgba(255,255,255,0.96)',backdropFilter:'blur(20px)',WebkitBackdropFilter:'blur(20px)',borderRight:'1px solid #e2e8f0',boxShadow:'1px 0 12px rgba(15,23,42,0.05)'}}
      >
        {/* Logo */}
        <div className="p-5 lg:p-6 border-b border-[#e2e8f0]">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg" style={{background:`linear-gradient(135deg,${color},${color}bb)`}}>
              {roleIcons[role]}
            </div>
            <div>
              <div className="font-bold text-[#0f172a] text-sm">CampBus – A Smart App</div>
              <div className="text-xs capitalize font-medium" style={{color}}>{role} Portal</div>
            </div>
          </Link>
        </div>

        {/* Nav */}
        {role === 'admin' ? <AdminSidebarNavigation pathname={pathname} sidebarOpen={sidebarOpen} closeSidebar={() => setSidebarOpen(false)} color={color}/> : <nav aria-label={`${role} navigation`} className="flex-1 p-3 lg:p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  active
                    ? 'sidebar-active text-[#0f172a]'
                    : 'text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9]'
                }`}
              >
                <span aria-hidden="true" className="text-base">{item.icon}</span>
                {item.label}
                {active && <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{background:color}}/>}
              </Link>
            );
          })}
        </nav>}

        {/* User */}
        <div className="p-4 border-t border-[#e2e8f0]">
          <div className="flex items-center gap-3 bg-[#f8fafc] rounded-xl p-3 border border-[#e2e8f0]">
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white" style={{background:color}}>
              {visibleName.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[#0f172a] truncate">{visibleName}</div>
              <div className="text-xs text-[#94a3b8] capitalize">{role}</div>
            </div>
            <button type="button" aria-label="Sign out" onClick={handleLogout} className="text-[#94a3b8] hover:text-red-500 transition-colors text-base">⏏</button>
          </div>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setSidebarOpen(false)}/>
      )}

      {/* Main */}
      <div className="flex-1 lg:ml-64 flex flex-col min-h-screen relative z-10">
        {/* Top bar */}
        <header
          className="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3"
          style={{background:'rgba(248,250,252,0.94)',backdropFilter:'blur(16px)',WebkitBackdropFilter:'blur(16px)',borderBottom:'1px solid #e2e8f0',boxShadow:'0 1px 6px rgba(15,23,42,0.04)'}}
        >
          <button aria-label="Open navigation" onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden min-w-11 min-h-11 rounded-xl text-[#64748b] hover:text-[#0f172a] hover:bg-white transition-colors text-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]">
            ☰
          </button>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#059669] animate-pulse"/><PortalClock connected={userRole===role}/>
          </div>
          <div className="flex items-center gap-3 relative" ref={notificationsRef}>
            <div className="relative">
              <button aria-label="Open notifications"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative min-w-11 min-h-11 bg-white border border-[#e2e8f0] rounded-xl p-2 text-[#64748b] hover:text-[#0f172a] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
              >
                🔔
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-[10px] flex items-center justify-center text-white font-bold animate-pulse">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Notifications Dropdown */}
              {notificationsOpen && (
                <div role="dialog" aria-label="Notifications" className="absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-2rem))] bg-white rounded-2xl shadow-xl border border-[#e2e8f0] overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-[#e2e8f0] flex items-center justify-between bg-[#f8fafc]">
                    <span className="font-semibold text-[#0f172a] text-sm">Notifications</span>
                    <button
                      onClick={() => void markAll()}
                      className="text-xs text-[#64748b] hover:text-[#0f172a] transition-colors font-medium"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notificationsError ? <p className="p-5 text-sm text-red-700">{notificationsError}</p> :
                      notificationsLoading ? <p className="p-5 text-sm text-[#64748b]">Loading notifications…</p> :
                      items.length === 0 ? <div className="p-8 text-center text-[#94a3b8]"><div className="text-4xl mb-2">🔔</div><p className="text-sm">No notifications recorded</p></div> :
                      items.slice(0,5).map(n => {
                        const appearance=notificationAppearance(n.type);
                        return <button type="button" key={n.id} onClick={() => {void mark(n.id);setNotificationsOpen(false);}}
                          className="w-full text-left p-4 border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors last:border-0">
                          <div className="flex items-start gap-3">
                            <span aria-hidden="true" className="text-xl mt-0.5">{appearance.icon}</span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span className={`text-sm font-semibold ${appearance.color}`}>{n.title}</span>
                                {!n.read && <span className="w-2 h-2 rounded-full bg-[#00C853]"/>}
                              </div>
                              <p className="text-xs text-[#64748b] mb-2">{n.message}</p>
                              <span className="text-[10px] text-[#94a3b8]">{formatTimeAgo(n.timestamp)}</span>
                            </div>
                          </div>
                        </button>;
                      })
                    }
                  </div>
                  <div className="p-3 border-t border-[#e2e8f0] bg-[#f8fafc]">
                    <Link
                      href={`/${role}/notifications`}
                      onClick={() => setNotificationsOpen(false)}
                      className="block w-full text-center text-xs font-semibold text-[#0f172a] hover:text-[#00C853] transition-colors"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white" style={{background:color}}>
              {visibleName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 xl:p-10 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

// Helper function to format time ago
function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;

  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}
