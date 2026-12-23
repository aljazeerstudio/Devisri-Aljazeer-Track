import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createSession, requireRole, requireUser } from '@/lib/auth';
import { db, ensureProfileSchema } from '@/lib/db';
import { Shell } from '@/lib/ui';
import { weak } from '@/lib/password';
import { PasswordInput } from '@/lib/fx';
import { saveProfilePhoto } from '@/lib/profile-photo';

async function change(f: FormData) {
  'use server';
  const u = await requireRole('admin', 'management');
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id=$1', [u.id]);
  const next = String(f.get('next') ?? '');
  if (!(await bcrypt.compare(String(f.get('current') ?? ''), rows[0].password_hash)))
    redirect('/account?msg=Current+password+is+wrong');
  if (weak(next) || next !== String(f.get('again') ?? ''))
    redirect('/account?msg=Use+8%2B+characters+with+letters+and+numbers%2C+and+repeat+it+exactly');
  await db.query('UPDATE users SET password_hash=$1, must_change_password=false WHERE id=$2', [await bcrypt.hash(next, 12), u.id]);
  await db.query('DELETE FROM sessions WHERE user_id=$1', [u.id]); // signs out other devices
  await createSession(u.id);
  redirect('/account?msg=Password+updated');
}

async function saveProfile(f: FormData) {
  'use server';
  const u = await requireRole('admin', 'management');
  const email = String(f.get('email') ?? '').trim().toLowerCase();
  const mobile = String(f.get('mobile') ?? '').replace(/[\s()-]/g, '');
  const designation = String(f.get('designation') ?? '').trim();
  const department = String(f.get('department') ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    redirect('/account?msg=Enter+a+valid+email+address');
  if (mobile && !/^\+?\d{8,15}$/.test(mobile))
    redirect('/account?msg=Enter+a+valid+mobile+number');
  await ensureProfileSchema();
  let profilePicture: string | null = null;
  try {
    profilePicture = await saveProfilePhoto(f.get('profile_picture'));
  } catch (error) {
    redirect(`/account?msg=${encodeURIComponent(error instanceof Error ? error.message : 'Could not upload profile picture.')}`);
  }
  await db.query(
    'UPDATE users SET email=$1, mobile=$2, designation=$3, department=$4, profile_picture=COALESCE($5,profile_picture) WHERE id=$6',
    [email, mobile || null, designation || null, department || null, profilePicture, u.id],
  );
  revalidatePath('/account');
  revalidatePath('/directory');
  revalidatePath('/employees');
  redirect('/account?msg=Profile+updated');
}

export default async function Account({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await requireUser();
  const { msg } = await searchParams;
  await ensureProfileSchema();
  const { rows: [profile] } = await db.query(
    `SELECT u.email, u.mobile, u.designation, u.department, u.profile_picture, d.blood_group, d.emergency_name, d.emergency_phone
     FROM users u LEFT JOIN employee_details d ON d.user_id=u.id WHERE u.id=$1`, [user.id]);
  return (
    <Shell user={user} title="My Account">
      <section className="profile-card">
        {profile.profile_picture
          ? <img className="profile-avatar" src={profile.profile_picture} alt={`${user.full_name} profile`} />
          : <div className="profile-avatar">{user.full_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</div>}
        <div><h2>{user.full_name}</h2><p className="sub">{profile.designation || user.role} · {profile.department || 'Aljazeer Software Solutions'}</p></div>
        <span className="chip present">Active account</span>
      </section>
      <section><h2>Profile Details</h2><div className="profile-grid">
        <div><small>Employee ID</small><b>{user.employee_id}</b></div><div><small>Work email</small><b>{profile.email}</b></div>
        <div><small>Mobile</small><b>{profile.mobile || 'Not provided'}</b></div><div><small>Department</small><b>{profile.department || 'Not assigned'}</b></div>
        <div><small>Blood group</small><b>{profile.blood_group || 'Not provided'}</b></div><div><small>Emergency contact</small><b>{profile.emergency_name ? `${profile.emergency_name} · ${profile.emergency_phone || ''}` : 'Not provided'}</b></div>
      </div></section>
      {(user.role === 'admin' || user.role === 'management') && <>
      <section><h2>Edit Profile</h2><p className="sub">Update your profile information.</p>
      <form action={saveProfile} className="grid">
        <label>Profile picture<input name="profile_picture" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <label>Work email<input name="email" type="email" defaultValue={profile.email} required /></label>
        <label>Mobile<input name="mobile" type="tel" defaultValue={profile.mobile ?? ''} placeholder="+91 98765 43210" /></label>
        <label>Designation<input name="designation" defaultValue={profile.designation ?? ''} /></label>
        <label>Department<input name="department" defaultValue={profile.department ?? ''} /></label>
        <button>Save profile</button>
      </form></section>
      <section><h2>Security</h2><p className="sub">Update your password to keep your account secure.</p>
      {msg && <p className="toast" role="status">{msg}</p>}
      <form action={change} className="grid">
        <label>Current password<PasswordInput name="current" autoComplete="current-password" required /></label>
        <label>New password (8+ characters)<PasswordInput name="next" autoComplete="new-password" required minLength={8} /></label>
        <label>Repeat new password<PasswordInput name="again" autoComplete="new-password" required minLength={8} /></label>
        <button>Change password</button>
      </form>
      </section></>}
    </Shell>
  );
}
