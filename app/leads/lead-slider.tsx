'use client';

import { useRef } from 'react';

export type LeadSlide = {
  id: number;
  name: string;
  contact: string | null;
  source: string | null;
  assigned: string | null;
  status: string;
  value: number | string | null;
};

export function LeadSlider({ leads }: { leads: LeadSlide[] }) {
  const track = useRef<HTMLDivElement>(null);
  function slide(direction: -1 | 1) {
    const item = track.current?.querySelector<HTMLElement>('.lead-slide');
    track.current?.scrollBy({ left: direction * ((item?.offsetWidth ?? 280) + 16), behavior: 'smooth' });
  }

  if (!leads.length) return <section className="lead-slider-empty"><h2>Lead Pipeline</h2><p className="sub">Add a lead to see it here.</p></section>;

  return <section className="lead-slider-section" aria-label="Lead and deal cards">
    <div className="lead-slider-heading">
      <div><h2>Lead and Deal Pipeline</h2><p className="sub">Scroll through your current opportunities.</p></div>
      <div className="lead-slider-controls">
        <button type="button" className="secondary" aria-label="Previous leads" onClick={() => slide(-1)}>‹</button>
        <button type="button" className="secondary" aria-label="Next leads" onClick={() => slide(1)}>›</button>
      </div>
    </div>
    <div className="lead-slider-track" ref={track}>
      {leads.map(lead => <article className="lead-slide" key={lead.id}>
        <div className="lead-slide-top"><span className={`lead-stage stage-${lead.status}`}>{lead.status}</span><small>#{lead.id}</small></div>
        <h3>{lead.name}</h3>
        <p className="lead-slide-value">{lead.value == null ? 'No deal value' : `Deal value: ${Number(lead.value).toLocaleString()}`}</p>
        <dl>
          <div><dt>Contact</dt><dd>{lead.contact || 'Not provided'}</dd></div>
          <div><dt>Assigned to</dt><dd>{lead.assigned || 'Unassigned'}</dd></div>
          <div><dt>Source</dt><dd>{lead.source || 'Not provided'}</dd></div>
        </dl>
      </article>)}
    </div>
  </section>;
}
