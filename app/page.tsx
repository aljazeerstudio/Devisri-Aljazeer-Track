import Link from 'next/link';
import { hasLeadsAccess, requireUser } from '@/lib/auth';
import { db, ensureLeadsSchema, ensureTaskSchema } from '@/lib/db';
import { Shell, Table, TODAY } from '@/lib/ui';

export default async function Dashboard() {
  const user = await requireUser();
  await ensureTaskSchema();
  const boss = user.role !== 'employee';
  const own = boss ? null : user.id; // employees see only their own figures
  const { rows: [s] } = await db.query(
    `SELECT
      (SELECT count(*) FROM users WHERE is_active) AS staff,
      (SELECT count(*) FROM attendance a JOIN users u ON u.id=a.user_id WHERE u.is_active AND work_date=${TODAY} AND ($1::int IS NULL OR u.id=$1)) AS present,
      (SELECT count(*) FROM eod_reports e JOIN users u ON u.id=e.user_id WHERE u.is_active AND work_date=${TODAY} AND ($1::int IS NULL OR u.id=$1)) AS eod,
      (SELECT count(*) FROM tasks WHERE status='completed' AND ($1::int IS NULL OR user_id=$1)) AS done,
      (SELECT count(*) FROM tasks WHERE ($1::int IS NULL OR user_id=$1)) AS total`, [own]);
  const week = (await db.query(
    `SELECT to_char(d,'Dy') AS day, count(a.id)::int AS n
     FROM generate_series(${TODAY}-6, ${TODAY}, interval '1 day') d
     LEFT JOIN attendance a ON a.work_date=d::date AND ($1::int IS NULL OR a.user_id=$1)
     GROUP BY d ORDER BY d`, [own])).rows;
  const tasks = (await db.query(
    `SELECT title AS "Task", due_date::text AS "Due", priority AS "Priority", status AS "Status"
     FROM tasks WHERE user_id=$1 AND status<>'completed' ORDER BY due_date NULLS LAST, id LIMIT 8`, [user.id])).rows;
  const overdue = Number((await db.query(
    `SELECT count(*) FROM tasks WHERE status<>'completed' AND due_date < ${TODAY} AND ($1::int IS NULL OR user_id=$1)`, [own])).rows[0].count);
  const missing = boss ? (await db.query(
    `SELECT full_name AS "Employee", employee_id AS "ID" FROM users u WHERE is_active
     AND NOT EXISTS (SELECT 1 FROM eod_reports e WHERE e.user_id=u.id AND work_date=${TODAY}) ORDER BY 1`)).rows : [];
  let leads = null;
  if (hasLeadsAccess(user)) {
    await ensureLeadsSchema();
    leads = (await db.query(
      `SELECT status AS "Stage", count(*)::int AS "Leads", COALESCE(sum(deal_value),0) AS "Value"
       FROM leads GROUP BY status ORDER BY 2 DESC`)).rows;
  }
  const max = Math.max(1, ...week.map(w => w.n));
  const percent = Number(s.total) ? Math.round(Number(s.done) / Number(s.total) * 100) : 0;
  const cards = [
    [boss ? 'Present today' : 'Check in today', boss ? `${s.present} / ${s.staff}` : Number(s.present) ? 'Checked in' : 'Not yet', '/attendance'],
    [boss ? 'EOD reports today' : 'EOD report today', boss ? `${s.eod} / ${s.staff}` : Number(s.eod) ? 'Submitted' : 'Pending', boss ? '/team' : '/tracker'],
    ['Open tasks', String(Number(s.total) - Number(s.done)), '/tracker'],
    ['Overdue tasks', String(overdue), boss ? '/my-team' : '/tracker'],
    ['Task completion', `${percent}%`, boss ? '/team' : '/tracker'],
  ];
  return (
    <Shell user={user} title="Dashboard">
      <p className="sub">Welcome back, {user.full_name}. Here is today’s overview.</p>
      <div className="cards">{cards.map(([label, value, href]) =>
        <Link key={label} href={href} className="card">{label}<b>{value}</b></Link>)}</div>
      <div className="panels">
        <section><h2>Check in Logs, Last 7 Days</h2>
          <div className="bars">{week.map((w, i) =>
            <div key={i}><span>{w.n}</span><i style={{ height: `${w.n / max * 120}px` }} />{w.day}</div>)}</div>
        </section>
        <section><h2>My Tasks and Deadlines</h2><Table rows={tasks} /></section>
        {boss && <section><h2>EOD Not Yet Submitted</h2><Table rows={missing} /></section>}
        {leads && <section><h2>Deal Pipeline</h2><Table rows={leads} /></section>}
      </div>
    </Shell>
  );
}
