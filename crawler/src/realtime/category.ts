// Category classification for realtime articles.
//
// Eight primary categories: seven decided 2026-12-23, plus local
// 地方 split out of society 2026-12-24 (audit4: ~34% of the society
// sample was local politics/general local news):
//   finance 財經, politics 政治, society 社會, local 地方,
//   world 國際, entertainment 娛樂, sports 體育, life 生活
// Plus topic labels as second labels (ai 2026-12-24; weather 氣象,
// military 軍事, property 房產, health 健康, travel 旅遊 same day):
// an article keeps its primary category and additionally joins each
// topic page whose keywords match its title or description.
// classify() returns the primary category only; classifyAll() returns
// primary + topic labels.
//
// Signal priority:
//   1. Whole-site finance sources (money-udn, ctee, ettoday finance),
//      except money.udn.com cate 5648 （熱門話題， mixed syndicated
//      content), which falls through to section/keywords.
//   2. URL path section, per source (mapping must be per-source: the same
//      segment means different things on different sites).
//   3. JSON-LD articleSection / meta article:section, when the crawler
//      captured it (most sources publish one; verified 2026-12-23).
//   4. Title keywords, for sources with no URL signal and unknown IDs.
// Returns undefined when nothing matches; such articles stay in the main
// list only.
//
// Sampling 1,000 articles on 2026-12-23: 81.3% classify by URL/source
// alone. The udn cate IDs below were verified against each article's
// JSON-LD articleSection, not inferred from titles.

export type Category =
  'finance' | 'politics' | 'society' | 'local' | 'world' |
  'entertainment' | 'sports' | 'life' | 'ai' |
  'weather' | 'military' | 'property' | 'health' | 'travel';

// All category pages, primary categories plus topic labels. Used for
// expiry cleanup of realtime:pages:{category} sets.
export const categories: Category[] = [
  'finance', 'politics', 'society', 'local', 'world',
  'entertainment', 'sports', 'life', 'ai',
  'weather', 'military', 'property', 'health', 'travel'
];

// udn.com/news/story/{cateId}/... — verified 2026-12-23 via articleSection.
// New IDs appear over time; unknown IDs fall through to section/keywords.
const udnCate: { [id: string]: Category } = {
  // 生活
  '7266': 'life', '7270': 'life', '7269': 'life', '7272': 'life',
  '7268': 'life', '120911': 'life', '120912': 'life', // Oops
  '6928': 'life', '6898': 'life', '6885': 'life', // 文教
  // 地方
  '7323': 'local', '7324': 'local', '7328': 'local',
  '7326': 'local', '7327': 'local', '7325': 'local',
  // 社會
  '125099': 'society', '7321': 'society', '7320': 'society',
  '7315': 'society', '124490': 'society',
  // 要聞 -> 政治
  '6656': 'politics', '125082': 'politics', '7314': 'politics',
  '10930': 'politics',
  // 全球 / 兩岸 -> 國際
  '6811': 'world', '6812': 'world', '6810': 'world', '6813': 'world',
  '6809': 'world', '124061': 'world',
  '7331': 'world', '7335': 'world', '7333': 'world',
  // 股市 / 產經 -> 財經
  '7251': 'finance', '12806': 'finance',
  '7241': 'finance', '7239': 'finance', '7238': 'finance',
  '7240': 'finance', '121591': 'finance',
  // 運動
  '7001': 'sports', '7005': 'sports', '7003': 'sports',
  // Verified 2026-12-24 from backfill unknown-code log, via each
  // article's articleSection (see README table):
  // 股市 / 產經 -> 財經
  '7252': 'finance', '7255': 'finance', '10103': 'finance',
  '123006': 'finance', '7243': 'finance', '6644': 'finance',
  // 全球 / 兩岸 -> 國際
  '7332': 'world', '125066': 'world', '125094': 'world',
  '124068': 'world', '7225': 'world',
  // 運動
  '6999': 'sports', '7002': 'sports', '122629': 'sports',
  '7227': 'sports',
  // 社會
  '7317': 'society', '124127': 'society', '6639': 'society',
  // 生活 / 文教 / Oops
  '7470': 'life', '6649': 'life', '124378': 'life', '121484': 'life',
  '6929': 'life', '6904': 'life', '6925': 'life', '6939': 'life',
  '120910': 'life', '120914': 'life', '120915': 'life',
  // 要聞 -> 政治
  '125092': 'politics', '125096': 'politics'
  // 評論 (123296, 7340, 7339, 7338, 11091): deliberately unmapped,
  // keyword fallback decides; see udnOpinionCate below.
};

// udn 評論 (opinion) cate IDs, verified 2026-12-24. Deliberately
// unmapped like chinatimes opinion columns: content spans politics
// and other topics, so title keywords decide. Listed only to keep
// them out of the unknown-code log.
const udnOpinionCate = new Set([
  '123296', '7340', '7339', '7338', '11091'
]);

