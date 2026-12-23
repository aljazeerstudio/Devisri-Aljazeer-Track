import pg from 'pg';
import fs from 'fs';
import { createHash, randomBytes } from 'node:crypto';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }),
);
const base = 'http://localhost:3001';
const p = new pg.Pool({ connectionString: env.DATABASE_URL });

const hash = token => createHash('sha256').update(token).digest('hex');
const adminToken = randomBytes(32).toString('hex');
const employeeToken = randomBytes(32).toString('hex');
const makeSession = async (userId, token) => {
  await p.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2, now() + INTERVAL \'8 hours\')',
    [hash(token), userId],
  );
  return `session=${token}`;
};

let failures = 0;
function check(name, condition, extra = '') {
  if (condition) console.log('PASS', name);
  else {
    failures++;
    console.log('FAIL', name, extra);
  }
}

const adminCookie = await makeSession(1, adminToken);
const employeeCookie = await makeSession(2, employeeToken);
const adminHeaders = { cookie: adminCookie };
const employeeHeaders = { cookie: employeeCookie };

try {
  const task = await p.query(
    `INSERT INTO tasks (user_id,title,status,priority,assigned_by)
     VALUES (2,'QA reassign task','pending','normal',1) RETURNING id`,
  );
  const taskId = task.rows[0].id;

  const adminTracker = await fetch(`${base}/tracker`, { headers: adminHeaders });
  const adminHtml = await adminTracker.text();
  check('admin tracker loads', adminTracker.status === 200);
  check('admin tracker shows test task', adminHtml.includes('QA reassign task'));
  check('admin tracker has assignee controls', adminHtml.includes('data-no-drag'));
  check('admin tracker shows assignee', adminHtml.includes('Assigned to') && adminHtml.includes('Tasleen'));

  const employeeTracker = await fetch(`${base}/tracker`, { headers: employeeHeaders });
  const employeeHtml = await employeeTracker.text();
  check('employee tracker loads', employeeTracker.status === 200);
  check('employee tracker shows their task', employeeHtml.includes('QA reassign task'));
  check('employee tracker has no assignee controls', !employeeHtml.includes('data-no-drag'));

  const reassigned = await p.query(
    'UPDATE tasks SET user_id=$1, updated_at=now() WHERE id=$2 AND EXISTS (SELECT 1 FROM users WHERE id=$1 AND is_active) RETURNING id',
    [1, taskId],
  );
  check('reassign SQL moves task to admin', reassigned.rowCount === 1);
  const after = await p.query('SELECT user_id FROM tasks WHERE id=$1', [taskId]);
  check('reassign SQL persisted', after.rows[0].user_id === 1);
  await p.query('UPDATE tasks SET user_id=2, updated_at=now() WHERE id=$1', [taskId]);

  const adminAtt = await fetch(`${base}/attendance`, { headers: adminHeaders });
  const adminAttHtml = await adminAtt.text();
  check('admin attendance loads', adminAtt.status === 200);
  check('admin attendance has no geolocation form', !adminAttHtml.includes('name="latitude"'));
  check('admin attendance says admins do not mark', adminAttHtml.includes('Administrators do not mark attendance.'));

  const employeeAtt = await fetch(`${base}/attendance`, { headers: employeeHeaders });
  const employeeAttHtml = await employeeAtt.text();
  check('employee attendance loads', employeeAtt.status === 200);
  check('employee attendance has geolocation form', employeeAttHtml.includes('name="latitude"'));
  check('employee attendance shows radius', /within\s+200\s+m/.test(employeeAttHtml) || (employeeAttHtml.includes('Location-based attendance') && employeeAttHtml.includes('200')));

  const adminChat = await fetch(`${base}/chat`, { headers: adminHeaders });
  const adminChatHtml = await adminChat.text();
  check('admin chat page loads', adminChat.status === 200);
  check('admin chat page has people', adminChatHtml.includes('All people'));

  const emptyThread = await fetch(`${base}/api/chat?with=AST001`, { headers: adminHeaders });
  const emptyData = await emptyThread.json();
  check('chat API returns thread', emptyThread.status === 200 && Array.isArray(emptyData.messages));

  const sent = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ with: 'AST001', body: 'Hello from QA' }),
  });
  const sentData = await sent.json();
  check('chat API sends message', sent.status === 200 && sentData.ok === true && sentData.message.mine === true);

  const received = await fetch(`${base}/api/chat?with=EMP001`, { headers: employeeHeaders });
  const receivedData = await received.json();
  check('employee receives message', received.status === 200 && receivedData.messages.length === 1
    && receivedData.messages[0].body === 'Hello from QA' && receivedData.messages[0].mine === false);

  const employeeChat = await fetch(`${base}/chat`, { headers: employeeHeaders });
  const employeeChatHtml = await employeeChat.text();
  check('employee chat page shows message', employeeChatHtml.includes('Hello from QA'));

  const emptyBody = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ with: 'AST001', body: '   ' }),
  });
  check('chat API rejects empty message', emptyBody.status === 400);

  const selfChat = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ with: 'EMP001', body: 'Self chat' }),
  });
  check('chat API rejects self conversation', selfChat.status === 404);

  const unauthenticated = await fetch(`${base}/api/chat?with=AST001`);
  check('chat API requires login', unauthenticated.status === 401);
} finally {
  await p.query('DELETE FROM chat_messages WHERE (sender_id=1 AND receiver_id=2) OR (sender_id=2 AND receiver_id=1)');
  await p.query('DELETE FROM tasks WHERE title=$1', ['QA reassign task']);
  await p.query('DELETE FROM sessions WHERE token_hash = ANY($1::text[])', [[hash(adminToken), hash(employeeToken)]]);
  await p.end();
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);