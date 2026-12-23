'use client';

import { useActionState, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { createEmployee, deleteEmployee, resetEmployeePassword, type CredentialActionState, type CredentialDetails } from './actions';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const INITIAL: CredentialActionState = {};

export function CredentialPopup({ credentials, emailSent, emailError, onClose }: { credentials: CredentialDetails; emailSent?: boolean; emailError?: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setPortalRoot(document.body);
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(credentials.temporary_password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (!portalRoot) return null;
  return createPortal(<div className="credential-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="credential-popup" role="dialog" aria-modal="true" aria-labelledby="credential-title">
      <div className="credential-mark" aria-hidden="true">&#10003;</div>
      <p className="eyebrow">Account ready</p>
      <h2 id="credential-title">Temporary Sign-In Details</h2>
      <p className="sub">Share these details securely with {credentials.full_name}. The temporary password is shown only now.</p>
      <dl className="credential-list">
        <div><dt>Employee</dt><dd>{credentials.full_name}</dd></div>
        <div><dt>Employee ID</dt><dd>{credentials.employee_id}</dd></div>
        <div><dt>Email</dt><dd>{credentials.email}</dd></div>
        <div className="credential-password"><dt>Temporary password</dt><dd><code>{credentials.temporary_password}</code></dd></div>
      </dl>
      <p className="credential-note">They must choose a new password the first time they sign in.</p>
      {emailSent === true && <p className="credential-note" role="status">A temporary password email was sent to {credentials.email}.</p>}
      {emailSent === false && <p className="reset-email-warning" role="status">Email not sent. {emailError} Share the temporary password securely.</p>}
      <div className="row credential-actions">
        <button type="button" className="secondary" onClick={onClose}>Done</button>
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy temporary password'}</button>
      </div>
    </section>
  </div>, portalRoot);
}

export function CreateEmployeeForm() {
  const [state, action, pending] = useActionState(createEmployee, INITIAL);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => { if (state.credentials) setDismissed(false); }, [state.credentials]);
  return <>
    <form action={action} className="grid">
      <fieldset><legend>Employee Information</legend>
        <label>Profile picture<input name="profile_picture" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <label>Employee ID<input name="employee_id" autoComplete="off" required /></label>
        <label>Full name<input name="full_name" autoComplete="name" required /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Mobile<input name="mobile" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" required /></label>
        <label>Designation<input name="designation" /></label>
        <label>Department<input name="department" /></label>
      </fieldset>
      <fieldset><legend>Emergency and Medical Details</legend>
        <label>Emergency contact name<input name="emergency_name" required /></label>
        <label>Emergency phone<input name="emergency_phone" type="tel" inputMode="tel" placeholder="+91 98765 43210" required /></label>
        <label>Relationship<input name="emergency_relation" /></label>
        <label>Blood group<select name="blood_group" defaultValue="" required>
          <option value="">Select</option>{BLOOD.map(group => <option key={group}>{group}</option>)}
        </select></label>
      </fieldset>
      <fieldset><legend>Access and Status</legend>
        <label>Management role<select name="role" defaultValue="employee"><option value="employee">Employee</option><option value="management">Management</option><option value="admin">Admin</option></select></label>
        <div className="row">
          <label><input type="checkbox" name="active" defaultChecked /> Active</label>
          <label><input type="checkbox" name="verified" /> Contact verified</label>
          <label><input type="checkbox" name="leads" /> Leads and deals access</label>
        </div>
      </fieldset>
      {state.error && <p role="alert">{state.error}</p>}
      <button disabled={pending}>{pending ? 'Creating account...' : 'Create employee account'}</button>
    </form>
    {state.credentials && !dismissed && <CredentialPopup credentials={state.credentials} emailSent={state.emailSent}
      emailError={state.message} onClose={() => setDismissed(true)} />}
  </>;
}
export function ResetEmployeePasswordForm({ id, fullName }: { id: number; fullName: string }) {
  const [state, action, pending] = useActionState(resetEmployeePassword, INITIAL);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => { if (state.credentials) setDismissed(false); }, [state.credentials]);

  return <>
    <section className="reset-panel">
      <h2>Reset Password</h2>
      <p className="sub">Generate a temporary password for {fullName}. Their active sessions will be signed out.</p>
      {state.error && <p role="alert">{state.error}</p>}
      <form action={action}><input type="hidden" name="id" value={id} />
        <button disabled={pending} className="danger">{pending ? 'Resetting...' : 'Reset and show temporary password'}</button>
      </form>
    </section>
    {state.credentials && !dismissed && <CredentialPopup credentials={state.credentials} emailSent={state.emailSent} emailError={state.message} onClose={() => setDismissed(true)} />}
  </>;
}

export function DeleteEmployeeForm({ id, fullName }: { id: number; fullName: string }) {
  return <form action={deleteEmployee} className="employee-delete-form" onSubmit={event => {
    if (!window.confirm(`Permanently remove ${fullName}'s portal access? Existing work records will be kept.`)) event.preventDefault();
  }}>
    <input type="hidden" name="id" value={id} />
    <button type="submit" className="employee-delete">Delete employee</button>
  </form>;
}

export function ResetPasswordRequestForm({ id, requestId, fullName }: { id: number; requestId: number; fullName: string }) {
  const [state, action, pending] = useActionState(resetEmployeePassword, INITIAL);
  const [dismissed, setDismissed] = useState(false);
  const router = useRouter();
  useEffect(() => { if (state.credentials) setDismissed(false); }, [state.credentials]);

  return <>
    <form action={action} className="reset-request-inline-form">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="request_id" value={requestId} />
      <button disabled={pending}>{pending ? 'Resetting...' : 'Reset & email'}</button>
    </form>
    {state.error && <p className="reset-request-error" role="alert">{state.error}</p>}
    {state.credentials && !dismissed && <CredentialPopup credentials={state.credentials} emailSent={state.emailSent} emailError={state.message}
      onClose={() => { setDismissed(true); router.refresh(); }} />}
  </>;
}
