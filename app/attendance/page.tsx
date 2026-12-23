import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole, requireUser } from '@/lib/auth';
import { db, ensureAttendanceSchema } from '@/lib/db';
import { getLocationSettings, distanceMeters, withinRadius } from '@/lib/attendance';
import { duration, Shell, Table, TODAY } from '@/lib/ui';
import LocationCheckin from './location-checkin';

const message = (value: string) => `/attendance?msg=${encodeURIComponent(value)}`;

function readLocation(f: FormData) {
  const rawLat = f.get('latitude');
  const rawLng = f.get('longitude');
  const rawAccuracy = f.get('accuracy');
  if (!rawLat || !rawLng || rawAccuracy === null || rawAccuracy === '') return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  const accuracy = Number(rawAccuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(accuracy) || accuracy < 0) return null;
  return { lat, lng, accuracy };
}

async function checkIn(f: FormData) {
  'use server';
  const u = await requireUser();
  if (u.role !== 'employee') redirect(message('Attendance marking is required only for employees.'));
  await ensureAttendanceSchema();
  const existing = await db.query(
    `SELECT check_out FROM attendance WHERE user_id=$1 AND work_date=${TODAY}`,
    [u.id],
  );
  if (existing.rows[0]?.check_out) redirect(message('You have already checked out today.'));
  if (existing.rows[0]) redirect(message('You have already checked in for today.'));
  const settings = getLocationSettings();
  if (!settings) redirect(message('Location attendance is not configured.'));
  const location = readLocation(f);
  if (!location) redirect(message('Location is required.'));
  if (!withinRadius(location.lat, location.lng, settings)) {
    const distance = Math.round(distanceMeters(location.lat, location.lng, settings.lat, settings.lng));
    redirect(message(`You are about ${distance} m from ${settings.name}. You must be within ${settings.radiusM} m.`));
  }
  const result = await db.query(
    `INSERT INTO attendance (user_id, work_date, check_in_latitude, check_in_longitude, check_in_accuracy_m)
     VALUES ($1, ${TODAY}, $2, $3, $4)
     ON CONFLICT (user_id, work_date) DO UPDATE
       SET check_in_latitude = EXCLUDED.check_in_latitude,
           check_in_longitude = EXCLUDED.check_in_longitude,
           check_in_accuracy_m = EXCLUDED.check_in_accuracy_m
     RETURNING (check_out IS NULL) AS active`,
    [u.id, location.lat, location.lng, location.accuracy],
  );
  if (!result.rows[0].active) redirect(message('You have already checked out today.'));
  revalidatePath('/attendance');
  redirect(message('Checked in.'));
}

async function checkOut(f: FormData) {
  'use server';
  const u = await requireUser();
  if (u.role !== 'employee') redirect(message('Attendance marking is required only for employees.'));
  const settings = getLocationSettings();
  if (!settings) redirect(message('Location attendance is not configured.'));
  const location = readLocation(f);
  if (!location) redirect(message('Location is required.'));
  if (!withinRadius(location.lat, location.lng, settings)) {
    const distance = Math.round(distanceMeters(location.lat, location.lng, settings.lat, settings.lng));
    redirect(message(`You are about ${distance} m from ${settings.name}. You must be within ${settings.radiusM} m.`));
  }
  const eod = await db.query(`SELECT 1 FROM eod_reports WHERE user_id=$1 AND work_date=${TODAY}`, [u.id]);
  if (!eod.rowCount) redirect('/tracker?need=eod');
  await ensureAttendanceSchema();
  const result = await db.query(
    `UPDATE attendance
     SET check_out=now(), check_out_latitude=$2, check_out_longitude=$3, check_out_accuracy_m=$4
     WHERE user_id=$1 AND work_date=${TODAY} AND check_out IS NULL
     RETURNING id`,
    [u.id, location.lat, location.lng, location.accuracy],
  );
  if (!result.rowCount) redirect(message('No active check-in was found.'));
  revalidatePath('/attendance');
  redirect(message('Checked out.'));
}

async function managementCheckIn() {
  'use server';
  const u = await requireUser();
  if (u.role !== 'management') redirect(message('Location-free attendance is available only for management.'));
  await ensureAttendanceSchema();
  const result = await db.query(
    `INSERT INTO attendance (user_id, work_date)
     VALUES ($1, ${TODAY})
     ON CONFLICT (user_id, work_date) DO UPDATE
       SET check_in=COALESCE(attendance.check_in, now())
     RETURNING (check_out IS NULL) AS active`,
    [u.id],
  );
  if (!result.rows[0].active) redirect(message('You have already checked out today.'));
  revalidatePath('/attendance');
  redirect(message('Management check-in recorded.'));
}

