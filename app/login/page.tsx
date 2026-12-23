'use client';
import { useActionState, useState } from 'react';
import Image from 'next/image';
import { signIn } from './actions';
import { PasswordInput } from '@/lib/fx';
import ThemeSwitcher from '@/lib/theme';
import ForgotPassword from './forgot-password';

export default function Login() {
  const [error, action, pending] = useActionState(signIn, '');
  const [loginId, setLoginId] = useState('');
  return (
    <main className="auth login">
      <section className="login-brand-panel">
        <div className="login-brand-lockup">
          <div className="login-brand-wordmark">
            <strong>ALJAZEER</strong>
            <span>SOFTWARE SOLUTIONS</span>
          </div>
          <span className="login-env-pill">Team Portal</span>
        </div>
        <div className="login-orbit-scene" aria-hidden="true">
          <span className="login-core-flash" />
          <span className="login-pulse-ring pulse-blue" />
          <span className="login-pulse-ring pulse-orange" />
          <span className="login-software-piece piece-code"><Image src="/software/code.svg" width={28} height={28} alt="" /></span>
          <span className="login-software-piece piece-data"><Image src="/software/database.svg" width={28} height={28} alt="" /></span>
          <span className="login-software-piece piece-api"><Image src="/software/api.svg" width={28} height={28} alt="" /></span>
          <span className="login-software-piece piece-ui"><Image src="/software/interface.svg" width={28} height={28} alt="" /></span>
          <span className="login-software-piece piece-cloud"><Image src="/software/cloud-sync.svg" width={28} height={28} alt="" /></span>
          <div className="login-orbit orbit-one">
            <span className="login-orbit-track"><span className="login-orbit-node node-blue" /></span>
          </div>
          <div className="login-orbit orbit-two">
            <span className="login-orbit-track"><span className="login-orbit-node node-orange" /></span>
          </div>
          <div className="login-orbit orbit-three">
            <span className="login-orbit-track"><span className="login-orbit-node node-cyan" /></span>
          </div>
          <div className="login-brand-mark">
            <div className="login-logo-shell">
              <img src="/aljazeer-login.png" width="512" height="512" alt="Aljazeer logo" decoding="async" />
              <span className="login-logo-sheen" />
            </div>
            <span className="login-logo-spark spark-one" />
            <span className="login-logo-spark spark-two" />
            <span className="login-logo-spark spark-three" />
            <span className="login-logo-spark spark-four" />
            <span className="login-logo-spark spark-five" />
            <span className="login-logo-spark spark-six" />
            <span className="login-logo-spark spark-seven" />
            <span className="login-logo-spark spark-eight" />
          </div>
        </div>
        <div className="login-brand-copy">
          <p className="login-overline">UNIFIED WORKSPACE</p>
          <h1>Clarity for every workday.</h1>
          <p>Keep employee records, attendance, daily tasks, and client pipelines connected in one secure workspace built for Aljazeer teams.</p>
          <ul className="login-feature-strip" aria-label="Workspace highlights">
            <li><span aria-hidden="true" />Attendance &amp; Teams</li>
            <li><span aria-hidden="true" />Tasks &amp; Tracker</li>
            <li><span aria-hidden="true" />Leads &amp; Deals</li>
          </ul>
        </div>
        <div className="login-brand-footer"><span />A better way to work together</div>
      </section>
      <section className="login-form-side">
        <div className="login-theme-control"><ThemeSwitcher compact /></div>
        <div className="login-form-card">
          <div className="login-card-header">
            <div className="login-card-badge">
              <img src="/aljazeer-login.png" width="512" height="512" alt="" aria-hidden="true" />
              <span>ALJAZEER WORKSPACE</span>
            </div>
            <h2>Sign in</h2>
            <p className="sub">Use your work email or employee ID to access your account.</p>
          </div>
          <form action={action}>
            <div className="login-field-group">
              <label htmlFor="login-identifier">Work email or employee ID</label>
              <div className="login-field">
                <span className="login-field-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c.6-3.6 3.3-5.5 7-5.5s6.4 1.9 7 5.5" /></svg>
                </span>
                <input
                  id="login-identifier"
                  name="login"
                  autoComplete="username"
                  placeholder="name@company.com or AST001"
                  value={loginId}
                  onChange={event => setLoginId(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="login-field-group">
              <div className="login-label-row">
                <label htmlFor="login-password">Password</label>
                <ForgotPassword initialIdentifier={loginId} />
              </div>
              <div className="login-field">
                <span className="login-field-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" /></svg>
                </span>
                <PasswordInput
                  id="login-password"
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                />
              </div>
            </div>
            {error && (
              <p className="login-error-banner" role="alert">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v4.5M12 16h.01" /></svg>
                <span>{error}</span>
              </p>
            )}
            <button className="login-submit-btn" disabled={pending}>
              <span>{pending ? 'Signing in…' : 'Sign in'}</span>
              {!pending && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>}
            </button>
          </form>
          <div className="login-card-footer">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5.5c0 4.6 3 8.2 7 9.5 4-1.3 7-4.9 7-9.5V6l-7-3Z" /><path d="m9.2 12 1.9 1.9 3.7-3.9" /></svg>
            <span>Protected session access for Aljazeer team members</span>
          </div>
        </div>
        <p className="login-side-copyright">© Aljazeer Software Solutions</p>
      </section>
    </main>
  );
}
