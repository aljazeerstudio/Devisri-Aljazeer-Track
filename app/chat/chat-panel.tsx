'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChatContact, ChatMessage, ChatPerson, ChatTeam, ChatGroup } from '@/lib/chat';

type Props = {
  people: ChatPerson[];
  contacts: ChatContact[];
  selectedEmployeeId: string | null;
  initialMessages: ChatMessage[];
  teams: ChatTeam[];
  groups: ChatGroup[];
};

export default function ChatPanel({ people, contacts, selectedEmployeeId, initialMessages, teams, groups }: Props) {
  const [withEmployeeId, setWithEmployeeId] = useState<string | null>(selectedEmployeeId);
  const [activeTeamId, setActiveTeamId] = useState<number | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [mode, setMode] = useState<'direct' | 'team' | 'group'>('direct');
  const [liveGroups, setLiveGroups] = useState<ChatGroup[]>(groups);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [liveContacts, setLiveContacts] = useState<ChatContact[]>(contacts);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setWithEmployeeId(selectedEmployeeId);
    setActiveTeamId(null);
    setActiveGroupId(null);
    setMode('direct');
    setMessages(selectedEmployeeId ? initialMessages : []);
    // The server provides the initial thread for the URL-selected person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmployeeId]);

  useEffect(() => {
    const element = listRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages, withEmployeeId]);

  useEffect(() => {
    const employeeId = mode === 'direct' ? withEmployeeId : null;
    const teamId = mode === 'team' ? activeTeamId : null;
    const groupId = mode === 'group' ? activeGroupId : null;
    if (!employeeId && !teamId && !groupId) return;
    let cancelled = false;

    async function poll() {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const url = groupId
          ? `/api/chat?group=${groupId}`
          : teamId
          ? `/api/chat?team=${teamId}`
          : `/api/chat?with=${encodeURIComponent(employeeId ?? '')}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json() as { messages: ChatMessage[]; contacts?: ChatContact[] };
        if (cancelled) return;
        setMessages(data.messages);
        if (data.contacts) setLiveContacts(data.contacts);
      } catch {
        // Transient network errors should not interrupt the conversation.
      }
    }

    void poll();
    const timer = setInterval(() => void poll(), 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [withEmployeeId, activeTeamId, activeGroupId, mode]);

  async function openConversation(employeeId: string) {
    setMode('direct');
    setActiveTeamId(null);
    setActiveGroupId(null);
    setWithEmployeeId(employeeId);
    setError('');
    try {
      const res = await fetch(`/api/chat?with=${encodeURIComponent(employeeId)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load the conversation.');
      const data = await res.json() as { messages: ChatMessage[]; contacts: ChatContact[] };
      setMessages(data.messages);
      setLiveContacts(data.contacts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the conversation.');
    }
  }

  async function openTeam(teamId: number) {
    setMode('team');
    setActiveTeamId(teamId);
    setActiveGroupId(null);
    setWithEmployeeId(null);
    setError('');
    try {
      const res = await fetch(`/api/chat?team=${teamId}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load the team chat.');
      const data = await res.json() as { messages: ChatMessage[] };
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the team chat.');
    }
  }

  async function openGroup(groupId: number) {
      setMode('group');
      setActiveGroupId(groupId);
      setActiveTeamId(null);
      setWithEmployeeId(null);
      setError('');
      try {
        const res = await fetch(`/api/chat?group=${groupId}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Could not load the group chat.');
        const data = await res.json() as { messages: ChatMessage[] };
        setMessages(data.messages);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the group chat.');
      }
  }

  async function createGroup() {
      if (!groupName.trim() || selectedPeople.length === 0 || busy) return;
      setBusy(true);
      setError('');
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ create_group: true, name: groupName, people: selectedPeople }),
        });
        const data = await res.json() as { ok?: boolean; error?: string; group?: number };
        if (!res.ok || !data.ok || !data.group) throw new Error(data.error ?? 'Could not create the group.');
        setLiveGroups(current => [...current, { id: data.group!, name: groupName.trim() }]);
        setCreatingGroup(false);
        setGroupName('');
        setSelectedPeople([]);
        await openGroup(data.group);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create the group.');
      } finally {
        setBusy(false);
      }
  }

  async function submitMessage() {
    const body = draft.trim();
    if ((!withEmployeeId && !activeTeamId && !activeGroupId) || !body || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(mode === 'group'
          ? { group: activeGroupId, body }
          : mode === 'team'
            ? { team: activeTeamId, body }
            : { with: withEmployeeId, body }),
      });
      const data = await res.json() as { ok?: boolean; error?: string; message?: ChatMessage };
      if (!res.ok || !data.ok || !data.message) throw new Error(data.error ?? 'Could not send the message.');
      setMessages(current => [...current, data.message!]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the message.');
    } finally {
      setBusy(false);
    }
  }

  const activePerson = people.find(person => person.employee_id === withEmployeeId) ?? null;
  const activeTeam = teams.find(team => team.id === activeTeamId) ?? null;
  const activeGroup = liveGroups.find(group => group.id === activeGroupId) ?? null;

  return (
    <div className="chat-layout">
      <aside className="chat-contacts">
        <h2>Group chats</h2>
        <button type="button" className="chat-create-group" onClick={() => setCreatingGroup(current => !current)}>
          {creatingGroup ? 'Cancel' : '+ New group'}
        </button>
        {creatingGroup && <div className="chat-group-form">
          <input
            value={groupName}
            onChange={event => setGroupName(event.target.value)}
            placeholder="Group name"
            aria-label="Group name"
          />
          <div className="chat-person-checklist">
            {people.map(person => <label key={person.id}>
              <input
                type="checkbox"
                checked={selectedPeople.includes(person.employee_id)}
                onChange={event => setSelectedPeople(current => event.target.checked
                  ? [...current, person.employee_id]
                  : current.filter(employeeId => employeeId !== person.employee_id))}
              />
              {person.full_name}
            </label>)}
          </div>
          <button type="button" onClick={() => void createGroup()} disabled={busy || !groupName.trim() || selectedPeople.length === 0}>
            Create group
          </button>
        </div>}
        <ul>
          {liveGroups.map(group => <li key={group.id}>
            <button
              type="button"
              className={`chat-contact${mode === 'group' && activeGroupId === group.id ? ' is-active' : ''}`}
              onClick={() => void openGroup(group.id)}
            >
              <strong>{group.name}</strong><small>Group chat</small>
            </button>
          </li>)}
        </ul>
        <h2>Team chats</h2>
        {teams.length === 0 && <p className="sub">No team chats available.</p>}
        <ul>
          {teams.map(team => (
            <li key={team.id}>
              <button
                type="button"
                className={`chat-contact${mode === 'team' && activeTeamId === team.id ? ' is-active' : ''}`}
                onClick={() => void openTeam(team.id)}
              >
                <strong>{team.name}</strong>
                <small>Team channel</small>
              </button>
            </li>
          ))}
        </ul>
        <h2>Recent</h2>
        {liveContacts.length === 0 && <p className="sub">No conversations yet.</p>}
        <ul>
          {liveContacts.map(contact => (
            <li key={contact.id}>
              <button
                type="button"
                className={`chat-contact${withEmployeeId === contact.employee_id ? ' is-active' : ''}`}
                onClick={() => void openConversation(contact.employee_id)}
              >
                <strong>{contact.full_name}</strong>
                <small>{contact.preview}</small>
                <small>{contact.last_at}</small>
              </button>
            </li>
          ))}
        </ul>
        <h2>All people</h2>
        <label className="sr-only" htmlFor="chat-person">Start a conversation</label>
        <select
          id="chat-person"
          value={withEmployeeId ?? ''}
          onChange={event => void openConversation(event.target.value)}
        >
          <option value="">Select a person</option>
          {people.map(person => (
            <option key={person.id} value={person.employee_id}>{person.full_name} · {person.employee_id}</option>
          ))}
        </select>
      </aside>

      <section className="chat-panel">
        {mode === 'direct' && !withEmployeeId ? (
          <div className="chat-empty">
            <h2>Select a person</h2>
            <p className="sub">Choose someone from the list to view or start a conversation.</p>
          </div>
        ) : mode === 'team' && !activeTeam ? (
          <div className="chat-empty">
            <h2>Select a team</h2>
            <p className="sub">Choose a team channel to view or send messages.</p>
          </div>
        ) : mode === 'group' && !activeGroup ? (
          <div className="chat-empty">
            <h2>Select a group</h2>
            <p className="sub">Choose a group chat to view or send messages.</p>
          </div>
        ) : (
          <>
            <header className="chat-header">
              <div>
                <h2>{mode === 'group' ? activeGroup?.name : mode === 'team' ? activeTeam?.name : (activePerson?.full_name ?? 'Conversation')}</h2>
                <p className="sub">{mode === 'group' ? 'Group chat' : mode === 'team' ? 'Team chat' : 'Direct message'}</p>
              </div>
            </header>
            <div className="chat-messages" ref={listRef}>
              {messages.length === 0 && <p className="sub">No messages yet.</p>}
              {messages.map(message => (
                <div key={message.id} className={`chat-msg${message.mine ? ' mine' : ''}`}>
                  {!message.mine && <strong>{message.sender_name}</strong>}
                  <p>{message.body}</p>
                  <small>{message.at}</small>
                </div>
              ))}
            </div>
            {error && <p className="kanban-error" role="alert">{error}</p>}
            <form
              className="chat-composer"
              onSubmit={event => {
                event.preventDefault();
                void submitMessage();
              }}
            >
              <textarea
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' || event.shiftKey) return;
                  event.preventDefault();
                  void submitMessage();
                }}
                placeholder="Write a message…"
                rows={2}
                aria-label="Message"
              />
              <button
                type="submit"
                className="chat-send-button"
                disabled={busy || !draft.trim()}
                aria-label={busy ? 'Sending message' : 'Send message'}
                title={busy ? 'Sending…' : 'Send'}
              >
                {busy
                  ? <span className="chat-send-spinner" aria-hidden="true" />
                  : <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 20 20 12 4 4v6l11 2-11 2v6Z" />
                    </svg>}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}