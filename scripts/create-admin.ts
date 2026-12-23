import bcrypt from 'bcryptjs';
import { db } from '../lib/db';

async function main() {
  const [id, name, email, password] = process.argv.slice(2);
  if (!password || password.length < 8) {
    throw new Error('Usage: npm run create-admin -- EMP001 "Full Name" email password(8+ chars)');
  }
  await db.query(
    `INSERT INTO users (employee_id, full_name, email, password_hash, role)
     VALUES ($1,$2,lower($3),$4,'admin')`,
    [id, name, email, await bcrypt.hash(password, 12)]);
  console.log('Admin created.');
  await db.end();
}
main().catch(e => { console.error(e.message); process.exit(1); });
