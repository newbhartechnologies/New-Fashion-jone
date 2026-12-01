'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Scissors } from 'lucide-react';
import './login.css';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect');
  const redirectPath = redirect && /^\/admin(?:\/[a-z-]+)*$/.test(redirect) ? redirect : '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="staff-login">
      <div className="staff-login-masthead">
        <img src="/salon/salon-chair.webp" alt="" fetchPriority="high" />
        <div className="staff-login-brand">
          <span className="staff-login-mark"><Scissors size={23} aria-hidden="true" /></span>
          <p>New Fashion Jone</p>
          <span>Salon &middot; Agarpara</span>
        </div>
      </div>

      <div className="staff-login-content">
        <section className="staff-login-card" aria-labelledby="staff-login-title">
          <h1 id="staff-login-title">Admin sign in</h1>
          <p>Manage salon appointments, availability, and customers.</p>

          {error && (
            <div role="alert" className="staff-login-error">
              <AlertCircle size={17} aria-hidden="true" /><span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} aria-busy={isLoading}>
            <div>
              <label htmlFor="staff-email">Admin email</label>
              <div className="staff-login-field">
                <Mail size={17} aria-hidden="true" />
                <input id="staff-email" name="email" type="email" autoComplete="username" autoCapitalize="none" required
                  value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password">Password</label>
              <div className="staff-login-field staff-login-password">
                <Lock size={17} aria-hidden="true" />
                <input id="staff-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                  required value={password} onChange={event => setPassword(event.target.value)} />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(visible => !visible)}>
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button type="submit" className="staff-login-submit" disabled={isLoading}>
              <span>{isLoading ? 'Signing in…' : 'Sign in'}</span>
              {isLoading ? <Loader2 size={18} className="staff-login-spinner" aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
            </button>
          </form>
        </section>

        <Link href="/" className="staff-login-back"><ArrowLeft size={16} aria-hidden="true" /> Back to salon website</Link>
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
