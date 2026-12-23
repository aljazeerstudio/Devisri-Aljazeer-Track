'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { reassignTask, setTaskStatus, updateTaskDetails } from './actions';

type TaskStatus = 'pending' | 'ongoing' | 'completed';
type Task = {
  id: number;
  title: string;
  status: TaskStatus;
  due: string | null;
  priority: string;
  by: string | null;
  assignedTo: string;
  assigneeId: number;
  startAt: string | null;
  deadline: string | null;
};
type Assignee = { id: number; full_name: string; employee_id: string };

type Props = {
  initialTasks: Task[];
  canReassign: boolean;
  assignees: Assignee[];
};

const COLUMNS: { status: TaskStatus; title: string; hint: string }[] = [
  { status: 'pending', title: 'Assigned', hint: 'Ready when you are' },
  { status: 'ongoing', title: 'Ongoing', hint: 'Work in progress' },
  { status: 'completed', title: 'Completed', hint: 'Finished tasks' },
];

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function KanbanBoard({ initialTasks, canReassign, assignees }: Props) {
  const [tasks, setTasks] = useState(initialTasks);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<TaskStatus | null>(null);
  const [busy, setBusy] = useState<Set<number>>(() => new Set());
  const [reassigning, setReassigning] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => setTasks(initialTasks), [initialTasks]);

  function setPending(id: number, pending: boolean) {
    setBusy(current => {
      const next = new Set(current);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function moveTask(id: number, status: TaskStatus) {
    const task = tasks.find(item => item.id === id);
    if (!task || task.status === status || busy.has(id)) return;
    const previousStatus = task.status;
    setError('');
    setPending(id, true);
    setTasks(current => current.map(item => item.id === id ? { ...item, status } : item));
    try {
      const updated = await setTaskStatus(id, status);
      if (!updated) throw new Error('Task could not be updated.');
      router.refresh();
    } catch {
      setTasks(current => current.map(item => item.id === id && item.status === status ? { ...item, status: previousStatus } : item));
      setError('Could not update that task. Please try again.');
    } finally {
      setPending(id, false);
    }
  }

  async function changeAssignee(id: number, assigneeId: number) {
    setError('');
    setReassigning(current => new Set(current).add(id));
    try {
      const result = await reassignTask(id, assigneeId);
      if (!result.ok) throw new Error(result.error ?? 'Could not change the assignee.');
      setTasks(current => current.map(task => task.id === id ? { ...task, assigneeId } : task));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the assignee.');
    } finally {
      setReassigning(current => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  async function changeTaskTimes(id: number, startAt: string, deadline: string) {
    setError('');
    setReassigning(current => new Set(current).add(id));
    try {
      const result = await updateTaskDetails(id, startAt, deadline);
      if (!result.ok) throw new Error(result.error ?? 'Could not update task times.');
      setTasks(current => current.map(task => task.id === id ? { ...task, startAt, deadline } : task));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task times.');
    } finally {
      setReassigning(current => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  function dropTask(event: React.DragEvent<HTMLElement>, status: TaskStatus) {
    event.preventDefault();
    const id = Number(event.dataTransfer.getData('text/plain')) || draggedId;
    setDraggedId(null);
    setHoveredStatus(null);
    if (id) void moveTask(id, status);
  }

  return <div className="kanban-wrap">
    <p className="kanban-instructions">Drag a task card between columns to update its status. Focus a card and use the left or right arrow keys to move it.</p>
    {error && <p className="kanban-error" role="alert">{error}</p>}
    <div className="kanban-board">
      {COLUMNS.map(column => {
        const columnTasks = tasks.filter(task => task.status === column.status);
        return <section key={column.status}
          className={`kanban-column lane-${column.status}${hoveredStatus === column.status ? ' is-over' : ''}`}
          onDragOver={event => { event.preventDefault(); if (hoveredStatus !== column.status) setHoveredStatus(column.status); }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoveredStatus(null); }}
          onDrop={event => dropTask(event, column.status)}>
          <header className="kanban-column-head">
            <div><h3>{column.title}</h3><p>{column.hint}</p></div>
            <span className="kanban-count">{columnTasks.length}</span>
          </header>
          <div className="kanban-cards">
            {columnTasks.map(task => <article key={task.id}
              className={`task-card${draggedId === task.id ? ' is-dragging' : ''}${busy.has(task.id) || reassigning.has(task.id) ? ' is-busy' : ''}`}
              tabIndex={0}
              aria-label={`${task.title}, ${column.title}. Use the arrow keys to change its status.`}
              onKeyDown={event => {
                if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea')) return;
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                const index = COLUMNS.findIndex(item => item.status === task.status);
                const destination = COLUMNS[index + (event.key === 'ArrowRight' ? 1 : -1)];
                if (destination) void moveTask(task.id, destination.status);
              }}
              draggable={!busy.has(task.id) && !reassigning.has(task.id)}
              onDragStart={event => {
                if ((event.target as HTMLElement).closest('[data-no-drag]')) {
                  event.preventDefault();
                  return;
                }
                setDraggedId(task.id);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(task.id));
              }}
              onDragEnd={() => { setDraggedId(null); setHoveredStatus(null); }}>
              <div className="task-card-top"><span className={`chip ${task.priority}`}>{task.priority}</span>
                <span className="task-grip" aria-hidden="true">⠿</span></div>
              <h4>{task.title}</h4>
              <div className="task-card-meta">
                {task.startAt && <span>Starts {dateLabel(task.startAt)}</span>}
                {task.status !== 'completed' && (task.deadline || task.due) && <span className="task-due">Deadline {dateLabel(task.deadline || task.due || '')}</span>}
                <span>Assigned to {task.assignedTo}</span>
                {task.by && task.by !== '' && <span>Assigned by {task.by}</span>}
              </div>
              {canReassign && task.status !== 'completed' && (
                <div className="task-management-fields" data-no-drag>
                  <label className="task-reassign">
                    Assign to
                    <select
                      value={task.assigneeId}
                      disabled={busy.has(task.id) || reassigning.has(task.id)}
                      data-no-drag
                      onChange={event => void changeAssignee(task.id, Number(event.target.value))}
                    >
                      {assignees.map(person => (
                        <option key={person.id} value={person.id}>{person.full_name} · {person.employee_id}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Start time
                    <input
                      type="datetime-local"
                      defaultValue={task.startAt ?? ''}
                      disabled={busy.has(task.id) || reassigning.has(task.id)}
                      data-no-drag
                      onBlur={event => {
                        if (event.target.value !== (task.startAt ?? '')) {
                          void changeTaskTimes(task.id, event.target.value, task.deadline ?? '');
                        }
                      }}
                    />
                  </label>
                  <label>
                    Deadline
                    <input
                      type="datetime-local"
                      defaultValue={task.deadline ?? task.due ?? ''}
                      disabled={busy.has(task.id) || reassigning.has(task.id)}
                      data-no-drag
                      onBlur={event => {
                        if (event.target.value !== (task.deadline ?? task.due ?? '')) {
                          void changeTaskTimes(task.id, task.startAt ?? '', event.target.value);
                        }
                      }}
                    />
                  </label>
                </div>
              )}
            </article>)}
            {!columnTasks.length && <div className="kanban-empty">Drop a task here</div>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}