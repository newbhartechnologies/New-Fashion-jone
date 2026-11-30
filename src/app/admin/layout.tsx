import AdminBottomNav from '@/components/admin/AdminBottomNav';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-surface-bg relative">
      <main className="flex-1 pb-20">{children}</main>
      <AdminBottomNav />
    </div>
  );
}
