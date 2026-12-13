import type { OpenBrowserTab, OpenBrowserWindow } from './types';

function isCollectableTabUrl(rawUrl?: string): rawUrl is string {
  if (!rawUrl) return false;
  const lower = rawUrl.toLowerCase();
  if (
    lower.startsWith('chrome://') ||
    lower.startsWith('edge://') ||
    lower.startsWith('about:') ||
    lower.startsWith(' devtools://') ||
    lower.startsWith('view-source:')
  ) {
    return false;
  }
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    if (lower.startsWith(`chrome-extension://${chrome.runtime.id.toLowerCase()}`)) {
      return false;
    }
  }
  return /^https?:\/\/|^file:\/\//i.test(rawUrl);
}

/**
 * 读取当前浏览器所有已打开的正常窗口与网页标签页（当前聚焦窗口排在最前）
 */
export async function getOpenBrowserWindows(): Promise<OpenBrowserWindow[]> {
  if (typeof chrome === 'undefined') {
    return [];
  }

  try {
    if (chrome.windows?.getAll) {
      const wins = await chrome.windows.getAll({
        populate: true,
        windowTypes: ['normal'],
      });

      const sortedWins = [...wins].sort(
        (a, b) => Number(Boolean(b.focused)) - Number(Boolean(a.focused)),
      );

      const result: OpenBrowserWindow[] = [];
      let otherIdx = 2;

      for (const win of sortedWins) {
        const winId = win.id ?? 0;
        const validTabs: OpenBrowserTab[] = [];
        for (const t of win.tabs ?? []) {
          if (!isCollectableTabUrl(t.url)) continue;
          validTabs.push({
            tabId: t.id ?? Math.random(),
            windowId: winId,
            title: (t.title || '').trim() || t.url,
            url: t.url,
            favIconUrl: t.favIconUrl || undefined,
            active: Boolean(t.active),
          });
        }
        if (validTabs.length === 0) continue;

        result.push({
          windowId: winId,
          focused: Boolean(win.focused),
          label: win.focused ? '当前浏览器窗口' : `已打开窗口 #${otherIdx++}`,
          tabs: validTabs,
        });
      }
      return result;
    }

    if (chrome.tabs?.query) {
      const tabs = await chrome.tabs.query({});
      const grouped = new Map<number, OpenBrowserTab[]>();
      for (const t of tabs) {
        if (!isCollectableTabUrl(t.url)) continue;
        const wId = t.windowId ?? 1;
        const list = grouped.get(wId) ?? [];
        list.push({
          tabId: t.id ?? Math.random(),
          windowId: wId,
          title: (t.title || '').trim() || t.url,
          url: t.url,
          favIconUrl: t.favIconUrl || undefined,
          active: Boolean(t.active),
        });
        grouped.set(wId, list);
      }
      let idx = 1;
      return Array.from(grouped.entries()).map(([windowId, list]) => ({
        windowId,
        focused: idx === 1,
        label: idx++ === 1 ? '当前浏览器窗口' : `已打开窗口 #${idx - 1}`,
        tabs: list,
      }));
    }
  } catch (err) {
    console.warn('[PureTab] Failed to query open browser windows:', err);
  }

  return [];
}
