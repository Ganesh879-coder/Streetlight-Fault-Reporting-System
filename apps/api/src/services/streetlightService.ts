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
} from '@streetlight-care/shared';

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
    verifiedOperationalStatus: row.verified_operational_status || undefined,
  };
}

/**
 * Fetch all streetlights with their current calculated status and map dashboard statistics.
 */
export async function getStreetlightsWithStats(
  filter: StreetlightFilter = {}
): Promise<{ streetlights: Streetlight[]; stats: StreetlightMapStats }> {
  // Query all streetlights with their most relevant/latest linked report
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
  const res = await pool.query('SELECT id, pole_number, latitude, longitude FROM streetlights');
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
