import type { ReactNode } from 'react';
import { hasLeadsAccess, type User } from './auth';
import Nav from './nav';
import ThemeSwitcher from './theme';
import { db, ensurePasswordResetSchema } from './db';
import AdminResetAlert, { type PendingResetRequest } from './admin-reset-alert';
import SignOutForm from './signout-form';

export const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
export const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function Shell({ user, title, children }: { user: User; title: string; children: ReactNode }) {
  const boss = user.role !== 'employee';
  let resetRequests: PendingResetRequest[] = [];
  if (user.role === 'admin') {
    await ensurePasswordResetSchema();
    const { rows } = await db.query<PendingResetRequest>(
      `SELECT r.id, r.user_id, u.full_name, u.employee_id,
         to_char(r.created_at AT TIME ZONE 'Asia/Kolkata','DD Mon HH12:MI AM') AS requested_at
       FROM password_reset_requests r JOIN users u ON u.id=r.user_id
       WHERE r.admin_id=$1 AND r.status='pending' AND u.is_active AND u.employee_id NOT LIKE 'DELETED-%'
       ORDER BY r.created_at`, [user.id]);
    resetRequests = rows;
  }
  const links = [['/', 'Dashboard'], ['/tracker', 'Tasks and Tracker'], ['/attendance', 'Check in Logs'], ['/chat', 'Chat'], ['/directory', 'Directory'],
    ...(boss || user.leads_team ? [['/my-team', 'Team Work']] : []),
    ...(boss ? [['/team', 'Team Activity']] : []),
    ...(boss ? [['/teams', 'Teams'], ['/employees', 'Employees']] : []),
    ...(hasLeadsAccess(user) ? [['/leads', 'Leads and Deals']] : []), ['/account', 'My Account']];
  return (
    <div className="app">
      <aside>
        <div className="brand"><img src="/aljazeer-login.png" alt="Aljazeer company logo" /><span>Aljazeer<small>Software Solutions</small></span></div>
        <Nav links={links} />
        <div className="me"><div className="me-identity">
          <span className="me-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.3"/><path d="M5.5 20c.4-3.7 2.8-5.6 6.5-5.6s6.1 1.9 6.5 5.6"/></svg></span>
          <span className="me-copy"><strong>{user.full_name}</strong><small>{user.role}{user.leads_team ? ' · team lead' : ''}</small></span>
          <SignOutForm />
        </div></div>
      </aside>
      <main className="wide">
        <header className="page-heading"><h1>{title}</h1><div className="portal-theme-control"><ThemeSwitcher compact /></div></header>
        {user.role === 'admin' && <AdminResetAlert requests={resetRequests} />}
        {children}
      </main>
    </div>
  );
}

const TODAY_IST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const CHIPS = ['Status', 'Attendance', 'Stage', 'Priority'];
function cell(c: string, r: Record<string, unknown>): ReactNode {
  const v = r[c];
  if (v == null || v === '') return '-';
  if (typeof v === 'number') return <span className="time-value">{v}</span>;
  if (c === 'Due' && String(v) < TODAY_IST() && r.Status !== 'completed') return <span className="chip overdue">{String(v)}</span>;
  if (c === 'In' || c === 'Out' || c === 'Time') return <span className="time-value">{String(v)}</span>;
  if (c === 'Date' && /^\d{4}-\d{2}-\d{2}$/.test(String(v)))
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(`${String(v)}T00:00:00Z`));
  if (c === 'Hours' || c === 'Total hours') {
    const minutes = Math.round(Number(v) * 60);
    return <span className="time-value">{minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : '0m'}</span>;
  }
  if (CHIPS.includes(c)) return <span className={`chip ${String(v).toLowerCase()}`}>{String(v).replace(/_/g, ' ')}</span>;
  return String(v);
}

export function duration(hours: number) {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// Column headings come from the SQL aliases.
export function Table({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) return <p>No records yet.</p>;
  const cols = Object.keys(rows[0]);
  return (
    <div className="scroll"><table>
      <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) =>
        <tr key={i}>{cols.map(c => <td key={c}>{cell(c, r)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
