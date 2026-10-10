import { aiJobQueue } from './jobQueue.js';

export class AiWorker {
  private isRunning: boolean = false;
  private workerId: string;
  private pollIntervalMs: number;

  constructor(workerId?: string, pollIntervalMs: number = 3000) {
    this.workerId = workerId || `worker-${process.pid}-${Math.random().toString(36).slice(2, 6)}`;
    this.pollIntervalMs = pollIntervalMs;
  }

  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log(`[AI Worker] Started ${this.workerId} (polling every ${this.pollIntervalMs}ms)...`);

    while (this.isRunning) {
      try {
        const job = await aiJobQueue.claimNextJob(this.workerId);
        if (job) {
          console.log(`[AI Worker ${this.workerId}] Claimed job ${job.id} for report ${job.reportId} (attempt ${job.attemptCount})`);
          await aiJobQueue.processJob(job);
          console.log(`[AI Worker ${this.workerId}] Finished job ${job.id}`);
        } else {
          // No job available, wait
          await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
        }
      } catch (err: any) {
        console.error(`[AI Worker ${this.workerId}] Processing error:`, err.message);
        await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
      }
    }
  }

  stop(): void {
    console.log(`[AI Worker ${this.workerId}] Stopping worker...`);
    this.isRunning = false;
  }
}

// Standalone execution if launched directly via CLI
if (process.argv[1]?.includes('worker.ts') || process.argv[1]?.includes('worker.js')) {
  const worker = new AiWorker();

  process.on('SIGINT', () => {
    worker.stop();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    worker.stop();
    process.exit(0);
  });

  worker.start().catch((err) => {
    console.error('[AI Worker Fatal]', err);
    process.exit(1);
  });
}
