import { isPage } from '../../platform/routes.mjs';

const navigation = 'skyrace:navigate';

export function currentPage() {
  const path = location.pathname;
  return path === '/index.html' ? '' : path.slice(1).replace(/\/$/, '');
}

export function onNavigation(handler) {
  window.addEventListener('popstate', handler);
  window.addEventListener(navigation, handler);
  return () => {
    window.removeEventListener('popstate', handler);
    window.removeEventListener(navigation, handler);
  };
}

export function go(page = '') {
  const path = '/' + page;
  if (!isPage(path)) throw Error('无效的页面地址');
  if (location.href === location.origin + path) {
    window.scrollTo(0, 0);
    return;
  }
  history.pushState(null, '', path);
  window.dispatchEvent(new Event(navigation));
}

// Native anchors still support copying links, middle-click, and opening a new tab.
export function followLink(event) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return false;
  event.preventDefault();
  go(event.currentTarget.pathname.slice(1));
  return true;
}
