import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppWindow,
  Check,
  FolderPlus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  addBatchBookmarksToPage,
  createCustomPageWithTabs,
} from '@/lib/bookmark-sync';
import { getFaviconUrl, getInitialBadgeText } from '@/lib/favicon';
import { getOpenBrowserWindows } from '@/lib/open-tabs';
import type {
  LocalBookmarkPage,
  LocalBookmarkSection,
  OpenBrowserTab,
  OpenBrowserWindow,
} from '@/lib/types';
import { IosSwitch } from './IosControls';

export type OpenTabsModalConfig =
  | {
      mode: 'create-page';
    }
  | {
      mode: 'import-to-page';
      page: LocalBookmarkPage;
      sections: LocalBookmarkSection[];
      existingUrls: string[];
    };

interface OpenTabsModalProps {
  config: OpenTabsModalConfig | null;
  onClose: () => void;
  onCreatedPage: (pageId: string, title: string, addedCount: number) => Promise<void>;
  onImportedToPage: (addedCount: number) => void;
}

const QUICK_PAGE_TITLES = ['工作台', '今日调研', '稍后阅读', '项目资料', '灵感收集'];

export const OpenTabsModal: React.FC<OpenTabsModalProps> = ({
  config,
  onClose,
  onCreatedPage,
  onImportedToPage,
}) => {
  const [windows, setWindows] = useState<OpenBrowserWindow[]>([]);
  const [loading, setLoading] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const [groupByWindow, setGroupByWindow] = useState(false);
  const [targetSectionId, setTargetSectionId] = useState<string>('');
  const [justAddedUrls, setJustAddedUrls] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const refreshOpenWindows = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getOpenBrowserWindows();
      setWindows(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!config) return;
    setError(null);
    setSelectedUrls(new Set());
    setJustAddedUrls(new Set());
    setPageTitle('');
    setGroupByWindow(false);
    if (config.mode === 'import-to-page') {
      setTargetSectionId(config.sections[0]?.id ?? '');
    }
    void refreshOpenWindows();
  }, [config, refreshOpenWindows]);

  const existingUrlSet = useMemo(() => {
    const base = new Set<string>(
      config?.mode === 'import-to-page' ? config.existingUrls : [],
    );
    for (const u of justAddedUrls) base.add(u);
    return base;
  }, [config, justAddedUrls]);

  if (!config) return null;

  const isCreateMode = config.mode === 'create-page';

  const toggleTabUrl = (url: string) => {
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const toggleEntireWindow = (win: OpenBrowserWindow) => {
    const selectableTabs = win.tabs.filter((t) => !existingUrlSet.has(t.url));
    if (selectableTabs.length === 0) return;

    const allSelected = selectableTabs.every((t) => selectedUrls.has(t.url));
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const t of selectableTabs) next.delete(t.url);
      } else {
        for (const t of selectableTabs) next.add(t.url);
      }
      return next;
    });
  };

  // 一键将单个标签页秒加入当前页
  const handleQuickAddSingleTab = async (tab: OpenBrowserTab) => {
    if (config.mode !== 'import-to-page') return;
    const count = await addBatchBookmarksToPage({
      pageId: config.page.id,
      sectionId: targetSectionId || undefined,
      items: [{ title: tab.title, url: tab.url, customIcon: tab.favIconUrl }],
    });
    setJustAddedUrls((prev) => new Set([...prev, tab.url]));
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      next.delete(tab.url);
      return next;
    });
    if (count > 0) {
      onImportedToPage(count);
    }
  };

  // 一键将整个窗口加入当前页（支持直接合入或新建独立分组）
  const handleImportWholeWindow = async (
    win: OpenBrowserWindow,
    asNewSection: boolean,
  ) => {
    if (config.mode !== 'import-to-page') return;
    const count = await addBatchBookmarksToPage({
      pageId: config.page.id,
      sectionId: asNewSection ? undefined : targetSectionId || undefined,
      newSectionTitle: asNewSection
        ? `${win.label} (${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })})`
        : undefined,
      items: win.tabs.map((t) => ({
        title: t.title,
        url: t.url,
        customIcon: t.favIconUrl,
      })),
    });
    setJustAddedUrls((prev) => {
      const next = new Set(prev);
      for (const t of win.tabs) next.add(t.url);
      return next;
    });
    onImportedToPage(count);
  };

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isCreateMode) {
      const finalTitle = pageTitle.trim() || '新建自定义页';
      if (selectedUrls.size === 0) {
        const { page, addedCount } = await createCustomPageWithTabs({
          title: finalTitle,
        });
        await onCreatedPage(page.id, page.title, addedCount);
        onClose();
        return;
      }

      if (groupByWindow && windows.length > 1) {
        const groups = windows
          .map((w) => ({
            sectionTitle: w.label,
            items: w.tabs
              .filter((t) => selectedUrls.has(t.url))
              .map((t) => ({
                title: t.title,
                url: t.url,
                customIcon: t.favIconUrl,
              })),
          }))
          .filter((g) => g.items.length > 0);

        const { page, addedCount } = await createCustomPageWithTabs({
          title: finalTitle,
          groups,
        });
        await onCreatedPage(page.id, page.title, addedCount);
      } else {
        const flatItems: Array<{ title: string; url: string; customIcon?: string }> = [];
        const seen = new Set<string>();
        for (const w of windows) {
          for (const t of w.tabs) {
            if (selectedUrls.has(t.url) && !seen.has(t.url)) {
              seen.add(t.url);
              flatItems.push({
                title: t.title,
                url: t.url,
                customIcon: t.favIconUrl,
              });
            }
          }
        }
        const { page, addedCount } = await createCustomPageWithTabs({
          title: finalTitle,
          flatItems,
        });
        await onCreatedPage(page.id, page.title, addedCount);
      }
      onClose();
      return;
    }

    // import-to-page 批量导入已勾选标签页
    if (selectedUrls.size === 0) {
      setError('请先勾选要加入的标签页，或直接点击窗口右侧的「整窗加入」按钮');
      return;
    }

    const picked: Array<{ title: string; url: string; customIcon?: string }> = [];
    for (const w of windows) {
      for (const t of w.tabs) {
        if (selectedUrls.has(t.url)) {
          picked.push({
            title: t.title,
            url: t.url,
            customIcon: t.favIconUrl,
          });
        }
      }
    }

    const count = await addBatchBookmarksToPage({
      pageId: config.page.id,
      sectionId: targetSectionId || undefined,
      items: picked,
    });
    onImportedToPage(count);
    onClose();
  };

  return (
    <div className="ios-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
      <form
        onSubmit={handlePrimarySubmit}
        className="ios-sheet-enter ios-modal-sheet ios-specular-rim w-full max-w-2xl rounded-[28px] overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[26%] bg-[#0A84FF]/22 border border-[#409CFF]/35 text-[#64B5FF] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]">
              <AppWindow className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                {isCreateMode
                  ? '新建自定义页面（可一键带入已打开窗口）'
                  : `收录已打开窗口至「${config.page.title}」`}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                仅保存在主页沙盒内，绝不修改 Chrome 原生书签栏
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshOpenWindows}
              className="ios-press inline-flex items-center gap-1 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/12 px-3 py-1.5 text-xs text-slate-200 hover:text-white cursor-pointer"
              title="刷新已打开的浏览器窗口列表"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>刷新窗口</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ios-press rounded-full bg-white/10 hover:bg-white/18 p-1.5 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 主体内容 */}
        <div className="flex-1 overflow-y-auto pt-scroll-container p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* 新建页面模式：页面标题与快捷命名 */}
          {isCreateMode && (
            <div className="rounded-[22px] bg-white/[0.045] border border-white/12 p-4 space-y-3 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  新建页面名称
                </label>
                <input
                  type="text"
                  autoFocus
                  value={pageTitle}
                  onChange={(e) => setPageTitle(e.target.value)}
                  placeholder="例如：工作台 / 今日调研（留空默认“新建自定义页”）"
                  className="w-full rounded-2xl bg-black/30 border border-white/14 px-3.5 py-2.5 text-sm text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">快捷命名：</span>
                {QUICK_PAGE_TITLES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPageTitle(preset)}
                    className={`ios-press rounded-xl px-2.5 py-0.5 text-[11px] cursor-pointer ${
                      pageTitle === preset
                        ? 'bg-[#0A84FF]/25 text-sky-100 border border-[#409CFF]/45'
                        : 'bg-white/8 hover:bg-white/15 border border-transparent text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 导入已有页面模式：可选目标分组 */}
          {!isCreateMode && config.sections.length > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-[20px] bg-white/[0.045] border border-white/12 px-4 py-2.5">
              <span className="text-xs text-slate-300">默认加入分组：</span>
              <select
                value={targetSectionId}
                onChange={(e) => setTargetSectionId(e.target.value)}
                className="rounded-xl bg-slate-950/90 border border-white/14 px-3 py-1.5 text-xs text-white focus:border-[#409CFF] focus:outline-none"
              >
                {config.sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 当前已打开的窗口与标签页列表 */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {isCreateMode
                  ? '顺便勾选已打开的浏览器窗口/标签页导入（可不选直接建空白页）'
                  : '当前已打开的浏览器窗口'}
              </h4>
              {isCreateMode && windows.length > 1 && selectedUrls.size > 0 && (
                <div
                  onClick={() => setGroupByWindow(!groupByWindow)}
                  className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none"
                >
                  <span>按不同窗口自动拆分为屏内分组</span>
                  <IosSwitch
                    size="sm"
                    accent="blue"
                    checked={groupByWindow}
                    onChange={setGroupByWindow}
                    ariaLabel="按不同窗口自动拆分为屏内分组"
                  />
                </div>
              )}
            </div>

            {windows.length === 0 ? (
              <div className="rounded-[22px] border border-dashed border-white/14 bg-white/[0.025] p-8 text-center text-xs text-slate-400">
                当前未检测到其他已打开的网页标签页（打开任意网页后再点右上角「刷新窗口」即可看到）
              </div>
            ) : (
              <div className="space-y-3.5">
                {windows.map((win) => {
                  const selectableTabs = win.tabs.filter(
                    (t) => !existingUrlSet.has(t.url),
                  );
                  const allWindowSelected =
                    selectableTabs.length > 0 &&
                    selectableTabs.every((t) => selectedUrls.has(t.url));

                  return (
                    <div
                      key={win.windowId}
                      className="rounded-[22px] bg-white/[0.045] border border-white/12 overflow-hidden shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.1)]"
                    >
                      {/* 窗口头栏 */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.04] border-b border-white/8 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              win.focused ? 'bg-[#30D158] shadow-[0_0_6px_rgba(48,209,88,0.7)]' : 'bg-slate-400'
                            }`}
                          />
                          <span className="text-xs font-semibold text-white">
                            {win.label}
                          </span>
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">
                            {win.tabs.length} 个网页
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isCreateMode ? (
                            <>
                              <button
                                type="button"
                                disabled={selectableTabs.length === 0}
                                onClick={() => handleImportWholeWindow(win, false)}
                                className="ios-press inline-flex items-center gap-1 rounded-xl bg-[#0A84FF]/24 hover:bg-[#0A84FF]/34 border border-[#409CFF]/45 px-2.5 py-1 text-[11px] font-medium text-sky-100 disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                                <span>整窗加入本页</span>
                              </button>
                              <button
                                type="button"
                                disabled={selectableTabs.length === 0}
                                onClick={() => handleImportWholeWindow(win, true)}
                                className="ios-press inline-flex items-center gap-1 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 px-2.5 py-1 text-[11px] text-slate-200 disabled:opacity-40 cursor-pointer"
                                title="将该窗口所有网页作为一个独立新分组加入当前页"
                              >
                                <FolderPlus className="h-3 w-3" />
                                <span>整窗存为新分组</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleEntireWindow(win)}
                              className={`ios-press inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                allWindowSelected
                                  ? 'bg-[#0A84FF]/28 border-[#409CFF] text-white'
                                  : 'bg-white/8 hover:bg-white/15 border-white/12 text-slate-200'
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              <span>{allWindowSelected ? '取消全选此窗' : '一键全选此窗口'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 窗口下属标签页列表 */}
                      <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto pt-scroll-container">
                        {win.tabs.map((tab) => {
                          const alreadyInPage = existingUrlSet.has(tab.url);
                          const checked = selectedUrls.has(tab.url);
                          const iconSrc = tab.favIconUrl || getFaviconUrl(tab.url, 64);

                          let host = '';
                          try {
                            host = new URL(tab.url).hostname.replace(/^www\./i, '');
                          } catch {
                            host = tab.url;
                          }

                          return (
                            <div
                              key={`${win.windowId}_${tab.tabId}`}
                              onClick={() => {
                                if (!alreadyInPage) toggleTabUrl(tab.url);
                              }}
                              className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors ${
                                alreadyInPage
                                  ? 'opacity-55 cursor-default'
                                  : checked
                                    ? 'bg-[#0A84FF]/[0.14] cursor-pointer'
                                    : 'hover:bg-white/[0.05] cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div
                                  className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                    alreadyInPage
                                      ? 'border-[#30D158]/60 bg-[#34C759]/24 text-[#30D158]'
                                      : checked
                                        ? 'border-[#409CFF] bg-[#0A84FF] text-white shadow-[0_2px_6px_rgba(10,132,255,0.45)]'
                                        : 'border-white/25 bg-black/20'
                                  }`}
                                >
                                  {(alreadyInPage || checked) && (
                                    <Check className="h-3 w-3" />
                                  )}
                                </div>

                                <div className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-[26%] bg-white/12 border border-white/14 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28)] overflow-hidden">
                                  {iconSrc ? (
                                    <img
                                      src={iconSrc}
                                      alt=""
                                      className="h-4 w-4 object-contain"
                                      onError={(e) => {
                                        (e.currentTarget as HTMLImageElement).style.display =
                                          'none';
                                      }}
                                    />
                                  ) : (
                                    <span className="text-[10px] font-bold text-sky-300">
                                      {getInitialBadgeText(tab.title, tab.url)}
                                    </span>
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium text-slate-100">
                                    {tab.title}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-400">
                                    {host}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0">
                                {alreadyInPage ? (
                                  <span className="rounded-full bg-[#34C759]/16 border border-[#30D158]/32 px-2 py-0.5 text-[10px] text-emerald-300">
                                    已在页内
                                  </span>
                                ) : !isCreateMode ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleQuickAddSingleTab(tab);
                                    }}
                                    className="ios-press rounded-xl bg-white/10 hover:bg-[#0A84FF]/26 border border-white/12 hover:border-[#409CFF]/45 px-2.5 py-1 text-[11px] text-slate-200 hover:text-white cursor-pointer"
                                  >
                                    + 秒加
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 底栏提交按钮 */}
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 bg-black/25">
          <span className="text-xs text-slate-400">
            {selectedUrls.size > 0
              ? `已勾选 ${selectedUrls.size} 个打开的网页`
              : isCreateMode
                ? '未勾选网页时将直接创建空白页面'
                : '可点右侧「整窗加入 / 秒加」，或勾选多项批量加入'}
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="ios-press rounded-2xl bg-white/10 hover:bg-white/16 border border-white/12 px-4 py-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              关闭
            </button>
            {(isCreateMode || selectedUrls.size > 0) && (
              <button
                type="submit"
                className="ios-press rounded-2xl bg-[#0A84FF] hover:bg-[#339AFF] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(10,132,255,0.36),inset_0_1px_0.5px_rgba(255,255,255,0.35)] cursor-pointer"
              >
                {isCreateMode
                  ? selectedUrls.size > 0
                    ? `创建页面并加入 (${selectedUrls.size})`
                    : '创建空白页面'
                  : `批量加入已选 (${selectedUrls.size})`}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
