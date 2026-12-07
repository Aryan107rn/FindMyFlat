import { createApp } from './app.js';
import { createCacheStore } from './cache/cache.js';
import { createRepository } from './db/index.js';
import { JobQueue } from './jobs/queue.js';

const PORT = Number(process.env.PORT || 4000);
const repo = createRepository();
const cache = createCacheStore();
const jobQueue = new JobQueue(repo, cache);

async function start() {
  await repo.init();
  await jobQueue.init();
  const app = createApp(repo, { cache, jobQueue });
  const server = app.listen(PORT, () => {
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
}

start().catch((err) => {
  console.error('Failed to start FindMyFlat server:', err);
  process.exit(1);
});
