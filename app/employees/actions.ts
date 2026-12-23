'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { db, ensurePasswordResetSchema, ensureProfileSchema } from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';
import { tempPassword } from '@/lib/password';
import { saveProfilePhoto } from '@/lib/profile-photo';

export type CredentialDetails = {
  full_name: string;
  employee_id: string;
  email: string;
  temporary_password: string;
};

export type CredentialActionState = {
  error?: string;
  credentials?: CredentialDetails;
  emailSent?: boolean;
  message?: string;
};

const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export async function createEmployee(_: CredentialActionState, form: FormData): Promise<CredentialActionState> {
  await requireRole('admin');

  const employee_id = value(form, 'employee_id');
  const full_name = value(form, 'full_name');
  const email = value(form, 'email').toLowerCase();
  const mobile = value(form, 'mobile').replace(/[\s()-]/g, '');
  const designation = value(form, 'designation');
  const department = value(form, 'department');
  const blood_group = value(form, 'blood_group');
  const emergency_name = value(form, 'emergency_name');
  const emergency_phone = value(form, 'emergency_phone').replace(/[\s()-]/g, '');
  const emergency_relation = value(form, 'emergency_relation');
  const role = value(form, 'role') || 'employee';
  const allowedBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  if (![employee_id, full_name, email, mobile, blood_group, emergency_name, emergency_phone].every(Boolean))
    return { error: 'Fill in all required employee details.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' };
  if (!/^\+?\d{8,15}$/.test(mobile)) return { error: 'Enter a valid mobile number with 8 to 15 digits.' };
  if (!/^\+?\d{8,15}$/.test(emergency_phone)) return { error: 'Enter a valid emergency phone with 8 to 15 digits.' };
  if (!['employee', 'management', 'admin'].includes(role)) return { error: 'Choose a valid role.' };
  if (!allowedBloodGroups.includes(blood_group)) return { error: 'Choose a valid blood group.' };

  const temporary_password = tempPassword();
  let profilePicture: string | null = null;
  try {
    await ensureProfileSchema();
    profilePicture = await saveProfilePhoto(form.get('profile_picture'));
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not upload profile picture.' };
  }
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO users (employee_id,full_name,email,mobile,role,designation,department,profile_picture,can_access_leads,is_active,contact_verified,password_hash,must_change_password)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true) RETURNING id`,
      [employee_id, full_name, email, mobile, role, designation || null, department || null, profilePicture, form.has('leads'), form.has('active'), form.has('verified'), await bcrypt.hash(temporary_password, 12)]);
    const id = rows[0].id;
    await client.query(
      `INSERT INTO employee_details (user_id,blood_group,emergency_name,emergency_phone,emergency_relation)
       VALUES ($1,$2,$3,$4,$5)`, [id, blood_group, emergency_name, emergency_phone, emergency_relation || null]);
    await client.query('COMMIT');
    revalidatePath('/employees');
    const mail = await sendPasswordResetEmail({ to: email, name: full_name, employeeId: employee_id, temporaryPassword: temporary_password });
    return { credentials: { full_name, employee_id, email, temporary_password }, emailSent: mail.sent, message: mail.error };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505')
      return { error: 'That employee ID or email address is already in use.' };
    throw error;
  } finally {
    client.release();
  }
}

export async function resetEmployeePassword(_: CredentialActionState, form: FormData): Promise<CredentialActionState> {
  const admin = await requireRole('admin', 'management');
  await ensurePasswordResetSchema();
  const id = Number(form.get('id'));
  const requestId = Number(form.get('request_id')) || null;
  if (!id || id === admin.id) return { error: 'Use My account to change your own password.' };

  const temporary_password = tempPassword();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    if (requestId) {
      const request = await client.query<{ user_id: number }>(
        "SELECT user_id FROM password_reset_requests WHERE id=$1 AND admin_id=$2 AND status='pending' FOR UPDATE",
        [requestId, admin.id]);
      if (!request.rows[0] || request.rows[0].user_id !== id) {
        await client.query('ROLLBACK');
        return { error: 'This reset request is no longer available.' };
      }
    }
    const { rows } = await client.query<{ email: string; full_name: string; employee_id: string; role: string }>(
      "SELECT email, full_name, employee_id, role FROM users WHERE id=$1 AND employee_id NOT LIKE 'DELETED-%' FOR UPDATE", [id]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Employee not found.' };
    }
    if (admin.role === 'management' && rows[0].role !== 'employee') {
      await client.query('ROLLBACK');
      return { error: 'Management can reset employee passwords only.' };
    }
    await client.query(
      'UPDATE users SET password_hash=$1, must_change_password=true WHERE id=$2',
      [await bcrypt.hash(temporary_password, 12), id]);
    await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    if (requestId) await client.query(
      "UPDATE password_reset_requests SET status='completed', resolved_at=now(), resolved_by=$1 WHERE id=$2 AND admin_id=$1 AND status='pending'",
      [admin.id, requestId]);
    else await client.query(
      "UPDATE password_reset_requests SET status='completed', resolved_at=now(), resolved_by=$1 WHERE user_id=$2 AND status='pending'",
      [admin.id, id]);
    await client.query('COMMIT');
    const mail = await sendPasswordResetEmail({ to: rows[0].email, name: rows[0].full_name,
      employeeId: rows[0].employee_id, temporaryPassword: temporary_password });
    if (!requestId) {
      revalidatePath('/employees');
      revalidatePath('/');
    }
    return { credentials: { ...rows[0], temporary_password }, emailSent: mail.sent, message: mail.error };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteEmployee(form: FormData): Promise<void> {
  const admin = await requireRole('admin');
  await ensurePasswordResetSchema();
  const id = Number(form.get('id'));
  if (!Number.isInteger(id) || id < 1) redirect('/employees?msg=Choose%20a%20valid%20employee.');
  if (id === admin.id) redirect('/employees?msg=You%20cannot%20delete%20your%20own%20admin%20account.');

  const client = await db.connect();
  let message = '';
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ full_name: string; role: string; is_active: boolean }>(
      "SELECT full_name, role, is_active FROM users WHERE id=$1 AND employee_id NOT LIKE 'DELETED-%' FOR UPDATE", [id]);
    if (!rows[0]) {
      message = 'Employee not found or already deleted.';
      await client.query('ROLLBACK');
    } else if (rows[0].role === 'admin' && rows[0].is_active) {
      const admins = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM users WHERE role='admin' AND is_active AND employee_id NOT LIKE 'DELETED-%'");
      if (Number(admins.rows[0]?.count ?? 0) <= 1) {
        message = 'Keep at least one active admin account.';
        await client.query('ROLLBACK');
      }
    }

    if (!message) {
      await client.query('UPDATE teams SET lead_id=$1 WHERE lead_id=$2', [admin.id, id]);
      await client.query('DELETE FROM team_members WHERE user_id=$1', [id]);
      await client.query('DELETE FROM employee_details WHERE user_id=$1', [id]);
      await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await client.query('DELETE FROM password_reset_requests WHERE user_id=$1 OR admin_id=$1 OR resolved_by=$1', [id]);
      await client.query('UPDATE password_reset_requests SET resolved_by=NULL WHERE resolved_by=$1', [id]);
      await client.query('UPDATE leads SET assigned_to=NULL WHERE assigned_to=$1', [id]);
      await client.query('DELETE FROM lead_followups WHERE created_by=$1', [id]);
      await client.query('DELETE FROM attendance WHERE user_id=$1', [id]);
      await client.query('DELETE FROM eod_reports WHERE user_id=$1', [id]);
      await client.query('DELETE FROM task_history WHERE task_id IN (SELECT id FROM tasks WHERE user_id=$1)', [id]);
      await client.query('DELETE FROM tasks WHERE user_id=$1', [id]);
      await client.query('DELETE FROM users WHERE id=$1', [id]);
      await client.query('COMMIT');
      message = `${rows[0].full_name} was deleted and can no longer sign in.`;
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  revalidatePath('/employees');
  revalidatePath('/my-team');
  revalidatePath('/teams');
  revalidatePath('/directory');
  redirect(`/employees?msg=${encodeURIComponent(message)}`);
}
