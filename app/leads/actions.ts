'use server';

import { revalidatePath } from 'next/cache';
import { requireLeads } from '@/lib/auth';
import { db, ensureLeadsSchema } from '@/lib/db';
import { LEAD_STATUS_VALUES } from './constants';

const PRIORITIES = ['low', 'medium', 'high'];

export type LeadActionState = {
  error?: string;
  success?: string;
};

function field(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim();
}

export async function addLeadAction(_prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  await requireLeads();
  await ensureLeadsSchema();

  const name = field(form, 'name');
  const company = field(form, 'company');
  const contact = field(form, 'contact');
  const email = field(form, 'email');
  const phone = field(form, 'phone');
  const source = field(form, 'source');
  const assignedTo = field(form, 'assigned_to');
  const status = field(form, 'status') || 'new';
  const priority = field(form, 'priority') || 'medium';
  const valueRaw = field(form, 'deal_value');
  const expectedCloseDate = field(form, 'expected_close_date');
  const requirements = field(form, 'requirements');

  if (!name) return { error: 'Lead name is required.' };
  if (!company) return { error: 'Company name is required.' };
  if (!email && !phone && !contact) return { error: 'Provide an email, phone number, or contact person.' };
  if (!LEAD_STATUS_VALUES.includes(status)) return { error: 'Choose a valid status.' };
  if (!PRIORITIES.includes(priority)) return { error: 'Choose a valid priority.' };
  if (valueRaw && (Number.isNaN(Number(valueRaw)) || Number(valueRaw) < 0)) {
    return { error: 'Deal value must be a valid non-negative number.' };
  }

  await db.query(
    `INSERT INTO leads
      (name, company, contact, email, phone, source, assigned_to, status, priority, deal_value, expected_close_date, requirements)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      name,
      company,
      contact || null,
      email || null,
      phone || null,
      source || null,
      assignedTo ? Number(assignedTo) : null,
      status,
      priority,
      valueRaw ? Number(valueRaw) : null,
      expectedCloseDate || null,
      requirements || null,
    ]
  );

  revalidatePath('/leads');
  revalidatePath('/');
  return { success: `Lead "${name}" added successfully.` };
}

export async function updateLeadAction(_prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  await requireLeads();
  await ensureLeadsSchema();

  const id = Number(field(form, 'id'));
  const name = field(form, 'name');
  const company = field(form, 'company');
  const contact = field(form, 'contact');
  const email = field(form, 'email');
  const phone = field(form, 'phone');
  const source = field(form, 'source');
  const assignedTo = field(form, 'assigned_to');
  const status = field(form, 'status');
  const priority = field(form, 'priority');
  const valueRaw = field(form, 'deal_value');
  const expectedCloseDate = field(form, 'expected_close_date');
  const requirements = field(form, 'requirements');

  if (!id) return { error: 'Lead not found.' };
  if (!name) return { error: 'Lead name is required.' };
  if (!LEAD_STATUS_VALUES.includes(status)) return { error: 'Choose a valid status.' };
  if (!PRIORITIES.includes(priority)) return { error: 'Choose a valid priority.' };
  if (valueRaw && (Number.isNaN(Number(valueRaw)) || Number(valueRaw) < 0)) {
    return { error: 'Deal value must be a valid non-negative number.' };
  }

  await db.query(
    `UPDATE leads SET
      name=$1,
      company=$2,
      contact=$3,
      email=$4,
      phone=$5,
      source=$6,
      assigned_to=$7,
      status=$8,
      priority=$9,
      deal_value=$10,
      expected_close_date=$11,
      requirements=$12,
      updated_at=now()
     WHERE id=$13`,
    [
      name,
      company || null,
      contact || null,
      email || null,
      phone || null,
      source || null,
      assignedTo ? Number(assignedTo) : null,
      status,
      priority,
      valueRaw ? Number(valueRaw) : null,
      expectedCloseDate || null,
      requirements || null,
      id,
    ]
  );

  revalidatePath('/leads');
  revalidatePath('/');
  return { success: 'Lead details and status updated.' };
}

export async function addFollowUpAction(_prev: LeadActionState, form: FormData): Promise<LeadActionState> {
  const user = await requireLeads();
  await ensureLeadsSchema();

  const leadId = Number(field(form, 'lead_id'));
  const note = field(form, 'note');
  const nextFollowup = field(form, 'next_followup');

  if (!leadId) return { error: 'Lead not found.' };
  if (!note) return { error: 'Enter a follow-up note before saving.' };

  await db.query(
    `INSERT INTO lead_followups (lead_id, note, next_followup, created_by)
     VALUES ($1,$2,$3,$4)`,
    [leadId, note, nextFollowup || null, user.id]
  );
  await db.query('UPDATE leads SET updated_at=now() WHERE id=$1', [leadId]);

  revalidatePath('/leads');
  return { success: 'Follow-up note added.' };
}
