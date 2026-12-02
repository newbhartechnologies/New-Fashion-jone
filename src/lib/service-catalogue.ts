import type { Service } from '@/types';

export const hair = 'Hair Services';
export const beauty = 'Skin & Beauty';
export const catalogueCategories = [hair, beauty, 'Other Services'];

const entries = [
  ['Hair Cut', hair, 'unisex-haircut', 'Precision haircuts and personalized styling.', /^(haircut|haircutandstyling)$/],
  ['Hair Color', hair, 'color', 'Personalized hair colour for a refreshed look.', /^(haircolou?r(ing)?|globalcolou?r)$/],
  ['Hair Spa', hair, 'spa', 'Nourishing care for soft, smooth hair.', /^hairspa(treatment)?$/],
  ['Straightening', hair, 'straightening', 'Professional straightening for a smooth, polished finish.', /^(hair)?straightening$/],
  ['Conditioning', hair, 'conditioning', 'Deep conditioning for softer, more manageable hair.', /^(hair|deep)?conditioning(treatment)?$/],
  ['Shaving', hair, 'shaving', 'Precision shaving and professional grooming.', /^(clean|beard|hottowel)?(shave|shaving)$/],
  ['Highlights', hair, 'highlights', 'Highlights that add depth and dimension.', /^(hair)?highlights?$/],
  ['Blow Dry', hair, 'blowout', 'A polished, voluminous professional blow-dry.', /^(hair)?(blowdry|blowdrying|blowout)$/],
  ['Shampoo', hair, 'shampoo', 'Professional cleansing for clean, refreshed hair.', /^(shampoo(ing)?|hairwash(ing)?)$/],
  ['Oil Massage', hair, 'oil', 'A relaxing oil massage for the hair and scalp.', /^(hair|scalp|head)?oilmassage$/],
  ['Facial', beauty, 'warm-towel-facial', 'Professional facial care for refreshed, radiant-looking skin.', /^(skin)?facial$/],
  ['Detanning', beauty, 'detanning', 'Skin care for the appearance of uneven tanning.', /^(face|skin)?detan(ning|treatment)?$/],
  ['Pedicure', beauty, 'pedicure', 'Professional foot and nail care with a polished finish.', /^pedicure$/],
  ['Eyebrow Threading', beauty, 'threading', 'Precision eyebrow shaping with thread.', /^(eyebrows?|brows?)?threading$/],
  ['Waxing', beauty, 'waxing', 'Professional waxing for smooth, well-groomed skin.', /^(body)?wax(ing)?$/],
  ['Manicure', beauty, 'manicure', 'Professional hand and nail care with a refined finish.', /^manicure$/],
  ['Face Massage', beauty, 'massage', 'A relaxing massage for a refreshed feeling.', /^fac(e|ial)massage$/],
] as const;

export const posterServices = entries.map(([name, category, photo, description, aliases]) => ({ name, category, photo, description, aliases }));

export function posterService(name: string) {
  const normalized = name.toLowerCase().replace(/[^a-z]/g, '');
  return posterServices.find(entry => entry.aliases.test(normalized));
}

export function serviceCategory(service: Pick<Service, 'name' | 'catalogue_category'>) {
  const { name, catalogue_category } = service;
  return catalogue_category || (posterService(name)?.category ?? (/hair|beard|barber|groom/i.test(name) ? hair : /skin|facial|nail/i.test(name) ? beauty : 'Other Services'));
}

export function catalogue(services: Service[]) {
  return [
    ...services.map(service => ({
      id: service.id,
      name: service.name,
      description: service.description || posterService(service.name)?.description,
      category: serviceCategory(service),
      service,
    })),
    ...posterServices.filter(entry => !services.some(service => posterService(service.name) === entry))
      .map(({ name, category, description }) => ({ name, category, description, id: name, service: null })),
  ];
}
