importScripts('scope.js');

const destinations = new Map([
  ['fb', { adapter: 'facebook', origin: 'https://www.facebook.com' }],
  ['ig', { adapter: 'instagram', origin: 'https://www.instagram.com' }],
  ['th', { adapter: 'threads', origin: 'https://www.threads.com' }],
]);

function isValidCard(image) {
  return typeof image === 'string' && image.length <= 22 + Math.ceil(MAX_CARD_BYTES / 3) * 4
    && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(image);
}

async function loadComposerAdapter(tabId, destination) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete') {
      const origin = new URL(tab.url).origin;
      if (origin !== destination.origin && !(destination.adapter === 'threads' && origin === 'https://threads.com')) {
        throw new Error('The social network redirected away from the composer');
      }
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['vendor/content.js', 'vendor/' + destination.adapter + '.js'],
        });
        return;
      } catch (error) {
        if (!/error page|frame was removed|no document/i.test(error.message)) throw error;
      }
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('The social network did not finish loading');
}

async function openComposer(message, destination) {
  const { adapter, origin } = destination;
  const { text, image } = message;
  const url = adapter === 'threads' ? origin + '/intent/post?text=' + encodeURIComponent(text) : origin + '/';
  const { id: tabId } = await chrome.tabs.create({ url, active: true });
  await loadComposerAdapter(tabId, destination);
  const handoff = {
    text,
    prefilled: adapter === 'threads',
    media: [{ name: 'thiep-hoang-thi-the.png', type: 'image/png', dataUrl: image }],
  };
  const request = { type: 'OPEN_NATIVE_COMPOSER', network: adapter, handoff };
  let result = await chrome.tabs.sendMessage(tabId, request);
  // A rendered document can still be waiting for the social feed to hydrate.
  if (result?.composerOpened === false && result.stage === 'locate') {
    await new Promise(resolve => setTimeout(resolve, 1200));
    result = await chrome.tabs.sendMessage(tabId, request);
  }
  return { ok: result?.ok === true && result.textInserted === true && result.mediaInserted === 1 };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'HTT_OPEN_COMPOSER') return false;
  const destination = destinations.get(message.platform);
  const textLimit = message.platform === 'th' ? 500 : 2200;
  if (sender.frameId !== 0 || !isCardPage(sender.url) || !destination
    || typeof message.text !== 'string' || message.text.length > textLimit
    || !isValidCard(message.image)) {
    respond({ ok: false });
    return false;
  }
  openComposer(message, destination).then(respond, error => {
    console.warn('Không chuẩn bị được bài nháp', error);
    respond({ ok: false });
  });
  return true;
});
