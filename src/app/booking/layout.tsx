import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Your Appointment | New Fashion Jone', robots: { index: false, follow: false } };

export default function BookingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
