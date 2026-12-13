/**
 * 利用 Chrome Manifest V3 官方内置 `favicon` 权限零延迟获取本地缓存高清图标
 */
export function getFaviconUrl(pageUrl: string, size = 64): string {
  if (!pageUrl) return '';
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
      const faviconUrl = new URL(`chrome-extension://${chrome.runtime.id}/_favicon/`);
      faviconUrl.searchParams.set('pageUrl', pageUrl);
      faviconUrl.searchParams.set('size', String(size));
      return faviconUrl.toString();
    }
    const parsed = new URL(pageUrl);
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return '';
  }
}

export function getInitialBadgeText(title: string, url?: string): string {
  const trimmed = (title || '').trim();
  if (trimmed) {
    const firstChar = Array.from(trimmed)[0];
    return firstChar ? firstChar.toUpperCase() : '★';
  }
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '');
      return (host[0] || '★').toUpperCase();
    } catch {
      return '★';
    }
  }
  return '★';
}
