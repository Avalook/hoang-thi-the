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
