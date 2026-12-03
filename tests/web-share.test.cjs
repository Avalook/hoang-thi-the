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

test('phones show the card image instead of an a[download] link that in-app browsers reject', async () => {
  const implementation = html.match(/^async function saveCardFile\(file\)\{[\s\S]*?^\}/m)?.[0];
  assert.ok(implementation, 'Expected a card file saver');
  const shown = [];
  const file = {type:'image/png'};
  const result = await vm.runInNewContext(implementation + '\nsaveCardFile(file);', {
    file, downloadsApi: null,
    isPhone: () => true,
    showSaveImage: async value => { shown.push(value); },
    document: {createElement() { throw new Error('a[download] must not be used on phones'); }},
  });
  assert.equal(result, 'shown');
  assert.deepEqual(shown, [file]);
});

test('canceled or unavailable share sheet keeps the file for explicit download', async () => {
  const flow = shareCardFixture({error:new DOMException('', 'AbortError')});
  const result = await flow.result;
  assert.equal(result.action, 'fallback');
  assert.equal(result.copied, true);
  assert.equal(flow.calls.some(([action]) => action === 'download'), false);
});
