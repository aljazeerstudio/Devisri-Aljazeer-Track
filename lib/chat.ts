import { db, ensureChatSchema } from './db';

export type ChatPerson = { id: number; full_name: string; employee_id: string };
export type ChatMessage = {
  id: number;
  sender_id: number;
  sender_name: string;
  body: string;
  at: string;
  mine: boolean;
};
export type ChatContact = ChatPerson & { preview: string; last_at: string };
export type ChatTeam = { id: number; name: string };
export type ChatGroup = { id: number; name: string };

const time = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

const formatTime = (value: Date | string) => time.format(new Date(value));

const CONTACTS_SQL = `
  WITH threads AS (
    SELECT LEAST(sender_id, receiver_id) AS a, GREATEST(sender_id, receiver_id) AS b
    FROM chat_messages
    WHERE sender_id=$1 OR receiver_id=$1
    GROUP BY 1,2
  )
  SELECT u.id, u.full_name, u.employee_id, m.body AS preview,
         m.created_at AS last_at
  FROM threads t
  JOIN chat_messages m ON m.id = (
    SELECT id FROM chat_messages
    WHERE (sender_id, receiver_id) IN ((t.a, t.b), (t.b, t.a))
    ORDER BY id DESC
    LIMIT 1
  )
  JOIN users u ON u.id = CASE WHEN m.sender_id=$1 THEN m.receiver_id ELSE m.sender_id END
  ORDER BY m.created_at DESC
`;

export async function resolveChatPartner(userId: number, employeeId: string): Promise<number | null> {
  if (!employeeId) return null;
  const { rows } = await db.query<{ id: number }>(
    'SELECT id FROM users WHERE employee_id=$1 AND is_active AND id<>$2',
    [employeeId, userId],
  );
  return rows[0]?.id ?? null;
}

export async function loadConversation(
  userId: number,
  employeeId: string,
): Promise<{ messages: ChatMessage[]; contacts: ChatContact[] } | null> {
  const partnerId = await resolveChatPartner(userId, employeeId);
  if (!partnerId) return null;
  await ensureChatSchema();

  const [messages, contacts] = await Promise.all([
    db.query<{
      id: number; sender_id: number; full_name: string; body: string; created_at: Date;
    }>(
      `SELECT m.id, m.sender_id, u.full_name, m.body, m.created_at
       FROM chat_messages m JOIN users u ON u.id=m.sender_id
       WHERE (m.sender_id=$1 AND m.receiver_id=$2) OR (m.sender_id=$2 AND m.receiver_id=$1)
       ORDER BY m.id ASC LIMIT 200`,
      [userId, partnerId],
    ),
    db.query<{
      id: number; full_name: string; employee_id: string; preview: string; last_at: Date;
    }>(CONTACTS_SQL, [userId]),
  ]);

  return {
    messages: messages.rows.map(row => ({
      id: row.id,
      sender_id: row.sender_id,
      sender_name: row.full_name,
      body: row.body,
      at: formatTime(row.created_at),
      mine: row.sender_id === userId,
    })),
    contacts: contacts.rows.map(row => ({
      id: row.id,
      full_name: row.full_name,
      employee_id: row.employee_id,
      preview: row.preview,
      last_at: formatTime(row.last_at),
    })),
  };
}

export async function sendChatMessage(
  userId: number,
  senderName: string,
  employeeId: string,
  body: string,
): Promise<{ message: ChatMessage } | { error: string }> {
  const partnerId = await resolveChatPartner(userId, employeeId);
  if (!partnerId) return { error: 'Conversation not found.' };
  await ensureChatSchema();

  const { rows } = await db.query<{ id: number; sender_id: number; body: string; created_at: Date }>(
    `INSERT INTO chat_messages (sender_id, receiver_id, body) VALUES ($1,$2,$3)
     RETURNING id, sender_id, body, created_at`,
    [userId, partnerId, body],
  );
  const row = rows[0];
  return {
    message: {
      id: row.id,
      sender_id: row.sender_id,
      sender_name: senderName,
      body: row.body,
      at: formatTime(row.created_at),
      mine: true,
    },
  };
}

export async function loadTeamConversation(
  userId: number,
  role: 'admin' | 'management' | 'employee',
  teamId: number,
): Promise<{ messages: ChatMessage[] } | null> {
  const access = await db.query<{ id: number }>(
    `SELECT t.id FROM teams t
     LEFT JOIN team_members m ON m.team_id=t.id
     WHERE t.id=$1 AND ($2::boolean OR t.lead_id=$3 OR m.user_id=$3)
     LIMIT 1`,
    [teamId, role !== 'employee', userId],
  );
  if (!access.rowCount) return null;
  await ensureChatSchema();
  const { rows } = await db.query<{
    id: number; sender_id: number; full_name: string; body: string; created_at: Date;
  }>(
    `SELECT m.id, m.sender_id, u.full_name, m.body, m.created_at
     FROM team_chat_messages m JOIN users u ON u.id=m.sender_id
     WHERE m.team_id=$1
     ORDER BY m.id ASC LIMIT 300`,
    [teamId],
  );
  return {
    messages: rows.map(row => ({
      id: row.id,
      sender_id: row.sender_id,
      sender_name: row.full_name,
      body: row.body,
      at: formatTime(row.created_at),
      mine: row.sender_id === userId,
    })),
  };
}