async function managementCheckOut() {
  'use server';
  const u = await requireUser();
  if (u.role !== 'management') redirect(message('Location-free attendance is available only for management.'));
  const eod = await db.query(`SELECT 1 FROM eod_reports WHERE user_id=$1 AND work_date=${TODAY}`, [u.id]);
  if (!eod.rowCount) redirect('/tracker?need=eod');
  await ensureAttendanceSchema();
  const result = await db.query(
    `UPDATE attendance
     SET check_out=now()
     WHERE user_id=$1 AND work_date=${TODAY} AND check_out IS NULL
     RETURNING id`,
    [u.id],
  );
  if (!result.rowCount) redirect(message('No active check-in was found.'));
  revalidatePath('/attendance');
  redirect(message('Management check-out recorded.'));
}

async function checkTodayAttendanceStatus() {
  'use server';
  const user = await requireUser();
  await ensureAttendanceSchema();
  const { rows } = await db.query<{ check_out: string | null }>(
    `SELECT check_out FROM attendance WHERE user_id=$1 AND work_date=${TODAY}`,
    [user.id],
  );
  if (rows[0]?.check_out) return 'You have already checked out today.';
  if (rows[0]) return 'You have already checked in for today.';
  return null;
}

async function saveAttendanceLog(f: FormData) {
  'use server';
  await requireRole('admin');
  const employeeId = Number(f.get('employee'));
  const workDate = String(f.get('work_date') ?? '');
  const checkInValue = String(f.get('check_in') ?? '');
  const checkOutValue = String(f.get('check_out') ?? '');
  if (!Number.isInteger(employeeId) || employeeId < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(workDate) || !checkInValue)
    redirect(message('Choose an employee, date and check-in time.'));
  const checkIn = new Date(checkInValue);
  if (Number.isNaN(checkIn.getTime()))
    redirect(message('Enter a valid check-in time.'));
  const checkOut = checkOutValue ? new Date(checkOutValue) : null;
  if (checkOut && Number.isNaN(checkOut.getTime()))
    redirect(message('Enter a valid check-out time.'));
  if (checkOut && checkOut.getTime() < checkIn.getTime())
    redirect(message('Check-out cannot be before check-in.'));
  await ensureAttendanceSchema();
  const employee = await db.query('SELECT 1 FROM users WHERE id=$1 AND is_active', [employeeId]);
  if (!employee.rowCount) redirect(message('Employee not found.'));
  await db.query(
    `INSERT INTO attendance (user_id, work_date, check_in, check_out)
     VALUES ($1,$2::date,$3,$4)
     ON CONFLICT (user_id, work_date) DO UPDATE
       SET check_in=EXCLUDED.check_in, check_out=EXCLUDED.check_out,
           check_in_latitude=NULL, check_in_longitude=NULL, check_in_accuracy_m=NULL,
           check_out_latitude=NULL, check_out_longitude=NULL, check_out_accuracy_m=NULL`,
    [employeeId, workDate, checkIn.toISOString(), checkOut?.toISOString() ?? null],
  );
  revalidatePath('/attendance');
  redirect(message('Attendance check-in log updated.'));
}