// chinatimes.com/...-{code} slug suffix, e.g. -260407.
const chinatimesCode: { [code: string]: Category } = {
  '260407': 'politics', // 政治
  '260417': 'politics', // 軍聞
  '260410': 'finance',  // 財經
  '260404': 'entertainment',
  '260402': 'society',
  '260421': 'local',  // 地方
  '260405': 'life',
  '260408': 'world',    // 國際
  '260409': 'world',    // 兩岸
  '260403': 'sports',
  '260418': 'life',  // 健康 (verified 2026-12-24)
  '260812': 'life',  // 歷史 (verified 2026-12-24)
  '260412': 'finance' // 科技 (verified 2026-12-24)
  // 2621xx 言論: deliberately unmapped, keyword fallback decides.
};

// cna.com.tw/news/{code}/...
const cnaCode: { [code: string]: Category } = {
  afe: 'finance',
  aipl: 'politics',
  asoc: 'society',
  aloc: 'local', // 地方
  aopl: 'world',
  acn: 'world',    // 兩岸
  amov: 'entertainment',
  aspt: 'sports',
  ahel: 'life',
  acul: 'life',
  ait: 'finance' // 科技 (verified 2026-12-24)
};

const sectionName: { [name: string]: Category } = {
  politics: 'politics', society: 'society', local: 'local',
  world: 'world', international: 'world', china: 'world',
  global: 'world',
  money: 'finance', finance: 'finance', business: 'finance',
  property: 'finance',
  entertainment: 'entertainment', ent: 'entertainment',
  sports: 'sports', sport: 'sports',
  life: 'life', lifestyle: 'life', health: 'life', cars: 'life',
  travel: 'life', gadget: 'life', tech: 'finance', // tech/novelty: 2026-12-24 audit (Anthropic is not life; novelty unmapped)
  culture: 'life', art: 'life'
};

// JSON-LD articleSection values seen across sources (2026-12-23).
const articleSection: { [name: string]: Category } = {
  '政治': 'politics', '要聞': 'politics', '軍事': 'politics',
  '財經': 'finance', '產經': 'finance', '股市': 'finance',
  '產業': 'finance', '證券': 'finance', '金融': 'finance',
  '房產': 'finance', '科技': 'finance',
  '社會': 'society', '地方': 'local',
  '國際': 'world', '全球': 'world', '兩岸': 'world',
  '娛樂': 'entertainment', '娛樂時尚': 'entertainment',
  '影劇': 'entertainment',
  '體育': 'sports', '運動': 'sports',
  '生活': 'life', '健康': 'life', '文教': 'life', '旅遊': 'life',
  '汽車': 'life', '文化': 'life', '時尚': 'life', 'Oops': 'life',
  '品味': 'life'
};

// Local-politics title words (2026-12-24 audit4 society/local
// split): elected local offices and local government. Shared by
// the keyword fallback and the classify() override so they cannot
// drift. 議長/副議長 deliberately absent: council-speaker stories
// are politics (override below).
const localPoliticsTitle =
  /市長|縣長|縣市首長|議員|市議會|縣議會|鄉鎮市長|鄉長|鎮長|區長|里長|村長|鄉鎮市民代表|鄉鎮市代表|市政府|縣政府|市府|縣府|鄉公所|鎮公所|區公所|地方政府/;

