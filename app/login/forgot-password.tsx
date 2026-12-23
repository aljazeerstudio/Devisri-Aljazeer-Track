'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createPasswordResetRequest, getPasswordResetAdmins } from './password-reset-actions';

type Admin = { id: number; full_name: string; email: string };

export default function ForgotPassword({ initialIdentifier }: { initialIdentifier: string }) {
  const [open, setOpen] = useState(false);
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  useEffect(() => setPortalRoot(document.body), []);

  useEffect(() => {
    if (!open || admins) return;
    let active = true;
    setLoadError('');
    getPasswordResetAdmins().then(items => { if (active) setAdmins(items); })
      .catch(() => { if (active) setLoadError('Administrators are unavailable right now. Please try again.'); });
    return () => { active = false; };
  }, [open, admins]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function show() {
    setIdentifier(initialIdentifier);
    setSelectedAdminId('');
    setError('');
    setOpen(true);
  }

  function askForConfirmation() {
    if (!identifier.trim()) {
      setError('Enter your work email or employee ID first.');
      return;
    }
    if (!selectedAdminId) {
      setError('Choose an administrator email.');
      return;
    }
    setError('');
    setConfirming(true);
  }

  async function confirmRequest() {
    setSending(true);
    setError('');
    try {
      await createPasswordResetRequest(identifier, Number(selectedAdminId));
      setConfirming(false);
      setOpen(false);
      setToast('Reset request sent for administrator review.');
    } catch {
      setError('The request could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const selectedAdmin = admins?.find(admin => String(admin.id) === selectedAdminId);

  return <>
    <a href="#forgot-password" className="forgot-password-link" onClick={event => { event.preventDefault(); show(); }}>Forgot password?</a>
    {open && <div className="credential-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="forgot-password-dialog" role="dialog" aria-modal="true" aria-labelledby="forgot-password-title">
        <button type="button" className="forgot-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
        <p className="eyebrow">Account assistance</p>
        <h2 id="forgot-password-title">Contact an administrator</h2>
        <p className="sub">Choose an administrator email to send a password reset request.</p>
        <label>Your work email or employee ID
          <input value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" required />
        </label>
        {loadError ? <p role="alert">{loadError}</p> : !admins ? <p className="reset-loading">Loading administrator emails…</p> : admins.length ?
          <label>Administrator email
            <select value={selectedAdminId} onChange={event => setSelectedAdminId(event.target.value)}>
              <option value="">Choose an admin email</option>
              {admins.map(admin => <option key={admin.id} value={admin.id}>{admin.email}</option>)}
            </select>
          </label> : <p className="reset-loading">No active administrators are available.</p>}
        {error && !confirming && <p role="alert">{error}</p>}
        <div className="forgot-dialog-actions">
          <button type="button" className="forgot-cancel" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" disabled={!admins?.length} onClick={askForConfirmation}>Send request</button>
        </div>
      </section>
      {confirming && <div className="reset-confirm-backdrop">
        <section className="reset-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-confirm-title">
          <p className="eyebrow">Confirm request</p>
          <h3 id="reset-confirm-title">Send the reset request?</h3>
          <p className="sub">The request will be sent to {selectedAdmin?.email} for review.</p>
          {error && <p role="alert">{error}</p>}
          <div className="row reset-confirm-actions">
            <button type="button" className="forgot-cancel" disabled={sending} onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" disabled={sending} onClick={() => void confirmRequest()}>{sending ? 'Sending…' : 'Confirm'}</button>
          </div>
        </section>
      </div>}
    </div>}
    {toast && portalRoot && createPortal(<div className="toastify-toast toastify-success" role="status">
      <span className="toastify-mark" aria-hidden="true">✓</span><span>{toast}</span>
      <button type="button" onClick={() => setToast('')} aria-label="Dismiss notification">×</button>
    </div>, portalRoot)}
  </>;
}
