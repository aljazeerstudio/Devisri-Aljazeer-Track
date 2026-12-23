// Run with the app started (npm run dev): checks that protected pages send visitors to /login.
const base = process.env.BASE ?? 'http://localhost:3000';
let failed = 0;
for (const p of ['/', '/tracker', '/attendance', '/chat', '/directory', '/team', '/employees', '/leads', '/account']) {
  const r = await fetch(base + p, { redirect: 'manual' });
  const body = r.status === 200 ? await r.text() : '';
  const ok = (r.status >= 300 && r.status < 400 && (r.headers.get('location') ?? '').includes('/login'))
    || body.includes('NEXT_REDIRECT');
  console.log(ok ? 'PASS' : 'FAIL', p, r.status);
  if (!ok) failed++;
}
const login = await fetch(base + '/login');
console.log(login.status === 200 ? 'PASS' : 'FAIL', '/login', login.status);
process.exit(failed || login.status !== 200 ? 1 : 0);
