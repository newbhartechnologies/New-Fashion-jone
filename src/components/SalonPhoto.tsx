import type { LucideIcon } from 'lucide-react';
import { posterService } from '@/lib/service-catalogue';

export const salonPhotos = {
  'layered-haircut': 'A stylist trimming a woman’s shoulder-length hair',
  haircut: 'A barber shaping a haircut',
  blowout: 'A stylist using a round brush to blow-dry a woman’s hair',
  beard: 'A precision beard trim',
  'haircut-beard': 'A client with a fresh tapered haircut and a precisely shaped beard',
  'unisex-studio': 'Stylists working with clients at two salon chairs',
  'warm-towel-facial': 'A woman receiving a warm towel facial',
  facial: 'A warm towel facial',
  scissors: 'Barber scissors and a comb',
  clipper: 'An electric clipper',
  'shaving-brush': 'A shaving brush and bowl',
  'salon-chair': 'A barber chair in warm light',
  towels: 'Fresh folded towels',
  'styling-products': 'Hair styling products',
  comb: 'A barber combing a textured cut',
  'wash-station': 'A salon wash station',
  entrance: 'A walnut salon entrance',
  color: 'A stylist applying hair colour with a tint brush',
  spa: 'A salon hair treatment with steam',
  straightening: 'A stylist straightening a section of hair',
  conditioning: 'A stylist applying conditioner to wet hair',
  shaving: 'A barber shaving a lathered cheek',
  highlights: 'Brunette hair with dimensional highlights',
  shampoo: 'Hair being rinsed at a salon basin',
  oil: 'A dropper applying oil to the scalp',
  detanning: 'An esthetician applying a face mask',
  pedicure: 'A technician providing a pedicure',
  threading: 'A beautician shaping an eyebrow with thread',
  waxing: 'A technician applying a wax strip to a forearm',
  manicure: 'A technician applying nail polish',
  massage: 'A client receiving a face massage',
} as const;

export type SalonPhotoName = keyof typeof salonPhotos;
type SalonPhotoSource = SalonPhotoName | 'unisex-haircut';

export function isSalonPhoto(photo: unknown): photo is SalonPhotoName {
  return typeof photo === 'string' && Object.hasOwn(salonPhotos, photo);
}

export function servicePhoto(name: string, customPhoto?: string | null): SalonPhotoSource {
  if (isSalonPhoto(customPhoto)) return customPhoto;
  const entry = posterService(name);
  if (entry) return entry.photo;
  if (/^hair\s*cut\s*(?:\+|&|and)\s*beard$/i.test(name.trim())) return 'haircut-beard';
  if (/beard|shav/i.test(name)) return 'beard';
  if (/facial|skin|face/i.test(name)) return 'warm-towel-facial';
  if (/blow[ -]?(dry|out)|styl(?:e|ing)/i.test(name)) return 'blowout';
  if (/hair|cut/i.test(name)) {
    if (/\b(men|male|gents)\b/i.test(name)) return 'haircut';
    if (/\b(women|female|ladies)\b/i.test(name)) return 'layered-haircut';
    return 'unisex-haircut';
  }
  return 'salon-chair';
}

export default function SalonPhoto({
  photo,
  icon: Icon,
  decorative = false,
  eager = false,
}: {
  photo: SalonPhotoSource;
  icon?: LucideIcon;
  decorative?: boolean;
  eager?: boolean;
}) {
  const paired = photo === 'unisex-haircut';
  const photos: SalonPhotoName[] = paired ? ['haircut', 'layered-haircut'] : [photo];

  return (
    <div className={paired ? 'salon-photo salon-photo-pair' : 'salon-photo'} aria-hidden={decorative || undefined}>
      {photos.map(name => (
        <img key={name}
          src={`/salon/${name}.webp`}
          alt={decorative ? '' : salonPhotos[name]}
          width={460}
          height={460}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
        />
      ))}
      {Icon && <span className="salon-photo-tool"><Icon size={23} strokeWidth={1.45} aria-hidden="true" /></span>}
    </div>
  );
}
