'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, CalendarCheck, Clock, Users, MoreHorizontal } from 'lucide-react';

export default function AdminBottomNav() {
  const pathname = usePathname();

  // If on login page, don't show navigation
  if (pathname === '/admin/login') {
    return null;
  }

  const navItems = [
    {
      label: 'Home',
      href: '/admin',
      icon: Home,
      isActive: pathname === '/admin',
    },
    {
      label: 'Bookings',
      href: '/admin/bookings',
      icon: CalendarCheck,
      isActive: pathname.startsWith('/admin/bookings'),
    },
    {
      label: 'Slots',
      href: '/admin/slots',
      icon: Clock,
      isActive: pathname.startsWith('/admin/slots'),
    },
    {
      label: 'Customers',
      href: '/admin/customers',
      icon: Users,
      isActive: pathname.startsWith('/admin/customers'),
    },
    {
      label: 'More',
      href: '/admin/more',
      icon: MoreHorizontal,
      isActive:
        pathname.startsWith('/admin/more') ||
        pathname.startsWith('/admin/services') ||
        pathname.startsWith('/admin/qr') ||
        pathname.startsWith('/admin/settings'),
    },
  ];

  return (
    <nav aria-label="Admin navigation" className="admin-nav bottom-nav-safe z-40">
      <div className="admin-nav-items grid grid-cols-5 gap-1 p-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-nav-link flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl py-1 ${
                item.isActive
                  ? 'admin-nav-active font-bold'
                  : 'font-medium'
              }`}
            >
              <div
                className="flex size-7 shrink-0 items-center justify-center"
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[11px]">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
