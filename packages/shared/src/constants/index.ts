import { FaultCategory, ReportStatus } from '../types/report.js';

export const COMMUNITY_INFO = {
  NAME: 'Macche, Belagavi',
  DISTRICT: 'Belagavi',
  STATE: 'Karnataka',
  DEFAULT_LATITUDE: 15.8617,
  DEFAULT_LONGITUDE: 74.4578,
  GEOFENCE_RADIUS_KM: 15.0,
} as const;

export const FAULT_CATEGORY_LABELS: Record<FaultCategory, { title: string; description: string; icon: string }> = {
  [FaultCategory.OUTAGE]: {
    title: 'Complete Outage',
    description: 'Streetlight does not turn on at night; complete darkness.',
    icon: 'Moon',
  },
  [FaultCategory.FLICKERING]: {
    title: 'Flickering / Intermittent',
    description: 'Light constantly flickers, dims, or switches off intermittently.',
    icon: 'ZapOff',
  },
  [FaultCategory.BROKEN_FIXTURE]: {
    title: 'Broken Fixture / Hanging',
    description: 'Lamp fixture is broken, glass shattered, or hanging dangerously.',
    icon: 'AlertTriangle',
  },
  [FaultCategory.DAY_BURNING]: {
    title: 'Day Burning',
    description: 'Streetlight remains on during bright daylight, wasting energy.',
    icon: 'Sun',
  },
  [FaultCategory.EXPOSED_WIRING]: {
    title: 'Exposed Wiring / Hazard',
    description: 'Open junction box, severed cables, or electrocution risk at base.',
    icon: 'ShieldAlert',
  },
  [FaultCategory.POLE_DAMAGE]: {
    title: 'Pole Damage / Tilted',
    description: 'Pole hit by vehicle, severely rusted, or leaning dangerously.',
    icon: 'TrendingDown',
  },
  [FaultCategory.OTHER]: {
    title: 'Other Defect',
    description: 'Any other issue not covered by the categories above.',
    icon: 'HelpCircle',
  },
};

export const REPORT_STATUS_LABELS: Record<
  ReportStatus,
  { label: string; residentLabel: string; color: string; bgColor: string; description: string }
> = {
  [ReportStatus.SUBMITTED]: {
    label: 'Submitted',
    residentLabel: 'Report Received',
    color: '#0284c7', // Sky-600
    bgColor: '#e0f2fe',
    description: 'Your report has been received and queued for review.',
  },
  [ReportStatus.AI_REVIEW]: {
    label: 'AI Review',
    residentLabel: 'Automated Processing',
    color: '#7c3aed', // Violet-600
    bgColor: '#ede9fe',
    description: 'Initial automated analysis is identifying fault category and signals.',
  },
  [ReportStatus.PENDING_VERIFICATION]: {
    label: 'Pending Verification',
    residentLabel: 'Under Verification',
    color: '#d97706', // Amber-600
    bgColor: '#fef3c7',
    description: 'A municipal administrator is reviewing the report details.',
  },
  [ReportStatus.VERIFIED]: {
    label: 'Verified',
    residentLabel: 'Verified & Approved',
    color: '#059669', // Emerald-600
    bgColor: '#d1fae5',
    description: 'The report has been verified and scheduled for field repair.',
  },
  [ReportStatus.IN_PROGRESS]: {
    label: 'In Progress',
    residentLabel: 'Repair Crew Dispatched',
    color: '#2563eb', // Blue-600
    bgColor: '#dbeafe',
    description: 'Maintenance team is actively working on resolving the fault.',
  },
  [ReportStatus.RESOLVED]: {
    label: 'Resolved',
    residentLabel: 'Fixed & Repaired',
    color: '#16a34a', // Green-600
    bgColor: '#dcfce7',
    description: 'The streetlight fault has been repaired and verified.',
  },
  [ReportStatus.DUPLICATE]: {
    label: 'Duplicate',
    residentLabel: 'Already Reported',
    color: '#64748b', // Slate-500
    bgColor: '#f1f5f9',
    description: 'This fault was already reported by a fellow resident nearby.',
  },
  [ReportStatus.REJECTED]: {
    label: 'Rejected',
    residentLabel: 'Not Actionable',
    color: '#dc2626', // Red-600
    bgColor: '#fee2e2',
    description: 'The report could not be validated or is outside jurisdiction.',
  },
  [ReportStatus.NEEDS_MORE_INFORMATION]: {
    label: 'Needs Info',
    residentLabel: 'Additional Info Needed',
    color: '#ea580c', // Orange-600
    bgColor: '#ffedd5',
    description: 'Please provide a clearer photo or more precise location details.',
  },
};

