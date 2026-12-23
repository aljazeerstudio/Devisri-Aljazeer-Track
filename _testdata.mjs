import pg from 'pg';
import fs from 'fs';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const p = new pg.Pool({ connectionString: env.DATABASE_URL });
const tasks = await p.query('SELECT id, user_id, title, status FROM tasks ORDER BY id LIMIT 20');
console.log('tasks:', tasks.rowCount);
console.log(tasks.rows);
const att = await p.query('SELECT id, user_id, work_date, check_out IS NULL AS active FROM attendance ORDER BY id DESC LIMIT 10');
console.log('attendance:', att.rows);
await p.end();