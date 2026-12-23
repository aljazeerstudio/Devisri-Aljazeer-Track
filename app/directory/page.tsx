import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import Link from 'next/link';
import { Shell } from '@/lib/ui';
import { ensureProfileSchema } from '@/lib/db';

type DirectoryEmployee = {
  id: number;
  employee_id: string;
  full_name: string;
  email: string;
  mobile: string | null;
  designation: string | null;
  department: string | null;
  role: string;
  contact_verified: boolean;
  blood_group: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  emergency_relation: string | null;
  profile_picture: string | null;
};

function initials(name: string) {
  return name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
}

export default async function Directory({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const user = await requireUser();
  await ensureProfileSchema();
  const { employee: selectedEmployeeId } = await searchParams;
  // Preserve the directory's private-field policy: managers can see team details;
  // employees can only see private details on their own profile.
  const { rows } = await db.query<DirectoryEmployee>(
    `SELECT u.id, u.employee_id, u.full_name, u.email, u.mobile, u.designation, u.department, u.profile_picture,
       u.role, u.contact_verified, d.blood_group, d.emergency_name, d.emergency_phone, d.emergency_relation
     FROM users u LEFT JOIN employee_details d ON d.user_id=u.id
     WHERE u.is_active AND u.employee_id NOT LIKE 'DELETED-%' ORDER BY u.full_name`);
  const selected = rows.find(employee => employee.employee_id === selectedEmployeeId);
  const maySeePrivateDetails = user.role !== 'employee' || selected?.id === user.id;

  return <Shell user={user} title="Employee Directory">
    <section className="directory-intro">
      <div><h2>Our People</h2><p className="sub">Browse the team by name and role. Select a profile to view its details.</p></div>
      <span className="directory-total">{rows.length} {rows.length === 1 ? 'employee' : 'employees'}</span>
    </section>

    {selected && <section className="directory-detail" aria-labelledby="directory-detail-title">
      <div className="directory-detail-head">
        {selected.profile_picture
          ? <img className="directory-person-mark" src={selected.profile_picture} alt={`${selected.full_name} profile`} />
          : <div className="directory-person-mark">{initials(selected.full_name)}</div>}
        <div className="directory-person-title">
          <p className="eyebrow">EMPLOYEE PROFILE</p>
          <h2 id="directory-detail-title">{selected.full_name}</h2>
          <p className="sub">{selected.designation || selected.role}{selected.department ? ` · ${selected.department}` : ''}</p>
        </div>
        <Link className="directory-close" href="/directory" aria-label="Close employee details" title="Close details">×</Link>
      </div>
      <div className="directory-detail-grid">
        <div><small>Employee ID</small><b>{selected.employee_id}</b></div>
        <div><small>Designation</small><b>{selected.designation || 'Not provided'}</b></div>
        <div><small>Department</small><b>{selected.department || 'Not assigned'}</b></div>
        <div><small>Access role</small><b>{selected.role}</b></div>
        <div><small>Work email</small><b>{maySeePrivateDetails ? selected.email : 'Restricted'}</b></div>
        <div><small>Mobile</small><b>{maySeePrivateDetails ? selected.mobile || 'Not provided' : 'Restricted'}</b></div>
        <div><small>Contact status</small><b>{maySeePrivateDetails ? selected.contact_verified ? 'Verified' : 'Not verified' : 'Restricted'}</b></div>
        <div><small>Blood group</small><b>{maySeePrivateDetails ? selected.blood_group || 'Not provided' : 'Restricted'}</b></div>
        <div className="directory-emergency"><small>Emergency contact</small><b>{maySeePrivateDetails
          ? selected.emergency_name
            ? `${selected.emergency_name}${selected.emergency_relation ? ` · ${selected.emergency_relation}` : ''}${selected.emergency_phone ? ` · ${selected.emergency_phone}` : ''}`
            : 'Not provided'
          : 'Restricted'}</b></div>
      </div>
      {user.role === 'admin' && <div className="row" style={{ marginTop: '1rem' }}>
        <Link href={`/employees?edit=${selected.id}`} className="secondary">Edit employee profile</Link>
      </div>}
    </section>}

    {rows.length ? <div className="directory-grid">
      {rows.map(employee => <Link
        key={employee.id}
        className={`directory-card${employee.employee_id === selectedEmployeeId ? ' is-selected' : ''}`}
        href={`/directory?employee=${encodeURIComponent(employee.employee_id)}`}
        aria-current={employee.employee_id === selectedEmployeeId ? 'page' : undefined}>
        {employee.profile_picture
          ? <img className="directory-avatar" src={employee.profile_picture} alt="" />
          : <span className="directory-avatar">{initials(employee.full_name)}</span>}
        <span className="directory-card-copy"><strong>{employee.full_name}</strong>
          <small>{employee.designation || employee.role}</small>
          <small className="directory-card-department">{employee.department || 'Aljazeer Software Solutions'}</small>
        </span>
        <span className="directory-card-arrow" aria-hidden="true">↗</span>
      </Link>)}
    </div> : <section><p className="sub">No active employees to show.</p></section>}
  </Shell>;
}
