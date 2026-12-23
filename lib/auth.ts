import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect, forbidden } from 'next/navigation';
import { db } from './db';

export type Role = 'admin' | 'management' | 'employee';
export type User = {
  id: number; employee_id: string; full_name: string; role: Role;
  can_access_leads: boolean; must_change: boolean; leads_team: boolean;
};
export const hasLeadsAccess = (user: Pick<User, 'role' | 'can_access_leads'>) =>
  user.role === 'admin' || user.can_access_leads;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const HOURS = 8;

export async function createSession(userId: number) {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + HOURS * 3600_000);
  await db.query('INSERT INTO sessions VALUES ($1,$2,$3)', [hash(token), userId, expires]);
  (await cookies()).set('session', token, {
    httpOnly: true, sameSite: 'lax', path: '/', expires, secure: process.env.NODE_ENV === 'production',
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get('session')?.value;
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  jar.delete('session');
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get('session')?.value;
  if (!token) return null;
  const { rows } = await db.query<User>(
    `SELECT u.id, u.employee_id, u.full_name, u.role, u.can_access_leads, u.must_change_password AS must_change,
      EXISTS (SELECT 1 FROM teams t WHERE t.lead_id = u.id) AS leads_team
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`, [hash(token)]);
  return rows[0] ?? null;
}

// Every protected page and action calls this. A temporary password must be changed first.
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.must_change) redirect('/change-password');
  return user;
}
export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) forbidden();
  return user;
}
export async function requireLeads() {
  const user = await requireUser();
  if (!hasLeadsAccess(user)) forbidden();
  return user;
}
export async function requireTeamAccess() {
  const user = await requireUser();
  if (!user.leads_team && user.role === 'employee') forbidden();
  return user;
}
