export interface AdminNavLink { href: string; icon: string; label: string }
export interface AdminNavItem extends AdminNavLink { children?: readonly AdminNavLink[] }

// Every administrator destination is reached from this single, stable hierarchy.
// The main link always opens its page; adjacent flyouts expose related tools.
export const adminNavigation: readonly AdminNavItem[] = [
  { href: '/admin', icon: '🏠', label: 'Dashboard' },
  { href: '/admin/fleet', icon: '🚌', label: 'Fleet Monitor', children: [
    { href: '/admin/occupancy', icon: '👥', label: 'Live Occupancy' },
    { href: '/admin/maintenance', icon: '🔧', label: 'Maintenance' },
  ] },
  { href: '/admin/trips', icon: '📅', label: 'Trips', children: [
    { href: '/admin/route-scheduling', icon: '🗓️', label: 'Weekly Operating Windows' },
  ] },
  { href: '/admin/routes', icon: '🗺️', label: 'Routes', children: [
    { href: '/admin/bus-assignment', icon: '🚌', label: 'Bus / Route Assignment' },
  ] },
  { href: '/admin/drivers', icon: '👨‍✈️', label: 'Drivers', children: [
    { href: '/admin/driver-assignment', icon: '🚌', label: 'Driver Assignment' },
  ] },
  { href: '/admin/students', icon: '🎓', label: 'Students' },
  { href: '/admin/records', icon: '⚙️', label: 'Transport Setup', children: [
    { href: '/admin/records/bus', icon: '🚌', label: 'Register Bus' },
    { href: '/admin/records/parent', icon: '👨‍👩‍👧', label: 'Link Parent Record' },
  ] },
  { href: '/admin/analytics', icon: '📊', label: 'Analytics', children: [
    { href: '/admin/activity-logs', icon: '📋', label: 'Activity Logs' },
  ] },
  { href: '/admin/alerts', icon: '🚨', label: 'Alerts', children: [
    { href: '/admin/broadcast', icon: '📢', label: 'Broadcast' },
    { href: '/admin/notifications', icon: '🔔', label: 'Notifications' },
  ] },
  { href: '/admin/chat', icon: '💬', label: 'Support Chat' },
  { href: '/admin/lost-found', icon: '📦', label: 'Lost & Found' },
];