export async function sendTeamChatMessage(
  userId: number,
  role: 'admin' | 'management' | 'employee',
  senderName: string,
  teamId: number,
  body: string,
): Promise<{ message: ChatMessage } | { error: string }> {
  const access = await db.query<{ id: number }>(
    `SELECT t.id FROM teams t
     LEFT JOIN team_members m ON m.team_id=t.id
     WHERE t.id=$1 AND ($2::boolean OR t.lead_id=$3 OR m.user_id=$3)
     LIMIT 1`,
    [teamId, role !== 'employee', userId],
  );
  if (!access.rowCount) return { error: 'Team chat not found or access was denied.' };
  await ensureChatSchema();
  const { rows } = await db.query<{ id: number; sender_id: number; body: string; created_at: Date }>(
    `INSERT INTO team_chat_messages (team_id, sender_id, body)
     VALUES ($1,$2,$3)
     RETURNING id, sender_id, body, created_at`,
    [teamId, userId, body],
  );
  const row = rows[0];
  return {
    message: {
      id: row.id,
      sender_id: row.sender_id,
      sender_name: senderName,
      body: row.body,
      at: formatTime(row.created_at),
      mine: true,
    },
  };
}

export async function loadGroups(userId: number): Promise<ChatGroup[]> {
  await ensureChatSchema();
  const { rows } = await db.query<ChatGroup>(
    `SELECT g.id,g.name
     FROM group_chats g JOIN group_chat_members m ON m.group_id=g.id
     WHERE m.user_id=$1
     ORDER BY g.name`,
    [userId],
  );
  return rows;
}

export async function createGroupChat(
  userId: number,
  name: string,
  employeeIds: string[],
): Promise<{ id: number } | { error: string }> {
  await ensureChatSchema();
  const cleanName = name.trim();
  if (!cleanName) return { error: 'Enter a group name.' };
  if (employeeIds.length === 0) return { error: 'Select at least one person.' };
  const people = await db.query<{ id: number }>(
    `SELECT id FROM users
     WHERE is_active AND id<>$1 AND employee_id=ANY($2::text[])`,
    [userId, employeeIds],
  );
  if (!people.rows.length) return { error: 'No valid people were selected.' };
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const created = await client.query<{ id: number }>(
      'INSERT INTO group_chats (name,created_by) VALUES ($1,$2) RETURNING id',
      [cleanName, userId],
    );
    const groupId = created.rows[0].id;
    await client.query(
      'INSERT INTO group_chat_members (group_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [groupId, userId],
    );
    for (const person of people.rows) {
      await client.query(
        'INSERT INTO group_chat_members (group_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [groupId, person.id],
      );
    }
    await client.query('COMMIT');
    return { id: groupId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function loadGroupConversation(
  userId: number,
  groupId: number,
): Promise<{ messages: ChatMessage[] } | null> {
  await ensureChatSchema();
  const access = await db.query<{ id: number }>(
    'SELECT g.id FROM group_chats g JOIN group_chat_members m ON m.group_id=g.id WHERE g.id=$1 AND m.user_id=$2',
    [groupId, userId],
  );
  if (!access.rows[0]) return null;
  const { rows } = await db.query<{
    id: number; sender_id: number; full_name: string; body: string; created_at: Date;
  }>(
    `SELECT m.id,m.sender_id,u.full_name,m.body,m.created_at
     FROM group_chat_messages m JOIN users u ON u.id=m.sender_id
     WHERE m.group_id=$1 ORDER BY m.id ASC LIMIT 300`,
    [groupId],
  );
  return {
    messages: rows.map(row => ({
      id: row.id,
      sender_id: row.sender_id,
      sender_name: row.full_name,
      body: row.body,
      at: formatTime(row.created_at),
      mine: row.sender_id === userId,
    })),
  };
}

export async function sendGroupChatMessage(
  userId: number,
  senderName: string,
  groupId: number,
  body: string,
): Promise<{ message: ChatMessage } | { error: string }> {
  await ensureChatSchema();
  const access = await db.query<{ id: number }>(
    'SELECT g.id FROM group_chats g JOIN group_chat_members m ON m.group_id=g.id WHERE g.id=$1 AND m.user_id=$2',
    [groupId, userId],
  );
  if (!access.rows[0]) return { error: 'Group chat not found or access was denied.' };
  const { rows } = await db.query<{ id: number; sender_id: number; body: string; created_at: Date }>(
    `INSERT INTO group_chat_messages (group_id,sender_id,body)
     VALUES ($1,$2,$3) RETURNING id,sender_id,body,created_at`,
    [groupId, userId, body],
  );
  const row = rows[0];
  return {
    message: {
      id: row.id,
      sender_id: row.sender_id,
      sender_name: senderName,
      body: row.body,
      at: formatTime(row.created_at),
      mine: true,
    },
  };
}