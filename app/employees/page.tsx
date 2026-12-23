import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { db, ensurePasswordResetSchema, ensureProfileSchema } from '@/lib/db';
import { Shell, text } from '@/lib/ui';
import { CreateEmployeeForm, DeleteEmployeeForm, ResetEmployeePasswordForm, ResetPasswordRequestForm } from './credential-forms';
import { dismissPasswordResetRequest } from '@/app/login/password-reset-actions';
import { saveProfilePhoto } from '@/lib/profile-photo';

const FIELDS = [['employee_id', 'Employee ID', 'text'], ['full_name', 'Full name', 'text'], ['email', 'Email', 'email'],
  ['mobile', 'Mobile', 'tel'], ['designation', 'Designation', 'text'], ['department', 'Department', 'text'],
  ['emergency_name', 'Emergency contact name', 'text'], ['emergency_phone', 'Emergency phone', 'tel'],
  ['emergency_relation', 'Emergency contact relationship', 'text']];
const REQUIRED_FIELDS = ['employee_id', 'full_name', 'email', 'mobile', 'emergency_name', 'emergency_phone'];
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
function go(msg: string): never {
  return redirect(`/employees?msg=${encodeURIComponent(msg)}`);
}

async function save(f: FormData) {
  'use server';
  const me = await requireRole('admin');
  const id = Number(f.get('id')) || null;
  if (!id) go('Use the create employee form to add a new account.');
  if ([...REQUIRED_FIELDS, 'blood_group'].some(k => !text(f, k))) go('Fill all required fields');
  const mobile = text(f, 'mobile').replace(/[\s()-]/g, '');
  const emergencyPhone = text(f, 'emergency_phone').replace(/[\s()-]/g, '');
  if (!/^\+?\d{8,15}$/.test(mobile)) go('Enter a valid mobile number with 8 to 15 digits.');
  if (!/^\+?\d{8,15}$/.test(emergencyPhone)) go('Enter a valid emergency phone with 8 to 15 digits.');
  const self = id === me.id; // an admin cannot lock themselves out
  const email = text(f, 'email').toLowerCase();
  await ensureProfileSchema();
  let profilePicture: string | null = null;
  try {
    profilePicture = await saveProfilePhoto(f.get('profile_picture'));
  } catch (error) {
    go(error instanceof Error ? error.message : 'Could not upload profile picture.');
  }
  const values = [text(f, 'employee_id'), text(f, 'full_name'), email, mobile,
    self ? 'admin' : text(f, 'role'), f.has('leads'), self || f.has('active'), f.has('verified')];
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE users SET employee_id=$1, full_name=$2, email=$3, mobile=$4, role=$5, can_access_leads=$6,
       is_active=$7, contact_verified=$8, designation=$10, department=$11,
       profile_picture=COALESCE($12,profile_picture) WHERE id=$9 AND employee_id NOT LIKE 'DELETED-%' RETURNING id`,
      [...values, id, text(f, 'designation') || null, text(f, 'department') || null, profilePicture]);
    if (!rows[0]) go('Employee not found.');
    await client.query(
      `INSERT INTO employee_details (user_id,blood_group,emergency_name,emergency_phone,emergency_relation) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO UPDATE
       SET blood_group=$2, emergency_name=$3, emergency_phone=$4, emergency_relation=$5`,
      [id, text(f, 'blood_group'), text(f, 'emergency_name'), emergencyPhone, text(f, 'emergency_relation') || null]);
    if (!self && !f.has('active')) await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function toggleActive(f: FormData) {
  'use server';
  const me = await requireRole('admin');
  const id = Number(f.get('id'));
  if (!id || id === me.id) go('You cannot deactivate your own account.');
  const { rows } = await db.query<{ is_active: boolean; full_name: string }>(
    "UPDATE users SET is_active=NOT is_active WHERE id=$1 AND employee_id NOT LIKE 'DELETED-%' RETURNING is_active, full_name", [id]);
  if (!rows[0]) go('Employee not found or permanently deleted.');
  if (!rows[0].is_active) {
    await db.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    await db.query(
      "UPDATE password_reset_requests SET status='dismissed', resolved_at=now(), resolved_by=$1 WHERE user_id=$2 AND status='pending'",
      [me.id, id]);
  }
  go(`${rows[0].full_name} ${rows[0].is_active ? 'activated' : 'deactivated'}.`);
}

export default async function Employees({ searchParams }: { searchParams: Promise<{ edit?: string; msg?: string }> }) {
  const user = await requireRole('admin', 'management');
  const q = await searchParams;
  await ensurePasswordResetSchema();
  await ensureProfileSchema();
  const { rows } = await db.query(
    `SELECT * FROM users u LEFT JOIN employee_details d ON d.user_id=u.id
     WHERE u.employee_id NOT LIKE 'DELETED-%' ORDER BY full_name`);
  const resetRequests = user.role === 'admin' ? (await db.query(
    `SELECT r.id, r.user_id, u.full_name AS "Employee", u.employee_id AS "Employee ID", u.email AS "Email",
       to_char(r.created_at AT TIME ZONE 'Asia/Kolkata','DD Mon YYYY, HH12:MI AM') AS "Requested"
     FROM password_reset_requests r JOIN users u ON u.id=r.user_id
     WHERE r.admin_id=$1 AND r.status='pending' AND u.is_active AND u.employee_id NOT LIKE 'DELETED-%'
     ORDER BY r.created_at`, [user.id])).rows : [];
  const e = user.role === 'admin' ? rows.find(r => String(r.id) === q.edit && !String(r.employee_id).startsWith('DELETED-')) : undefined;
  return (
    <Shell user={user} title="Employees">
      {q.msg && <p className="toast" role="status">{q.msg}</p>}
      {user.role === 'admin' && (e ? <>
        <form action={save} key={q.edit ?? 'edit'} className="grid">
          <input type="hidden" name="id" value={e.id} />
          <label>Profile picture<input name="profile_picture" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          {FIELDS.map(([k, label, type]) => <label key={k}>{label}
            <input name={k} type={type} inputMode={type === 'tel' ? 'tel' : undefined} defaultValue={e?.[k] ?? ''} required={REQUIRED_FIELDS.includes(k)}
              placeholder={type === 'tel' ? '+91 98765 43210' : undefined} /></label>)}
          <label>Blood group<select name="blood_group" defaultValue={e?.blood_group ?? ''} required>
            <option value="">Select</option>{BLOOD.map(g => <option key={g}>{g}</option>)}</select></label>
          <label>Management role<select name="role" defaultValue={e?.role ?? 'employee'}><option value="employee">Employee</option><option value="management">Management</option><option value="admin">Admin</option></select></label>
          <div className="row">
            <label><input type="checkbox" name="active" defaultChecked={e?.is_active ?? true} /> Active</label>
            <label><input type="checkbox" name="verified" defaultChecked={e?.contact_verified} /> Contact verified</label>
            <label><input type="checkbox" name="leads" defaultChecked={e?.can_access_leads} /> Leads and deals access</label>
          </div>
          <button>Save changes</button>
        </form>
        {e.id !== user.id && <ResetEmployeePasswordForm id={e.id} fullName={e.full_name} />}
      </> : <section><h2>Add Employee</h2><CreateEmployeeForm /></section>)}
      {user.role === 'admin' && <section id="password-reset-requests"><h2>Pending Password Reset Requests</h2>
        {resetRequests.length ? <div className="scroll"><table>
          <thead><tr><th>Employee</th><th>Employee ID</th><th>Email</th><th>Requested</th><th>Action</th></tr></thead>
          <tbody>{resetRequests.map(request => <tr key={request.id}>
            <td>{request.Employee}</td><td>{request['Employee ID']}</td><td>{request.Email}</td><td>{request.Requested}</td>
            <td><div className="reset-request-table-actions">
              <ResetPasswordRequestForm id={request.user_id} requestId={request.id} fullName={request.Employee} />
              <form action={dismissPasswordResetRequest}>
                <input type="hidden" name="id" value={request.id} />
                <button type="submit" className="dismiss-request">Dismiss</button>
              </form>
            </div></td>
          </tr>)}</tbody>
        </table></div> : <p className="sub">No pending requests.</p>}
      </section>}
      <section><h2>Team Members</h2><div className="scroll"><table>
        <thead><tr><th>Employee</th><th>Role</th><th>Status</th><th>Access</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id}>
          <td>{user.role === 'admin' ? <Link href={`/employees?edit=${r.id}`}>{r.full_name}</Link> : r.full_name}<small>{`${r.employee_id} · ${r.email}`}</small></td>
          <td>{r.role}</td><td><span className={`chip ${r.is_active ? 'present' : 'absent'}`}>{r.is_active ? 'Active' : 'Inactive'}</span></td>
          <td>{r.id === user.id ? <span className="sub">Your account</span> : user.role === 'admin' ?
            <div className="employee-access-actions">
              <form action={toggleActive}><input type="hidden" name="id" value={r.id} />
                <button className={r.is_active ? 'employee-deactivate' : ''}>{r.is_active ? 'Deactivate' : 'Activate'}</button></form>
              <DeleteEmployeeForm id={r.id} fullName={r.full_name} />
            </div> : r.role === 'employee' ? <ResetEmployeePasswordForm id={r.id} fullName={r.full_name} /> : <span className="sub">Admin only</span>}</td>
        </tr>)}</tbody>
      </table></div></section>
    </Shell>
  );
}
