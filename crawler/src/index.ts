import { createClient, RedisClientType } from 'redis';
import realtime from './realtime';
import cron from 'node-cron';

(async () => {
  const redis: RedisClientType = createClient({
    url: 'redis://redis'
  });

  await redis.connect();

  realtime.init(redis);

  cron.schedule('*/4 * * * *', (() => {
    let crawling = false;

    return async () => {
      if (crawling === true) {
        return;
      }

      crawling = true;

      try {
        await realtime.gatherUrls();
        await realtime.crawlCandidates();
      } finally {
        // Without this, one throw left crawling === true forever and every
        // later tick was skipped, so no news was ever crawled again.
        crawling = false;
      }
    };
  })());

  cron.schedule('30 5,13,21 * * *', realtime.expireArticles);
})();
