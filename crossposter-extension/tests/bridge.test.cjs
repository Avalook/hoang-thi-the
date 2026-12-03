const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const extension = join(__dirname, '..');
const source = () => readFileSync(join(extension, 'background.js'), 'utf8');
const origin = {url: 'https://avalook.github.io/hoang-thi-the/', frameId: 0};
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/SzUAAAAASUVORK5CYII=';
const request = {type:'HTT_OPEN_COMPOSER', platform:'fb', text:'Cảm ơn', image:png};

function setup({result = {ok:true, textInserted:true, mediaInserted:1}, redirect} = {}) {
  let listener;
  let tabUrl;
  const actions = [];
  const chrome = {
    runtime: {onMessage: {addListener(callback) {listener = callback;}}},
    tabs: {
      async create({url}) {tabUrl = url; actions.push(['open', url]); return {id:12};},
      async get() {return {id:12, status:'complete', url:redirect || tabUrl};},
      async sendMessage(id, message) {actions.push(['send', id, message]); return result;},
    },
    scripting: {async executeScript(options) {actions.push(['inject', options]);}},
  };
  const context = vm.createContext({chrome, URL, setTimeout, clearTimeout, console: {warn() {}}});
  context.importScripts = filename => vm.runInContext(readFileSync(join(extension, filename), 'utf8'), context);
  vm.runInContext(source(), context);
  return {
    actions,
    send(message, sender = origin) {
      return new Promise(resolve => {
        if (listener(message, sender, resolve) === false) resolve(null);
      });
    },
  };
}

test('sends one allowed draft to the adapter for each requested platform', async () => {
  for (const [platform, adapter, url] of [
    ['fb','facebook','https://www.facebook.com/'],
    ['ig','instagram','https://www.instagram.com/'],
    ['th','threads','https://www.threads.com/intent/post?text=C%E1%BA%A3m%20%C6%A1n'],
  ]) {
    const app = setup();
    assert.equal((await app.send({...request, platform})).ok, true);
    assert.equal(app.actions[0][1], url);
    assert.equal(app.actions[1][1].files[1], 'vendor/' + adapter + '.js');
    const payload = app.actions[2][2];
    assert.equal(payload.type, 'OPEN_NATIVE_COMPOSER');
    assert.equal(payload.handoff.text, request.text);
    assert.equal(payload.handoff.media[0].dataUrl, png);
  }
});

test('rejects untrusted origin, unrelated project and iframe', async () => {
  const app = setup();
  for (const sender of [
    {url:'https://example.com/',frameId:0},
    {url:'https://avalook.github.io/other/',frameId:0},
    {url:'http://localhost:9999/',frameId:0},
    {...origin,frameId:1},
  ]) assert.equal((await app.send(request,sender))?.ok ?? false,false);
  assert.equal(app.actions.length,0);
});

test('rejects invalid image, platform and overlong Threads caption', async () => {
  const app = setup();
  for (const input of [
    {...request,image:'data:image/png;base64,AAAA'},
    {...request,platform:'constructor'},
    {...request,platform:'th',text:'x'.repeat(501)},
  ]) assert.equal((await app.send(input)).ok,false);
  assert.equal(app.actions.length,0);
});

test('declines injection after redirect off target and reports partial composition', async () => {
  const redirected = setup({redirect:'https://example.com/'});
  assert.equal((await redirected.send(request)).ok,false);
  assert.equal(redirected.actions.length,1);
  const partial = setup({result:{ok:true,textInserted:true,mediaInserted:0}});
  assert.equal((await partial.send(request)).ok,false);
  assert.equal(partial.actions.length,3);
});

test('Instagram leaves Share untouched when its caption field is absent', async () => {
  let adapter;
  const clicks = [];
  const labels = [];
  const dialog = {querySelector() {return null;}};
  const share = {innerText:'Share',click() {clicks.push('Share');}};
  const helpers = {
    findVisible(selector) {return selector === "[role='dialog']" ? dialog : null;},
    queryAllDeep(selector) {return selector.includes("input[type='file']") ? [{}] : [share];},
    attachFilesToInput() {return 1;},
    isVisible() {return true;},
    normalizeText(button) {return button.innerText.toLowerCase();},
    findClickable(label) {
      labels.push(label);
      return label === 'share' ? share : null;
    },
    async waitForElement(find) {
      const result = find();
      if (!result) throw new Error('element absent');
      return result;
    },
  };
  vm.runInNewContext(readFileSync(join(extension, 'vendor', 'instagram.js'), 'utf8'), {
    CrossposterContent:{register(value) {adapter = value;}},
    location:{hostname:'www.instagram.com'},
    setTimeout(callback) {callback();},
  });
  const result = await adapter.openComposer({handoff:{text:'Test'},files:[{}],helpers});
  assert.equal(result.mediaInserted,1);
  assert.equal(result.textInserted,false);
  assert.deepEqual(clicks,[]);
  assert.deepEqual(labels,['next','tiếp','tiếp theo','ok']);
});
