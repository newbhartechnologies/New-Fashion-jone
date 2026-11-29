import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: 'Email and password are required' },
        { status: 400 }
      );
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. If Supabase configured, attempt Supabase Auth
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (!error && data?.session) {
        const response = NextResponse.json({
          success: true,
          admin: {
            id: data.user.id,
            email: data.user.email,
            full_name: data.user.user_metadata?.full_name || 'Salon Admin',
            role: 'admin',
          },
        });

        // Set secure cookie
        response.cookies.set('fz_admin_session', data.session.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 7, // 7 days
        });

        return response;
      }
    }

    // 2. Local fallback verification
    const expectedEmail = (process.env.ADMIN_EMAIL || 'admin@fashionzone.com').toLowerCase();
    const expectedPassword = process.env.ADMIN_PASSWORD || 'adminpassword123';

    if (trimmedEmail === expectedEmail && password === expectedPassword) {
      const token = crypto.createHmac('sha256', 'fz_secret_key').update(`${trimmedEmail}:${Date.now()}`).digest('hex');

      const response = NextResponse.json({
        success: true,
        admin: {
          id: 'admin_1',
          email: expectedEmail,
          full_name: 'Store Admin',
          role: 'admin',
        },
      });

      response.cookies.set('fz_admin_session', `local_${token}`, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });

      return response;
    }

    return NextResponse.json(
      { success: false, error: 'Invalid email or password' },
      { status: 401 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Authentication failed' },
      { status: 500 }
    );
  }
}
