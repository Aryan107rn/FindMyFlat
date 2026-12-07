import express from 'express';
import { createApp } from './app.js';
import { createCacheStore } from './cache/cache.js';
import { createRepository } from './db/index.js';
import { JobQueue } from './jobs/queue.js';

const PORT = Number(process.env.PORT || 4000);
const repo = createRepository();
const cache = createCacheStore();
const jobQueue = new JobQueue(repo, cache);

let readyAppPromise: Promise<express.Express> | null = null;

export function getApp(): Promise<express.Express> {
  if (!readyAppPromise) {
    readyAppPromise = (async () => {
      await repo.init();
      await jobQueue.init();
      return createApp(repo, { cache, jobQueue });
    })().catch((err) => {
      readyAppPromise = null;
      throw err;
    });
  }
  return readyAppPromise;
}

const app = express();
app.use(async (req, res, next) => {
  try {
    const inner = await getApp();
    inner(req, res, next);
  } catch (err) {
    next(err);
  }
});

if (!process.env.VERCEL) {
  getApp()
    .then((inner) => {
      const server = inner.listen(PORT, () => {
        console.log(
          `FindMyFlat Express server (${repo.engine}, cache=${cache.driver}, jobs=pg-boss) listening on http://localhost:${PORT}`,
        );
      });

      const shutdown = async () => {
        server.close(async () => {
          await Promise.all([jobQueue.stop(), repo.close(), cache.close()]);
          process.exit(0);
        });
      };

      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start FindMyFlat server:', err);
      process.exit(1);
    });
}

export default app;
