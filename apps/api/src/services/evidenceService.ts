import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pool } from '../database/pool.js';
import { config } from '../config/index.js';
import { validateImageBuffer } from '../utils/imageValidator.js';
import {
  User,
  UserRole,
  EvidenceUpload,
  EvidenceStatus,
  CreateEvidenceInput,
  isWithinCityBoundary,
} from '@streetlight-care/shared';

export class EvidenceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'EVIDENCE_ERROR') {
    super(message);
    this.name = 'EvidenceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function createEvidence(
  userId: string,
  buffer: Buffer,
  geo: CreateEvidenceInput
): Promise<EvidenceUpload> {
  // 1. Strict security validation: Magic numbers, decode dimensions, SHA-256
  const validation = validateImageBuffer(buffer);
  if (!validation.isValid) {
    throw new EvidenceError(validation.error || 'Invalid image file', 400, 'INVALID_IMAGE');
  }

  // 2. Compute city boundary geofence distance
  const geoEvaluation = isWithinCityBoundary(geo.latitude, geo.longitude);

  // 3. Generate secure random UUID storage filename (never trust client filename)
  const storageFilename = `${crypto.randomUUID()}.${validation.detectedExtension}`;
  const absoluteStoragePath = path.join(config.storage.dir, storageFilename);

  // Ensure storage dir exists
  if (!fs.existsSync(config.storage.dir)) {
    fs.mkdirSync(config.storage.dir, { recursive: true });
  }

  // 4. Write image to private storage
  try {
    fs.writeFileSync(absoluteStoragePath, buffer);
  } catch (err) {
    throw new EvidenceError('Failed to persist evidence image to private storage', 500, 'STORAGE_WRITE_ERROR');
  }

  // 5. Store record in PostgreSQL
  try {
    const result = await pool.query(
      `INSERT INTO evidence_uploads (
        user_id, storage_path, mime_type, file_size_bytes, sha256_hash,
        width_px, height_px, latitude, longitude, gps_accuracy_meters,
        client_captured_at, is_outside_study_area, distance_from_center_km,
        status, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'STAGED', NOW() + INTERVAL '48 hours')
      RETURNING id, user_id, mime_type, file_size_bytes, sha256_hash,
                width_px, height_px, latitude, longitude, gps_accuracy_meters,
                client_captured_at, server_received_at, is_outside_study_area,
                distance_from_center_km, status, expires_at, created_at`,
      [
        userId,
        storageFilename,
        validation.detectedMimeType,
        buffer.length,
        validation.sha256Hash,
        validation.widthPx,
        validation.heightPx,
        geo.latitude,
        geo.longitude,
        geo.gpsAccuracyMeters || null,
        geo.clientCapturedAt ? new Date(geo.clientCapturedAt) : null,
        !geoEvaluation.isInside,
        geoEvaluation.distanceKm,
      ]
    );

    const row = result.rows[0];
    return formatEvidenceRow(row);
  } catch (dbErr) {
    // Clean up file if database insertion fails
    if (fs.existsSync(absoluteStoragePath)) {
      try {
        fs.unlinkSync(absoluteStoragePath);
      } catch {
        // Ignore unlink failure
      }
    }
    throw dbErr;
  }
}

async function canTechnicianAccessEvidence(evidenceId: string, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1
     FROM work_orders w
     JOIN technicians t ON w.technician_id = t.id
     JOIN reports r ON w.report_id = r.id
     WHERE t.user_id = $1
       AND (
         r.evidence_id = $2
         OR r.repair_evidence_id = $2
         OR w.before_evidence_id = $2
         OR w.repair_evidence_id = $2
       )
     LIMIT 1`,
    [userId, evidenceId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function getEvidenceById(evidenceId: string, user: User): Promise<EvidenceUpload> {
  const result = await pool.query(
    `SELECT id, user_id, mime_type, file_size_bytes, sha256_hash,
            width_px, height_px, latitude, longitude, gps_accuracy_meters,
            client_captured_at, server_received_at, is_outside_study_area,
            distance_from_center_km, status, expires_at, created_at
     FROM evidence_uploads
     WHERE id = $1`,
    [evidenceId]
  );

  if (result.rows.length === 0) {
    throw new EvidenceError('Evidence record not found', 404, 'EVIDENCE_NOT_FOUND');
  }

  const row = result.rows[0];

  // Enforce access control: Owner, Administrator, or Assigned Technician only
  const isOwnerOrAdmin = row.user_id === user.id || user.role === UserRole.ADMIN;
  const isAssignedTech = user.role === UserRole.TECHNICIAN && (await canTechnicianAccessEvidence(evidenceId, user.id));
  if (!isOwnerOrAdmin && !isAssignedTech) {
    throw new EvidenceError('Access denied: You are not authorized to view this evidence', 403, 'FORBIDDEN');
  }

  return formatEvidenceRow(row);
}

export async function getEvidenceImageFile(
  evidenceId: string,
  user: User
): Promise<{ filePath: string; mimeType: string; fileSizeBytes: number }> {
  const result = await pool.query(
    'SELECT user_id, storage_path, mime_type, file_size_bytes FROM evidence_uploads WHERE id = $1',
    [evidenceId]
  );

  if (result.rows.length === 0) {
    throw new EvidenceError('Evidence not found', 404, 'EVIDENCE_NOT_FOUND');
  }

  const row = result.rows[0];

  // Enforce access control: Owner, Administrator, or Assigned Technician only
  const isOwnerOrAdmin = row.user_id === user.id || user.role === UserRole.ADMIN;
  const isAssignedTech = user.role === UserRole.TECHNICIAN && (await canTechnicianAccessEvidence(evidenceId, user.id));
  if (!isOwnerOrAdmin && !isAssignedTech) {
    throw new EvidenceError('Access denied: You are not authorized to download this image', 403, 'FORBIDDEN');
  }

  const absolutePath = path.join(config.storage.dir, row.storage_path);
  if (!fs.existsSync(absolutePath)) {
    throw new EvidenceError('Evidence file missing on server storage', 404, 'FILE_NOT_FOUND');
  }

  return {
    filePath: absolutePath,
    mimeType: row.mime_type,
    fileSizeBytes: parseInt(row.file_size_bytes, 10),
  };
}

function formatEvidenceRow(row: Record<string, any>): EvidenceUpload {
  return {
    id: row.id,
    userId: row.user_id,
    mimeType: row.mime_type,
    fileSizeBytes: parseInt(row.file_size_bytes, 10),
    sha256Hash: row.sha256_hash,
    widthPx: row.width_px || undefined,
    heightPx: row.height_px || undefined,
    latitude: parseFloat(row.latitude),
    longitude: parseFloat(row.longitude),
    gpsAccuracyMeters: row.gps_accuracy_meters ? parseFloat(row.gps_accuracy_meters) : undefined,
    clientCapturedAt: row.client_captured_at ? new Date(row.client_captured_at).toISOString() : undefined,
    serverReceivedAt: new Date(row.server_received_at).toISOString(),
    isOutsideStudyArea: row.is_outside_study_area,
    distanceFromCenterKm: row.distance_from_center_km ? parseFloat(row.distance_from_center_km) : undefined,
    status: row.status as EvidenceStatus,
    expiresAt: new Date(row.expires_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  };
}
