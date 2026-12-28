import puppeteer from 'puppeteer';
import createServer from './createServer.js';

export default async function run (code) {
  const server = await createServer(code);
  let browser;
  try {
    browser = await puppeteer.launch({
      args: ['--ignore-certificate-errors', '--no-sandbox', '--disable-setuid-sandbox']
    });
    const [page] = await browser.pages();
    page.on('console', message => {
      if (message.type() === 'log') console.log(message.text());
    });
    const failure = new Promise((resolve, reject) => {
      page.on('error', reject);
      page.on('pageerror', reject);
    });
    const results = await Promise.race([
      failure,
      page.goto(server.url).then(() =>
        page.waitForFunction(() => globalThis.workerBoxTestResults, { timeout: 45000 }))
    ]);
    return await results.jsonValue();
  } finally {
    await browser?.close();
    server.close();
  }
}
