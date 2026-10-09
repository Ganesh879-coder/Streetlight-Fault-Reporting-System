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

export async function seedDevUsers() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@macche.org').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminPass123!';
  const adminName = process.env.ADMIN_NAME?.trim() || 'Municipal Administrator';

  const residentEmail = 'resident@macche.org';
  const residentPassword = 'ResidentPass123!';
  const residentName = 'Ramesh Patil';

  const client = await pool.connect();
  try {
    // 1. Admin
    const adminHash = await hashPassword(adminPassword);
    const existingAdmin = await client.query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    if (existingAdmin.rows.length > 0) {
      await client.query(
        `UPDATE users SET password_hash = $1, full_name = $2, role = $3, is_active = TRUE, updated_at = NOW() WHERE email = $4`,
        [adminHash, adminName, UserRole.ADMIN, adminEmail]
      );
    } else {
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active) VALUES ($1, $2, $3, $4, TRUE)`,
        [adminEmail, adminHash, adminName, UserRole.ADMIN]
      );
    }
    console.log(`[Seed Users] Admin account ready: ${adminEmail}`);

    // Also seed admin@macche.org for testing
    const adminOrg = 'admin@macche.org';
    const existingAdminOrg = await client.query('SELECT id FROM users WHERE email = $1', [adminOrg]);
    if (existingAdminOrg.rows.length > 0) {
      await client.query(
        `UPDATE users SET password_hash = $1, full_name = $2, role = $3, is_active = TRUE, updated_at = NOW() WHERE email = $4`,
        [adminHash, adminName, UserRole.ADMIN, adminOrg]
      );
    } else {
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active) VALUES ($1, $2, $3, $4, TRUE)`,
        [adminOrg, adminHash, adminName, UserRole.ADMIN]
      );
    }
    console.log(`[Seed Users] Test Admin account ready: ${adminOrg}`);

    // 2. Resident
    const residentHash = await hashPassword(residentPassword);
    const existingResident = await client.query('SELECT id FROM users WHERE email = $1', [residentEmail]);
    if (existingResident.rows.length > 0) {
      await client.query(
        `UPDATE users SET password_hash = $1, full_name = $2, role = $3, is_active = TRUE, updated_at = NOW() WHERE email = $4`,
        [residentHash, residentName, UserRole.RESIDENT, residentEmail]
      );
    } else {
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, is_active) VALUES ($1, $2, $3, $4, TRUE)`,
        [residentEmail, residentHash, residentName, UserRole.RESIDENT]
      );
    }
    console.log(`[Seed Users] Resident account ready: ${residentEmail}`);
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDevUsers()
    .then(() => {
      console.log('[Seed Users] Development users seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed Users Error] Failed to seed users:', err);
      process.exit(1);
    });
}