export default async function Attendance({ searchParams }: { searchParams: Promise<{ month?: string; emp?: string; msg?: string }> }) {
  const user = await requireUser();
  const q = await searchParams;
  const boss = user.role !== 'employee';
  const canMark = user.role === 'employee' || user.role === 'management';
  const settings = getLocationSettings();
  await ensureAttendanceSchema();
  const employees = boss ? (await db.query(
    'SELECT id, full_name, employee_id FROM users WHERE is_active AND employee_id NOT LIKE $1 ORDER BY full_name',
    ['DELETED-%'],
  )).rows : [];
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.month ?? '') ? q.month : null;
  const todayRecord = user.role === 'employee'
    ? (await db.query<{ check_in: string; check_out: string | null }>(
        `SELECT check_in, check_out FROM attendance WHERE user_id=$1 AND work_date=${TODAY}`,
        [user.id],
      )).rows[0] ?? null
    : null;
  const todayStatus = todayRecord ? todayRecord.check_out ? 'checked-out' : 'checked-in' : 'none';
  const { rows } = await db.query(
    `SELECT u.full_name AS "Employee", a.work_date::text AS "Date",
      to_char(a.check_in AT TIME ZONE 'Asia/Kolkata','HH12:MI AM') AS "In",
      to_char(a.check_out AT TIME ZONE 'Asia/Kolkata','HH12:MI AM') AS "Out",
      round((extract(epoch FROM a.check_out-a.check_in)/3600)::numeric,2) AS "Hours",
      CASE WHEN a.check_in_latitude IS NULL THEN '-'
           ELSE round(a.check_in_latitude::numeric,6)::text || ', ' || round(a.check_in_longitude::numeric,6)::text END AS "In location",
      CASE WHEN a.check_out_latitude IS NULL THEN '-'
           ELSE round(a.check_out_latitude::numeric,6)::text || ', ' || round(a.check_out_longitude::numeric,6)::text END AS "Out location"
     FROM attendance a JOIN users u ON u.id=a.user_id
     WHERE ($1::int IS NULL OR u.id=$1) AND ($2::text IS NULL OR to_char(a.work_date,'YYYY-MM')=$2)
       AND ($3::text IS NULL OR u.employee_id=$3)
     ORDER BY a.work_date DESC, u.full_name LIMIT 1000`,
    [boss ? null : user.id, month, q.emp || null]);
  const hours = rows.reduce((n, r) => n + Number(r.Hours ?? 0), 0);
  const byName = new Map<string, { Employee: string; 'Days present': number; 'Total hours': number }>();
  for (const r of rows) {
    const s = byName.get(r.Employee) ?? { Employee: r.Employee, 'Days present': 0, 'Total hours': 0 };
    s['Days present']++;
    s['Total hours'] = Math.round((s['Total hours'] + Number(r.Hours ?? 0)) * 100) / 100;
    byName.set(r.Employee, s);
  }
  return (
    <Shell user={user} title="Check in Logs">
      {q.msg && <p className="toast" role="status">{q.msg}</p>}
      {user.role === 'admin'
        ? <p className="sub">Administrators do not mark attendance.</p>
        : user.role === 'management'
          ? <p className="sub">Management attendance: location is not required.</p>
        : settings
          ? <p className="sub">Location-based attendance: check in and out only within {settings.radiusM} m of {settings.name}.</p>
          : <p className="toast" role="alert">Location attendance is not configured. Set ATTENDANCE_CENTER_LAT, ATTENDANCE_CENTER_LNG and ATTENDANCE_RADIUS_M.</p>}
      {canMark && user.role === 'employee' && settings && (
        <div className="row">
          <LocationCheckin
            action={checkIn}
            preflight={checkTodayAttendanceStatus}
            label="Check in"
            disabled={todayStatus === 'checked-out'}
            disabledLabel={todayStatus === 'checked-out' ? 'Checked out' : 'Check in'}
          />
          <LocationCheckin
            action={checkOut}
            label="Check out"
            disabled={todayStatus !== 'checked-in'}
            disabledLabel={todayStatus === 'checked-out' ? 'Checked out' : 'Not checked in'}
          />
        </div>
      )}
      {user.role === 'management' && (
        <div className="row">
          <form action={managementCheckIn}><button>Check in</button></form>
          <form action={managementCheckOut}><button>Check out</button></form>
        </div>
      )}
      {user.role === 'admin' && (
        <section>
          <h2>Edit Check-in Log</h2>
          <p className="sub">Add or change an employee's check-in and check-out times.</p>
          <form action={saveAttendanceLog} className="row">
            <select name="employee" aria-label="Employee" required defaultValue="">
              <option value="" disabled>Select employee</option>
              {employees.map((employee: { id: number; full_name: string; employee_id: string }) =>
                <option key={employee.id} value={employee.id}>{employee.full_name} · {employee.employee_id}</option>)}
            </select>
            <input name="work_date" type="date" aria-label="Work date" required />
            <input name="check_in" type="datetime-local" aria-label="Check-in time" required />
            <input name="check_out" type="datetime-local" aria-label="Check-out time" />
            <button>Save attendance log</button>
          </form>
        </section>
      )}
      <form className="row">
        <input type="month" name="month" aria-label="Month" defaultValue={month ?? ''} />
        {boss && <input name="emp" placeholder="Employee ID" defaultValue={q.emp} />}
        <button>Filter</button>
      </form>
      <p>Records: <span className="time-value">{rows.length}</span>. Total hours: <span className="time-value">{duration(hours)}</span></p>
      <h2>Report by Employee</h2><Table rows={[...byName.values()]} />
      <h2>History</h2><Table rows={rows} />
    </Shell>
  );
}