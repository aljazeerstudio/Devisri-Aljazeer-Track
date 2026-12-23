'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { db, ensureTaskSchema } from '@/lib/db';

const STATUSES = ['pending', 'ongoing', 'completed'] as const;

export async function setTaskStatus(id: number, status: string) {
  const user = await requireUser();
  if (!Number.isInteger(id) || id < 1 || !STATUSES.includes(status as typeof STATUSES[number])) return false;
  const { rows } = user.role === 'employee'
    ? await db.query(
        'UPDATE tasks SET status=$1, updated_at=now() WHERE id=$2 AND user_id=$3 RETURNING id',
        [status, id, user.id])
    : await db.query(
        'UPDATE tasks SET status=$1, updated_at=now() WHERE id=$2 RETURNING id',
        [status, id]);
  if (rows.length) revalidatePath('/tracker');
  return rows.length > 0;
}

export async function reassignTask(taskId: number, userId: number): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== 'admin' && user.role !== 'management') {
    return { ok: false, error: 'Only admins or management can reassign tasks.' };
  }
  if (!Number.isInteger(taskId) || taskId < 1 || !Number.isInteger(userId) || userId < 1) {
    return { ok: false, error: 'Invalid task or person.' };
  }
  const { rowCount } = await db.query(
    `UPDATE tasks SET user_id=$1, updated_at=now()
     WHERE id=$2
       AND status <> 'completed'
       AND EXISTS (SELECT 1 FROM users WHERE id=$1 AND is_active)`,
    [userId, taskId],
  );
  if (!rowCount) return { ok: false, error: 'Task or person not found, or the task is already completed.' };
  revalidatePath('/tracker');
  revalidatePath('/my-team');
  return { ok: true };
}

export async function updateTaskDetails(
  taskId: number,
  startAt: string,
  deadline: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (user.role !== 'admin' && user.role !== 'management') {
    return { ok: false, error: 'Only admins or management can edit task times.' };
  }
  if (!Number.isInteger(taskId) || taskId < 1) {
    return { ok: false, error: 'Invalid task.' };
  }
  const start = startAt ? new Date(startAt) : null;
  const due = deadline ? new Date(deadline) : null;
  if ((start && Number.isNaN(start.getTime())) || (due && Number.isNaN(due.getTime()))) {
    return { ok: false, error: 'Enter valid start and deadline times.' };
  }
  if (start && due && due.getTime() < start.getTime()) {
    return { ok: false, error: 'The deadline cannot be before the start time.' };
  }
  await ensureTaskSchema();
  const { rowCount } = await db.query(
    `UPDATE tasks
     SET start_at=$1, due_at=$2,
         due_date=COALESCE(($2 AT TIME ZONE 'Asia/Kolkata')::date,due_date),
         updated_at=now()
     WHERE id=$3 AND status <> 'completed'`,
    [start, due, taskId],
  );
  if (!rowCount) return { ok: false, error: 'Task not found.' };
  revalidatePath('/tracker');
  revalidatePath('/my-team');
  return { ok: true };
}
