import { createClient } from 'redis';
import ignoreImagesJson from './ignoreImages.json';
import titleEndingsJson from './titleEndings.json';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import Ad from '../../../components/ad';
import Time from './time';
import Img from './img';
import Client from './client';

const ignoreImages = new Set<string>(ignoreImagesJson);
const titleEndings = new Map<string, string[]>(Object.entries(titleEndingsJson));

// One shared Redis connection for the whole process. The previous
// per-render connect/disconnect leaked the connection whenever
// notFound() threw before disconnect() ran. globalThis keeps a
// single client across module reloads in dev.
type RedisClient = ReturnType<typeof createClient>;

const globalForRedis = globalThis as typeof globalThis & {
  redis?: Promise<RedisClient>
};

const getRedis = (): Promise<RedisClient> => {
  if (globalForRedis.redis === undefined) {
    const client = createClient({
      url: 'redis://redis'
    });

    client.on('error', error => {
      console.error('Redis client error', error);
    });

    globalForRedis.redis = client.connect().catch(error => {
      globalForRedis.redis = undefined;
      throw error;
    });
  }

  return globalForRedis.redis;
};

const categories = [
  { slug: 'finance', name: '財經' },
  { slug: 'politics', name: '政治' },
  { slug: 'society', name: '社會' },
  { slug: 'local', name: '地方' },
  { slug: 'world', name: '國際' },
  { slug: 'entertainment', name: '娛樂' },
  { slug: 'sports', name: '體育' },
  { slug: 'life', name: '生活' },
  { slug: 'ai', name: 'AI' },
  { slug: 'weather', name: '氣象' },
  { slug: 'military', name: '軍事' },
  { slug: 'property', name: '房產' },
  { slug: 'health', name: '健康' },
  { slug: 'travel', name: '旅遊' }
];

// Shared by <title> and <h1>. Latin-script category names get spaces
// at the Chinese/English boundary: 台灣 AI 即時新聞.
const pageTitle = (category: { slug: string, name: string } | undefined): string => {
  if (category === undefined) {
    return '台灣即時新聞';
  }

  return /[A-Za-z]/.test(category.name) === true
    ? `台灣 ${category.name} 即時新聞`
    : `台灣${category.name}即時新聞`;
};

const parseParams = (
  param: string[] | undefined
): { category: { slug: string, name: string } | undefined, page: number } => {
  if (param === undefined || param.length === 0) {
    return { category: undefined, page: 1 };
  }

  if (param.length === 1 && /^[1-9]\d*$/.test(param[0]) === true) {
    return { category: undefined, page: parseInt(param[0]) };
  }

  const category = categories.find(item => item.slug === param[0]);

  if (category !== undefined &&
      (param.length === 1 ||
       (param.length === 2 && /^[1-9]\d*$/.test(param[1]) === true))) {
    return {
      category,
      page: param.length === 1 ? 1 : parseInt(param[1])
    };
  }

  notFound();
};

export async function generateMetadata(
  props: { params: Promise<{ page?: string[] }> }
): Promise<Metadata> {
  const { category } = parseParams((await props.params).page);

  return {
    title: pageTitle(category)
  };
}

const size = 100;

const adIds = new Map<number, number>([
  [5, 7934092655],
  [10, 6212292798],
  [15, 2864596784],
  [20, 7949280793],
  [25, 1785085884],
  [30, 3519081194],
  [35, 3611704267],
  [40, 9426013990],
  [45, 1131345730],
  [50, 1902747194],
  [55, 6572909528],
  [60, 3379480393],
  [65, 3420132577],
  [70, 4856213595],
  [75, 7167805897],
  [80, 6332946798],
  [85, 6371229973],
  [90, 7809679994],
  [95, 3565937386],
  [100, 8820361999]
]);

const adClasses = 'max-w-[1200px] mx-auto';

