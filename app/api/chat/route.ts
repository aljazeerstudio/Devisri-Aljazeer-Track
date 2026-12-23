import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { loadConversation, sendChatMessage, loadTeamConversation, sendTeamChatMessage, loadGroupConversation, sendGroupChatMessage, createGroupChat } from '@/lib/chat';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const withId = new URL(req.url).searchParams.get('with') ?? '';
  const teamId = Number(new URL(req.url).searchParams.get('team') ?? 0);
  const groupId = Number(new URL(req.url).searchParams.get('group') ?? 0);
  if (groupId) {
    const groupData = await loadGroupConversation(user.id, groupId);
    if (!groupData) return NextResponse.json({ error: 'Group chat not found.' }, { status: 404 });
    return NextResponse.json(groupData);
  }
  if (teamId) {
    const teamData = await loadTeamConversation(user.id, user.role, teamId);
    if (!teamData) return NextResponse.json({ error: 'Team chat not found.' }, { status: 404 });
    return NextResponse.json(teamData);
  }
  const data = await loadConversation(user.id, withId);
  if (!data) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const payload = await req.json().catch(() => null) as { with?: unknown; team?: unknown; group?: unknown; create_group?: unknown; people?: unknown; name?: unknown; body?: unknown } | null;
  if (payload?.create_group) {
    const name = typeof payload.name === 'string' ? payload.name : '';
    const people = Array.isArray(payload.people) ? payload.people.filter((item): item is string => typeof item === 'string') : [];
    const created = await createGroupChat(user.id, name, people);
    if ('error' in created) return NextResponse.json({ error: created.error }, { status: 400 });
    return NextResponse.json({ ok: true, group: created.id });
  }
  const withId = typeof payload?.with === 'string' ? payload.with : '';
  const teamId = typeof payload?.team === 'number' ? payload.team : 0;
  const groupId = typeof payload?.group === 'number' ? payload.group : 0;
  const body = typeof payload?.body === 'string' ? payload.body.trim() : '';
  if (!body || body.length > 5000) {
    return NextResponse.json({ error: 'Message must be between 1 and 5000 characters.' }, { status: 400 });
  }
  const result = groupId
    ? await sendGroupChatMessage(user.id, user.full_name, groupId, body)
    : teamId
    ? await sendTeamChatMessage(user.id, user.role, user.full_name, teamId, body)
    : await sendChatMessage(user.id, user.full_name, withId, body);
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 404 });
  return NextResponse.json({ ok: true, message: result.message });
}