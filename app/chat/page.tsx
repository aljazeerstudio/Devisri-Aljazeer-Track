import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { loadConversation, loadGroups, type ChatContact, type ChatMessage, type ChatPerson, type ChatTeam, type ChatGroup } from '@/lib/chat';
import { Shell } from '@/lib/ui';
import ChatPanel from './chat-panel';

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  const user = await requireUser();
  const { with: requested } = await searchParams;
  const people = (await db.query<ChatPerson>(
    'SELECT id, full_name, employee_id FROM users WHERE is_active AND id<>$1 ORDER BY full_name',
    [user.id],
  )).rows;
  const selected = requested
    ? (await db.query<ChatPerson>(
        'SELECT id, full_name, employee_id FROM users WHERE employee_id=$1 AND is_active AND id<>$2',
        [requested, user.id],
      )).rows[0] ?? null
    : null;
  const lastContact = selected ? null : (await db.query<{ employee_id: string }>(
    `SELECT u.employee_id
     FROM chat_messages m
     JOIN users u ON u.id = CASE WHEN m.sender_id=$1 THEN m.receiver_id ELSE m.sender_id END
     WHERE $1 IN (m.sender_id, m.receiver_id)
     ORDER BY m.created_at DESC LIMIT 1`, [user.id])).rows[0] ?? null;
  const active = selected ?? lastContact;
  const data = active ? await loadConversation(user.id, active.employee_id) : null;
  const contacts: ChatContact[] = data?.contacts ?? [];
  const messages: ChatMessage[] = data?.messages ?? [];
  const teams = (await db.query<ChatTeam>(
    `SELECT DISTINCT t.id, t.name
     FROM teams t
     LEFT JOIN team_members m ON m.team_id=t.id
     WHERE $1::boolean OR t.lead_id=$2 OR m.user_id=$2
     ORDER BY t.name`,
    [user.role !== 'employee', user.id],
  )).rows;
  const groups = await loadGroups(user.id);

  return (
    <Shell user={user} title="Chat">
      <ChatPanel
        people={people}
        contacts={contacts}
        selectedEmployeeId={active?.employee_id ?? null}
        initialMessages={messages}
        teams={teams}
        groups={groups}
      />
    </Shell>
  );
}