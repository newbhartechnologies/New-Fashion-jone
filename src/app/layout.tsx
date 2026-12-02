import type { Metadata, Viewport } from 'next';
import './globals.css';
import './salon-visual.css';
import './premium.css';
import './offers.css';
import { OfferProvider } from '@/components/Offers';

const title = 'New Fashion Jone | Unisex Salon & Online Appointment Booking';
const description = 'Discover professional hair styling, grooming, skin and beauty services at New Fashion Jone Unisex Salon. Book your appointment online.';

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
  title,
  description,
  openGraph: { title, description, type: 'website', images: [{ url: '/salon/campaign.webp', alt: 'New Fashion Jone salon campaign' }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/salon/campaign.webp'] },
  icons: { icon: '/brand/logo-favicon.ico' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#111111' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en">
    <body className="min-h-screen bg-surface-bg text-brand-900 antialiased selection:bg-brand-200">
      <div className="mx-auto min-h-screen max-w-md bg-surface-muted shadow-soft sm:border-x sm:border-brand-100 flex flex-col">
        <OfferProvider>{children}</OfferProvider>
      </div>
    </body>
  </html>;
}
