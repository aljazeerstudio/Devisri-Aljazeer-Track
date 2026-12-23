import pg from 'pg';
import fs from 'fs';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const p = new pg.Pool({ connectionString: env.DATABASE_URL });
const tables = await p.query(
  "select table_name from information_schema.tables where table_schema='public' order by 1",
);
console.log('TABLES:', tables.rows.map(r => r.table_name).join(', '));
const cols = await p.query(
  "select column_name, data_type from information_schema.columns where table_name='attendance' order by ordinal_position",
);
console.log('ATTENDANCE:', cols.rows.map(r => `${r.column_name}:${r.data_type}`).join(', '));
const tcols = await p.query(
  "select column_name, data_type from information_schema.columns where table_name='tasks' order by ordinal_position",
);
console.log('TASKS:', tcols.rows.map(r => `${r.column_name}:${r.data_type}`).join(', '));
await p.end();