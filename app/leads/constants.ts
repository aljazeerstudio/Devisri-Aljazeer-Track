export const LEAD_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'discovery', label: 'Discovery' },
  { value: 'proposal', label: 'Proposal Sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'lost', label: 'Lost' },
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number]['value'];

export const LEAD_STATUS_VALUES: string[] = LEAD_STATUSES.map(item => item.value);

export const LEAD_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
] as const;

export type LeadPriority = (typeof LEAD_PRIORITIES)[number]['value'];

export function statusLabel(status: string): string {
  return LEAD_STATUSES.find(item => item.value === status)?.label ?? status.replace(/_/g, ' ');
}

export function priorityLabel(priority: string): string {
  return LEAD_PRIORITIES.find(item => item.value === priority)?.label ?? priority;
}

export const LEAD_SOURCES = [
  'Website',
  'Referral',
  'LinkedIn',
  'Cold Call',
  'Email Campaign',
  'Partner',
  'Walk-in',
  'Other',
];
