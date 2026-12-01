import type { LucideIcon } from 'lucide-react';

export const salonPhotos = {
  'layered-haircut': 'A stylist trimming a woman’s shoulder-length hair',
  haircut: 'A barber shaping a haircut',
  blowout: 'A stylist using a round brush to blow-dry a woman’s hair',
  beard: 'A precision beard trim',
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
} as const;

export type SalonPhotoName = keyof typeof salonPhotos;
type SalonPhotoSource = SalonPhotoName | 'unisex-haircut';

export function servicePhoto(name: string): SalonPhotoSource {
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
