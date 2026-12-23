import { Pool } from 'pg';
export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : undefined,
});

let resetRequestSchema: Promise<void> | null = null;
let leadsSchema: Promise<void> | null = null;
let attendanceSchema: Promise<void> | null = null;
let chatSchema: Promise<void> | null = null;
let taskSchema: Promise<void> | null = null;
let profileSchema: Promise<void> | null = null;

export function ensureProfileSchema() {
  if (!profileSchema) {
    profileSchema = (async () => {
      await db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT');
    })().catch(error => {
      profileSchema = null;
      throw error;
    });
  }
  return profileSchema;
}

export function ensureTaskSchema() {
  if (!taskSchema) {
    taskSchema = (async () => {
      await db.query(`ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS start_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS description TEXT`);
    })().catch(error => {
      taskSchema = null;
      throw error;
    });
  }
  return taskSchema;
}

export function ensureAttendanceSchema() {
  if (!attendanceSchema) {
    attendanceSchema = (async () => {
      await db.query(`ALTER TABLE attendance
        ADD COLUMN IF NOT EXISTS check_in_latitude DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS check_in_longitude DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS check_in_accuracy_m DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS check_out_latitude DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS check_out_longitude DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS check_out_accuracy_m DOUBLE PRECISION`);
    })().catch(error => {
      attendanceSchema = null;
      throw error;
    });
  }
  return attendanceSchema;
}

export function ensureChatSchema() {
  if (!chatSchema) {
    chatSchema = (async () => {
      await db.query(`CREATE TABLE IF NOT EXISTS chat_messages (
        id SERIAL PRIMARY KEY,
        sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        receiver_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (sender_id <> receiver_id)
      )`);
      await db.query('CREATE INDEX IF NOT EXISTS chat_messages_thread_idx ON chat_messages (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id), id)');
      await db.query('CREATE INDEX IF NOT EXISTS chat_messages_sender_idx ON chat_messages (sender_id, id)');
      await db.query('CREATE INDEX IF NOT EXISTS chat_messages_receiver_idx ON chat_messages (receiver_id, id)');
      await db.query(`CREATE TABLE IF NOT EXISTS team_chat_messages (
        id SERIAL PRIMARY KEY,
        team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await db.query('CREATE INDEX IF NOT EXISTS team_chat_messages_team_idx ON team_chat_messages (team_id, id)');
      await db.query(`CREATE TABLE IF NOT EXISTS group_chats (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        created_by INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await db.query(`CREATE TABLE IF NOT EXISTS group_chat_members (
        group_id INT NOT NULL REFERENCES group_chats(id) ON DELETE CASCADE,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        PRIMARY KEY (group_id,user_id)
      )`);
      await db.query(`CREATE TABLE IF NOT EXISTS group_chat_messages (
        id SERIAL PRIMARY KEY,
        group_id INT NOT NULL REFERENCES group_chats(id) ON DELETE CASCADE,
        sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await db.query('CREATE INDEX IF NOT EXISTS group_chat_messages_group_idx ON group_chat_messages (group_id, id)');
    })().catch(error => {
      chatSchema = null;
      throw error;
    });
  }
  return chatSchema;
}

export function ensurePasswordResetSchema() {
  if (!resetRequestSchema) {
    resetRequestSchema = (async () => {
      await db.query(`CREATE TABLE IF NOT EXISTS password_reset_requests (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id),
        admin_id INT NOT NULL REFERENCES users(id),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','dismissed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        resolved_at TIMESTAMPTZ,
        resolved_by INT REFERENCES users(id)
      )`);
      await db.query("CREATE UNIQUE INDEX IF NOT EXISTS password_reset_requests_one_pending_per_user ON password_reset_requests (user_id) WHERE status='pending'");
      await db.query("CREATE INDEX IF NOT EXISTS password_reset_requests_admin_pending ON password_reset_requests (admin_id, created_at DESC) WHERE status='pending'");
    })().catch(error => {
      resetRequestSchema = null;
      throw error;
    });
  }
  return resetRequestSchema;
}

export function ensureLeadsSchema() {
  if (!leadsSchema) {
    leadsSchema = (async () => {
      await db.query(`ALTER TABLE leads
        ADD COLUMN IF NOT EXISTS company TEXT,
        ADD COLUMN IF NOT EXISTS email TEXT,
        ADD COLUMN IF NOT EXISTS phone TEXT,
        ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium',
        ADD COLUMN IF NOT EXISTS expected_close_date DATE,
        ADD COLUMN IF NOT EXISTS requirements TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`);
      // Safely widen status CHECK constraint to include all pipeline stages
      await db.query(`DO $$
        DECLARE cname TEXT;
        BEGIN
          FOR cname IN
            SELECT con.conname
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(con.conkey)
            WHERE rel.relname = 'leads' AND con.contype = 'c' AND att.attname = 'status'
          LOOP
            EXECUTE format('ALTER TABLE leads DROP CONSTRAINT %I', cname);
          END LOOP;
          ALTER TABLE leads ADD CONSTRAINT leads_status_check
            CHECK (status IN ('new','contacted','qualified','discovery','proposal','negotiation','won','on_hold','lost'));
        END $$`);
    })().catch(error => {
      leadsSchema = null;
      throw error;
    });
  }
  return leadsSchema;
}
