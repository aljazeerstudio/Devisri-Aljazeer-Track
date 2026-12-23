import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { Shell, Table, text } from '@/lib/ui';

function go(msg: string): never {
  return redirect(`/teams?msg=${encodeURIComponent(msg)}`);
}

async function save(f: FormData) {
  'use server';
  await requireRole('admin', 'management');
  const id = Number(f.get('id')) || null;
  const name = text(f, 'name'), lead = Number(f.get('lead'));
  if (!name || !lead) go('Enter a team name and choose a team lead.');
  const members = f.getAll('member').map(Number).filter(Boolean);
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const { rows } = id
      ? await c.query('UPDATE teams SET name=$1, lead_id=$2 WHERE id=$3 RETURNING id', [name, lead, id])
      : await c.query('INSERT INTO teams (name, lead_id) VALUES ($1,$2) RETURNING id', [name, lead]);
    await c.query('DELETE FROM team_members WHERE team_id=$1', [rows[0].id]);
    for (const m of members) await c.query('INSERT INTO team_members VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, m]);
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK');
    if (e && typeof e === 'object' && 'code' in e && e.code === '23505')
      go('That team name is already in use. Choose a different name.');
    if (e && typeof e === 'object' && 'code' in e && e.code === '23503')
      go('Choose an active team lead and valid team members.');
    throw e;
  } finally {
    c.release();
  }
  go('Team saved.');
}
async function remove(f: FormData) {
  'use server';
  await requireRole('admin', 'management');
  await db.query('DELETE FROM teams WHERE id=$1', [Number(f.get('id'))]);
  go('Team deleted.');
}

export default async function Teams({ searchParams }: { searchParams: Promise<{ edit?: string; msg?: string }> }) {
  const user = await requireRole('admin', 'management');
  const q = await searchParams;
  const people = (await db.query('SELECT id, full_name FROM users WHERE is_active ORDER BY full_name')).rows;
  const teams = (await db.query(
    `SELECT t.id, t.name AS "Team", l.full_name AS "Lead",
      COALESCE(string_agg(u.full_name, ', ' ORDER BY u.full_name), '-') AS "Members"
     FROM teams t JOIN users l ON l.id=t.lead_id
     LEFT JOIN team_members m ON m.team_id=t.id LEFT JOIN users u ON u.id=m.user_id
     GROUP BY t.id, l.full_name ORDER BY t.name`)).rows;
  const edit = teams.find(t => String(t.id) === q.edit);
  const current = edit ? (await db.query('SELECT user_id FROM team_members WHERE team_id=$1', [edit.id])).rows.map(r => r.user_id) : [];
  const leadId = edit ? (await db.query('SELECT lead_id FROM teams WHERE id=$1', [edit.id])).rows[0].lead_id : '';
  return (
    <Shell user={user} title="Teams">
      {q.msg && <p className="toast" role="status">{q.msg}</p>}
      <form action={save} key={q.edit ?? 'new'}>
        <input type="hidden" name="id" value={edit?.id ?? ''} />
        <label>Team name<input name="name" defaultValue={edit?.Team ?? ''} required /></label>
        <label>Team lead<select name="lead" defaultValue={leadId} required>
          <option value="">Select</option>{people.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
        <fieldset className="checks"><legend>Members</legend>
          {people.map(p => <label key={p.id}><input type="checkbox" name="member" value={p.id} defaultChecked={current.includes(p.id)} /> {p.full_name}</label>)}
        </fieldset>
        <div className="row"><button>{edit ? 'Save team' : 'Create team'}</button>
          {edit && <button formAction={remove} formNoValidate className="danger">Delete team</button>}</div>
      </form>
      <Table rows={teams.map(({ id, ...r }) => r)} />
      <ul>{teams.map(t => <li key={t.id}><Link href={`/teams?edit=${t.id}`}>Edit {t.Team}</Link></li>)}</ul>
    </Shell>
  );
}
