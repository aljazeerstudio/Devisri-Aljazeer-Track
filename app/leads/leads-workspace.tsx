'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { addFollowUpAction, addLeadAction, updateLeadAction, type LeadActionState } from './actions';
import { LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUSES, priorityLabel, statusLabel } from './constants';

export type LeadRecord = {
  id: number;
  name: string;
  company: string | null;
  contact: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  assigned_to: number | null;
  assigned_name: string | null;
  status: string;
  priority: string;
  deal_value: string | null;
  expected_close_date: string | null;
  requirements: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadFollowUp = {
  id: number;
  lead_id: number;
  lead_name: string;
  note: string;
  next_followup: string | null;
  author_name: string | null;
  created_at: string;
};

export type Assignee = {
  id: number;
  full_name: string;
};

const INITIAL_STATE: LeadActionState = {};

function formatMoney(value: string | number | null | undefined) {
  if (value == null || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return num.toLocaleString('en-IN');
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

function LeadDetailModal({
  lead,
  people,
  followUps,
  onClose,
}: {
  lead: LeadRecord;
  people: Assignee[];
  followUps: LeadFollowUp[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [selectedStatus, setSelectedStatus] = useState(lead.status);
  const [updateState, updateFormAction, updatePending] = useActionState(updateLeadAction, INITIAL_STATE);
  const [noteState, noteFormAction, notePending] = useActionState(addFollowUpAction, INITIAL_STATE);
  const noteFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setSelectedStatus(lead.status);
  }, [lead.id, lead.status]);

  useEffect(() => {
    if (updateState.success) router.refresh();
  }, [updateState, router]);

  useEffect(() => {
    if (noteState.success) {
      noteFormRef.current?.reset();
      router.refresh();
    }
  }, [noteState, router]);

  useEffect(() => {
    setPortalRoot(document.body);
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const leadNotes = useMemo(
    () => followUps.filter(item => item.lead_id === lead.id),
    [followUps, lead.id]
  );

  if (!portalRoot) return null;

  return createPortal(
    <div
      className="credential-backdrop lead-modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="lead-detail-modal" role="dialog" aria-modal="true" aria-labelledby="lead-detail-title">
        <header className="lead-modal-header">
          <div className="lead-modal-title-group">
            <div className="lead-modal-badges">
              <span className="lead-id-pill">#{lead.id}</span>
              <span className={`lead-stage stage-${selectedStatus}`}>{statusLabel(selectedStatus)}</span>
              <span className={`lead-priority priority-${lead.priority}`}>{priorityLabel(lead.priority)} Priority</span>
            </div>
            <h2 id="lead-detail-title">{lead.name}</h2>
            <p className="sub">
              {lead.company || 'No company specified'} · Added {formatDate(lead.created_at)}
            </p>
          </div>
          <button type="button" className="forgot-close" onClick={onClose} aria-label="Close lead details">×</button>
        </header>

        <div className="lead-modal-body">
          <div className="lead-stage-bar-wrap">
            <span className="lead-section-label">Lead &amp; Deal Status</span>
            <div className="lead-stage-bar" role="radiogroup" aria-label="Lead status">
              {LEAD_STATUSES.map(item => (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={selectedStatus === item.value}
                  className={`lead-stage-option stage-${item.value}${selectedStatus === item.value ? ' is-active' : ''}`}
                  onClick={() => setSelectedStatus(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <form action={updateFormAction} key={`${lead.id}-${lead.updated_at}`} className="lead-edit-form">
            <input type="hidden" name="id" value={lead.id} />
            <input type="hidden" name="status" value={selectedStatus} />

            <div className="lead-form-grid">
              <label>Lead Name
                <input name="name" defaultValue={lead.name} required />
              </label>
              <label>Company
                <input name="company" defaultValue={lead.company ?? ''} placeholder="Company name" />
              </label>
              <label>Contact Person
                <input name="contact" defaultValue={lead.contact ?? ''} placeholder="Primary contact" />
              </label>
              <label>Email
                <input name="email" type="email" defaultValue={lead.email ?? ''} placeholder="contact@company.com" />
              </label>
              <label>Phone
                <input name="phone" type="tel" defaultValue={lead.phone ?? ''} placeholder="+91 98765 43210" />
              </label>
              <label>Source
                <select name="source" defaultValue={lead.source ?? ''}>
                  <option value="">Select source</option>
                  {LEAD_SOURCES.map(src => <option key={src} value={src}>{src}</option>)}
                  {lead.source && !LEAD_SOURCES.includes(lead.source) && <option value={lead.source}>{lead.source}</option>}
                </select>
              </label>
              <label>Deal Value
                <input name="deal_value" type="number" min="0" step="0.01" defaultValue={lead.deal_value ?? ''} placeholder="0" />
              </label>
              <label>Priority
                <select name="priority" defaultValue={lead.priority || 'medium'}>
                  {LEAD_PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </label>
              <label>Assigned To
                <select name="assigned_to" defaultValue={lead.assigned_to ?? ''}>
                  <option value="">Unassigned</option>
                  {people.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}
                </select>
              </label>
              <label>Expected Close Date
                <input name="expected_close_date" type="date" defaultValue={lead.expected_close_date ?? ''} />
              </label>
              <label className="lead-field-full">Requirements / Notes
                <textarea name="requirements" rows={3} defaultValue={lead.requirements ?? ''} placeholder="Project scope, budget notes, or key requirements..." />
              </label>
            </div>

            {updateState.error && <p className="login-error-banner" role="alert">{updateState.error}</p>}
            {updateState.success && <p className="toast" role="status">{updateState.success}</p>}

            <div className="lead-modal-actions">
              <button type="button" className="forgot-cancel" onClick={onClose}>Close</button>
              <button type="submit" disabled={updatePending}>{updatePending ? 'Saving…' : 'Save Changes'}</button>
            </div>
          </form>

          <section className="lead-followups-panel">
            <h3>Follow-Ups ({leadNotes.length})</h3>
            <form ref={noteFormRef} action={noteFormAction} className="lead-followup-form">
              <input type="hidden" name="lead_id" value={lead.id} />
              <input name="note" placeholder="Add a call summary, email update, or next step..." required />
              <input name="next_followup" type="date" aria-label="Next follow-up date" />
              <button type="submit" disabled={notePending}>{notePending ? 'Adding…' : 'Add Note'}</button>
            </form>
            {noteState.error && <p className="login-error-banner" role="alert">{noteState.error}</p>}
            {noteState.success && <p className="toast" role="status">{noteState.success}</p>}

            {leadNotes.length ? (
              <ul className="lead-timeline">
                {leadNotes.map(item => (
                  <li key={item.id}>
                    <span className="lead-timeline-dot" aria-hidden="true" />
                    <div className="lead-timeline-content">
                      <p>{item.note}</p>
                      <small>
                        {item.author_name || 'Team member'} · {formatDate(item.created_at)}
                        {item.next_followup ? ` · Next follow-up: ${formatDate(item.next_followup)}` : ''}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sub">No follow-up notes recorded for this lead yet.</p>
            )}
          </section>
        </div>
      </section>
    </div>,
    portalRoot
  );
}

export function LeadsWorkspace({
  leads,
  people,
  followUps,
}: {
  leads: LeadRecord[];
  people: Assignee[];
  followUps: LeadFollowUp[];
}) {
  const router = useRouter();
  const track = useRef<HTMLDivElement>(null);
  const addFormRef = useRef<HTMLFormElement>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(leads.length === 0);
  const [addState, addFormAction, addPending] = useActionState(addLeadAction, INITIAL_STATE);

  useEffect(() => {
    if (addState.success) {
      addFormRef.current?.reset();
      setShowAddForm(false);
      router.refresh();
    }
  }, [addState, router]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: leads.length };
    for (const s of LEAD_STATUSES) map[s.value] = 0;
    for (const lead of leads) map[lead.status] = (map[lead.status] ?? 0) + 1;
    return map;
  }, [leads]);

  const filteredLeads = useMemo(
    () => (statusFilter === 'all' ? leads : leads.filter(lead => lead.status === statusFilter)),
    [leads, statusFilter]
  );

  const selectedLead = useMemo(
    () => (selectedLeadId == null ? null : leads.find(lead => lead.id === selectedLeadId) ?? null),
    [leads, selectedLeadId]
  );

  const wonLeads = useMemo(() => leads.filter(lead => lead.status === 'won'), [leads]);
  const activePipelineValue = useMemo(
    () => leads.filter(l => l.status !== 'won' && l.status !== 'lost').reduce((sum, l) => sum + Number(l.deal_value ?? 0), 0),
    [leads]
  );
  const wonValue = useMemo(
    () => wonLeads.reduce((sum, l) => sum + Number(l.deal_value ?? 0), 0),
    [wonLeads]
  );
  const conversionRate = leads.length ? Math.round((wonLeads.length / leads.length) * 100) : 0;

  function slide(direction: -1 | 1) {
    const item = track.current?.querySelector<HTMLElement>('.lead-slide');
    track.current?.scrollBy({ left: direction * ((item?.offsetWidth ?? 280) + 16), behavior: 'smooth' });
  }

  return (
    <div className="leads-workspace">
      <div className="cards leads-kpi-row">
        <div className="card">Total Leads<b>{leads.length}</b></div>
        <div className="card">Active Pipeline Value<b>{activePipelineValue.toLocaleString('en-IN')}</b></div>
        <div className="card">Won Deals ({wonLeads.length})<b>{wonValue.toLocaleString('en-IN')}</b></div>
        <div className="card">Conversion Rate<b>{conversionRate}%</b></div>
      </div>

      <section className="leads-add-section">
        <div className="leads-section-head">
          <div>
            <h2>Add New Lead or Deal</h2>
            <p className="sub">Capture required lead details, deal value, priority, and starting status.</p>
          </div>
          <button
            type="button"
            className={showAddForm ? 'forgot-cancel' : ''}
            onClick={() => setShowAddForm(current => !current)}
          >
            {showAddForm ? 'Hide Form' : '+ Add Lead'}
          </button>
        </div>
        {addState.success && !showAddForm && <p className="toast" role="status">{addState.success}</p>}
        {showAddForm && (
          <form ref={addFormRef} action={addFormAction} className="lead-add-form">
            <div className="lead-form-grid">
              <label>Lead Name
                <input name="name" placeholder="e.g. Acme CRM Implementation" required />
              </label>
              <label>Company
                <input name="company" placeholder="e.g. Acme Technologies" required />
              </label>
              <label>Contact Person
                <input name="contact" placeholder="e.g. Rahul Sharma" required />
              </label>
              <label>Email
                <input name="email" type="email" placeholder="rahul@company.com" required />
              </label>
              <label>Phone
                <input name="phone" type="tel" placeholder="+91 98765 43210" required />
              </label>
              <label>Source
                <select name="source" defaultValue="" required>
                  <option value="">Select source</option>
                  {LEAD_SOURCES.map(src => <option key={src} value={src}>{src}</option>)}
                </select>
              </label>
              <label>Initial Status
                <select name="status" defaultValue="new">
                  {LEAD_STATUSES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label>Priority
                <select name="priority" defaultValue="medium">
                  {LEAD_PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </label>
              <label>Deal Value
                <input name="deal_value" type="number" min="0" step="0.01" placeholder="e.g. 150000" />
              </label>
              <label>Assigned To
                <select name="assigned_to" defaultValue="">
                  <option value="">Unassigned</option>
                  {people.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}
                </select>
              </label>
              <label>Expected Close Date
                <input name="expected_close_date" type="date" />
              </label>
              <label className="lead-field-full">Requirements / Notes
                <textarea name="requirements" rows={2} placeholder="Brief overview of what the client needs..." />
              </label>
            </div>
            {addState.error && <p className="login-error-banner" role="alert">{addState.error}</p>}
            {addState.success && <p className="toast" role="status">{addState.success}</p>}
            <div className="lead-form-submit">
              <button type="submit" disabled={addPending}>{addPending ? 'Adding…' : 'Create Lead'}</button>
            </div>
          </form>
        )}
      </section>

      <div className="lead-filter-bar" role="tablist" aria-label="Filter leads by status">
        <button
          type="button"
          role="tab"
          aria-selected={statusFilter === 'all'}
          className={`lead-filter-pill${statusFilter === 'all' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          All <span>{counts.all}</span>
        </button>
        {LEAD_STATUSES.map(item => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={statusFilter === item.value}
            className={`lead-filter-pill stage-${item.value}${statusFilter === item.value ? ' is-active' : ''}`}
            onClick={() => setStatusFilter(item.value)}
          >
            {item.label} <span>{counts[item.value] ?? 0}</span>
          </button>
        ))}
      </div>

      {filteredLeads.length ? (
        <section className="lead-slider-section" aria-label="Lead and deal cards">
          <div className="lead-slider-heading">
            <div>
              <h2>Lead and Deal Pipeline</h2>
              <p className="sub">Click any lead card to open its full details, change status, or add follow-ups.</p>
            </div>
            <div className="lead-slider-controls">
              <button type="button" className="secondary" aria-label="Previous leads" onClick={() => slide(-1)}>‹</button>
              <button type="button" className="secondary" aria-label="Next leads" onClick={() => slide(1)}>›</button>
            </div>
          </div>
          <div className="lead-slider-track" ref={track}>
            {filteredLeads.map(lead => (
              <button
                type="button"
                className="lead-slide lead-slide-clickable"
                key={lead.id}
                onClick={() => setSelectedLeadId(lead.id)}
              >
                <div className="lead-slide-top">
                  <span className={`lead-stage stage-${lead.status}`}>{statusLabel(lead.status)}</span>
                  <small>#{lead.id}</small>
                </div>
                <h3>{lead.name}</h3>
                <p className="lead-slide-company">{lead.company || 'Company not specified'}</p>
                <p className="lead-slide-value">
                  {lead.deal_value == null ? 'No deal value' : `Value: ${formatMoney(lead.deal_value)}`}
                </p>
                <dl>
                  <div><dt>Priority</dt><dd><span className={`lead-priority priority-${lead.priority}`}>{priorityLabel(lead.priority)}</span></dd></div>
                  <div><dt>Assigned to</dt><dd>{lead.assigned_name || 'Unassigned'}</dd></div>
                  <div><dt>Source</dt><dd>{lead.source || 'Not provided'}</dd></div>
                  <div><dt>Close date</dt><dd>{formatDate(lead.expected_close_date)}</dd></div>
                </dl>
                <span className="lead-open-hint">Open Details →</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="lead-slider-empty">
          <h2>Lead Pipeline</h2>
          <p className="sub">No leads match this status yet. Try another filter or add a new lead.</p>
        </section>
      )}

      <section className="leads-table-section">
        <div className="leads-section-head">
          <h2>All Leads and Deals</h2>
          <span className="directory-total">{filteredLeads.length} {filteredLeads.length === 1 ? 'record' : 'records'}</span>
        </div>
        {filteredLeads.length ? (
          <div className="scroll">
            <table className="leads-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Lead</th>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Assigned</th>
                  <th>Value</th>
                  <th>Close Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map(lead => (
                  <tr
                    key={lead.id}
                    className="leads-clickable-row"
                    tabIndex={0}
                    onClick={() => setSelectedLeadId(lead.id)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedLeadId(lead.id);
                      }
                    }}
                  >
                    <td><span className="time-value">#{lead.id}</span></td>
                    <td><strong>{lead.name}</strong>{lead.source && <small>{lead.source}</small>}</td>
                    <td>{lead.company || '—'}</td>
                    <td>
                      {lead.contact || '—'}
                      {(lead.email || lead.phone) && <small>{lead.email || lead.phone}</small>}
                    </td>
                    <td><span className={`lead-stage stage-${lead.status}`}>{statusLabel(lead.status)}</span></td>
                    <td><span className={`lead-priority priority-${lead.priority}`}>{priorityLabel(lead.priority)}</span></td>
                    <td>{lead.assigned_name || 'Unassigned'}</td>
                    <td><span className="time-value">{formatMoney(lead.deal_value)}</span></td>
                    <td><span className="time-value">{formatDate(lead.expected_close_date)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sub">No leads yet.</p>
        )}
      </section>

      <section>
        <h2>Recent Follow-Ups</h2>
        {followUps.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Lead</th><th>Note</th><th>Added By</th><th>Next Follow-Up</th></tr>
              </thead>
              <tbody>
                {followUps.map(item => (
                  <tr
                    key={item.id}
                    className="leads-clickable-row"
                    onClick={() => setSelectedLeadId(item.lead_id)}
                  >
                    <td><strong>{item.lead_name}</strong></td>
                    <td>{item.note}</td>
                    <td>{item.author_name || '—'}</td>
                    <td><span className="time-value">{formatDate(item.next_followup)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sub">No follow-ups recorded yet.</p>
        )}
      </section>

      {selectedLead && (
        <LeadDetailModal
          lead={selectedLead}
          people={people}
          followUps={followUps}
          onClose={() => setSelectedLeadId(null)}
        />
      )}
    </div>
  );
}
