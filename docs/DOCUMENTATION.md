# Aljazeer CRM documentation

## Architecture
Next.js App Router (server components and server actions), TypeScript, PostgreSQL.
`app/` pages by module, `lib/` database, authentication and shared UI, `db/` SQL.

## Security
Individual accounts, bcrypt password hashes, database-backed 8-hour sessions in an httpOnly cookie,
sign-in rate limit, server-side permission checks, parameterised SQL.

## Access
| Module | Employee | Management | Admin |
|---|---|---|---|
| Attendance | Own | All | All, without check-in/check-out |
| Chat | Direct messages and team channels | Direct messages and team channels | Direct messages and team channels |
| Tracker and EOD | Own | All | All |
| Team | No | Yes | Yes |
| Directory | Private fields of self only | All | All |
| Employees | No | No | Yes |
| Leads | Only with leads permission (all roles) |

Leads permission is given to Akhil, Amit and Sadiq by an admin.

## Rules
EOD report is required before check-out. Missing reports show on the Team page. Dates use India time. Employee check-in and check-out require a browser location inside the configured check-in log radius (`ATTENDANCE_CENTER_LAT`, `ATTENDANCE_CENTER_LNG`, `ATTENDANCE_RADIUS_M`); the coordinates and accuracy are stored with each record. Location checks use a fresh, high-accuracy browser position first and retry with approximate location when high accuracy times out. Geolocation requires HTTPS or localhost. The default location is RTIH Tirupati at 13.6438333, 79.5300278 and the default radius is 600 metres. Admin accounts can edit or add attendance check-in logs and upload employee profile pictures. Management accounts do not mark location attendance. Chat supports direct messages and team channels. Admins and management can reassign or change task details, status, start time and deadline from the tracker.

## Requirement coverage
| Requirement | Where |
|---|---|
| Add, edit, activate, deactivate employees; reset passwords | Employees page (admin) |
| Individual credentials, no shared accounts | Unique email and employee ID per user; My account page changes own password |
| Daily status, tasks, mandatory EOD, history | Tracker page; check-out blocked until EOD |
| Management views daily activity, progress, EOD | Team activity page and Dashboard |
| Check-in, check-out, location, history, employee reports, admin access | Attendance page, location geofence |
| Direct messages between users | Chat page and `/api/chat` |
| Task status and admin/management reassignment | Tracker page and Kanban board |
| Leads and deals, exclusive access, follow-ups, conversion | Leads page, permission flag, Dashboard pipeline |
| Directory with verification, blood group, emergency contact | Directory page, private fields restricted |
| Role-based access, secure sessions | Server checks on every page and action, hashed passwords, httpOnly sessions |
| Integration | One application, one database, one menu |

## Teams, passwords and themes
Admin creates teams and picks a lead and members. Leads see only their own teams under Team work and assign tasks with deadlines
and priority; admin and management see every team. Creating an employee or resetting a password generates a random temporary
password shown once in an admin popup; the account is locked to the change-password page until a new password is set. Password reset exists
only for admins; users can change their own password with the current one. Themes (Light and Dark) are stored per browser.
