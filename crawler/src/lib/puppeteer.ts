import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

const url = process.argv[2];
const stdout = process.stdout;
const stderr = process.stderr;

puppeteer.use(StealthPlugin());

(async () => {
  const browser = await puppeteer.launch({
    args: ['--disable-dev-shm-usage', '--disable-gpu']
  });

  try {
    const page = await browser.newPage();

    try {
      await page.setRequestInterception(true);

      page.on('request', req => {
        switch (req.resourceType()) {
          case 'font':
          case 'image':
          case 'manifest':
          case 'media':
          case 'stylesheet':
            req.abort();
            return;
          case 'document': {
            const url = req.url();

            if (url.startsWith('https://www.youtube.com/') === true ||
                url.startsWith('https://www.facebook.com/') === true ||
                url.startsWith('https://platform.twitter.com/') === true ||
                url.startsWith('https://www.instagram.com/') === true) {
              req.abort();
              return;
            }
          }
        }

        req.continue();
      });

      // Track the latest main-frame navigation response: a
      // Cloudflare challenge navigates again after passing, and
      // the first response is the challenge page, not the target.
      let response: Awaited<ReturnType<typeof page.goto>> = null;
      page.on('response', res => {
        if (res.request().isNavigationRequest() === true &&
            res.frame() === page.mainFrame()) {
          response = res;
        }
      });

      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });

      // Cloudflare serves a "Just a moment..." challenge to this
      // host (ctee sitemap and articles). domcontentloaded fires
      // on the challenge page itself, so wait for it to clear
      // before reading content. If it never clears, fall through
      // with whatever is there and let the caller see the failure.
      if ((await page.title()) === 'Just a moment...') {
        await page.waitForFunction(
          () => document.title !== 'Just a moment...',
          { timeout: 15000 }
        ).catch(() => undefined);
      }

      // Chromium renders XML (sitemaps/feeds) in its viewer, so
      // page.content() returns viewer HTML that is not parseable
      // as XML. Take the raw response body for XML instead;
      // HTML pages keep the rendered content.
      const contentType = response?.headers()['content-type'] ?? '';
      const content = contentType.includes('xml') === true && response !== null
        ? await response.text()
        : await page.content();

      stdout.write(JSON.stringify({ url: page.url(), content }));
    } catch (e) {
      stderr.write(typeof e === 'string' ? e : (e as Error).toString());
    } finally {
      await page.close();
    }
  } catch (e) {
    stderr.write(typeof e === 'string' ? e : (e as Error).toString());
  } finally {
    try {
      // browser.close() could hang and keep this child process (and its
      // Chromium) alive forever; give it 5s, then force-kill below.
      await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
    } catch (e) {
      stderr.write(typeof e === 'string' ? e : (e as Error).toString());
    }

    const proc = browser.process();

    if (proc !== null && proc.exitCode === null) {
      proc.kill(9);
    }
  }
})();