/**
 * Calculates great-circle distance in kilometers using the Haversine formula
 */
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(2));
}

/**
 * Evaluates whether coordinates fall within the Macche study area geofence
 */
export function isWithinMaccheStudyArea(latitude: number, longitude: number): { isInside: boolean; distanceKm: number } {
  const distanceKm = calculateDistanceKm(
    COMMUNITY_INFO.DEFAULT_LATITUDE,
    COMMUNITY_INFO.DEFAULT_LONGITUDE,
    latitude,
    longitude
  );
  return {
    isInside: distanceKm <= COMMUNITY_INFO.GEOFENCE_RADIUS_KM,
    distanceKm,
  };
}

export * from './geography.js';

/**
 * Valid allowed status transition state machine (Phase 3)
 * SUBMITTED -> AI_REVIEW -> PENDING_VERIFICATION -> VERIFIED -> IN_PROGRESS -> RESOLVED
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  [ReportStatus.SUBMITTED]: [
    ReportStatus.AI_REVIEW,
    ReportStatus.PENDING_VERIFICATION,
    ReportStatus.DUPLICATE,
    ReportStatus.REJECTED,
    ReportStatus.NEEDS_MORE_INFORMATION,
  ],
  [ReportStatus.AI_REVIEW]: [
    ReportStatus.PENDING_VERIFICATION,
    ReportStatus.DUPLICATE,
    ReportStatus.REJECTED,
    ReportStatus.NEEDS_MORE_INFORMATION,
  ],
  [ReportStatus.PENDING_VERIFICATION]: [
    ReportStatus.VERIFIED,
    ReportStatus.IN_PROGRESS,
    ReportStatus.RESOLVED,
    ReportStatus.REJECTED,
    ReportStatus.DUPLICATE,
    ReportStatus.NEEDS_MORE_INFORMATION,
  ],
  [ReportStatus.VERIFIED]: [
    ReportStatus.IN_PROGRESS,
    ReportStatus.RESOLVED,
    ReportStatus.DUPLICATE,
    ReportStatus.REJECTED,
    ReportStatus.NEEDS_MORE_INFORMATION,
  ],
  [ReportStatus.IN_PROGRESS]: [
    ReportStatus.RESOLVED,
    ReportStatus.NEEDS_MORE_INFORMATION,
    ReportStatus.REJECTED,
  ],
  [ReportStatus.RESOLVED]: [
    ReportStatus.IN_PROGRESS,
    ReportStatus.PENDING_VERIFICATION,
  ],
  [ReportStatus.DUPLICATE]: [
    ReportStatus.PENDING_VERIFICATION,
  ],
  [ReportStatus.REJECTED]: [
    ReportStatus.PENDING_VERIFICATION,
  ],
  [ReportStatus.NEEDS_MORE_INFORMATION]: [
    ReportStatus.SUBMITTED,
    ReportStatus.PENDING_VERIFICATION,
    ReportStatus.VERIFIED,
    ReportStatus.REJECTED,
  ],
};

export function isAllowedStatusTransition(current: ReportStatus, next: ReportStatus): boolean {
  if (current === next) return true;
  const allowed = ALLOWED_STATUS_TRANSITIONS[current] || [];
  return allowed.includes(next);
}

/**
 * Phase 5 AI Pipeline Configuration Defaults & Provisional Thresholds
 * Note: Thresholds are provisional heuristic baselines pending municipal evaluation.
 */
export const DEFAULT_AI_CONFIG = {
  DUPLICATE_RADIUS_METERS: 250,
  DUPLICATE_PHASH_THRESHOLD: 10, // Hamming distance <= 10 on 64-bit perceptual hash indicates visual similarity
  PROVISIONAL_AUTHENTICITY_THRESHOLDS: {
    LOW_RISK_MAX: 0.35,
    MEDIUM_RISK_MAX: 0.70,
  },
  ANALYSIS_TIMEOUT_MS: 20000,
  MAX_RETRIES: 3,
  AI_SERVICE_URL: 'http://127.0.0.1:8001',
};

