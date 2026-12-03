(() => {
  if (!isCardPage(location.href)) return;

  function readImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result));
      reader.addEventListener('error', () => reject(reader.error));
      reader.readAsDataURL(file);
    });
  }

  window.addEventListener('message', async event => {
    const message = event.data;
    if (event.source !== window || event.origin !== location.origin
      || message?.type !== 'HTT_SHARE_CARD' || typeof message.id !== 'string'
      || !navigator.userActivation.isActive) return;

    const { id, file, platform, text } = message;
    let ok = false;
    try {
      if (!(file instanceof File) || file.type !== 'image/png' || !file.size || file.size > MAX_CARD_BYTES) {
        throw new Error('Invalid card image');
      }
      const image = await readImage(file);
      const response = await chrome.runtime.sendMessage({ type: 'HTT_OPEN_COMPOSER', platform, text, image });
      ok = response?.ok === true;
    } catch (error) {
      console.warn('Không chuyển được thiệp sang công cụ chia sẻ', error);
    }
    window.postMessage({ type: 'HTT_SHARE_RESULT', id, ok }, location.origin);
  });

  document.documentElement.dataset.httCrossposter = '1';
})();
