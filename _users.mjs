import pg from 'pg';
import fs from 'fs';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const p = new pg.Pool({ connectionString: env.DATABASE_URL });
const users = await p.query(
  'SELECT id, employee_id, full_name, role, is_active FROM users ORDER BY id',
);
console.log(users.rows.map(r => `${r.id} | ${r.employee_id} | ${r.full_name} | ${r.role} | active=${r.is_active}`).join('\n'));
const chat = await p.query('SELECT count(*)::int AS n FROM chat_messages');
console.log('chat messages:', chat.rows[0].n);
const att = await p.query('SELECT count(*)::int AS n FROM attendance');
console.log('attendance rows:', att.rows[0].n);
await p.end();