const keywords: [Category, RegExp][] = [
  ['sports', /棒球|籃球|足球|網球|羽球|桌球|高爾夫|奧運|亞運|世足|中職|職棒|TPBL|NBA|MLB|選手|球員|(?<!整理)教練|聯賽|冠軍賽|(?<!免死)(?<!順.{0,3})金牌|馬拉松/],
  ['entertainment', /藝人|歌手|演員|偶像|女團|男團|演唱會|專輯|電影|影集|戲劇|綜藝|票房|金曲獎|金馬獎|金馬影展|金鐘獎|緋聞|戀情|離婚|結婚|懷孕|粉絲|應援|見面會|寫真|直播主/],
  ['finance', /油價|金融|美股|台股|股市|股價|漲停|跌停|外資|投信|自營商|台積電|聯準會|升息|降息|利率|匯率|新台幣|美元|日圓|房價|房市|房貸|信貸|存款|ETF|基金|債券|期貨|營收|財報|獲利|股東|上市|上櫃|金管會|央行|通膨|GDP|出口|進口|關稅|晶片|半導體|(?<!無法被\s?)(?<!不會被\s?)(?<!不能被\s?)(?<!難以被\s?)(?<![A-Za-z])AI(?![A-Za-z])|輝達|蘋果|特斯拉/],
  ['politics', /總統|副總統|行政院|立法院|立委|議員|市長|縣長|選舉|罷免|公投|政黨|民進黨|國民黨|民眾黨|藍白|綠營|藍營|內閣|部長|國防|軍購|共機|共軍|機艦|海鯤|航艦|聯勇|海測|國軍|授階|兩岸|陸委會|外交|憲法|修法|法案|議長|副議長|黨團|候選人|民調/],
  ['world', /美國|中國|日本|韓國(?!瑜)|俄羅斯|烏克蘭|以色列|歐盟|英國|法國|德國|印度|川普|拜登|習近平|普丁|戰爭|飛彈|核武|聯合國|世衛|WHO|地震.*(日本|印尼|土耳其|菲律賓)/],
  ['society', /車禍|火災|命案|殺人|兇嫌|嫌犯|警方|警察|檢方|法院|判決|羈押|交保|起訴|詐騙|毒品|酒駕|墜樓|溺水|失蹤|救援|消防|颱風|豪雨|淹水|土石流|停電|爆炸|倒塌|弊案|貪汙|受賄|性侵|家暴|虐童|工安|職災/],
  // Local-politics offices; after politics/society so national and
  // strong-society titles win the fallback, and the classify()
  // override below re-routes society/politics primaries. 市長/縣長/
  // 議員 also sit in the politics pattern above (hit first, then
  // the override decides local vs politics).
  ['local', localPoliticsTitle],
  ['life', /天氣|氣溫|冷氣團|寒流|下雨|彩券|樂透|今彩|威力彩|大樂透|刮刮樂|健康|醫師|醫院|疫苗|流感|新冠|癌症|飲食|美食|餐廳|旅遊|景點|飯店|機票|高鐵|台鐵|捷運|公車|油價|電價|水費|學測|指考|大學|學校|教育|寵物|貓|狗|星座|運勢|節慶|春節|聖誕|跨年/]
];

// Category codes seen on money.udn.com as of 2026-12-23. Whole-site
// finance hides new sections (5648 熱門話題 was one), so unknown codes
// are logged for later review instead of silently becoming finance.
const moneyUdnCate = new Set([
  '5599', '5601', '5603', '5607', '5612', '5613', '5616', '5618',
  '5621', '5636', '5637', '5648', '5710', '6721', '7307', '7843',
  '10869', '11074', '11112', '12040', '12987',
  '122328', '123398', '123828',
  // Verified 2026-12-24 from backfill unknown-code log (section names
  // in README table). 商情/專題/活動/OFF學 stay finance under the
  // whole-site rule; 品味 codes are in moneyUdnTasteCate below.
  '122331', '11113', '5739', '124067', '122979', '11994',
  '6710', '10871', '122376', '5629', '5628', '10511',
  '122381', '5944', '5638', '6092', '5640', '11800',
  '6722', '5723', '11799', '5635', '12509', '123882',
  '122377', '122375', '124480', '12276', '5721', '5735',
  '123397', '124921', '5604', '11162', '5720', '5722',
  '5639', '123057', '123060', '123058', '5930', '5724',
  '124512', '120601', '8543', '10664', '5676', '122332',
  '122337', '5950', '123669', '125086', '124316', '120769',
  '123790', '123668', '125079', '11038', '125098',
  // 10860 商情 (verified 2026-12-24; missed in the batch above,
  // surfaced again in the next backfill log). Stays finance.
  '10860'
]);

// money.udn.com 品味 (lifestyle) cate IDs, verified 2026-12-24:
// fashion/food/arts content, not finance. Like 5648 熱門話題 they
// bypass whole-site finance and classify via articleSection
// （品味 -> life) / keywords.
const moneyUdnTasteCate = new Set([
  '123057', '123060', '123058', '123669', '123668'
]);

// money.udn.com cate IDs that bypass whole-site finance (2026-12-24
// audit): 5648 熱門話題 and 品味 above, plus 5599 國際 / 7307 國內 /
// 5603 兩岸, whose content is often pure international/domestic
// politics. They classify via articleSection/keywords instead.
const moneyUdnBypassCate = new Set([
  '5648', '5599', '7307', '5603', ...moneyUdnTasteCate
]);

// Log each unknown category code once per process, so new sections
// surface in crawler logs without spamming per article. Grep for
// "unknown category code" to audit; add verified codes to the tables.
const loggedUnknownCodes = new Set<string>();

const logUnknownCode = (source: string, code: string, url: string) => {
  const key = `${source}:${code}`;

  if (loggedUnknownCodes.has(key) === false) {
    loggedUnknownCodes.add(key);
    console.log(`unknown category code: source=${source} code=${code} url=${url}`);
  }
};

const byKeywords = (title: string): Category | undefined => {
  for (const [category, pattern] of keywords) {
    if (pattern.test(title) === true) {
      return category;
    }
  }

  return undefined;
};

