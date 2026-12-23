import { revalidatePath } from 'next/cache';
import { requireTeamAccess } from '@/lib/auth';
import { db, ensureTaskSchema } from '@/lib/db';
import { Shell, Table, TODAY, text } from '@/lib/ui';

// Team leads see their own teams. Admin and management see every team.
async function assign(f: FormData) {
  'use server';
  const u = await requireTeamAccess();
  await ensureTaskSchema();
  const to = Number(f.get('to'));
  const ok = await db.query(
    `SELECT 1 FROM team_members m JOIN teams t ON t.id=m.team_id WHERE m.user_id=$1 AND ($2 OR t.lead_id=$3)`,
    [to, u.role !== 'employee', u.id]);
  if (!ok.rowCount) return;
  const dueAt = text(f, 'due') ? new Date(text(f, 'due')).toISOString() : null;
  await db.query(
    `INSERT INTO tasks (user_id,title,description,due_date,due_at,priority,assigned_by)
     VALUES ($1,$2,$3,COALESCE(($4 AT TIME ZONE 'Asia/Kolkata')::date,NULL),$4,$5,$6)`,
    [to, text(f, 'title'), text(f, 'description') || null, dueAt, text(f, 'priority') || 'normal', u.id]);
  revalidatePath('/my-team');
}

export default async function MyTeam() {
  const user = await requireTeamAccess();
  const all = user.role !== 'employee';
  const scope = `($1 OR t.lead_id=$2)`;
  const args = [all, user.id];
  const members = (await db.query(
    `SELECT DISTINCT u.id, u.full_name, u.employee_id FROM teams t JOIN team_members m ON m.team_id=t.id JOIN users u ON u.id=m.user_id
     WHERE u.is_active AND ${scope} ORDER BY 2`, args)).rows;
  const overview = (await db.query(
    `SELECT t.name AS "Team", u.full_name AS "Member",
      CASE WHEN a.id IS NULL THEN 'Absent' ELSE 'Present' END AS "Attendance",
      COALESCE(e.summary,'Missing') AS "EOD report",
      (SELECT count(*) FROM tasks k WHERE k.user_id=u.id AND k.status<>'completed') AS "Open",
      (SELECT count(*) FROM tasks k WHERE k.user_id=u.id AND k.status<>'completed' AND k.due_date < ${TODAY}) AS "Overdue"
     FROM teams t JOIN team_members m ON m.team_id=t.id JOIN users u ON u.id=m.user_id AND u.is_active
     LEFT JOIN attendance a ON a.user_id=u.id AND a.work_date=${TODAY}
     LEFT JOIN eod_reports e ON e.user_id=u.id AND e.work_date=${TODAY}
     WHERE ${scope} ORDER BY t.name, u.full_name`, args)).rows;
  const progress = (await db.query(
    `WITH team_people AS (
       SELECT DISTINCT u.id, u.full_name
       FROM teams t JOIN team_members m ON m.team_id=t.id JOIN users u ON u.id=m.user_id
       WHERE u.is_active AND ${scope}
     )
     SELECT p.full_name AS "Member",
       count(k.id)::int AS "Assigned",
       (count(k.id) FILTER (WHERE k.status='pending'))::int AS "Not started",
       (count(k.id) FILTER (WHERE k.status='ongoing'))::int AS "Ongoing",
       (count(k.id) FILTER (WHERE k.status='completed'))::int AS "Completed",
       COALESCE(round(100.0 * (count(k.id) FILTER (WHERE k.status='completed')) / NULLIF(count(k.id),0)),0)::int AS "Complete %"
     FROM team_people p LEFT JOIN tasks k ON k.user_id=p.id
     GROUP BY p.id, p.full_name ORDER BY p.full_name`, args)).rows;
  const tasks = (await db.query(
    `SELECT u.full_name AS "Member", k.title AS "Task", a.full_name AS "Assigned by", k.due_date::text AS "Due", k.priority AS "Priority", k.status AS "Status"
     FROM tasks k JOIN users u ON u.id=k.user_id
     LEFT JOIN users a ON a.id=k.assigned_by
     WHERE k.user_id IN (SELECT m.user_id FROM team_members m JOIN teams t ON t.id=m.team_id WHERE ${scope})
     ORDER BY (k.status='completed'), k.due_date NULLS LAST, k.id DESC`, args)).rows;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return (
    <Shell user={user} title="Team Work">
      <section><h2>Assign a Task</h2>
        <p className="sub assign-help">Select the specific team member who will own this task.</p>
        <form action={assign} className="grid">
          <label>Assign to a specific team member<select name="to" required><option value="">Choose a person</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.full_name} · {m.employee_id}</option>)}</select></label>
          <label>Task<input name="title" required /></label>
          <label>Details<input name="description" /></label>
          <label>Deadline<input name="due" type="date" min={today} required /></label>
          <label>Priority<select name="priority" defaultValue="normal"><option>low</option><option>normal</option><option>high</option></select></label>
          <button>Assign task</button>
        </form></section>
      <h2>Team Today</h2><Table rows={overview} />
      <h2>Member Task Progress</h2><Table rows={progress} />
      <h2>All Assigned Tasks</h2><Table rows={tasks} />
    </Shell>
  );
}
