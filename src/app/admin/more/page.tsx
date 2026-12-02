'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Scissors,
  Gift,
  QrCode,
  Sliders,
  CalendarX,
  User,
  LogOut,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Building,
} from 'lucide-react';

interface MenuItem {
  label: string;
  desc: string;
  icon: any;
  href: string;
  badge?: string;
  external?: boolean;
}

interface MenuSection {
  title: string;
  items: MenuItem[];
}

export default function AdminMorePage() {
  const router = useRouter();

  const handleLogout = async () => {
    if (!confirm('Log out from New Fashion jone Admin?')) return;
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/admin/login');
      router.refresh();
    } catch (e) {
      console.error('Logout error', e);
    }
  };

  const menuSections: MenuSection[] = [
    {
      title: 'Salon Operations',
      items: [
        { label: 'Offers & Promotions', desc: 'Manage offers, scheduling and display settings', icon: Gift, href: '/admin/offers' },
        {
          label: 'Manage Services',
          desc: 'Hair Cut, Beard, Facial, prices & durations',
          icon: Scissors,
          href: '/admin/services',
          badge: 'Core',
        },
        {
          label: 'Salon QR Code',
          desc: 'Print & download counter QR code for customers',
          icon: QrCode,
          href: '/admin/qr',
          badge: 'QR',
        },
        {
          label: 'Store Settings',
          desc: 'Opening hours, slot interval, default capacity',
          icon: Sliders,
          href: '/admin/settings',
        },
        {
          label: 'Store Closures',
          desc: 'Manage holidays, closing dates & cancellations',
          icon: CalendarX,
          href: '/admin/store-closures',
        },
      ],
    },
    {
      title: 'Customer Experience',
      items: [
        {
          label: 'View Customer Booking Page',
          desc: 'Open live customer booking website in new tab',
          icon: ExternalLink,
          href: '/book',
          external: true,
        },
      ],
    },
  ];

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100">
        <h1 className="text-lg font-black text-brand-900 leading-tight">Admin Settings & Tools</h1>
        <p className="text-xs text-gray-500">Salon Configuration & Shortcuts</p>
      </header>

      <div className="max-w-3xl space-y-6 px-5 pt-4">
        {/* Admin Profile Box */}
        <div className="bg-gradient-to-br from-brand-900 to-brand-700 text-white p-4 rounded-3xl shadow-soft flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 text-white flex items-center justify-center font-bold text-lg">
              FZ
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">New Fashion jone Salon</h3>
              <p className="text-xs text-brand-200">admin@fashionzone.com</p>
              <div className="flex items-center gap-1 text-[10px] text-green-300 font-semibold mt-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Super Administrator</span>
              </div>
            </div>
          </div>
        </div>

        {/* Menu Groups */}
        {menuSections.map((group) => (
          <div key={group.title} className="space-y-2">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider px-1">
              {group.title}
            </h2>

            <div className="bg-white border border-brand-100 rounded-2xl overflow-hidden shadow-sm divide-y divide-brand-50">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    target={item.external ? '_blank' : undefined}
                    className="p-3.5 flex items-center justify-between hover:bg-brand-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-gray-900">{item.label}</h4>
                          {item.badge && (
                            <span className="text-[9px] font-bold bg-brand-50 text-brand-700 px-1.5 py-0.2 rounded">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {/* Logout Button */}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3.5 px-4 bg-red-50 hover:bg-red-100 active:scale-95 text-red-600 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 transition-all border border-red-100"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out from Admin</span>
        </button>
      </div>
    </div>
  );
}