const classifyPrimary = (
  source: string,
  url: string,
  title: string,
  section?: string
): Category | undefined => {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return byKeywords(title);
  }

  const host = parsed.hostname;
  const segments = parsed.pathname.split('/').filter(segment => segment !== '');

  // Whole-site finance / world sources. Exception: money.udn.com
  // /money/story/5648/... is 熱門話題 (mixed syndicated life/health/
  // society content, verified 2026-12-23; no public cate page), so it
  // falls through to articleSection/keywords instead of finance.
  const isMoneyUdnHotTopic =
    host === 'money.udn.com' &&
    segments[0] === 'money' && segments[1] === 'story' &&
    moneyUdnBypassCate.has(segments[2]);

  if (isMoneyUdnHotTopic === false &&
      (source === 'money-udn' || source === 'ctee' ||
       host === 'money.udn.com' || host === 'www.ctee.com.tw' ||
       host === 'finance.ettoday.net')) {
    if (host === 'money.udn.com' &&
        segments[0] === 'money' && segments[1] === 'story' &&
        moneyUdnCate.has(segments[2]) === false) {
      logUnknownCode('money-udn', segments[2], url);
    }

    return 'finance';
  }

  if (source === 'nytimes' || source === 'bbc') {
    return 'world';
  }

  // URL path signals, per source.
  if (host === 'udn.com' && segments[0] === 'news' && segments[1] === 'story') {
    const category = udnCate[segments[2]];

    if (category !== undefined) {
      return category;
    }

    if (udnOpinionCate.has(segments[2]) === false) {
      logUnknownCode('udn', segments[2], url);
    }
  } else if (host.endsWith('chinatimes.com') === true) {
    const match = parsed.pathname.match(/-(\d{6})\d*$/);
    const category = match === null ? undefined : chinatimesCode[match[1]];

    if (category !== undefined) {
      return category;
    }

    // 2621xx/2623xx are opinion columns, deliberately unmapped.
    if (match !== null &&
        match[1].startsWith('2621') === false &&
        match[1].startsWith('2623') === false) {
      logUnknownCode('chinatimes', match[1], url);
    }
  } else if (host.endsWith('cna.com.tw') === true && segments[0] === 'news') {
    const category = cnaCode[segments[1]];

    if (category !== undefined) {
      return category;
    }

    logUnknownCode('cna', segments[1], url);
  } else if (host.endsWith('ltn.com.tw') === true) {
    if (host.startsWith('ent.') === true) {
      return 'entertainment';
    }

    if (host.startsWith('sports.') === true) {
      return 'sports';
    }

    if (host.startsWith('art.') === true) {
      return 'life';
    }

    // def.ltn.com.tw （軍武） is not whole-site politics (2026-12-24
    // audit: foreign military stories are world). Fall through to
    // articleSection/keywords: 共機/國軍/授階 -> politics via
    // keywords, foreign forces -> world.

    const category = sectionName[segments[1]];

    if (category !== undefined) {
      return category;
    }
  } else if (host === 'www.upmedia.mg') {
    // /tw/focus/politics/..., /tw/international/..., /tw/lifestyle/...
    const category = sectionName[segments[2]] ?? sectionName[segments[1]];

    if (category !== undefined) {
      return category;
    }
  } else if (host.endsWith('mirrormedia.mg') === true) {
    // Slug desk codes: ent/fin/bus carry meaning; edi does not.
    const match = parsed.pathname.match(/-(?:\d+)?(ent|fin|bus)(?:-|\d)/); // fin004 slug form, 2026-12-24 audit

    if (match !== null) {
      return match[1] === 'ent' ? 'entertainment' : 'finance';
    }
  } else if (source === 'tvbs' || source === 'nextapple') {
    const category = sectionName[segments[0]];

    if (category !== undefined) {
      return category;
    }
  }

  // JSON-LD articleSection, when captured.
  if (section !== undefined) {
    if (section === '政治社會') {
      // Mirror Media desk name spans both; let keywords split it.
      return byKeywords(title) ?? 'society';
    }

    const category = articleSection[section];

    if (category !== undefined) {
      return category;
    }
  }

  return byKeywords(title);
};

