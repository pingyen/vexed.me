// One-off backfill: classify articles already in Redis and populate the
// realtime:pages:{category} sorted sets, so category pages launch with
// the full 15-day backlog instead of filling up over days.
//
// Idempotent: safe to re-run; already-classified articles are rewritten
// with the same values. Run inside the crawler container after deploy:
//   docker compose -f docker/compose/base.yml -f docker/compose/prod.yml \
//     exec crawler node dist/realtime/backfill-category.js
// REDIS_URL overrides the default redis://redis (for local runs).

import { createClient } from 'redis';
import classify from './category';

(async () => {
  const redis = createClient({
    url: process.env.REDIS_URL ?? 'redis://redis'
  });

  await redis.connect();

  const urls = await redis.ZRANGE('realtime:pages', 0, -1);
  console.log(`backfill-category: ${urls.length} articles in realtime:pages`);

  const counts: { [category: string]: number } = {};
  let missing = 0;

  for (let i = 0; i < urls.length; i += 500) {
    const batch = urls.slice(i, i + 500);
    const jsons = await redis.MGET(batch.map(url => `realtime:article:${url}`));
    const multi = redis.multi();

    for (let j = 0; j < batch.length; j++) {
      const url = batch[j];
      const json = jsons[j];

      if (json === null) {
        missing++;
        continue;
      }

      const article = JSON.parse(json);
      const category = classify(
        article.source,
        article.url ?? url,
        article.title
      );

      counts[category ?? 'undefined'] = (counts[category ?? 'undefined'] ?? 0) + 1;

      if (category === undefined) {
        continue;
      }

      article.category = category;
      multi.SET(`realtime:article:${url}`, JSON.stringify(article));
      multi.ZADD(`realtime:pages:${category}`, {
        score: article.timestamp,
        value: url
      });
    }

    await multi.exec();
    console.log(`backfill-category: ${Math.min(i + 500, urls.length)}/${urls.length}`);
  }

  console.log('backfill-category: done', counts, `missing articles: ${missing}`);

  await redis.disconnect();
})();
