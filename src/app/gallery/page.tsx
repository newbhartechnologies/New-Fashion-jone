import type { Metadata } from 'next';
import PublicFrame from '@/components/PublicFrame';
import HomeGallery from '../home-gallery';

export const metadata: Metadata = { title: 'Gallery | New Fashion Jone' };

export default function GalleryPage() {
  return <PublicFrame>
    <section className="home-wrap premium-section">
      <div className="premium-page-heading"><p className="home-kicker">The Gallery</p><h1>The Grooming Edit.</h1>
        <p>Illustrative photography of hair, grooming, beauty and salon interiors.</p>
      </div>
      <HomeGallery />
    </section>
  </PublicFrame>;
}
