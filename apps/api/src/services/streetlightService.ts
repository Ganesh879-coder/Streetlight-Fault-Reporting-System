import { pool } from '../database/pool.js';
import {
  Streetlight,
  StreetlightStatus,
  StreetlightMapStats,
  StreetlightFilter,
  FaultCategory,
  calculateDistanceKm,
  User,
  UserRole,
  CreateStreetlightInput,
  CreateStreetlightSchema,
  UpdateStreetlightInput,
  BulkImportStreetlightsInput,
} from '@streetlight-care/shared';
import { logAuditEvent } from './auditService.js';

export class StreetlightError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'StreetlightError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Maps a linked report status and verified asset status into the required StreetlightStatus
 */
export function deriveStreetlightStatus(
  reportStatus: string | null | undefined,
  verifiedOperationalStatus: string | null | undefined
): StreetlightStatus {
  if (reportStatus) {
    switch (reportStatus) {
      case 'SUBMITTED':
      case 'VERIFIED':
        return StreetlightStatus.FAULT_REPORTED;
      case 'AI_REVIEW':
      case 'PENDING_VERIFICATION':
      case 'NEEDS_MORE_INFORMATION':
        return StreetlightStatus.PENDING;
      case 'IN_PROGRESS':
        return StreetlightStatus.IN_PROGRESS;
      case 'RESOLVED':
        return StreetlightStatus.SOLVED;
      case 'DUPLICATE':
      case 'REJECTED':
        if (verifiedOperationalStatus === 'WORKING') return StreetlightStatus.SOLVED;
        if (verifiedOperationalStatus === 'DEFECTIVE') return StreetlightStatus.FAULT_REPORTED;
        return StreetlightStatus.UNKNOWN;
      default:
        return StreetlightStatus.UNKNOWN;
    }
  }

  if (verifiedOperationalStatus === 'WORKING') {
    return StreetlightStatus.SOLVED;
  }
  if (verifiedOperationalStatus === 'DEFECTIVE') {
    return StreetlightStatus.FAULT_REPORTED;
  }

  return StreetlightStatus.UNKNOWN;
}

/**
 * Formats a raw database row into a domain Streetlight object
 */
function formatStreetlightRow(row: any): Streetlight {
  const derivedStatus = deriveStreetlightStatus(row.report_status, row.verified_operational_status);
  
  return {
    id: row.id,
    poleNumber: row.pole_number,
    locality: row.locality,
    wardNumber: row.ward_number ? parseInt(row.ward_number, 10) : undefined,
    latitude: parseFloat(row.latitude),
    longitude: parseFloat(row.longitude),
    poleType: row.pole_type || undefined,
    lampType: row.lamp_type || undefined,
    status: derivedStatus,
    faultCategory: (row.fault_category as FaultCategory) || undefined,
    activeReportId: row.active_report_id || undefined,
    activeReportCode: row.active_report_code || undefined,
    activeReportDescription: row.active_report_description || undefined,
    reportedAt: row.report_reported_at ? new Date(row.report_reported_at).toISOString() : undefined,
    updatedAt: new Date(row.report_updated_at || row.updated_at).toISOString(),
    addressText: row.address_text || undefined,
    landmark: row.landmark || undefined,
    coordinateSource: row.coordinate_source || 'SYNTHETIC_PILOT_SURVEY',
    isVerifiedAsset: Boolean(row.is_verified_asset),
    isArchived: Boolean(row.is_archived),
    installationDate: row.installation_date ? new Date(row.installation_date).toISOString().split('T')[0] : undefined,
    lastInspectedAt: row.last_inspected_at ? new Date(row.last_inspected_at).toISOString() : undefined,
    verifiedOperationalStatus: row.verified_operational_status || undefined,
  };
}

/**
 * Fetch all streetlights with their current calculated status and map dashboard statistics.
 */
