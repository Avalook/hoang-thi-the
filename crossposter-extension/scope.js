function isCardPage(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const url = new URL(rawUrl);
    if (url.origin === 'https://avalook.github.io') {
      return ['/hoang-thi-the', '/hoang-thi-the/', '/hoang-thi-the/index.html'].includes(url.pathname);
    }
    return ['http://127.0.0.1:8765', 'http://localhost:8765'].includes(url.origin)
      && ['/', '/index.html', '/demo'].includes(url.pathname);
  } catch {
    return false;
  }
}

const MAX_CARD_BYTES = 6 * 1024 * 1024;
