import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { LEGACY_COOKIES, SESSION_COOKIE } from '@/lib/auth/session';

export async function POST() {
  const cookieStore = cookies();
  [SESSION_COOKIE, 'user-info', ...LEGACY_COOKIES].forEach((name) => cookieStore.delete(name));
  return NextResponse.json({ success: true });
}
