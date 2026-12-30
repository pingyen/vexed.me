import { RedisClientType } from 'redis';
import sources from './sources.json';
import fetchContent from '../lib/fetchContent';
import { categories, classifyAll } from './category';
import { JSDOM, type DOMWindow } from 'jsdom';

// @ts-expect-error
import { GoogleDecoder } from 'google-news-url-decoder';

interface SourceXML {
  url: string,
  selectors: { [key: string]: string },
  pathnamePrefixes: string[],
  pathnameSuffixes?: string[],
  // Regex the pathname must match (e.g. article URLs ending in an id,
  // to drop category/error pages that share the prefix).
  pathnamePattern?: string,
  // Only consider the first N entries (feeds are newest-first).
  limit?: number
};

interface Source {
  name: string,
  url: string,
  xmls: SourceXML[],
  timeOffset?: number,
  method?: string
};

interface Result {
  url: string,
  content: string
};

const cleanString = (str: string) => str.replace(/[ …\.]/g, '').replace(/　/g, ' ').toLowerCase();

const stripCtrlChars = (str: string) => str.replace(/[\u0000-\u001F\u007F-\u009F]/g, '');

const fixXML = (xml: string) => stripCtrlChars(xml).replace(/&(?!#?[a-z0-9]+;)/g, '&amp;');

const fixJsonLd = (jsonLd: string) => stripCtrlChars(jsonLd);

const fixHTML = (html: string) => html.replace(/<style[^>]*?>[\s\S]*?<\/style[^>]*?>/gim, '');

const getExpiry = () => Date.now() / 1000 - 1296000; // 86400 * 15

// Article identity from URL, ignoring the section/category segment:
// the same article is often listed under several sections (e.g. udn
// /news/story/7315/9958900 and /news/story/124490/9958900), and title
// edits between crawls defeat the exact-title dedup below. Patterns
// verified against real URLs 2026-12-24; sources without a pattern
// (or URLs that do not match) fall back to title+description dedup.
const articleIdentityPatterns: [RegExp, string][] = [
  // udn and money.udn share one article ID space.
  [/^https?:\/\/(?:money\.)?udn\.com\/(?:news|money)\/story\/\d+\/(\d+)/, 'udn'],
  // Date+serial, ignoring the category suffix.
  [/^https?:\/\/www\.chinatimes\.com\/[^/]+\/(\d{14})-\d+/, 'chinatimes'],
  [/^https?:\/\/www\.ctee\.com\.tw\/news\/(\d{14})-\d+/, 'ctee'],
  [/^https?:\/\/[^/]+\.ltn\.com\.tw\/.*\/breakingnews\/(\d+)/, 'ltn'],
  [/^https?:\/\/www\.cna\.com\.tw\/news\/[a-z]+\/(\d+)\.aspx/, 'cna'],
  [/^https?:\/\/news\.tvbs\.com\.tw\/(?:[^/]+\/)+(\d+)(?:[/?#]|$)/, 'tvbs'],
  [/^https?:\/\/news\.nextapple\.com\/[^/]+\/\d+\/([0-9A-F]{32})/, 'nextapple'],
  [/^https?:\/\/www\.mirrormedia\.mg\/story\/([^/?#]+)/, 'mirrormedia'],
  [/^https?:\/\/news\.ttv\.com\.tw\/news\/([^/?#]+)/, 'ttv'],
  [/^https?:\/\/www\.nownews\.com\/news\/(\d+)/, 'nownews'],
  [/^https?:\/\/www\.storm\.mg\/article\/(\d+)/, 'storm'],
  [/^https?:\/\/newtalk\.tw\/news\/view\/\d{4}-\d{2}-\d{2}\/(\d+)/, 'newtalk'],
  [/^https?:\/\/www\.upmedia\.mg\/(?:[^/]+\/)+(\d+)(?:[/?#]|$)/, 'upmedia'],
  // www has a date segment, finance does not; same ID space.
  [/^https?:\/\/(?:www|finance)\.ettoday\.net\/news\/(?:\d+\/)?(\d+)(?:\.htm)?/, 'ettoday'],
  [/^https?:\/\/www\.setn\.com\/news\/(\d+)/, 'setn'],
  [/^https?:\/\/news\.pts\.org\.tw\/article\/(\d+)/, 'pts'],
  [/^https?:\/\/www\.twreporter\.org\/a\/([^/?#]+)/, 'twreporter'],
  // Ignoring the simp/trad suffix.
  [/^https?:\/\/www\.bbc\.com\/zhongwen\/articles\/([a-z0-9]+)/, 'bbc'],
  // Date+slug, ignoring the section segment.
  [/^https?:\/\/cn\.nytimes\.com\/[^/]+\/(\d{8}\/[^/]+)/, 'nytimes']
];

const articleIdentity = (url: string): string | undefined => {
  for (const [pattern, source] of articleIdentityPatterns) {
    const match = url.match(pattern);

    if (match !== null) {
      return `${source}:${match[1]}`;
    }
  }

  return undefined;
};

const decoder = new GoogleDecoder();

let redis: RedisClientType;

const init = (client: RedisClientType) => {
  redis = client;
};

const gatherUrls = async () => {
  console.log('realtime gatherUrls() start');

  const expiry = getExpiry();

  for (const [key, source] of Object.entries(sources as { [key: string]: Source})) {
    redis.HSET('realtime:sources', key, JSON.stringify({ name: source.name, url: source.url }));

    const method = source.method;

    for (const xml of source.xmls) {
      let window: DOMWindow | null = null;

      try {
        const result = await fetchContent(xml.url, method) as Result;
        const content = fixXML(result.content);
        const dom = new JSDOM(content, { contentType: 'text/xml' });
        const selectors = xml.selectors;

        window = dom.window;

        const nodes = [...window.document.querySelectorAll(selectors.root)]
          .slice(0, xml.limit);

        for (const node of nodes) {
          const textContent = node.querySelector(selectors.url)?.textContent ?? null;

          if (textContent === null) {
            console.warn('realtime textContent === null', key, xml);
            continue;
          }

          try {
            const url = new URL(textContent);
            const pathname = url.pathname;

            // Google News links are redirects; pathnamePrefixes
            // apply to the decoded publisher URL below instead.
            if (url.hostname !== 'news.google.com' &&
                (pathname === '/' || xml.pathnamePrefixes.some(item => pathname.startsWith(item)) === false ||
                (xml.pathnameSuffixes !== undefined &&
                 xml.pathnameSuffixes.some(item => pathname.endsWith(item)) === false) ||
                (xml.pathnamePattern !== undefined &&
                 new RegExp(xml.pathnamePattern).test(pathname) === false))) {
              /* console.warn('realtime pathname mismatch', key, xml, url); */
              continue;
            }

            // Without a date selector the feed's own dates are
            // unusable (ctee sitemap publication_date has a
            // 12-hour clock and the month in the minute field),
            // so queue by first-seen time instead; the article
            // timestamp still comes from the article page.
            const date = selectors.date === undefined ?
              undefined :
              node.querySelector(selectors.date)?.textContent;

            if (selectors.date !== undefined && typeof date !== 'string') {
              console.warn("realtime typeof date !== 'string'", key, xml, url, node.outerHTML, date);
              continue;
            }

            const timestamp = date === undefined ?
              Date.now() / 1000 :
              Date.parse(date) / 1000;

            if (isNaN(timestamp) === true) {
              console.warn('realtime isNaN(timestamp) === true', key, xml, url, date);
              continue;
            }

            if (expiry > timestamp) {
              /* console.warn('realtime expiry > timestamp', key, xml, url, date); */
              continue;
            }

            let id;
            let title: string | undefined;

            if (url.hostname === 'news.google.com') {
              // Decoding costs two Google requests per article
              // and rate-limits hard; never decode the same
              // redirect link twice. Seen links expire with
              // articles in expireArticles().
              if (await redis.ZSCORE('realtime:gnews-seen', textContent) !== null) {
                continue;
              }

              const result = await decoder.decode(textContent);

              if (result.status === false) {
                console.warn('realtime google news decode status === false', key, xml, textContent);
                continue;
              }

              id = result.decoded_url;
              redis.ZADD('realtime:gnews-seen', { score: timestamp, value: textContent });

              const decoded = new URL(id);

              if (decoded.hostname !== new URL(source.url).hostname ||
                  decoded.pathname === '/' ||
                  xml.pathnamePrefixes.some(item => decoded.pathname.startsWith(item)) === false ||
                  (xml.pathnamePattern !== undefined &&
                   new RegExp(xml.pathnamePattern).test(decoded.pathname) === false)) {
                continue;
              }

              // chinatimes/ctee article pages are unreachable
              // from this host (Cloudflare challenge / browser
              // timeouts dominating each crawl round), so these
              // candidates carry the RSS title and crawlCandidates
              // ingests them without fetching the article page.
              // Google News titles end with "- <section> - <source>"
              // or "- <source>"; strip that suffix. Section names
              // are short (<= 4 chars in the feeds), so cap the
              // section segment: an unbounded [^-]* also matches
              // from a hyphen inside the title itself (e.g.
              // "上海-成都... - 中時新聞網" became "上海", and
              // "美軍出動F-35... - 上報Up Media" became "美軍出動F").
              title = node.querySelector(selectors.title)?.textContent
                ?.replace(/\s*-\s*[^-]{1,6}-\s*(中時新聞網|工商時報|上報Up Media|上報)$/, '')
                .replace(/\s*-\s*(中時新聞網|工商時報|上報Up Media|上報)$/, '');

              if (title === undefined || title === '') {
                continue;
              }
            } else {
              id = textContent;
            }

            if (await redis.EXISTS(`realtime:article:${id}`) > 0 ||
                await redis.HEXISTS('realtime:candidates', id) > 0) {
              continue;
            }

            const map: { source: string, timestamp: number, title?: string } = {
              source: key,
              timestamp,
              title
            };

            redis.HSET('realtime:candidates', id, JSON.stringify(map));
          } catch (e) {
            console.warn('realtime', e, key, xml, textContent);
          }
        }
      } catch (e) {
        console.warn('realtime', e, key, xml);
      } finally {
        window?.close();
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  console.log('realtime gatherUrls() end');
};

const crawlCandidates = async () => {
  console.log('realtime crawlCandidates() start');

  const targets = [];
  const candidates = await redis.HGETALL('realtime:candidates');
  const expiry = getExpiry();

  for (const [url, json] of Object.entries(candidates)) {
    const map = JSON.parse(json);

    if (map.timestamp < expiry) {
      redis.HDEL('realtime:candidates', url);
      continue;
    }

    map.url = url;
    targets.push(map);
  }

  targets.sort((a, b) => b.timestamp - a.timestamp);

  const articles = new Map();

  for (const map of targets.slice(0, 100)) {
    const url = map.url;
    const key: keyof typeof sources = map.source;
    const source: Source = sources[key];

    let window: DOMWindow | null = null;

    try {
      // Candidates with a title came from Google News RSS and
      // their article pages are unreachable; ingest from the
      // feed metadata (no image/description) instead of fetching.
      const result = map.title !== undefined
        ? { url, content: `<meta property="og:title" content="${map.title.replace(/"/g, '&quot;')}">` }
        : await fetchContent(url, source.method) as Result;
      const content = fixHTML(result.content);
      const dom = new JSDOM(content);

      window = dom.window;

      const document = window.document;

      const jsonLd = (() => {
        for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
          try {
            const result = JSON.parse(fixJsonLd(script.textContent as string));

            const arr = (() => {
              if (Array.isArray(result) === true) {
                return result;
              }

              if (result['@graph'] !== undefined) {
                return result['@graph'];
              }

              return [result];
            })();

            for (const item of arr) {
              if (item['@type'] === 'NewsArticle') {
                return item;
              }
            }
          } catch (e) {
            console.warn('realtime', e, url, map);
          }
        }

        return {};
      })();

      const date =
        jsonLd.datePublished ??
        document.querySelector('meta[itemprop="datePublished"], meta[property="article:published_time"], meta[name="pubdate"], meta[name="date"]')?.getAttribute('content') ??
        undefined;

      const now = Date.now() / 1000;

      const timestamp = (() => {
        if (date === undefined) {
          return map.timestamp;
        }

        let timestamp = Date.parse(date);

        if (isNaN(timestamp) === true) {
          return map.timestamp;
        }

        timestamp /= 1000;

        const timeOffset = source.timeOffset;

        if (timeOffset !== undefined) {
          timestamp += timeOffset;
        }

        if (timestamp > now ||
            timestamp < expiry) {
          return map.timestamp;
        }

        return timestamp;
      })();

      if (timestamp > now) {
        console.warn('realtime timestamp > now', url, map, date);
        redis.HDEL('realtime:candidates', url);
        continue;
      }

      const title =
        jsonLd.headline ??
        document.querySelector('meta[property="og:title"]')?.getAttribute('content') ??
        undefined;

      if (title === undefined) {
        console.warn('realtime title === undefined', url, map, jsonLd, content);
        redis.HDEL('realtime:candidates', url);
        continue;
      }

      if (title === '') {
        console.warn("realtime title === ''", url, map);
        redis.HDEL('realtime:candidates', url);
        continue;
      }

      // LTN serves a 200 error page (og:title "網址錯誤 - 自由娛樂")
      // for article URLs that are in the RSS feed before the
      // article itself is published. Dropping the candidate
      // lets gatherUrls re-queue it next round, by which time
      // the real article is usually live.
      if (/^網址錯誤(\s*-.*)?$/.test(title) === true) {
        console.warn('realtime error page title', url, map, title);
        redis.HDEL('realtime:candidates', url);
        continue;
      }

      const image =
        document.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
        jsonLd.thumbnailUrl ||
        jsonLd.image?.url ||
        undefined;

      const description =
        document.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
        jsonLd.description ||
        undefined;

      const section =
        (typeof jsonLd.articleSection === 'string' ? jsonLd.articleSection : undefined) ??
        document.querySelector('meta[property="article:section"]')?.getAttribute('content') ??
        undefined;

      const articleCategories = classifyAll(key, result.url, title, section, description);

      const cleanTitle = cleanString(title);
      const cleanDescription = typeof description === 'string' ? cleanString(description) : description;

      const article = {
        timestamp,
        url: result.url,
        title,
        source: key,
        categories: articleCategories,
        section,
        image,
        description,
        cleanTitle,
        cleanDescription
      };

      articles.set(url, article);
      redis.SET(`realtime:article:${url}`, JSON.stringify(article));

      const urls = await redis.ZRANGE('realtime:pages', timestamp - 180, timestamp + 180, { BY: 'SCORE' });

      const identity = articleIdentity(result.url) ?? articleIdentity(url);

      let slot = 'pages';

      if (identity !== undefined) {
        // Identity is an exact article-ID match, so scan a wider
        // window than the ±180s title check below: cross-site
        // syndication can lag minutes (2026-12-24: udn 19:01:50 vs
        // money.udn 19:10:11, 501s apart, same udn:9961027, both
        // landed in pages). URL strings only, no article JSON load.
        const wide = await redis.ZRANGE('realtime:pages', timestamp - 86400, timestamp + 86400, { BY: 'SCORE' });
        const dup = wide.find(base => base !== url && articleIdentity(base) === identity);

        if (dup !== undefined) {
          console.warn('realtime dup', url, dup, timestamp, key, image);
          slot = 'dups';
        }
      }

      for (const base of slot === 'dups' ? [] : urls) {
        let article = articles.get(base);

        if (article === undefined) {
          article = JSON.parse(await redis.GET(`realtime:article:${base}`) as string);
          article.cleanTitle = cleanString(article.title);
          const description = article.description;
          article.cleanDescription = typeof description === 'string' ? cleanString(description) : undefined;
          articles.set(base, article);
        }

        const baseIdentity = articleIdentity(article.url ?? base) ?? articleIdentity(base);

        if (identity !== undefined && identity === baseIdentity) {
          console.warn('realtime dup', url, base, article, timestamp, key, image);
          slot = 'dups';
          break;
        }

        if (article.cleanTitle === cleanTitle) {
          const cleanDescription2 = article.cleanDescription;

          if (cleanDescription === cleanDescription2 ||
              (typeof cleanDescription === 'string' && typeof cleanDescription2 === 'string' &&
               (cleanDescription.startsWith(cleanDescription2) === true ||
                cleanDescription2.startsWith(cleanDescription) === true))) {
            console.warn('realtime dup', url, base, article, timestamp, key, image);
            slot = 'dups';
            break;
          }
        }
      }

      redis.ZADD(`realtime:${slot}`, {
        score: timestamp,
        value: url
      });

      if (slot === 'pages') {
        for (const category of articleCategories) {
          redis.ZADD(`realtime:pages:${category}`, {
            score: timestamp,
            value: url
          });
        }
      }

      // Google News entries have no image/description. Enrich
      // via link-preview APIs with fallback (verified
      // 2026-12-28): Exabase (20k/month free, EXABASE_API_KEY)
      // scrapes chinatimes/upmedia but not ctee; LinkPeek
      // (100/day free, LINKPEEK_API_KEY) and opengraph.to
      // (free, no key, 10 req/hour/IP) scrape ctee past
      // Cloudflare; ScrapingAnt (10k credits/month free,
      // SCRAPINGANT_API_KEY) returns the article HTML itself.
      // ctee tries ScrapingAnt, LinkPeek, then opengraph.to;
      // the others try Exabase, LinkPeek, opengraph.to, then
      // ScrapingAnt. opengraph.to request times are tracked
      // in Redis to stay under its limit; whatever still
      // fails stays plain.
      if (slot === 'pages' && map.title !== undefined) {
        const enrich = async (description?: string | null, image?: string) => {
          if (description === null || (typeof description === 'string' && description.trim() === '')) {
            description = undefined;
          }

          if (image !== undefined && image.trim() === '') {
            image = undefined;
          }

          if (description !== undefined || image !== undefined) {
            article.description = description ?? undefined;
            article.image = image;
            article.cleanDescription = typeof description === 'string' ?
              cleanString(description) : undefined;
            redis.SET(`realtime:article:${url}`, JSON.stringify(article));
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

          redis.ZADD('realtime:og-requests', { score: Date.now() / 1000, value: url });

          const response = await fetch(
            `https://www.opengraph.to/api/v1/og?url=${encodeURIComponent(url)}`,
            { signal: AbortSignal.timeout(10000) }
          );

          if (response.ok === false) {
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
          new URL(url).hostname.endsWith('ctee.com.tw') === true ?
          [['scrapingant', viaScrapingAnt], ['linkpeek', viaLinkPeek],
           ['opengraph', viaOpenGraph]] :
          [['exabase', viaExabase], ['linkpeek', viaLinkPeek],
           ['opengraph', viaOpenGraph], ['scrapingant', viaScrapingAnt]];

        for (const [name, provider] of providers) {
          try {
            if (await provider() === true) {
              console.log('realtime og enrich', name, url);
              break;
            }
          } catch (e) {
            console.warn('realtime og enrich', name, e, url);
          }
        }
      }

      redis.HDEL('realtime:candidates', url);
    } catch (e) {
      console.warn('realtime', e, url, map);
    } finally {
      window?.close();
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  };

  console.log('realtime crawlCandidates() end');
};

const expireArticles = async () => {
  console.log('realtime expireArticles() start');

  const expiry = getExpiry();

  const promises = [];

  for (const slot of ['pages', 'dups', ...categories.map(category => `pages:${category}`)]) {
    const key = `realtime:${slot}`;
    const urls = await redis.ZRANGE(key, '-inf', expiry, { BY: 'SCORE' });

    for (const url of urls) {
      promises.push(redis.ZREM(key, url));
      promises.push(redis.DEL(`realtime:article:${url}`));
    }
  }

  promises.push(redis.ZREMRANGEBYSCORE('realtime:gnews-seen', '-inf', expiry));

  await Promise.all(promises);

  console.log('realtime expireArticles() end');
};

export default {
  init,
  gatherUrls,
  crawlCandidates,
  expireArticles
};