export async function getStreetlightsWithStats(
  filter: StreetlightFilter & { includeArchived?: boolean } = {}
): Promise<{ streetlights: Streetlight[]; stats: StreetlightMapStats }> {
  const whereArchive = filter.includeArchived ? '' : 'WHERE COALESCE(s.is_archived, FALSE) = FALSE';
  const query = `
    SELECT 
      s.id,
      s.pole_number,
      s.locality,
      s.ward_number,
      s.latitude,
      s.longitude,
      s.pole_type,
      s.lamp_type,
      s.address_text,
      s.landmark,
      s.coordinate_source,
      s.is_verified_asset,
      s.is_archived,
      s.installation_date,
      s.last_inspected_at,
      s.verified_operational_status,
      s.created_at,
      s.updated_at,
      r.id AS active_report_id,
      r.report_code AS active_report_code,
      r.category AS fault_category,
      r.status AS report_status,
      r.description AS active_report_description,
      r.created_at AS report_reported_at,
      r.updated_at AS report_updated_at
    FROM streetlights s
    LEFT JOIN LATERAL (
      SELECT id, report_code, category, status, description, created_at, updated_at
      FROM reports
      WHERE reports.streetlight_id = s.id
      ORDER BY 
        CASE 
          WHEN status IN ('SUBMITTED', 'VERIFIED') THEN 1
          WHEN status IN ('IN_PROGRESS') THEN 2
          WHEN status IN ('PENDING_VERIFICATION', 'AI_REVIEW') THEN 3
          WHEN status IN ('RESOLVED') THEN 4
          ELSE 5
        END,
        created_at DESC
      LIMIT 1
    ) r ON TRUE
    ${whereArchive}
    ORDER BY s.pole_number ASC
  `;

  const result = await pool.query(query);
  const allStreetlights = result.rows.map(formatStreetlightRow);

  // Compute overall map statistics across all registered streetlights
  const stats: StreetlightMapStats = {
    totalStreetlights: allStreetlights.length,
    faultReportedCount: allStreetlights.filter((sl) => sl.status === StreetlightStatus.FAULT_REPORTED).length,
    pendingCount: allStreetlights.filter((sl) => sl.status === StreetlightStatus.PENDING).length,
    inProgressCount: allStreetlights.filter((sl) => sl.status === StreetlightStatus.IN_PROGRESS).length,
    solvedCount: allStreetlights.filter((sl) => sl.status === StreetlightStatus.SOLVED).length,
    unknownCount: allStreetlights.filter((sl) => sl.status === StreetlightStatus.UNKNOWN).length,
  };

  // Apply filters in memory or SQL
  let filtered = allStreetlights;

  if (filter.status && filter.status !== 'ALL') {
    filtered = filtered.filter((sl) => sl.status === filter.status);
  }

  if (filter.locality && filter.locality !== 'ALL' && filter.locality !== 'All Belagavi') {
    const locLower = filter.locality.toLowerCase();
    filtered = filtered.filter((sl) => sl.locality.toLowerCase().includes(locLower));
  }

  if (filter.wardNumber) {
    filtered = filtered.filter((sl) => sl.wardNumber === filter.wardNumber);
  }

  if (filter.search && filter.search.trim()) {
    const term = filter.search.trim().toLowerCase();
    filtered = filtered.filter(
      (sl) =>
        sl.poleNumber.toLowerCase().includes(term) ||
        sl.locality.toLowerCase().includes(term) ||
        (sl.addressText && sl.addressText.toLowerCase().includes(term)) ||
        (sl.activeReportCode && sl.activeReportCode.toLowerCase().includes(term))
    );
  }

  return {
    streetlights: filtered,
    stats,
  };
}

/**
 * Fetch a single streetlight by ID including full complaint history
 */
