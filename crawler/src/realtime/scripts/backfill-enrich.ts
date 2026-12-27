// One-off backfill: enrich Google News entries (chinatimes, ctee,
// upmedia) already in Redis that have no image/description, using
// the same provider chain as crawlCandidates. Run inside the
// crawler container after deploy:
//   docker compose -f docker/compose/base.yml -f docker/compose/prod.yml \
//     exec crawler node dist/realtime/scripts/backfill-enrich.js
// Idempotent: articles that already have image and description
// are skipped. Pass --skip=linkpeek,opengraph to skip providers
// for this run (e.g. when a quota is exhausted; provider names:
// exabase, linkpeek, opengraph, scrapingant). LinkPeek free tier is 100/day, so a large backlog
// may need more than one day; opengraph.to budget is shared with
// the crawler via realtime:og-requests.

import { createClient } from 'redis';
import { JSDOM } from 'jsdom';

const cleanString = (str: string) => str.replace(/[ …\.]/g, '').replace(/　/g, ' ').toLowerCase();

(async () => {
  const redis = createClient({
    url: process.env.REDIS_URL ?? 'redis://redis'
  });

  await redis.connect();

  const skip = new Set(
    (process.argv.find(arg => arg.startsWith('--skip='))?.slice(7) ?? '')
      .split(',').filter(name => name !== '')
  );

  if (skip.size > 0) {
    console.log(`backfill-enrich: skipping ${[...skip].join(', ')}`);
  }

  const urls = await redis.ZRANGE('realtime:pages', 0, -1, { REV: true });
  console.log(`backfill-enrich: ${urls.length} articles in realtime:pages`);

  let enriched = 0;
  let skipped = 0;
  let failed = 0;

  for (const url of urls) {
    const hostname = new URL(url).hostname;

    if (hostname.endsWith('chinatimes.com') === false &&
        hostname.endsWith('ctee.com.tw') === false &&
        hostname.endsWith('upmedia.mg') === false) {
      continue;
    }

    const json = await redis.GET(`realtime:article:${url}`);

    if (json === null) {
      continue;
    }

    const article = JSON.parse(json);

    if (article.image !== undefined && article.description !== undefined) {
      skipped++;
      continue;
    }

    const enrich = async (description?: string | null, image?: string) => {
      if (description === null || (typeof description === 'string' && description.trim() === '')) {
        description = undefined;
      }

      if (image !== undefined && image.trim() === '') {
        image = undefined;
      }

      if (description !== undefined || image !== undefined) {
        article.description = description ?? article.description;
        article.image = image ?? article.image;
        article.cleanDescription = typeof article.description === 'string' ?
          cleanString(article.description) : undefined;
        await redis.SET(`realtime:article:${url}`, JSON.stringify(article));
        return true;
      }

      return false;
    };

    const viaExabase = async () => {
      if (process.env.EXABASE_API_KEY === undefined) {
        return false;
      }

      const response = await fetch(
        `https://api.exabase.io/v2/link?url=${encodeURIComponent(url)}`,
        {
          headers: { 'X-Api-Key': process.env.EXABASE_API_KEY },
          signal: AbortSignal.timeout(10000)
        }
      );

      if (response.ok === false) {
        console.warn('backfill-enrich exabase', response.status, url);
        return false;
      }

      const data = await response.json() as {
        description?: string | null,
        image?: { url?: string } | null
      };

      return enrich(data.description, data.image?.url);
    };

    const viaLinkPeek = async () => {
      if (process.env.LINKPEEK_API_KEY === undefined) {
        return false;
      }

      const response = await fetch(
        `https://linkpeek-api.linkpeek.workers.dev/v1/preview?url=${encodeURIComponent(url)}`,
        {
          headers: { 'X-API-Key': process.env.LINKPEEK_API_KEY },
          signal: AbortSignal.timeout(10000)
        }
      );

      if (response.ok === false) {
        console.warn('backfill-enrich linkpeek', response.status, url);
        return false;
      }

      const data = await response.json() as {
        description?: string | null,
        image?: string | null
      };

      return enrich(data.description, data.image ?? undefined);
    };

    const viaOpenGraph = async () => {
      const hourAgo = Date.now() / 1000 - 3600;
      await redis.ZREMRANGEBYSCORE('realtime:og-requests', '-inf', hourAgo);

      if (await redis.ZCARD('realtime:og-requests') >= 10) {
        return false;
      }

      await redis.ZADD('realtime:og-requests', { score: Date.now() / 1000, value: url });

      const response = await fetch(
        `https://www.opengraph.to/api/v1/og?url=${encodeURIComponent(url)}`,
        { signal: AbortSignal.timeout(10000) }
      );

      if (response.ok === false) {
        console.warn('backfill-enrich opengraph', response.status, url);
        return false;
      }

      const data = await response.json() as {
        description?: string | null,
        image?: { url?: string } | null
      };

      return enrich(data.description, data.image?.url);
    };

    const viaScrapingAnt = async () => {
      if (process.env.SCRAPINGANT_API_KEY === undefined) {
        return false;
      }

      const response = await fetch(
        `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(url)}&browser=false`,
        {
          headers: { 'x-api-key': process.env.SCRAPINGANT_API_KEY },
          signal: AbortSignal.timeout(15000)
        }
      );

      if (response.ok === false) {
        console.warn('backfill-enrich scrapingant', response.status, url);
        return false;
      }

      const dom = new JSDOM(await response.text());
      const document = dom.window.document;
      const description =
        (document.querySelector('meta[property="og:description"]') ??
          document.querySelector('meta[name="description"]'))?.getAttribute('content') ?? undefined;
      const image =
        document.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? undefined;

      dom.window.close();

      return enrich(description, image);
    };

    const providers: [string, () => Promise<boolean>][] =
      hostname.endsWith('ctee.com.tw') === true ?
      [['scrapingant', viaScrapingAnt], ['linkpeek', viaLinkPeek],
       ['opengraph', viaOpenGraph]] :
      [['exabase', viaExabase], ['linkpeek', viaLinkPeek],
       ['opengraph', viaOpenGraph], ['scrapingant', viaScrapingAnt]];

    let done: string | undefined;

    for (const [name, provider] of providers) {
      if (skip.has(name) === true) {
        continue;
      }

      try {
        if (await provider() === true) {
          done = name;
          break;
        }
      } catch (e) {
        console.warn('backfill-enrich', name, e, url);
      }
    }

    if (done !== undefined) {
      enriched++;
      console.log('backfill-enrich ok', done, url);
    } else {
      failed++;
      console.warn('backfill-enrich failed', url);
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log(`backfill-enrich: enriched ${enriched}, skipped ${skipped}, failed ${failed}`);
  redis.disconnect();
})();
