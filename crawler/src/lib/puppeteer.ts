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

      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      stdout.write(JSON.stringify({ url: page.url(), content: await page.content() }));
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
