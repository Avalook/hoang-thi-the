const assert = require('node:assert/strict');
const {readFileSync, existsSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const site = 'https://avalook.github.io/hoang-thi-the/';

function shareUrl(target, text) {
  const implementation = html.match(/^function shareDialogUrl\(target, text\)\{[\s\S]*?^\}/m);
  assert.ok(implementation, 'Expected a web share link builder');
  return new URL(vm.runInNewContext(implementation[0] + '\nshareDialogUrl(target, text);', {
    URL, target, text, CARD_SHARE_URL: site,
  }));
}

test('Facebook shares the public card URL without personal data in the link', () => {
  const url = shareUrl('fb', 'Email người dùng: test@example.invalid');
  assert.equal(url.origin, 'https://www.facebook.com');
  assert.equal(url.pathname, '/sharer/sharer.php');
  assert.equal(url.searchParams.get('u'), site);
  assert.deepEqual([...url.searchParams.keys()], ['u']);
});

test('Threads prefills Vietnamese caption and attaches the public preview link', () => {
  const text = 'Cảm ơn bạn! & tiếp tục ủng hộ';
  const url = shareUrl('th', text);
  assert.equal(url.origin, 'https://www.threads.com');
  assert.equal(url.pathname, '/intent/post');
  assert.equal(url.searchParams.get('text'), text);
  assert.equal(url.searchParams.get('url'), site);
});

test('preview has a public canonical URL, description and a real local image', () => {
  assert.match(html, /<meta property="og:url" content="https:\/\/avalook\.github\.io\/hoang-thi-the\/"/);
  assert.match(html, /<meta property="og:description" content="[^"]{30,}"/);
  const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  assert.ok(image?.startsWith(site));
  assert.ok(existsSync(join(root, image.slice(site.length))));
});

function shareCardFixture({supports = true, error, copied = true} = {}) {
  const implementation = html.match(/^async function shareCardFile\(file, text\)\{[\s\S]*?^\}/m)?.[0];
  assert.ok(implementation, 'Expected an image-and-caption share handler');
  const calls = [];
  const file = {type:'image/png'};
  const text = 'Một lời cảm ơn';
  const result = vm.runInNewContext(implementation + '\nshareCardFile(file, text);', {
    file, text,
    copyCaption(value) {
      calls.push(['copy', value]);
      return Promise.resolve(copied);
    },
    canShareFile: () => supports,
    navigator: {share(payload) {
      calls.push(['share', payload.files[0], payload.text]);
      return error ? Promise.reject(error) : Promise.resolve();
    }},
    saveCardFile(value) {calls.push(['download', value]);},
    console: {warn() {}},
  });
  return {result, calls, file, text};
}

test('native share starts with the PNG and caption in the same click as clipboard', async () => {
  const flow = shareCardFixture();
  assert.deepEqual(flow.calls, [['copy', flow.text], ['share', flow.file, flow.text]]);
  const result = await flow.result;
  assert.equal(result.action, 'shared');
  assert.equal(result.copied, true);
});

test('unsupported browser downloads the PNG and reports clipboard failure truthfully', async () => {
  const flow = shareCardFixture({supports:false, copied:false});
  const result = await flow.result;
  assert.deepEqual(flow.calls, [['copy', flow.text], ['download', flow.file]]);
  assert.equal(result.action, 'downloaded');
  assert.equal(result.copied, false);
});

const functionSource = name => {
  const source = html.match(new RegExp(`^(async )?function ${name}\\([^)]*\\)\\{[\\s\\S]*?^\\}`, 'm'))?.[0];
  assert.ok(source, 'Expected function ' + name);
  return source;
};

async function saveWith(userAgent) {
  const log = [];
  const file = {name:'thiep.png', type:'image/png'};
  const link = {click() { log.push(['download', this.download]); }};
  const result = await vm.runInNewContext(
    functionSource('isInAppBrowser') + '\n' + functionSource('saveCardFile') + '\nsaveCardFile(file);', {
      file, downloadsApi: null, navigator: {userAgent},
      showSaveImage: async () => { log.push(['shown']); },
      URL: {createObjectURL: () => 'blob:x', revokeObjectURL() {}},
      document: {createElement: () => link, body: {appendChild() {}, removeChild() {}}},
      setTimeout: (fn, ms) => { log.push(['revoke-after', ms]); },
    });
  return {result, log};
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';

for (const [name, userAgent] of [
  ['Safari on iPhone', IPHONE + 'Version/18.0 Mobile/15E148 Safari/604.1'],
  ['Chrome on iPhone', IPHONE + 'CriOS/140.0 Mobile/15E148 Safari/604.1'],
  ['Chrome on Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'],
  ['Samsung Internet', 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36'],
]) {
  test(name + ' downloads the card on the first tap', async () => {
    const {result, log} = await saveWith(userAgent);
    assert.equal(result, 'downloaded');
    assert.deepEqual(log, [['download', 'thiep.png'], ['revoke-after', 60000]]);
  });
}

for (const [name, userAgent] of [
  ['Zalo', IPHONE + 'Mobile/15E148 Zalo iOS/600'],
  ['Messenger', IPHONE + 'Mobile/15E148 [FBAN/MessengerForiOS;FBAV/500.0]'],
  ['unnamed iPhone webview', IPHONE + 'Mobile/15E148'],
  ['Android webview', 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36'],
]) {
  test(name + ' shows the card image because the app blocks downloads', async () => {
    const {result, log} = await saveWith(userAgent);
    assert.equal(result, 'shown');
    assert.deepEqual(log, [['shown']]);
  });
}

test('Android in-app browsers get a Chrome link to the same page without query data', () => {
  const link = vm.runInNewContext(functionSource('chromeIntentUrl') + '\nchromeIntentUrl(page);', {
    URL, page: site + '?zarsrc=30#x',
  });
  assert.equal(link, 'intent://avalook.github.io/hoang-thi-the/#Intent;scheme=https;package=com.android.chrome;'
    + 'S.browser_fallback_url=https%3A%2F%2Favalook.github.io%2Fhoang-thi-the%2F;end');
});

test('canceled or unavailable share sheet keeps the file for explicit download', async () => {
  const flow = shareCardFixture({error:new DOMException('', 'AbortError')});
  const result = await flow.result;
  assert.equal(result.action, 'fallback');
  assert.equal(result.copied, true);
  assert.equal(flow.calls.some(([action]) => action === 'download'), false);
});
