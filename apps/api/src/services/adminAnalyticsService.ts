import { pool } from '../database/pool.js';
import { AdminComprehensiveStats, FaultCategory } from '@streetlight-care/shared';

export async function getComprehensiveAdminStats(): Promise<AdminComprehensiveStats> {
  // 1. Total counts
  const usersRes = await pool.query(`SELECT COUNT(*)::int as residents FROM users WHERE role = 'RESIDENT'`);
  const slRes = await pool.query(`SELECT COUNT(*)::int as total FROM streetlights WHERE is_archived = FALSE`);
  const repRes = await pool.query(`SELECT COUNT(*)::int as total FROM reports`);

  // 2. Status counts
  const statusRes = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE status = 'SUBMITTED')::int as newly_reported,
      COUNT(*) FILTER (WHERE status IN ('PENDING_VERIFICATION', 'AI_REVIEW'))::int as pending_verification,
      COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')::int as in_progress_repairs,
      COUNT(*) FILTER (WHERE status = 'RESOLVED')::int as resolved_complaints,
      COUNT(*) FILTER (WHERE status = 'REJECTED')::int as rejected_complaints,
      COUNT(*) FILTER (WHERE status = 'DUPLICATE')::int as duplicate_complaints,
      COUNT(*) FILTER (WHERE status = 'NEEDS_MORE_INFORMATION')::int as needs_more_info,
      COUNT(*) FILTER (WHERE category IN ('EXPOSED_WIRING', 'POLE_DAMAGE') AND status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE'))::int as critical_hazards
    FROM reports
  `);
  const statusRow = statusRes.rows[0] || {};

  // 3. Unassigned tasks count
  const unassignedRes = await pool.query(`
    SELECT COUNT(*)::int as unassigned
    FROM reports r
    WHERE r.status IN ('SUBMITTED', 'PENDING_VERIFICATION', 'VERIFIED')
      AND NOT EXISTS (
        SELECT 1 FROM work_orders w
        WHERE w.report_id = r.id AND w.status IN ('ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION')
      )
  `);

  // 4. Average resolution time in hours
  const avgRes = await pool.query(`
    SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))/3600.0) as avg_hours
    FROM reports
    WHERE resolved_at IS NOT NULL AND status = 'RESOLVED'
  `);
  const avgHours = avgRes.rows[0]?.avg_hours ? Math.round(Number(avgRes.rows[0].avg_hours) * 10) / 10 : null;

  // 5. Locality distribution
  const localityRes = await pool.query(`
    SELECT ward_village as locality,
           COUNT(*)::int as count,
           COUNT(*) FILTER (WHERE status NOT IN ('RESOLVED', 'REJECTED', 'DUPLICATE'))::int as active
    FROM reports
    GROUP BY ward_village
    ORDER BY count DESC
    LIMIT 8
  `);

  // 6. Category distribution
  const catRes = await pool.query(`
    SELECT category, COUNT(*)::int as count
    FROM reports
    GROUP BY category
    ORDER BY count DESC
  `);

  // 7. Daily trends over the last 14 days
  const dailyRes = await pool.query(`
    SELECT
      TO_CHAR(d.day, 'YYYY-MM-DD') as date,
      COUNT(r.id) FILTER (WHERE DATE(r.created_at) = d.day)::int as submitted,
      COUNT(r.id) FILTER (WHERE DATE(r.resolved_at) = d.day)::int as resolved
    FROM (
      SELECT generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, '1 day')::date as day
    ) d
    LEFT JOIN reports r ON DATE(r.created_at) = d.day OR DATE(r.resolved_at) = d.day
    GROUP BY d.day
    ORDER BY d.day ASC
  `);

  // 8. Maintenance metrics
  const woRes = await pool.query(`
    SELECT
      COUNT(*)::int as total,
      COUNT(*) FILTER (WHERE status IN ('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'AWAITING_VERIFICATION', 'RETURNED'))::int as active,
      COUNT(*) FILTER (WHERE status = 'COMPLETED')::int as completed,
      COUNT(*) FILTER (WHERE status = 'AWAITING_VERIFICATION')::int as awaiting_verification,
      COUNT(*) FILTER (WHERE status = 'DELAYED')::int as delayed
    FROM work_orders
  `);
  const techRes = await pool.query(`SELECT COUNT(*)::int as total FROM technicians WHERE is_available = TRUE`);

  return {
    totalResidents: usersRes.rows[0]?.residents || 0,
    totalStreetlights: slRes.rows[0]?.total || 0,
    totalReports: repRes.rows[0]?.total || 0,
    statusCounts: {
      newlyReported: statusRow.newly_reported || 0,
      pendingVerification: statusRow.pending_verification || 0,
      inProgressRepairs: statusRow.in_progress_repairs || 0,
      resolvedComplaints: statusRow.resolved_complaints || 0,
      rejectedComplaints: statusRow.rejected_complaints || 0,
      duplicateComplaints: statusRow.duplicate_complaints || 0,
      needsMoreInfo: statusRow.needs_more_info || 0,
    },
    criticalHazardsCount: statusRow.critical_hazards || 0,
    unassignedTasksCount: unassignedRes.rows[0]?.unassigned || 0,
    avgResolutionTimeHours: avgHours,
    localityDistribution: localityRes.rows.map((r) => ({
      locality: r.locality || 'Belagavi City',
      count: r.count,
      active: r.active,
    })),
    categoryDistribution: catRes.rows.map((r) => ({
      category: r.category as FaultCategory,
      count: r.count,
    })),
    dailyTrends: dailyRes.rows.map((r) => ({
      date: r.date,
      submitted: r.submitted,
      resolved: r.resolved,
    })),
    maintenancePerformance: {
      totalWorkOrders: woRes.rows[0]?.total || 0,
      activeWorkOrders: woRes.rows[0]?.active || 0,
      completedWorkOrders: woRes.rows[0]?.completed || 0,
      awaitingVerificationOrders: woRes.rows[0]?.awaiting_verification || 0,
      delayedOrders: woRes.rows[0]?.delayed || 0,
      activeTechnicians: techRes.rows[0]?.total || 0,
    },
  };
}
