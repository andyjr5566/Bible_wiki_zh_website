import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { launch, sleep } from '../tools/cdp.mjs';
import { SITE } from './data-files.mjs';

for (const mobile of [false, true]) {
  const browser = await launch({width: mobile ? 390 : 1440, height: mobile ? 844 : 900, mobile});
  const requests = [];
  browser.onEvent(message => {
    if (message.method === 'Network.requestWillBeSent') {
      const url = message.params.request.url;
      if (url.startsWith('file:') || url.startsWith('http:') || url.startsWith('https:')) requests.push(url);
    }
  });
  try {
    await browser.send('Network.enable');
    await browser.send('Network.emulateNetworkConditions', {offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0});
    const url = pathToFileURL(resolve(SITE, 'dist/index.html'));
    url.hash = 'place-gezer';
    const result = await browser.send('Page.navigate', {url: url.href});
    assert(!result.errorText, result.errorText);
    let rendered = false;
    for (let i = 0; i < 50 && !rendered; i++) {
      await sleep(120);
      rendered = await browser.evaluate(`Boolean(document.querySelector('svg') &&
        document.querySelector('[data-place-card="place-gezer"]'))`);
    }
    assert(rendered, 'The offline map and Gezer card must render');
    assert.deepEqual(browser.consoleLog.filter(line => line.startsWith('[exception]')), []);
    assert.equal(requests.filter(request => request.startsWith('file:') && request !== url.href.split('#')[0]).length, 0);
    console.log(mobile ? '390×844 offline map and Gezer card passed' : '1440×900 offline map and Gezer card passed');
  } finally {
    await browser.close();
  }
}