// Society/local-primary council-speaker election stories are
// politics (2026-12-24 audit: ltn society / cna aloc / udn local
// codes carry 議長選舉 into society; audit4 split moved those
// codes to local, so both primaries trigger). Keyword override of
// the URL signal, deliberately narrow: 議長/副議長/議會龍頭 in the
// title only (龍頭 added 2026-12-24 audit2: 台南議會龍頭之爭 leaked).
const classify = (
  source: string,
  url: string,
  title: string,
  section?: string
): Category | undefined => {
  const primary = classifyPrimary(source, url, title, section);

  if ((primary === 'society' || primary === 'local') &&
      /議長|副議長|議會龍頭|龍頭之爭/.test(title) === true) {
    return 'politics';
  }

  // Entertainment-desk crime stories （光澤醫美偷拍 x5, audit3) are
  // society news wearing an entertainment name; celebrity crime
  // leaving the entertainment page is acceptable.
  if (primary === 'entertainment' && /偷拍|通緝|潛逃/.test(title) === true) {
    return 'society';
  }

  // Local-politics stories filed under society/politics desks (or
  // keyword-routed to politics via 市長/縣長/議員） are local
  // (2026-12-24 audit4: 就職/小內閣/議員 stories were 13% of the
  // society sample; URL/section signals alone capture only
  // 55-70% of local). Guards:
  // - 議長 titles never come back (politics, above / national list).
  // - Strong society words (violence/disaster/crime scene, plus
  //   貪汙/弊案） keep the story in society: 市長涉貪, 里長殺人.
  //   Court-process words （起訴/判決/羈押） are not strong words.
  // - 賄選 with a local office stays local even with court words
  //   or 候選人 (audit4 decision), bypassing both guards below.
  // - Politics-primary additionally needs no national-politics
  //   word: 總統接見市長 / 立委質詢議員 stay politics, and
  //   市長候選人 campaign coverage stays politics.
  // Local-primary is never re-routed here: local desks carrying
  // local crime is local news.
  if ((primary === 'society' || primary === 'politics') &&
      localPoliticsTitle.test(title) === true &&
      /議長|副議長|議會龍頭|龍頭之爭/.test(title) === false) {
    if (/賄選/.test(title) === true) {
      return 'local';
    }

    if (/殺人|命案|兇嫌|槍擊|砍人|車禍|火災|火警|墜樓|墜谷|溺水|性侵|家暴|虐童|毒品|詐騙|酒駕|爆炸|倒塌|工安|職災|通緝|潛逃|偷拍|屍體|遺體|弊案|貪汙|受賄/.test(title) === true) {
      return primary;
    }

    if (primary === 'politics' &&
        /總統|行政院|立法院|立委|內閣|部長|政黨|民進黨|國民黨|民眾黨|藍白|綠營|藍營|罷免|公投|憲法|修法|法案|國防|軍購|兩岸|陸委會|外交|候選人|民調|黨團/.test(title) === true) {
      return primary;
    }

    return 'local';
  }

  return primary;
};

