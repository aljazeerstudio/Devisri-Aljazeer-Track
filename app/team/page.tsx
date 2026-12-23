import { requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { Shell, Table } from '@/lib/ui';

export default async function Team({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireRole('admin', 'management');
  const q = (await searchParams).date;
  const date = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q
    : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const { rows } = await db.query(
    `SELECT u.full_name AS "Employee",
      CASE WHEN a.id IS NULL THEN 'Absent' ELSE 'Present' END AS "Attendance",
      COALESCE(e.summary,'Missing') AS "EOD report",
      (SELECT string_agg(title,', ') FROM tasks WHERE user_id=u.id AND status='ongoing') AS "Ongoing now",
      (SELECT string_agg(title,', ') FROM tasks WHERE user_id=u.id AND status='pending') AS "Pending now",
      (SELECT string_agg(title,', ') FROM tasks WHERE user_id=u.id AND status='completed'
        AND (updated_at AT TIME ZONE 'Asia/Kolkata')::date=$1) AS "Completed that day"
     FROM users u
     LEFT JOIN attendance a ON a.user_id=u.id AND a.work_date=$1
     LEFT JOIN eod_reports e ON e.user_id=u.id AND e.work_date=$1
     WHERE u.is_active ORDER BY u.full_name`, [date]);
  const progress = (await db.query(
    `SELECT u.full_name AS "Employee",
      count(t.id) FILTER (WHERE t.status='completed') AS "Completed",
      count(t.id) FILTER (WHERE t.status='ongoing') AS "Ongoing",
      count(t.id) FILTER (WHERE t.status='pending') AS "Pending"
     FROM users u LEFT JOIN tasks t ON t.user_id=u.id
     WHERE u.is_active GROUP BY u.id ORDER BY u.full_name`)).rows;
  const activity = (await db.query(
    `SELECT u.full_name AS "Employee", to_char(h.changed_at AT TIME ZONE 'Asia/Kolkata','HH12:MI AM') AS "Time",
      t.title AS "Task", h.status AS "Status"
     FROM task_history h JOIN tasks t ON t.id=h.task_id JOIN users u ON u.id=t.user_id
     WHERE (h.changed_at AT TIME ZONE 'Asia/Kolkata')::date=$1 ORDER BY u.full_name, h.id`, [date])).rows;
  const reports = (await db.query(
    `SELECT e.work_date::text AS "Date", u.full_name AS "Employee", e.summary AS "Report"
     FROM eod_reports e JOIN users u ON u.id=e.user_id ORDER BY e.work_date DESC, u.full_name LIMIT 200`)).rows;
  const done = progress.reduce((n, p) => n + Number(p.Completed), 0);
  const total = progress.reduce((n, p) => n + Number(p.Completed) + Number(p.Ongoing) + Number(p.Pending), 0);
  return (
    <Shell user={user} title="Team Activity">
      <form className="row"><input type="date" name="date" aria-label="Date" defaultValue={date} /><button>View</button></form>
      <Table rows={rows} />
      <h2>Activity on This Date</h2><Table rows={activity} />
      <h2>Overall Progress: {total ? Math.round(done / total * 100) : 0}% of Tasks Completed</h2>
      <Table rows={progress} />
      <h2>EOD Report History</h2><Table rows={reports} />
    </Shell>
  );
}
