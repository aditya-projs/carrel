// Apple's Liquid Glass in the Mac app; frosted glass elsewhere.
const invoke = window.__PAKE_NATIVE__?.core?.invoke || window.__TAURI__?.core?.invoke;
// (no window buttons to make room for on Windows and Linux)
const mac = /Mac/.test(navigator.userAgent);
if (!mac) {
  document.documentElement.classList.add('other-os');
  // (no Liquid Glass there: frosted glass of our own)
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'css/frost.css' }));
}
if (invoke && mac) {
  invoke('glass_bar').catch((e) => console.warn('native glass unavailable', e));
  // the style can only be read once WebKit's switch is on
  const wait = setInterval(() => {
    if (!CSS.supports('-apple-visual-effect', '-apple-system-glass-material')) return;
    clearInterval(wait);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'css/glass.css' }));
  }, 200);
}
