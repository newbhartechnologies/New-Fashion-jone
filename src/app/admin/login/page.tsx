'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Mail, ArrowRight, ShieldCheck, Loader2, Sparkles, AlertCircle } from 'lucide-react';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/admin';

  const [email, setEmail] = useState('admin@fashionzone.com');
  const [password, setPassword] = useState('adminpassword123');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Invalid admin credentials.');
        return;
      }

      router.push(redirectPath);
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Network error occurred during login.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen px-6 py-12 justify-center">
      {/* Brand Header */}
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-900 to-brand-600 text-white flex items-center justify-center mx-auto shadow-elevated mb-3">
          <Sparkles className="w-7 h-7 text-purple-200" />
        </div>
        <h1 className="text-2xl font-black text-brand-900 tracking-tight">New Fashion jone</h1>
        <p className="text-xs font-semibold text-brand-600 uppercase tracking-widest mt-0.5">
          Store Admin Portal
        </p>
      </div>

      {/* Login Card */}
      <div className="bg-white border border-purple-100 rounded-3xl p-6 shadow-soft space-y-5">
        <div>
          <h2 className="text-base font-bold text-gray-900">Admin Sign In</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage appointments, slots, and customers on your smartphone.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-600">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Admin Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@fashionzone.com"
                className="w-full pl-10 pr-3 py-2.5 bg-purple-50/40 border border-purple-200/80 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-3 py-2.5 bg-purple-50/40 border border-purple-200/80 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-2 transition-all disabled:opacity-70 mt-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing In...</span>
              </>
            ) : (
              <>
                <span>Enter Admin Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-100 text-[11px] text-gray-600 space-y-1">
          <p className="font-semibold text-brand-900 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
            Default Demo Credentials:
          </p>
          <p>
            Email: <code className="font-mono text-brand-700">admin@fashionzone.com</code>
          </p>
          <p>
            Password: <code className="font-mono text-brand-700">adminpassword123</code>
          </p>
        </div>
      </div>

      {/* Back to Customer Site */}
      <div className="text-center mt-6">
        <Link
          href="/"
          className="text-xs font-semibold text-gray-500 hover:text-brand-600 transition-colors"
        >
          ← Return to Customer Website
        </Link>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center py-20 text-brand-600">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
