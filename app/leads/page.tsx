import { requireLeads } from '@/lib/auth';
import { db, ensureLeadsSchema } from '@/lib/db';
import { Shell } from '@/lib/ui';
import { LeadsWorkspace, type Assignee, type LeadFollowUp, type LeadRecord } from './leads-workspace';

export default async function Leads() {
  const user = await requireLeads();
  await ensureLeadsSchema();

  const people = (await db.query<Assignee>(
    `SELECT id, full_name FROM users
     WHERE is_active AND (can_access_leads OR role='admin')
     ORDER BY full_name`
  )).rows;

  const leads = (await db.query<LeadRecord>(
    `SELECT l.id, l.name, l.company, l.contact, l.email, l.phone, l.source,
       l.assigned_to, u.full_name AS assigned_name, l.status, l.priority,
       l.deal_value::text AS deal_value,
       l.expected_close_date::text AS expected_close_date,
       l.requirements,
       l.created_at::text AS created_at,
       l.updated_at::text AS updated_at
     FROM leads l
     LEFT JOIN users u ON u.id = l.assigned_to
     ORDER BY l.id DESC`
  )).rows;

  const followUps = (await db.query<LeadFollowUp>(
    `SELECT f.id, f.lead_id, l.name AS lead_name, f.note,
       f.next_followup::text AS next_followup,
       u.full_name AS author_name,
       f.created_at::text AS created_at
     FROM lead_followups f
     JOIN leads l ON l.id = f.lead_id
     LEFT JOIN users u ON u.id = f.created_by
     ORDER BY f.id DESC
     LIMIT 150`
  )).rows;

  return (
    <Shell user={user} title="Leads and Deals">
      <LeadsWorkspace leads={leads} people={people} followUps={followUps} />
    </Shell>
  );
}
