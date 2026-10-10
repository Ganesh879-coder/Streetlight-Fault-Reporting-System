import { pool } from '../../../database/pool.js';
import { AiJobStatus, AiJobRecord } from '@streetlight-care/shared';
import { aiPipelineService } from '../aiPipelineService.js';
import { AiConfig, getAiConfig } from '../aiConfig.js';

export class AiJobQueue {
  /**
   * Enqueues an AI analysis job for a report.
   * Idempotent: If a job already exists for the report, returns the existing job.
   */
  async enqueueJob(reportId: string, maxAttempts: number = 3): Promise<AiJobRecord> {
    const query = `
      INSERT INTO ai_jobs (report_id, status, max_attempts)
      VALUES ($1, 'PENDING', $2)
      ON CONFLICT (report_id) DO UPDATE SET
        updated_at = NOW()
      RETURNING *;
    `;
    const res = await pool.query(query, [reportId, maxAttempts]);
    return formatJobRow(res.rows[0]);
  }

  /**
   * Concurrency-safe job claiming using PostgreSQL FOR UPDATE SKIP LOCKED.
   * Claims a single pending or retry-eligible job. Recovers hung jobs older than 5 minutes.
   */
  async claimNextJob(workerId: string = 'worker-main'): Promise<AiJobRecord | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const claimQuery = `
        SELECT * FROM ai_jobs
        WHERE (
          (status = 'PENDING' AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
          OR (status = 'PROCESSING' AND locked_at < NOW() - INTERVAL '5 minutes')
          OR (status = 'FAILED' AND attempt_count < max_attempts AND next_retry_at <= NOW())
        )
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1;
      `;

      const res = await client.query(claimQuery);
      if (res.rows.length === 0) {
        await client.query('COMMIT');
        return null;
      }

      const job = res.rows[0];
      const updateQuery = `
        UPDATE ai_jobs
        SET 
          status = 'PROCESSING',
          locked_at = NOW(),
          locked_by = $1,
          started_at = COALESCE(started_at, NOW()),
          attempt_count = attempt_count + 1,
          updated_at = NOW()
        WHERE id = $2
        RETURNING *;
      `;

      const updatedRes = await client.query(updateQuery, [workerId, job.id]);
      await client.query('COMMIT');
      return formatJobRow(updatedRes.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Processes a single claimed job to completion or registers retry.
   */
  async processJob(job: AiJobRecord, overrideConfig?: AiConfig): Promise<void> {
    const config = overrideConfig || getAiConfig();
    try {
      await aiPipelineService.processReport(job.reportId, job.id, config);

      // Determine if completed cleanly or partial (e.g. external provider unconfigured)
      const analysis = await aiPipelineService.getAnalysisByReportId(job.reportId);
      const isPartial =
        analysis?.visualFindings.state === 'NOT_CONFIGURED' ||
        analysis?.authenticityFindings.state === 'NOT_CONFIGURED';

      await pool.query(
        `
        UPDATE ai_jobs
        SET 
          status = $1,
          completed_at = NOW(),
          locked_at = NULL,
          locked_by = NULL,
          error_category = NULL,
          error_message = NULL,
          updated_at = NOW()
        WHERE id = $2;
        `,
        [isPartial ? AiJobStatus.PARTIAL : AiJobStatus.COMPLETED, job.id]
      );
    } catch (err: any) {
      const isFinalAttempt = job.attemptCount >= job.maxAttempts;
      const backoffMinutes = Math.min(30, Math.pow(2, job.attemptCount));

      await pool.query(
        `
        UPDATE ai_jobs
        SET 
          status = $1,
          locked_at = NULL,
          locked_by = NULL,
          error_category = 'PIPELINE_ERROR',
          error_message = $2,
          next_retry_at = CASE WHEN $3 THEN NULL ELSE NOW() + INTERVAL '1 minute' * $4 END,
          updated_at = NOW()
        WHERE id = $5;
        `,
        [
          isFinalAttempt ? AiJobStatus.FAILED : AiJobStatus.FAILED,
          (err.message || 'Unknown processing error').slice(0, 500),
          isFinalAttempt,
          backoffMinutes,
          job.id,
        ]
      );
    }
  }

  /**
   * Allows an administrator to manually retry a failed or partial job.
   */
  async retryJobAdmin(reportId: string, force: boolean = false): Promise<AiJobRecord> {
    const existing = await pool.query(
      `SELECT * FROM ai_jobs WHERE report_id = $1;`,
      [reportId]
    );

    if (existing.rows.length === 0) {
      return await this.enqueueJob(reportId);
    }

    const job = existing.rows[0];
    if (job.status === 'PROCESSING' && !force) {
      throw new Error('Analysis job is currently being processed by a worker.');
    }

    const updateRes = await pool.query(
      `
      UPDATE ai_jobs
      SET 
        status = 'PENDING',
        locked_at = NULL,
        locked_by = NULL,
        next_retry_at = NOW(),
        error_category = NULL,
        error_message = NULL,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *;
      `,
      [job.id]
    );

    return formatJobRow(updateRes.rows[0]);
  }

  async getJobByReportId(reportId: string): Promise<AiJobRecord | null> {
    const res = await pool.query(
      `SELECT * FROM ai_jobs WHERE report_id = $1;`,
      [reportId]
    );
    if (res.rows.length === 0) return null;
    return formatJobRow(res.rows[0]);
  }
}

function formatJobRow(row: any): AiJobRecord {
  return {
    id: row.id,
    reportId: row.report_id,
    status: row.status,
    attemptCount: parseInt(row.attempt_count, 10),
    maxAttempts: parseInt(row.max_attempts, 10),
    nextRetryAt: row.next_retry_at ? new Date(row.next_retry_at).toISOString() : null,
    lockedAt: row.locked_at ? new Date(row.locked_at).toISOString() : null,
    lockedBy: row.locked_by,
    startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    errorCategory: row.error_category,
    errorMessage: row.error_message,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at || row.created_at).toISOString(),
  };
}

export const aiJobQueue = new AiJobQueue();
