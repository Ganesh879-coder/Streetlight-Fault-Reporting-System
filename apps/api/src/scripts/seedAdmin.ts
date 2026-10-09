import { pool } from '../database/pool.js';
import { hashPassword } from '../utils/security.js';
import { UserRole } from '@streetlight-care/shared';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, '../../../..');
dotenv.config({ path: path.join(workspaceRoot, '.env'), override: true });

export async function seedAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Municipal Administrator';

  if (!adminEmail || !adminPassword) {
    console.error('[Admin Provisioning Error] ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.');
    console.error('Please configure ADMIN_EMAIL and ADMIN_PASSWORD in your .env file before running this command.');
    process.exit(1);
  }

  if (adminPassword.length < 8) {
    console.error('[Admin Provisioning Error] ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  // Hash password securely - never print password to logs
  const passwordHash = await hashPassword(adminPassword);

  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT id, role FROM users WHERE email = $1', [adminEmail]);

    if (existing.rows.length > 0) {
      await client.query(
        `UPDATE users
         SET password_hash = $1, full_name = $2, role = $3, is_active = TRUE, updated_at = NOW()
         WHERE email = $4`,
        [passwordHash, adminName, UserRole.ADMIN, adminEmail]
      );
      console.log(`[Admin Provisioning] Successfully updated existing administrator account: ${adminEmail}`);
    } else {
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active)
         VALUES ($1, $2, $3, $4, TRUE)`,
        [adminEmail, passwordHash, adminName, UserRole.ADMIN]
      );
      console.log(`[Admin Provisioning] Successfully created administrator account: ${adminEmail}`);
    }
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedAdmin()
    .then(() => {
      console.log('[Admin Provisioning] Admin account ready.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Admin Provisioning Error] Failed to provision admin:', err.message);
      process.exit(1);
    });
}
