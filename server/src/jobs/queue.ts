import { PgBoss } from 'pg-boss';
import type { BackgroundJobStatus } from '@findmyflat/shared';
import type { CacheStore } from '../cache/cache.js';
import type { ListingRepository } from '../db/repository.js';

export const QUEUE_BULK_IMPORT = 'bulk-import-listings';
export const QUEUE_VISIT_NOTIFY = 'visit-notification';
export const QUEUE_CATALOG_SWEEP = 'stale-listing-sweep';

export interface BulkImportJobPayload {
  items: Record<string, unknown>[];
  replaceAll: boolean;
  clearSamples: boolean;
  ownerId: string | null;
}

export interface VisitNotifyJobPayload {
  userId: string | null;
  eventType: string;
  recipient: string;
  subject: string;
  payload: Record<string, unknown>;
}

export interface JobQueueOptions {
  connectionString?: string;
  schema?: string;
  webhookUrl?: string;
  pollingIntervalSeconds?: number;
}

export class JobQueue {
  private boss: PgBoss;
  private repo: ListingRepository;
  private cache: CacheStore;
  private schema: string;
  private webhookUrl?: string;
  private pollingIntervalSeconds: number;
  private startPromise: Promise<void> | null = null;
  private started = false;

  constructor(repo: ListingRepository, cache: CacheStore, options: JobQueueOptions = {}) {
    const connStr = options.connectionString ?? repo.getConnectionString?.();
    if (!connStr) {
      throw new Error('PostgreSQL connectionString is required for JobQueue');
    }
    this.repo = repo;
    this.cache = cache;
    const rawSchema = options.schema ?? (repo.getSchema?.() ? `boss_${repo.getSchema?.()}` : 'pgboss');
    if (!/^[a-z_][a-z0-9_]*$/i.test(rawSchema)) {
      throw new Error(`Invalid pg-boss schema: ${rawSchema}`);
    }
    this.schema = rawSchema;
    this.webhookUrl = options.webhookUrl ?? process.env.NOTIFY_WEBHOOK_URL;
    this.pollingIntervalSeconds = Math.max(0.5, options.pollingIntervalSeconds ?? 1);

    this.boss = new PgBoss({
      connectionString: connStr,
      schema: this.schema,
    });
  }

  async init(): Promise<void> {
    if (!this.startPromise) {
      this.startPromise = this.initialize();
    }
    await this.startPromise;
  }

  private async initialize(): Promise<void> {
    await this.boss.start();
    this.started = true;

    await Promise.all([
      this.boss.createQueue(QUEUE_BULK_IMPORT),
      this.boss.createQueue(QUEUE_VISIT_NOTIFY),
      this.boss.createQueue(QUEUE_CATALOG_SWEEP),
    ]);

    const pollOpts = { pollingIntervalSeconds: this.pollingIntervalSeconds };

    await this.boss.work<BulkImportJobPayload, { added: number; total: number }>(
      QUEUE_BULK_IMPORT,
      pollOpts,
      async (jobs) => {
        let lastResult = { added: 0, total: 0 };
        for (const job of jobs) {
          const result = await this.repo.importBatch(job.data.items, {
            replaceAll: job.data.replaceAll,
            clearSamples: job.data.clearSamples,
            ownerId: job.data.ownerId,
          });
          await Promise.all([
            this.cache.invalidatePrefix('analytics:'),
            this.cache.invalidatePrefix('clusters:'),
          ]);
          lastResult = { added: result.added, total: result.total };
        }
        return lastResult;
      },
    );

    await this.boss.work<VisitNotifyJobPayload, { notificationIds: string[] }>(
      QUEUE_VISIT_NOTIFY,
      pollOpts,
      async (jobs) => {
        const notificationIds: string[] = [];
        for (const job of jobs) {
          const channel = this.webhookUrl ? 'webhook' : 'email_log';
          const record = await this.repo.recordNotification({
            userId: job.data.userId,
            channel,
            eventType: job.data.eventType,
            recipient: job.data.recipient,
            subject: job.data.subject,
            payload: job.data.payload,
          });

          if (this.webhookUrl) {
            await fetch(this.webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: record.id,
                event: record.event_type,
                recipient: record.recipient,
                subject: record.subject,
                payload: record.payload,
              }),
            }).catch(() => {});
          }

          await this.repo.markNotificationDelivered(record.id);
          notificationIds.push(record.id);
        }
        return { notificationIds };
      },
    );

    await this.boss.work<Record<string, unknown>, { totalListings: number; sampleListings: number; missingPhotos: number }>(
      QUEUE_CATALOG_SWEEP,
      pollOpts,
      async () => {
        const summary = await this.repo.countCatalogHealth();
        await this.cache.invalidatePrefix('analytics:');
        const analytics = await this.repo.getLocalityAnalytics();
        await this.cache.set(
          'analytics:localities',
          { city: 'nagpur', totalLocalities: analytics.length, localities: analytics },
          300,
        );
        return summary;
      },
    );
  }

  async enqueueBulkImport(payload: BulkImportJobPayload): Promise<string> {
    await this.init();
    const id = await this.boss.send(QUEUE_BULK_IMPORT, payload, { retryLimit: 2 });
    if (!id) throw new Error('Failed to enqueue bulk import job');
    return id;
  }

  async enqueueVisitNotification(payload: VisitNotifyJobPayload): Promise<string | null> {
    await this.init();
    return this.boss.send(QUEUE_VISIT_NOTIFY, payload, { retryLimit: 3 });
  }

  async enqueueCatalogSweep(): Promise<string> {
    await this.init();
    const id = await this.boss.send(QUEUE_CATALOG_SWEEP, { triggeredAt: new Date().toISOString() });
    if (!id) throw new Error('Failed to enqueue catalog sweep');
    return id;
  }

  async getJobStatus(queueName: string, jobId: string): Promise<BackgroundJobStatus | null> {
    await this.init();
    const job = await this.boss.getJobById(queueName, jobId);
    if (!job) return null;
    return {
      id: job.id,
      name: job.name,
      state: job.state,
      createdOn: job.createdOn instanceof Date ? job.createdOn.toISOString() : String(job.createdOn),
      completedOn:
        job.completedOn == null
          ? null
          : job.completedOn instanceof Date
            ? job.completedOn.toISOString()
            : String(job.completedOn),
      output: job.output ?? null,
      data: job.data ?? null,
    };
  }

  getInfo() {
    return {
      enabled: true,
      started: this.started,
      schema: this.schema,
      queues: [QUEUE_BULK_IMPORT, QUEUE_VISIT_NOTIFY, QUEUE_CATALOG_SWEEP],
    };
  }

  async stop(): Promise<void> {
    if (this.started) {
      await this.boss.stop({ graceful: false, timeout: 2000 }).catch(() => {});
      this.started = false;
    }
  }
}
