import { Curl } from 'node-libcurl';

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