// Topic labels, matched against title and description. Tuned on the
// 2026-12-23 1,000-article sample (title hits): ai 46 (4.6%),
// weather 17 (1.7%), military 12 (1.2%), property 14 (1.4%),
// health 41 (4.1%), travel 19 (1.9%); hits inspected for false
// positives. Notes:
// - ai: pure AI topic only; 台積電/晶片/半導體 alone do not tag AI,
//   and bare "AI" must not be part of a longer Latin word (but
//   AI電源， AI ASIC, AI 股 all count).
// - weather: includes 地震/土石流/淹水 (disaster info readers seek
//   with weather, though not meteorology) and 空氣品質.
// - military: 無人機 alone does not tag (consumer/sports drones);
//   共機 excludes 公共機構. 海巡 counts (coast guard). Description
//   國防大學/軍備競賽 do not tag (2026-12-26: a mayoral-speech
//   story mentioning 國防大學， a department-store 行銷軍備競賽）;
//   title hits still do.
// - property: bare 土地/坪 do not tag （土地公， 土地情感）; 每坪/
//   坪數/工業土地 do, 農地 title only (2026-12-26: description
//   農地肥分 in pig-waste stories). Hotel 房價 (room rates) and
//   taxi 租金 do not tag.
// - health: bare 健康 does not tag (too broad); specific medical
//   terms do. 健檢 excluded (car inspections), 疾病 excluded
//   （精神疾病 in crime reporting). Bare 醫院 does not tag either:
//   venue names like 臺大醫院國際會議中心 are not medical news, and
//   real medical stories carry 醫師/住院/門診/急診 anyway.
//   Metaphor traps excluded 2026-12-26: 經濟寒冬論是人造流感病毒，
//   心臟病新玩法 (the card game), 冬裝殺到骨折 (discounts).
// - travel: place names, 聖誕/跨年/市集 do not tag; 觀光 excludes
//   觀光局 (politics). 美食 alone does not tag. 出國 excludes
//   退出國民黨/退出國家隊； border crossings only tag in the
//   statistics phrasing 出入境/入境人次/出境人次， not 限制出境
//   (a bail condition in court reporting). Metaphor traps excluded
//   2026-12-26: 股海自由行 (a securities column name), 公文旅行
//   (slow paperwork), 旅行家1號/二號 (the Voyager spacecraft).
// Description matching is tiered (2026-12-24 audit of 200 articles
// per category): description-only precision was weather 28%,
// travel 32%, health 37%, property 43%, ai ~50%, military 69%.
// Venue/metaphor words therefore match title only; unambiguous
// words may match description. ai is title-only (page shrinks
// ~90 -> ~30 pages, precision up). weather became title-only in
// audit3 (2026-12-24: description-only matches were 19/200 with
// zero correct; 防洪治理 tagged via description 極端降雨/淹水).
// health became title-only in audit4 (2026-12-24: 37
// description-only matches, 2 correct / 18 wrong; page ~23 -> ~20).
// military keeps full description
// matching (defense mentions are usually real), except
// entertainment-primary description-only matches (2026-12-26:
// 兵役風波/武統 mentions in celebrity stories). Property
// description-only matches only tag under a finance primary
// (2026-12-26 page-1 sample: ~20 description-only of 70, 9
// correct, 8 of them finance-primary; the wrong ones were
// world/local/life/entertainment incidentals — 建商 in a fire
// story, 坪數 in a shopping trend piece, 買房 in a book column).
// A regex fixes from
// the same audit are inline (substring/institution exclusions).
const topicKeywords: [Category, RegExp, RegExp?][] = [
  ['ai', /(?<!無法被\s?)(?<!不會被\s?)(?<!不能被\s?)(?<!難以被\s?)(?<![A-Za-z])AI(?![A-Za-z])|AIoT|AIPC|人工智慧|ChatGPT|OpenAI|Anthropic|Claude|Gemini|Copilot|DeepSeek|Grok|大語言模型|(?<![A-Za-z])LLM(?![A-Za-z])|生成式|機器學習|深度學習|輝達|NVIDIA/i],
  ['weather',
    /天氣|氣溫|冷氣團|寒流|颱風(?!戰機)|豪雨|地震|(?<!新)氣象(?!更新)|降雨|低溫|高溫(?!保單|保險|作業|津貼)|梅雨|鋒面|(?<!深)紫外線|空氣品質|下雨|回暖|降溫|熱浪|焚風|東北季風|西南氣流|雷陣雨|冰雹|(?<!人工|聊天室|造)下雪|(?<!人工)積雪|濃霧|土石流|淹水|乾旱|(?<!漏)水情|冷空氣|急凍|轉冷|轉雨|大雪(?!山)|(?<!人工)降雪(?!人工)/],
  ['military',
    /軍購|國防(?!產業發展協會|委員會)|飛彈|(?<!參)戰機|軍艦|共軍|國軍|潛艦|解放軍|(?<!毒品[^，。]{0,12})(?<!緝毒[^，。]{0,12})海巡(?![^，。]{0,12}(?:查獲|毒品|緝毒|走私|K\s?他命|海洛因|酒駕|酒後))|軍方|坦克|(?<!選舉)(?<!鐵馬)戰車(?![^，。]{0,8}(?:選舉|失竊|腳踏車|鐵馬))|航母|航空母艦|驅逐艦|巡防艦|戰鬥機|轟炸機|核武|空襲|(?<!利空[^，。]{0,3})轟炸|侵台|犯台|武統|軍演(?!藝)|漢光|兵役|徵兵|軍備|共機(?!構)|共艦|戰備警巡|海峽中線|(?<!擴)軍費|艦隊|防空(?!污)/,
    /軍購|國防(?!產業發展協會|委員會|大學)|飛彈|(?<!參)戰機|軍艦|共軍|國軍|潛艦|解放軍|(?<!毒品[^，。]{0,12})(?<!緝毒[^，。]{0,12})海巡(?![^，。]{0,12}(?:查獲|毒品|緝毒|走私|K\s?他命|海洛因|酒駕|酒後))|軍方|坦克|(?<!選舉)(?<!鐵馬)戰車(?![^，。]{0,8}(?:選舉|失竊|腳踏車|鐵馬))|航母|航空母艦|驅逐艦|巡防艦|戰鬥機|轟炸機|核武|空襲|(?<!利空[^，。]{0,3})轟炸|侵台|犯台|武統|軍演(?!藝)|漢光|兵役|徵兵|軍備(?!競賽)|共機(?!構)|共艦|戰備警巡|海峽中線|(?<!擴)軍費|艦隊|防空(?!污)/],
  ['property',
    /(?<!平均)房價|房市|房貸|買房|賣房|預售屋|新成屋|中古屋|租金|租屋|建商|(?<!各國)(?<!年度)都更|危老|實價登錄|法拍|地價|豪宅(?!曝光)|透天|套房|房東|房客|包租|社會住宅|社宅|囤房|炒房|打房|限貸|首購|換屋|成屋|建案|推案|餘屋|空屋|商辦|廠辦|不動產(?!、廠房及設備|公會)|房仲|每坪|坪數|工業土地|(?<!石虎[^，。]{0,10})農地(?![^，。]{0,10}(?:石虎|生態))/,
    /(?<!平均)房價|房市|買房|賣房|預售屋|新成屋|中古屋|租金|建商|(?<!各國)(?<!年度)都更|危老|實價登錄|法拍|地價|豪宅(?!曝光)|透天|包租|社會住宅|社宅|囤房|炒房|打房|限貸|首購|換屋|成屋|建案|推案|餘屋|空屋|商辦|廠辦|不動產(?!、廠房及設備|公會)|房仲|每坪|坪數|工業土地/],
  ['health',
    /(?<!死者[^，。]{0,6})醫師(?![^，。]{0,10}(?:訴訟|死者|身亡))|疫苗|流感|新冠|癌症|養生|失智|憂鬱|減肥|膽固醇|血壓|糖尿病|中醫|牙醫|健保|藥物|手術|住院|急診|門診|診所|藥局|藥師(?!少女)|醫護|疫情|(?<!動植物)(?<!動物保護)防疫|篩檢|營養師|保健食品|食安|過敏|氣喘|心臟病(?!新玩法|全新玩法|玩法)|(?<![集赴])中風|腫瘤|化療|復健|焦慮症|失眠|(?<!殺到|便宜到|打到)骨折|骨質疏鬆|抗生素|處方藥|避孕藥|心梗|近視/],
  ['travel',
    /旅遊|景點|飯店|機票|(?<!退)(?<!不用)(?<!不必)出國(?!光)|(?<!公文)旅行(?!家號|家[0-9一二]號)|觀光(?!局|股|餐飲|集團|處|旅遊局)|民宿|溫泉|夜市|旅館|度假|(?<!股海)自由行|旅行社|導遊|遊客|郵輪|遊輪|露營(?!車)|登山|步道|賞櫻|賞楓|花火節|燈會|台灣好行|旅次|出入境|入境人次|出境人次|(?<!外交)簽證(?!外交)/,
    /旅遊|景點|(?<!股海)自由行|旅行社|郵輪|遊輪|賞櫻|賞楓|花火節|燈會|台灣好行|旅次|出入境|入境人次|出境人次/]
];

