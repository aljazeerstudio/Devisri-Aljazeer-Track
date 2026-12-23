import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { db, ensureTaskSchema } from '@/lib/db';
import { Shell, Table, TODAY, text } from '@/lib/ui';
import KanbanBoard from './kanban-board';

type Assignee = { id: number; full_name: string; employee_id: string };

async function addTask(f: FormData) {
  'use server';
  const u = await requireUser();
  await ensureTaskSchema();
  const targetId = u.role === 'employee' ? u.id : Number(f.get('to')) || u.id;
  const target = await db.query('SELECT 1 FROM users WHERE id=$1 AND is_active', [targetId]);
  if (!target.rowCount) return;
  const startAt = text(f, 'start') ? new Date(text(f, 'start')).toISOString() : null;
  const dueAt = text(f, 'due') ? new Date(text(f, 'due')).toISOString() : null;
  await db.query(
    `INSERT INTO tasks (user_id,title,due_date,start_at,due_at,assigned_by)
     VALUES ($1,$2,COALESCE(($4 AT TIME ZONE 'Asia/Kolkata')::date,NULL),$3,$4,$5)`,
    [targetId, text(f, 'title'), startAt, dueAt, u.id],
  );
  revalidatePath('/tracker');
  revalidatePath('/my-team');
}

async function saveEod(f: FormData) {
  'use server';
  const u = await requireUser();
  if (!text(f, 'summary')) return;
  await db.query(
    `INSERT INTO eod_reports (user_id,work_date,summary) VALUES ($1,${TODAY},$2)
     ON CONFLICT (user_id,work_date) DO UPDATE SET summary=$2, submitted_at=now()`,
    [u.id, text(f, 'summary')],
  );
  revalidatePath('/tracker');
}

export default async function Tracker({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const user = await requireUser();
  await ensureTaskSchema();
  const { need } = await searchParams;
  const isBoss = user.role !== 'employee';
  const scope = isBoss ? null : user.id;
  const tasks = (await db.query<{
    id: number; title: string; status: 'pending' | 'ongoing' | 'completed'; due: string | null;
    priority: string; by: string | null; assignedTo: string; assigneeId: number; assigneeEmployeeId: string;
    startAt: string | null; deadline: string | null;
  }>(
    `SELECT t.id, t.title, t.status, t.due_date::text AS due, t.priority,
      a.full_name AS by, u.full_name AS "assignedTo", u.id AS "assigneeId", u.employee_id AS "assigneeEmployeeId",
      to_char(t.start_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') AS "startAt",
      to_char(t.due_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') AS "deadline"
     FROM tasks t
     JOIN users u ON u.id=t.user_id
     LEFT JOIN users a ON a.id=t.assigned_by
     WHERE ($1::int IS NULL OR t.user_id=$1)
       AND (t.status<>'completed' OR (t.updated_at AT TIME ZONE 'Asia/Kolkata')::date=${TODAY})
     ORDER BY t.due_date NULLS LAST, t.id`, [scope])).rows;
  const assignees = isBoss ? (await db.query<Assignee>(
    'SELECT id, full_name, employee_id FROM users WHERE is_active ORDER BY full_name',
  )).rows : [];
  const history = (await db.query(
    `SELECT work_date::text AS "Date", summary AS "Report" FROM eod_reports
     WHERE user_id=$1 ORDER BY work_date DESC LIMIT 60`, [user.id])).rows;
  return (
    <Shell user={user} title="Daily Tracker">
      {need && <p role="alert">Submit your EOD report before checking out.</p>}
      {isBoss && <p className="tracker-assignment-cta"><Link href="/my-team">Assign a task to a team member <span aria-hidden="true">→</span></Link></p>}
      <form action={addTask} className="row add-task-form">
        <input name="title" placeholder="New task" required />
        {isBoss && (
          <select name="to" aria-label="Assign task to" defaultValue={user.id}>
            {assignees.map(person => <option key={person.id} value={person.id}>{person.full_name} · {person.employee_id}</option>)}
          </select>
        )}
        {isBoss && <input name="start" type="datetime-local" aria-label="Task start time" />}
        <input name="due" type="datetime-local" aria-label="Deadline" />
        <button>Add task</button>
      </form>
      <KanbanBoard initialTasks={tasks} canReassign={isBoss} assignees={assignees} />
      <h2>Today’s EOD Report</h2>
      <form action={saveEod} className="tracker-eod-form"><textarea name="summary" rows={4} aria-label="EOD report" required /><button>Submit report</button></form>
      <h2>History</h2><Table rows={history} />
    </Shell>
  );
}