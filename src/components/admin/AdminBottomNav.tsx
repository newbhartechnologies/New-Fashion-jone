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
    <nav className="fixed bottom-0 inset-x-0 mx-auto max-w-md bg-white border-t border-purple-100 shadow-[0_-4px_20px_rgba(33,19,61,0.06)] z-40 bottom-nav-safe">
      <div className="grid grid-cols-5 py-2 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 transition-all min-h-[44px] ${
                item.isActive
                  ? 'text-brand-600 font-bold scale-105'
                  : 'text-gray-400 hover:text-gray-600 font-medium'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors ${
                  item.isActive ? 'bg-purple-50 text-brand-600' : 'text-gray-500'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