export default async function Page(props: { params: Promise<{ page?: string[] }> }) {
  const params = await props.params;
  const { category, page } = parseParams(params.page);
  const basePath = category === undefined ? '/realtime' : `/realtime/${category.slug}`;
  const pagesKey = category === undefined ? 'realtime:pages' : `realtime:pages:${category.slug}`;
  const redis = await getRedis();

  const [sources, num] = await Promise.all([
    new Promise<Map<string, { url: string, name: string }>>(async (resolve) => {
      const map = new Map();

      for (const [key, json] of Object.entries(await redis.HGETALL('realtime:sources'))) {
        map.set(key, JSON.parse(json));
      }

      resolve(map);
    }),
    new Promise<number>(async resolve => {
      resolve(Math.max(1, Math.ceil((await redis.ZCARD(pagesKey)) / size)));
    })
  ]);

  if (page > num) {
    notFound();
  }

  const pages = (() => {
    const pages = [];

    let base = page;

    const temp = num - 5;

    if(base > temp) {
      base = temp;
    }

    if(base < 5) {
      base = 5;
    }

    const start = base - 4;

    let end = base + 5;

    if(end > num) {
      end = num;
    }

    for (let i = start; i <= end; ++i) {
      pages.push(i);
    }

    return pages;
  })();

  const start = (page - 1) * size;
  const stop = page * size - 1;
  const urls = await redis.ZRANGE(pagesKey, start, stop, { REV: true });
  const articles = [];

  const cleanTitle = (source: string, title: string) => {
    const endings = titleEndings.get(source);

    if (endings === undefined) {
      return title;
    }

    for (const ending of endings) {
      if (title.endsWith(ending) === true) {
        return title.substring(0, title.length - ending.length);
      }
    }

    return title;
  };

  const jsons = urls.length === 0
    ? []
    : await redis.MGET(urls.map(url => `realtime:article:${url}`));

  for (const [index, url] of urls.entries()) {
    const json = jsons[index];

    // Article expired between ZRANGE and MGET; skip it instead of
    // throwing on JSON.parse(null).
    if (json === null) {
      continue;
    }

    const article = JSON.parse(json);
    const image = article.image;
    const source = article.source;

    ignoreImages.has(image) === true &&
      delete article.image;

    article.title = cleanTitle(source, article.title);
    article.source = sources.get(source);

    if (article.url === undefined) {
      article.url = url;
    }

    articles.push(article);
  }

  const chunks = [];
  const articleCount = articles.length;

  for (let i = 0; i < articleCount; i += 5) {
    chunks.push(articles.slice(i, i + 5));
  }

  return (
    <div className="max-w-7xl mx-auto">
      <header className="m-3 *:inline-block">
        <h1 className="mb-1 text-3xl font-bold"><Link href={basePath} className="">{pageTitle(category)}</Link></h1>
        <p className="mx-3 align-center">{`這是第 ${page} 頁，共 ${num} 頁`}</p>
      </header>
      <nav className="mx-3 -mt-3 -mb-1">
        {/* p-1 below sm: 15 items must fit 2 lines at 393px wide;
            footer pagination deliberately keeps p-1.5. */}
        <ol className="text-xl [&>li]:inline-block [&>li>a]:block [&>li>a]:p-1 sm:[&>li>a]:p-1.5">
          <li className={category === undefined ? '[&>a]:text-red-600 [&>a]:font-bold' : ''}><Link href="/realtime">全部</Link></li>
          {categories.map(item =>
            <li key={item.slug} className={category?.slug === item.slug ? '[&>a]:text-red-600 [&>a]:font-bold' : ''}><Link href={`/realtime/${item.slug}`}>{item.name}</Link></li>)}
        </ol>
      </nav>
      <main>
        {chunks.map((chunk, chunkIndex) => {
          const adIndex = (chunkIndex + 1) * 5;
          const adId = adIndex <= articleCount ? adIds.get(adIndex) : undefined;
          return <div key={chunkIndex} className="xl:flex xl:not-first:-mt-3">
            <div className="flex-1 min-w-0">
              {chunk.map(({ url, timestamp, title, source, image, description }, index) =>
                <a key={index} href={url} target="_blank">
                  <article className="bg-white dark:bg-[#0d1117] m-3 p-4 border rounded-sm shadow-custom">
                    <p>
                      <span>{source.name}</span>
                      <Time timestamp={timestamp} />
                    </p>
                    <h2 className="text-xl font-bold mt-1 mb-2 text-[#1a0dab] dark:text-[#f0f6fc] scroll-mt-14">{title}</h2>
                    {image !== undefined &&
                      <Img src={image} alt={title} />}
                    {description !== undefined &&
                      <p>{description}</p>}
                  </article>
                </a>)}
            </div>
            {adId !== undefined &&
              <aside className="xl:w-80 xl:shrink-0">
                <div className="xl:sticky xl:top-0 xl:pb-3">
                  <Ad id={adId} classes={adClasses} />
                </div>
              </aside>}
          </div>
        })}
      </main>
      <footer className="m-3">
        <ol className="text-xl [&>li]:inline-block [&>li>a]:block [&>li>a]:p-1.5">
          {page !== 1 && <>
            <li><Link href={basePath}>第一頁</Link></li>
            <li><Link href={page - 1 === 1 ? basePath : `${basePath}/${page - 1}`}>上一頁</Link></li></>}
          {pages.map((num, index) =>
            <li key={index} className={page === num ? 'lg:[&>a]:text-red-600' : 'hidden! lg:inline-block!'}><Link href={num === 1 ? basePath : `${basePath}/${num}`}>{num}</Link></li>)}
          {page !== num && <>
            <li><Link href={`${basePath}/${page + 1}`} prefetch={true}>下一頁</Link></li>
            <li><Link href={`${basePath}/${num}`}>最後頁</Link></li></>}
        </ol>
      </footer>
      <Client page={page} lastUrl={urls.at(-1) as string} />
    </div>
  );
};

export async function generateStaticParams() {
  return [];
}

export const dynamicParams = true;

export const revalidate = 180;

