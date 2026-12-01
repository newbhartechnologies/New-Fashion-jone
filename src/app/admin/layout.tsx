import AdminBottomNav from '@/components/admin/AdminBottomNav';
import '../studio.css';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="salon-admin relative flex min-h-screen flex-1 flex-col">
      <main className="admin-main min-w-0 flex-1 pb-20">{children}</main>
      <AdminBottomNav />
    </div>
  );
}