export async function getStreetlightById(id: string): Promise<Streetlight & { reports: any[] }> {
  const query = `
    SELECT 
      s.id,
      s.pole_number,
      s.locality,
      s.ward_number,
      s.latitude,
      s.longitude,
      s.pole_type,
      s.lamp_type,
      s.address_text,
      s.landmark,
      s.coordinate_source,
      s.is_verified_asset,
      s.is_archived,
      s.installation_date,
      s.last_inspected_at,
      s.verified_operational_status,
      s.created_at,
      s.updated_at,
      r.id AS active_report_id,
      r.report_code AS active_report_code,
      r.category AS fault_category,
      r.status AS report_status,
      r.description AS active_report_description,
      r.created_at AS report_reported_at,
      r.updated_at AS report_updated_at
    FROM streetlights s
    LEFT JOIN LATERAL (
      SELECT id, report_code, category, status, description, created_at, updated_at
      FROM reports
      WHERE reports.streetlight_id = s.id
      ORDER BY created_at DESC
      LIMIT 1
    ) r ON TRUE
    WHERE s.id = $1
  `;

  const result = await pool.query(query, [id]);
  if (result.rows.length === 0) {
    throw new StreetlightError(404, 'STREETLIGHT_NOT_FOUND', `Streetlight with ID ${id} was not found.`);
  }

  const base = formatStreetlightRow(result.rows[0]);

  // Fetch report history for this streetlight
  const reportsResult = await pool.query(
    `SELECT id, report_code, category, status, description, created_at, updated_at, resolved_at
     FROM reports
     WHERE streetlight_id = $1
     ORDER BY created_at DESC`,
    [id]
  );

  return {
    ...base,
    reports: reportsResult.rows,
  };
}

/**
 * Update streetlight status directly (authorized administrative / maintenance action)
 */
export async function updateStreetlightStatus(
  id: string,
  newStatus: StreetlightStatus,
  remarks: string,
  user: User
): Promise<Streetlight> {
  if (user.role !== UserRole.ADMIN) {
    throw new StreetlightError(403, 'FORBIDDEN', 'Only authorized administrators or maintenance personnel can update streetlight statuses.');
  }

  const existingRes = await pool.query('SELECT * FROM streetlights WHERE id = $1', [id]);
  if (existingRes.rows.length === 0) {
    throw new StreetlightError(404, 'STREETLIGHT_NOT_FOUND', 'Streetlight not found');
  }

  // If there is an active report and the status is changed to SOLVED, ensure no assigned work order bypasses repair review
  if (newStatus === StreetlightStatus.SOLVED) {
    const activeWoOnPole = await pool.query(
      `SELECT w.work_order_code, w.status
       FROM work_orders w
       JOIN reports r ON r.id = w.report_id
       WHERE r.streetlight_id = $1
         AND r.status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE')
         AND w.status NOT IN ('CANCELLED', 'COMPLETED')
       LIMIT 1`,
      [id]
    );
    if ((activeWoOnPole.rowCount ?? 0) > 0) {
      throw new StreetlightError(
        409,
        'WORK_ORDER_APPROVAL_REQUIRED',
        `Cannot mark pole SOLVED while Work Order ${activeWoOnPole.rows[0].work_order_code} (${activeWoOnPole.rows[0].status}) awaits completion/review.`
      );
    }
  }

  let verifiedStatus = 'UNKNOWN';
  if (newStatus === StreetlightStatus.SOLVED) {
    verifiedStatus = 'WORKING';
  } else if (newStatus === StreetlightStatus.FAULT_REPORTED) {
    verifiedStatus = 'DEFECTIVE';
  }

  await pool.query(
    `UPDATE streetlights
     SET verified_operational_status = $1, updated_at = NOW()
     WHERE id = $2`,
    [verifiedStatus, id]
  );

  // If there is an active report and the status is changed to SOLVED, mark the report RESOLVED
  if (newStatus === StreetlightStatus.SOLVED) {
    await pool.query(
      `UPDATE reports
       SET status = 'RESOLVED', resolved_at = NOW(), resolved_by = $1, resolution_notes = $2, updated_at = NOW()
       WHERE streetlight_id = $3 AND status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE')`,
      [user.id, remarks || 'Marked as operational by administrator', id]
    );
  }

  const updated = await getStreetlightById(id);
  return updated;
}

