import pg from 'pg';
import fs from 'fs';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const p = new pg.Pool({ connectionString: env.DATABASE_URL });
const ddl = `
ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS check_in_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS check_in_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS check_in_accuracy_m DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS check_out_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS check_out_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS check_out_accuracy_m DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id)
);
CREATE INDEX IF NOT EXISTS chat_messages_thread_idx
  ON chat_messages (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id), id);
CREATE INDEX IF NOT EXISTS chat_messages_sender_idx ON chat_messages (sender_id, id);
CREATE INDEX IF NOT EXISTS chat_messages_receiver_idx ON chat_messages (receiver_id, id);
`;
await p.query(ddl);
const cols = await p.query(
  "select column_name from information_schema.columns where table_name='attendance' order by ordinal_position",
);
console.log('attendance columns:', cols.rows.map(r => r.column_name).join(', '));
const tables = await p.query(
  "select table_name from information_schema.tables where table_schema='public' and table_name='chat_messages'",
);
console.log('chat_messages exists:', tables.rowCount > 0);
await p.end();