// Primary category first, then topic labels; empty when nothing
// matches (article stays in the main list only).
const classifyAll = (
  source: string,
  url: string,
  title: string,
  section?: string,
  description?: string
): Category[] => {
  const result: Category[] = [];
  const primary = classify(source, url, title, section);

  if (primary !== undefined) {
    result.push(primary);
  }

  for (const [label, titlePattern, descriptionPattern] of topicKeywords) {
    const titleMatch = titlePattern.test(title);
    const descriptionMatch =
      descriptionPattern !== undefined && description !== undefined &&
      descriptionPattern.test(description);
    const descriptionOnly = titleMatch === false && descriptionMatch === true;

    if (titleMatch === false && descriptionMatch === false) {
      continue;
    }

    // Suppression rules (2026-12-24 audit, sample evidence in
    // report): a topic label never joins certain primaries where
    // the mention is venue/policy/crime-scene noise. Travel readers
    // want leisure information; politics/sports/society primaries
    // mentioning travel are policy, venues, or incidents.
    // military/politics and ai/finance keep overlapping by design.
    if (label === 'travel' &&
        (primary === 'politics' || primary === 'sports' ||
         primary === 'entertainment' ||
         (primary === 'society' && descriptionOnly === true) ||
         (primary === 'local' && descriptionOnly === true) ||
         (primary === 'world' && descriptionOnly === true) ||
         (primary === 'finance' && descriptionOnly === true))) {
      continue;
    }

    // Travel accident stories: a trail/scenic-spot title hit with
    // accident words is an incident report, not leisure information
    // (2026-12-24: 太平山見晴步道墜谷 x7 in travel top 40; primary
    // was not society so the suppression above never fired).
    // Title-only: descriptions of genuine travel-safety/policy news
    // may mention past accidents. Bare 死亡/意外 excluded (travel
    // advisories, 意外險/意外驚喜); 身亡/驟逝/傳意外-style outcomes
    // are covered by the specific words below.
    if (label === 'travel' &&
        /墜谷|墜崖|墜落|摔落|滑落|失足|踩空|命危|無生命跡象|送醫不治|身亡|喪命|溺斃|溺水|落水|遺體|搜救|失蹤|受困|墜機|翻車|車禍|火警|失溫|驟逝|猝逝|無生命徵象|OHCA|失聯|失事|慘死/.test(title)) {
      continue;
    }

    // Travel crime stories: venue/name words （飯店運毒, 觀光名義
    // 黑工, 簽證撤銷) are crime/policy reports, not leisure
    // information (2026-12-24 audit3, ~8 in sample; audit4 added
    // 緝毒/毒品/K他命/海洛因/走私/人蛇/恐嚇, ~7 more, e.g.
    // 露營車藏K他命緝毒 — 露營車 itself is also excluded above).
    if (label === 'travel' &&
        /運毒|黑工|人口販運|簽證撤銷|撤銷簽證|緝毒|毒品|K\s?他命|海洛因|走私|人蛇|恐嚇/.test(title) === true) {
      continue;
    }

    // Travel x health: 疫情 in the title is outbreak/policy news,
    // not leisure information (2026-12-24 audit4, ~5 in sample).
    if (label === 'travel' && /疫情/.test(title) === true) {
      continue;
    }

    // Health is title-only since audit4, so the audit3
    // description-only political-frame suppression （黎智英住院）
    // is subsumed. Local-primary health titles （縣府疫苗接種）
    // still tag: local public health is health information.
    if (label === 'health' &&
        (primary === 'politics' || primary === 'sports' ||
         primary === 'society' ||
         // 經濟寒冬論是人造流感病毒 (2026-12-26): an economic
         // metaphor, not influenza news.
         /經濟寒冬/.test(title) === true)) {
      continue;
    }

    // Military x entertainment, description-only: celebrity
    // stories mentioning 兵役風波/武統 in passing are not defense
    // news (2026-12-26). Title hits still tag.
    if (label === 'military' && primary === 'entertainment' &&
        descriptionOnly === true) {
      continue;
    }

    // Weather x entertainment: celebrity cold-weather stunts
    // （李雪寒流泡冷水） are entertainment, not weather
    // (2026-12-24 audit4: 5/5 entertainment-primary weather
    // matches wrong; user-approved).
    if (label === 'weather' && primary === 'entertainment') {
      continue;
    }

    // Artificial-snow context: 人工雪/造雪 venue stories tag via
    // 氣溫/低溫/積雪 etc. but are venue news, not weather
    // (audit4 residual; 人工下雪/人工積雪/人工降雪 already
    // excluded in the regex). Genuine severe-weather words in
    // the same title still tag.
    if (label === 'weather' &&
        /人工雪|人工造雪|造雪機/.test(title) === true &&
        /颱風|寒流|冷氣團|豪雨|地震/.test(title) === false) {
      continue;
    }

    // Weather metaphor words （降溫/回暖/高溫/低溫/急凍/轉冷/轉雨）
    // in finance/politics primaries, or in money.udn bypass-cate
    // articles whose primary is not finance (2026-12-24 audit2:
    // 台股量能恐降溫, 高溫保單, 中日關係回暖), are not weather.
    // Genuine weather words （颱風/寒流/地震...) still tag.
    if (label === 'weather' &&
        primary !== 'life' &&
        /颱風|寒流|冷氣團|豪雨|地震|梅雨|鋒面|雷陣雨|冰雹|土石流|淹水|東北季風|西南氣流|焚風|熱浪|濃霧|積雪|降雪|下雪|降雨|下雨|空氣品質|氣象/.test(title) === false) {
      continue;
    }

    // Property description-only matches only tag under a finance
    // primary (2026-12-26 sample above): incidental mentions in
    // world/local/life/entertainment stories are noise, while
    // finance desks' description hits are usually real market
    // coverage whose title used other words.
    if (label === 'property' && descriptionOnly === true &&
        primary !== 'finance') {
      continue;
    }

    // Hotel 房價 is a room rate, not housing prices (2026-12-26:
    // 五星飯店元旦房價出包 and similar x5 on property page 1);
    // genuine property words in the title still tag.
    if (label === 'property' &&
        /飯店|酒店|旅館|民宿/.test(title) === true &&
        /房價/.test(title) === true &&
        /建商|都更|房市|預售|實價|地價|建案|推案|商辦|廠辦|不動產/.test(title) === false) {
      continue;
    }

    // Taxi 租金 is a vehicle rental fee, not housing rent
    // (2026-12-26: 欠租金又欠繳罰單， a cab-driver fight).
    if (label === 'property' && /租金/.test(title) === true &&
        /計程車|運將/.test(title + (description ?? '')) === true) {
      continue;
    }

    // Property venue words （套房/房客/租屋/房東） in a society/local-
    // primary story are a crime/fire scene, not real estate
    // (2026-12-24; local added audit4 with the split).
    if (label === 'property' &&
        (primary === 'society' || primary === 'local') &&
        /房價|房市|房貸|買房|賣房|預售屋|新成屋|中古屋|租金|建商|都更|危老|實價登錄|法拍|地價|豪宅(?!曝光)|透天|包租|社會住宅|社宅|囤房|炒房|打房|限貸|首購|換屋|成屋|建案|推案|餘屋|空屋|商辦|廠辦|不動產|房仲|每坪|坪數|工業土地/.test(title) === false) {
      continue;
    }

    result.push(label);
  }

  return result;
};

export { classifyAll };
export default classify;