/**
 * Finds the closest registered streetlight to given GPS coordinates within a maximum radius (in meters).
 * Detects ambiguity when multiple candidate poles are within close proximity, requiring manual confirmation.
 */
export async function findNearestStreetlight(
  latitude: number,
  longitude: number,
  maxDistanceMeters = 75
): Promise<{ id: string; poleNumber: string; distanceMeters: number; isAmbiguous: boolean } | null> {
  const res = await pool.query('SELECT id, pole_number, latitude, longitude FROM streetlights WHERE COALESCE(is_archived, FALSE) = FALSE');
  const candidates: Array<{ id: string; poleNumber: string; distanceMeters: number }> = [];

  for (const row of res.rows) {
    const distKm = calculateDistanceKm(
      latitude,
      longitude,
      parseFloat(row.latitude),
      parseFloat(row.longitude)
    );
    const distMeters = distKm * 1000;
    if (distMeters <= maxDistanceMeters) {
      candidates.push({
        id: row.id,
        poleNumber: row.pole_number,
        distanceMeters: Math.round(distMeters * 10) / 10,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
  const closest = candidates[0];

  // If multiple candidates exist within 75m and the second candidate is within 15m of the closest,
  // the match is ambiguous and requires manual confirmation rather than automatic attribution.
  const isAmbiguous =
    candidates.length > 1 &&
    candidates[1].distanceMeters - closest.distanceMeters < 15;

  return {
    ...closest,
    isAmbiguous,
  };
}

export async function createStreetlightAsset(
  input: CreateStreetlightInput,
  adminUser: User
): Promise<Streetlight> {
  if (adminUser.role !== UserRole.ADMIN) {
    throw new StreetlightError(403, 'FORBIDDEN', 'Only Administrators can create streetlight inventory assets.');
  }

  const normalizedPole = input.poleNumber.trim().toUpperCase();
  const dup = await pool.query('SELECT id FROM streetlights WHERE UPPER(pole_number) = $1', [normalizedPole]);
  if ((dup.rowCount ?? 0) > 0) {
    throw new StreetlightError(409, 'DUPLICATE_POLE_NUMBER', `Pole number ${normalizedPole} already exists.`);
  }

  const res = await pool.query(
    `INSERT INTO streetlights (
       pole_number, locality, ward_number, latitude, longitude,
       pole_type, lamp_type, address_text, landmark,
       coordinate_source, is_verified_asset, verified_operational_status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      normalizedPole,
      input.locality.trim(),
      input.wardNumber ?? null,
      input.latitude,
      input.longitude,
      input.poleType || 'TUBULAR_STEEL',
      input.lampType || 'LED_70W',
      input.addressText?.trim() || null,
      input.landmark?.trim() || null,
      input.coordinateSource || 'MANUAL_SURVEY',
      input.isVerifiedAsset ?? false,
      input.verifiedOperationalStatus || 'UNKNOWN',
    ]
  );

  const createdId = res.rows[0].id;
  await logAuditEvent(adminUser.id, 'CREATE_STREETLIGHT', 'STREETLIGHT', createdId, {
    poleNumber: normalizedPole,
    locality: input.locality.trim(),
    coordinateSource: input.coordinateSource || 'MANUAL_SURVEY',
    isVerifiedAsset: input.isVerifiedAsset ?? false,
  });

  return await getStreetlightById(createdId);
}

export async function updateStreetlightAsset(
  id: string,
  input: UpdateStreetlightInput,
  adminUser: User
): Promise<Streetlight> {
  if (adminUser.role !== UserRole.ADMIN) {
    throw new StreetlightError(403, 'FORBIDDEN', 'Only Administrators can modify streetlight inventory assets.');
  }

  const existingRes = await pool.query('SELECT * FROM streetlights WHERE id = $1', [id]);
  if (existingRes.rowCount === 0) {
    throw new StreetlightError(404, 'STREETLIGHT_NOT_FOUND', 'Streetlight asset not found.');
  }
  const cur = existingRes.rows[0];

  const nextPoleNumber = input.poleNumber !== undefined ? input.poleNumber.trim().toUpperCase() : cur.pole_number;
  if (nextPoleNumber !== cur.pole_number) {
    const dup = await pool.query('SELECT id FROM streetlights WHERE UPPER(pole_number) = $1 AND id <> $2', [nextPoleNumber, id]);
    if ((dup.rowCount ?? 0) > 0) {
      throw new StreetlightError(409, 'DUPLICATE_POLE_NUMBER', `Pole number ${nextPoleNumber} is already assigned to another asset.`);
    }
  }

  // Safety check: block archiving an asset while active complaints or work orders remain open
  if (input.isArchived === true && !cur.is_archived) {
    const activeComplaints = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM reports WHERE streetlight_id = $1 AND status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE')`,
      [id]
    );
    if ((activeComplaints.rows[0]?.cnt || 0) > 0) {
      throw new StreetlightError(
        409,
        'ACTIVE_COMPLAINTS_EXIST',
        'Cannot archive a streetlight pole while active complaints remain open against it.'
      );
    }
  }

  await pool.query(
    `UPDATE streetlights
     SET pole_number = $1,
         locality = $2,
         ward_number = $3,
         latitude = $4,
         longitude = $5,
         pole_type = $6,
         lamp_type = $7,
         address_text = $8,
         landmark = $9,
         coordinate_source = $10,
         is_verified_asset = $11,
         is_archived = $12,
         verified_operational_status = $13,
         updated_at = NOW()
     WHERE id = $14`,
    [
      nextPoleNumber,
      input.locality !== undefined ? input.locality.trim() : cur.locality,
      input.wardNumber !== undefined ? input.wardNumber : cur.ward_number,
      input.latitude !== undefined ? input.latitude : cur.latitude,
      input.longitude !== undefined ? input.longitude : cur.longitude,
      input.poleType !== undefined ? input.poleType : cur.pole_type,
      input.lampType !== undefined ? input.lampType : cur.lamp_type,
      input.addressText !== undefined ? input.addressText : cur.address_text,
      input.landmark !== undefined ? input.landmark : cur.landmark,
      input.coordinateSource !== undefined ? input.coordinateSource : cur.coordinate_source,
      input.isVerifiedAsset !== undefined ? input.isVerifiedAsset : cur.is_verified_asset,
      input.isArchived !== undefined ? input.isArchived : cur.is_archived,
      input.verifiedOperationalStatus !== undefined ? input.verifiedOperationalStatus : cur.verified_operational_status,
      id,
    ]
  );

  await logAuditEvent(adminUser.id, 'UPDATE_STREETLIGHT', 'STREETLIGHT', id, {
    poleNumber: nextPoleNumber,
    changes: input,
  });

  return await getStreetlightById(id);
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function bulkImportStreetlights(
  input: BulkImportStreetlightsInput,
  adminUser: User
): Promise<{ importedCount: number; skippedDuplicates: number; errors: Array<{ row: number; message: string }>; created: Streetlight[] }> {
  if (adminUser.role !== UserRole.ADMIN) {
    throw new StreetlightError(403, 'FORBIDDEN', 'Only Administrators can import streetlight assets.');
  }

  const lines = input.csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new StreetlightError(400, 'INVALID_CSV', 'CSV must include a header row and at least one streetlight row.');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = {
    poleNumber: headers.findIndex((h) => ['polenumber', 'pole_number', 'pole_id'].includes(h)),
    locality: headers.findIndex((h) => h === 'locality'),
    wardNumber: headers.findIndex((h) => ['wardnumber', 'ward_number', 'ward'].includes(h)),
    latitude: headers.findIndex((h) => ['latitude', 'lat'].includes(h)),
    longitude: headers.findIndex((h) => ['longitude', 'lng', 'lon'].includes(h)),
    poleType: headers.findIndex((h) => ['poletype', 'pole_type'].includes(h)),
    lampType: headers.findIndex((h) => ['lamptype', 'lamp_type'].includes(h)),
    addressText: headers.findIndex((h) => ['addresstext', 'address_text', 'address'].includes(h)),
    landmark: headers.findIndex((h) => h === 'landmark'),
    coordinateSource: headers.findIndex((h) => ['coordinatesource', 'coordinate_source'].includes(h)),
  };

  if (idx.poleNumber === -1 || idx.locality === -1 || idx.latitude === -1 || idx.longitude === -1) {
    throw new StreetlightError(
      400,
      'MISSING_CSV_COLUMNS',
      'CSV header must include required columns: poleNumber, locality, latitude, longitude.'
    );
  }

  const errors: Array<{ row: number; message: string }> = [];
  const validRows: CreateStreetlightInput[] = [];
  const seenInCsv = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawPole = (cols[idx.poleNumber] || '').toUpperCase();
    if (seenInCsv.has(rawPole)) {
      errors.push({ row: i + 1, message: `Duplicate poleNumber '${rawPole}' within CSV.` });
      continue;
    }

    const wardVal = idx.wardNumber >= 0 && cols[idx.wardNumber] ? Number(cols[idx.wardNumber]) : undefined;
    const candidate = {
      poleNumber: rawPole,
      locality: cols[idx.locality] || '',
      wardNumber: Number.isFinite(wardVal) ? wardVal : undefined,
      latitude: Number(cols[idx.latitude]),
      longitude: Number(cols[idx.longitude]),
      poleType: idx.poleType >= 0 && cols[idx.poleType] ? cols[idx.poleType] : 'TUBULAR_STEEL',
      lampType: idx.lampType >= 0 && cols[idx.lampType] ? cols[idx.lampType] : 'LED_70W',
      addressText: idx.addressText >= 0 ? cols[idx.addressText] : undefined,
      landmark: idx.landmark >= 0 ? cols[idx.landmark] : undefined,
      coordinateSource:
        (idx.coordinateSource >= 0 && cols[idx.coordinateSource]) || input.defaultCoordinateSource || 'CSV_IMPORT_UNVERIFIED',
      isVerifiedAsset: false,
    };

    const parsed = CreateStreetlightSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({ row: i + 1, message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; ') });
      continue;
    }

    seenInCsv.add(rawPole);
    validRows.push(parsed.data);
  }

  const createdIds: string[] = [];
  let skippedDuplicates = 0;

  if (validRows.length > 0) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const item of validRows) {
        const exists = await client.query('SELECT id FROM streetlights WHERE UPPER(pole_number) = $1', [item.poleNumber]);
        if ((exists.rowCount ?? 0) > 0) {
          skippedDuplicates++;
          continue;
        }
        const ins = await client.query(
          `INSERT INTO streetlights (
             pole_number, locality, ward_number, latitude, longitude,
             pole_type, lamp_type, address_text, landmark,
             coordinate_source, is_verified_asset, verified_operational_status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'UNKNOWN')
           RETURNING id`,
          [
            item.poleNumber,
            item.locality,
            item.wardNumber ?? null,
            item.latitude,
            item.longitude,
            item.poleType || 'TUBULAR_STEEL',
            item.lampType || 'LED_70W',
            item.addressText || null,
            item.landmark || null,
            item.coordinateSource,
            false,
          ]
        );
        createdIds.push(ins.rows[0].id);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  await logAuditEvent(adminUser.id, 'BULK_IMPORT_STREETLIGHTS', 'STREETLIGHT', undefined, {
    importedCount: createdIds.length,
    skippedDuplicates,
    errorCount: errors.length,
  });

  const created: Streetlight[] = [];
  for (const cid of createdIds) {
    created.push(await getStreetlightById(cid));
  }

  return {
    importedCount: createdIds.length,
    skippedDuplicates,
    errors,
    created,
  };
}
