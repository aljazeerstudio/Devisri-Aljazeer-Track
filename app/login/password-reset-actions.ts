'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { db, ensurePasswordResetSchema } from '@/lib/db';

export async function getPasswordResetAdmins() {
  await ensurePasswordResetSchema();
  const { rows } = await db.query<{ id: number; full_name: string; email: string }>(
    "SELECT id, full_name, email FROM users WHERE role='admin' AND is_active AND employee_id NOT LIKE 'DELETED-%' ORDER BY full_name");
  return rows;
}

export async function createPasswordResetRequest(identifier: string, adminId: number) {
  await ensurePasswordResetSchema();
  const login = identifier.trim();
  if (login && Number.isInteger(adminId) && adminId > 0) {
    await db.query(
      `INSERT INTO password_reset_requests (user_id, admin_id)
       SELECT u.id, a.id FROM users u JOIN users a ON a.id=$2
       WHERE (u.email=lower($1) OR u.employee_id=$1) AND u.is_active AND u.role IN ('employee','management')
         AND a.role='admin' AND a.is_active AND a.employee_id NOT LIKE 'DELETED-%'
       ON CONFLICT (user_id) WHERE status='pending' DO UPDATE SET admin_id=EXCLUDED.admin_id, created_at=now()`, [login, adminId]);
  }
  // Keep the response the same for unknown IDs and existing accounts.
  return true;
}

export async function dismissPasswordResetRequest(form: FormData) {
  const admin = await requireRole('admin');
  await ensurePasswordResetSchema();
  const id = Number(form.get('id'));
  await db.query(
    `UPDATE password_reset_requests SET status='dismissed', resolved_at=now(), resolved_by=$1
     WHERE id=$2 AND admin_id=$1 AND status='pending'`, [admin.id, id]);
  revalidatePath('/employees');
  revalidatePath('/');
}
