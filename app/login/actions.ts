'use server';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { createSession, destroySession } from '@/lib/auth';

// In memory: resets on restart. Use a shared store if you run several servers.
const attempts = new Map<string, { count: number; until: number }>();

export async function signIn(_: string, form: FormData): Promise<string> {
  const login = String(form.get('login') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const key = login.toLowerCase();
  const prev = attempts.get(key);
  const record = prev && prev.until > Date.now() ? prev : { count: 0, until: Date.now() + 15 * 60_000 };
  if (record.count >= 10) return 'Too many attempts. Try again in 15 minutes.';
  record.count++;
  attempts.set(key, record);

  const { rows } = await db.query<{ id: number; password_hash: string; must_change_password: boolean }>(
    'SELECT id, password_hash, must_change_password FROM users WHERE (email = lower($1) OR employee_id = $1) AND is_active',
    [login]);
  if (!rows[0]) return 'Email or employee ID is incorrect.';
  if (!(await bcrypt.compare(password, rows[0].password_hash))) return 'Password is incorrect.';

  attempts.delete(key);
  await createSession(rows[0].id);
  if (rows[0].must_change_password) redirect('/change-password');
  redirect('/');
}

export async function signOut() {
  await destroySession();
  redirect('/login');
}
