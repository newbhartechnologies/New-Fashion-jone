'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, CalendarCheck, CalendarX, Clock, LayoutDashboard, MoreHorizontal, QrCode, Scissors, Settings, Users } from 'lucide-react';

const operations = [
  { label: 'Overview', href: '/admin', icon: LayoutDashboard },
  { label: 'Bookings', href: '/admin/bookings', icon: CalendarCheck },
  { label: 'Slots', href: '/admin/slots', icon: Clock },
  { label: 'Customers', href: '/admin/customers', icon: Users },
];
const salonTools = [
  { label: 'Services', href: '/admin/services', icon: Scissors },
  { label: 'Store closures', href: '/admin/store-closures', icon: CalendarX },
  { label: 'Booking QR', href: '/admin/qr', icon: QrCode },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
];
const more = { label: 'More', href: '/admin/more', icon: MoreHorizontal };
const routes = [...operations, ...salonTools, more];

function NavigationLinks({ items, pathname, mobile = false }: {
  items: typeof routes;
  pathname: string;
  mobile?: boolean;
}) {
  return items.map(({ label, href, icon: Icon }) => {
    const active = pathname === href;
    const grouped = mobile && href === more.href && salonTools.some(item => item.href === pathname);
    return (
      <Link key={href} href={href} aria-current={active ? 'page' : grouped ? 'true' : undefined}
        className={'admin-nav-link' + (active || grouped ? ' admin-nav-active' : '')}>
        <Icon size={19} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  });
}

export function AdminWorkspaceBar() {
  const pathname = usePathname();
  if (pathname === '/admin/login') return null;
  const active = routes.find(item => item.href === pathname);
  return (
    <div className="admin-workspace-bar print:hidden">
      <div className="admin-workspace-location">
        <span>Salon admin</span>
        {active && <strong>{active.label}</strong>}
      </div>
      <Link href="/" className="admin-shop-link">View salon <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </div>
  );
}

export default function AdminBottomNav() {
  const pathname = usePathname();
  if (pathname === '/admin/login') return null;

  return (
    <nav aria-label="Admin navigation" className="admin-nav bottom-nav-safe z-40">
      <div className="admin-nav-mobile"><NavigationLinks items={[...operations, more]} pathname={pathname} mobile /></div>
      <div className="admin-nav-desktop">
        <Link href="/admin" className="admin-workspace-brand">
          <span className="admin-workspace-mark"><Scissors size={22} aria-hidden="true" /></span>
          <span>New Fashion Jone<small>Salon admin</small></span>
        </Link>
        <div className="admin-nav-group">
          <span className="admin-nav-group-label">Operations</span>
          <NavigationLinks items={operations} pathname={pathname} />
        </div>
        <div className="admin-nav-group">
          <span className="admin-nav-group-label">Salon tools</span>
          <NavigationLinks items={[...salonTools, more]} pathname={pathname} />
        </div>
      </div>
    </nav>
  );
}
