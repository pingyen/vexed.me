// One-off backfill: recompute categories for articles already in Redis
// and populate the realtime:pages:{category} sorted sets. Re-added
// 2026-12-24 for topic second labels (ai, weather, military,
// property, health, travel): migrates the legacy `category` string
// field to the `categories` array and adds topic tags to the existing
// 15-day backlog, so the topic pages launch populated.
//
// Idempotent: safe to re-run. Each article is removed from every
// category set before being re-added to its current categories, so
// stale memberships do not survive a reclassification. Run inside the
// crawler container after deploy:
//   docker compose -f docker/compose/base.yml -f docker/compose/prod.yml \
//     exec crawler node dist/realtime/scripts/backfill-category.js
// REDIS_URL overrides the default redis://redis (for local runs).
// Maintenance script: re-run whenever classification logic changes.
// Articles crawled before 2026-12-24 have no stored section;
// classifyAll handles undefined section (keyword fallback).

import { createClient } from 'redis';
import { categories, classifyAll } from '../category';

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
      const articleCategories = classifyAll(
        article.source,
        article.url ?? url,
        article.title,
        article.section,
        article.description
      );

      if (articleCategories.length === 0) {
        counts['undefined'] = (counts['undefined'] ?? 0) + 1;
      }

      for (const category of articleCategories) {
        counts[category] = (counts[category] ?? 0) + 1;
      }

      delete article.category;
      article.categories = articleCategories;
      multi.SET(`realtime:article:${url}`, JSON.stringify(article));

      for (const category of categories) {
        multi.ZREM(`realtime:pages:${category}`, url);
      }

      for (const category of articleCategories) {
        multi.ZADD(`realtime:pages:${category}`, {
          score: article.timestamp,
          value: url
        });
      }
    }

    await multi.exec();
    console.log(`backfill-category: ${Math.min(i + 500, urls.length)}/${urls.length}`);
  }

  console.log('backfill-category: done', counts, `missing articles: ${missing}`);

  await redis.disconnect();
})();

