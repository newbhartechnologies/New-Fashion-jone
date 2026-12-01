import type { Metadata, Viewport } from 'next';
import './globals.css';
import './salon-visual.css';

export const metadata: Metadata = {
  title: 'New Fashion jone – Salon Booking',
  description: 'Book your luxury hair, beard, and facial appointments at New Fashion jone Salon in seconds.',
  icons: {
    icon: '/favicon.ico',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#8DB9F0',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-surface-bg text-brand-900 antialiased selection:bg-brand-200">
        <div className="mx-auto min-h-screen max-w-md bg-surface-muted shadow-soft sm:border-x sm:border-brand-100 flex flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
