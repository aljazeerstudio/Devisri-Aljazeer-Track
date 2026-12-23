import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { createSession, currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { weak } from '@/lib/password';
import { PasswordInput } from '@/lib/fx';

async function change(f: FormData) {
  'use server';
  const u = await currentUser();
  if (!u) redirect('/login');
  const next = String(f.get('next') ?? '');
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id=$1', [u.id]);
  if (!(await bcrypt.compare(String(f.get('current') ?? ''), rows[0].password_hash)))
    redirect('/change-password?msg=Previous+password+is+wrong');
  if (weak(next) || next !== String(f.get('again') ?? ''))
    redirect('/change-password?msg=Use+8%2B+characters+with+letters+and+numbers%2C+and+repeat+it+exactly');
  if (await bcrypt.compare(next, rows[0].password_hash)) redirect('/change-password?msg=Choose+a+different+password');
  await db.query('UPDATE users SET password_hash=$1, must_change_password=false WHERE id=$2', [await bcrypt.hash(next, 12), u.id]);
  await db.query('DELETE FROM sessions WHERE user_id=$1', [u.id]);
  await createSession(u.id);
  redirect('/');
}

export default async function ChangePassword({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!user.must_change) redirect('/');
  const { msg } = await searchParams;
  return (
    <div className="auth-page">
      <main className="auth auth-card">
        <div className="brand">
          <img src="/aljazeer-login.png" width="512" height="512" alt="Aljazeer company logo" />
          <span>Aljazeer<small>Software Solutions</small></span>
        </div>
        <div className="auth-card-heading">
          <h1>Secure Your Account</h1>
          <p className="sub">Enter your temporary password, then choose a new password to continue.</p>
        </div>
        {msg && <p className="login-error-banner" role="alert">{msg}</p>}
        <form action={change}>
          <div className="login-field-group">
            <label htmlFor="pw-current">Temporary password</label>
            <PasswordInput id="pw-current" name="current" autoComplete="current-password" placeholder="Enter temporary password" required />
          </div>
          <div className="login-field-group">
            <label htmlFor="pw-next">New password</label>
            <PasswordInput id="pw-next" name="next" autoComplete="new-password" placeholder="8+ characters with letters & numbers" required minLength={8} />
          </div>
          <div className="login-field-group">
            <label htmlFor="pw-again">Repeat new password</label>
            <PasswordInput id="pw-again" name="again" autoComplete="new-password" placeholder="Repeat your new password" required minLength={8} />
          </div>
          <button className="auth-submit-btn">Save and continue</button>
        </form>
      </main>
    </div>
  );
}
