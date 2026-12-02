import SalonBrand from '@/components/SalonBrand';

export default function Loading() {
  return <div className="premium-loading" role="status">
    <SalonBrand wordmark={false} />
    <span>Loading…</span>
  </div>;
}
