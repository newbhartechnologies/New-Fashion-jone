import type { LucideIcon } from 'lucide-react';

export const salonPhotos = {
  haircut: 'A barber shaping a haircut',
  beard: 'A precision beard trim',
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

export function servicePhoto(name: string): SalonPhotoName {
  if (/beard|shav/i.test(name)) return 'beard';
  if (/facial|skin|face/i.test(name)) return 'facial';
  if (/hair|cut|style/i.test(name)) return 'haircut';
  return 'salon-chair';
}

export default function SalonPhoto({
  photo,
  icon: Icon,
  decorative = false,
  eager = false,
}: {
  photo: SalonPhotoName;
  icon?: LucideIcon;
  decorative?: boolean;
  eager?: boolean;
}) {
  return (
    <div className="salon-photo" aria-hidden={decorative || undefined}>
      <img
        src={`/salon/${photo}.webp`}
        alt={decorative ? '' : salonPhotos[photo]}
        width={460}
        height={460}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
      {Icon && <span className="salon-photo-tool"><Icon size={23} strokeWidth={1.45} aria-hidden="true" /></span>}
    </div>
  );
}
