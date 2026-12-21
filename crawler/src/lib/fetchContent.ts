import { Curl } from 'node-libcurl';
import { spawn } from 'child_process';
import { readdirSync, readFileSync } from 'fs';

const puppeteerCmd = process.argv[0];
const puppeteerPath = `${__dirname}/puppeteer`;

// SIGKILL rootPid and every descendant. Puppeteer launches Chromium
// detached (its own process group, no option to change that), so a
// process-group kill cannot reach it; enumerate the tree via /proc
// ppids instead, while the parent chain is still intact.
const killProcessTree = (rootPid: number) => {
  const children = new Map<number, number[]>();

  try {
    for (const entry of readdirSync('/proc')) {
      if (/^\d+$/.test(entry) === false) {
        continue;
      }

      try {
        const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
        // comm may contain spaces/parens; fields after the last ')'
        // are state, ppid, ...
        const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);

        if (children.has(ppid) === false) {
          children.set(ppid, []);
        }

        children.get(ppid)!.push(Number(entry));
      } catch (e) {
        // Process exited while scanning; ignore.
      }
    }
  } catch (e) {
    // No /proc; fall through to killing the root only.
  }

  const stack = [rootPid];
  const pids: number[] = [];

  while (stack.length > 0) {
    const pid = stack.pop()!;
    pids.push(pid);
    stack.push(...(children.get(pid) ?? []));
  }

  // Deepest first is not required with SIGKILL, but kill leaves
  // before parents so nothing gets reparented mid-sweep.
  for (const pid of pids.reverse()) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch (e) {
      // Already gone.
    }
  }
};

const fetchContent = async (url: string, method: string | undefined) => {
  console.log('fetchContent', url, method !== undefined ? method : '');

  if (method === 'curl') {
    return new Promise((resolve, reject) => {
      const curl = new Curl();
      const option = Curl.option;

      curl.setOpt(option.URL, url);
      curl.setOpt(option.TIMEOUT, 10);
      curl.setOpt(option.FOLLOWLOCATION, true);

      curl.on('end', function (statusCode, data) {
        resolve({
          url: this.getInfo(Curl.info.EFFECTIVE_URL),
          content: Buffer.isBuffer(data) ? data.toString() : data
        });

        this.close();
      });

      curl.on('error', function (err) {
        this.close();
        reject(err);
      });

      curl.perform();
    });
  }

  if (method === 'browser') {
    return await new Promise((resolve, reject) => {
      const outs: string[] = [];
      const errs: string[] = [];
      const proc = spawn(puppeteerCmd, [puppeteerPath, url]);

      // A stuck Chromium used to hang this round forever (no timeout before).
      // Kill the child after 30s so the round can finish and the next tick can run.
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        // Kill the whole tree, not just the Node child: SIGKILLing
        // only the child skips its browser.close() cleanup and
        // orphans Chromium, which then leaks until the host runs
        // out of memory.
        if (proc.pid !== undefined) {
          killProcessTree(proc.pid);
        } else {
          proc.kill('SIGKILL');
        }
        reject(new Error(`browser fetch timeout 30s ${url}`));
      }, 30000);

      proc.stdout.on('data', data => { outs.push(data); });
      proc.stderr.on('data', data => { errs.push(data); });

      proc.on('error', e => {
        clearTimeout(timer);
        reject(e.message);
      });

      proc.on('exit', (code, signal) => {
        clearTimeout(timer);

        // The timeout above already rejected; the killed child exits with
        // empty or partial stdout, and parsing that here used to throw
        // uncaught in this handler and crash the whole crawler.
        if (timedOut === true) {
          return;
        }

        if (errs.length > 0) {
          reject(errs.join('\n'));
          return;
        }

        if (code !== 0) {
          reject(new Error(`browser fetch exited code=${code} signal=${signal} ${url}`));
          return;
        }

        try {
          resolve(JSON.parse(outs.join('')));
        } catch (e) {
          reject(new Error(`browser fetch invalid JSON ${url}: ${(e as Error).message}`));
        }
      });
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  return await fetch(url, { signal: controller.signal })
    .then(async response => {
      const url = response.url;

      if ((new URL(url)).pathname === '/') {
        throw new Error(`pathname === '/' ${url}`);
      }

      if (response.body === null) {
        throw new Error('Response body is null');
      }

      const chunks: Buffer[] = [];

      let totalSize = 0;

      for await (const chunk of response.body!) {
        totalSize += chunk.length;

        if (totalSize > 2097152) { // 2MB
          controller.abort();
          throw new Error('Response too large');
        }

        chunks.push(Buffer.from(chunk));
      }

      return {
        url: response.url,
        content: Buffer.concat(chunks).toString()
      };      
    }).finally(() => {
      clearTimeout(timer);
    });
};

export default fetchContent;
