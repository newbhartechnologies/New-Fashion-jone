export default function SalonBrand({
  wordmark = true,
  variant = 'monogram',
}: { wordmark?: boolean; variant?: 'monogram' | 'square' | 'horizontal' }) {
  if (variant === 'horizontal') {
    return <img className="official-logo official-logo-horizontal" src="/brand/logo-horizontal.webp"
      width={720} height={240} alt="New Fashion Jone Unisex Salon" />;
  }

  const square = variant === 'square';
  return (
    <span className="salon-brand">
      <img className={square ? 'official-logo' : undefined}
        src={square ? '/brand/logo-original.webp' : '/brand/monogram.webp'}
        width={48} height={square ? 48 : 40} alt={wordmark ? '' : 'New Fashion Jone'} />
      {wordmark && <span>New Fashion Jone<small>Unisex Salon</small></span>}
    </span>
  );
}
