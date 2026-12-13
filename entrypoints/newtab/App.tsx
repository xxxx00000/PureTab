import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  addLocalBookmark,
  createCustomPage,
  createCustomSection,
  deleteLocalBookmark,
  deleteLocalPage,
  deleteLocalSection,
  ensureInitialBookmarksImported,
  mergePromotedPageBackToParent,
  promoteSectionToIndependentPage,
  resetPageToChromeState,
  syncAllFromChrome,
  syncSinglePageFromChrome,
  syncSingleSectionFromChrome,
  updateLocalBookmark,
} from '@/lib/bookmark-sync';
import { BUILTIN_SEARCH_ENGINES } from '@/lib/search-engines';
import { db } from '@/lib/db';
import {
  DEFAULT_SEARCH_BOX_STYLE,
  DEFAULT_SWITCHER_PREFS,
  DEFAULT_WALLPAPER_SETTINGS,
  getSearchBoxStyle,
  getSearchEngines,
  getSelectedEngineId,
  getSwitcherPrefs,
  getWallpaperSettings,
} from '@/lib/shared-storage';
import type {
  SearchBoxStyleSettings,
  SearchEngine,
  SwitcherPreferences,
  SyncSummary,
  WallpaperSettings,
} from '@/lib/types';
import { BookmarkEditModal, type DialogMode } from './components/BookmarkEditModal';
import { BookmarkScreen } from './components/BookmarkScreen';
import { EngineManagerModal } from './components/EngineManagerModal';
import { HeroSearchScreen } from './components/HeroSearchScreen';
import { OpenTabsModal, type OpenTabsModalConfig } from './components/OpenTabsModal';
import { SidePageNav } from './components/SidePageNav';
import { WallpaperLayer } from './components/WallpaperLayer';
import { WallpaperModal } from './components/WallpaperModal';
import { useOverscrollPager } from './hooks/useOverscrollPager';

function formatSyncToast(prefix: string, summary: SyncSummary): string {
  const totalChanges =
    summary.addedPages +
    summary.addedSections +
    summary.addedBookmarks +
    summary.updatedBookmarks;
  if (totalChanges === 0) {
    return `${prefix}：当前已是最新状态`;
  }
  const parts: string[] = [];
  if (summary.addedPages > 0) parts.push(`新增 ${summary.addedPages} 个界面`);
  if (summary.addedSections > 0) parts.push(`新增 ${summary.addedSections} 个分组`);
  if (summary.addedBookmarks > 0) parts.push(`新增 ${summary.addedBookmarks} 个书签`);
  if (summary.updatedBookmarks > 0) parts.push(`更新 ${summary.updatedBookmarks} 个书签`);
  return `${prefix}：${parts.join('，')}`;
}

interface ToastPayload {
  text: string;
  seq: number;
}

const DynamicIslandToast: React.FC<{ toast: ToastPayload | null }> = ({ toast }) => {
  const [rendered, setRendered] = useState<ToastPayload | null>(toast);
  const [phase, setPhase] = useState<'entering' | 'open' | 'pulsing' | 'exiting'>(
    toast ? 'open' : 'entering',
  );
  const renderedRef = useRef<ToastPayload | null>(toast);
  renderedRef.current = rendered;

  useEffect(() => {
    let raf1: number | null = null;
    let raf2: number | null = null;
    let timer: number | null = null;

    if (toast) {
      const wasAlreadyMounted = renderedRef.current !== null;
      setRendered(toast);

      if (wasAlreadyMounted) {
        // 已处于展开或半收起态：不销毁节点，直接从当前插值帧弹性微脉动过渡回稳态
        setPhase('pulsing');
        timer = window.setTimeout(() => {
          setPhase('open');
        }, 160);
      } else {
        setPhase('entering');
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            setPhase('open');
          });
        });
      }
    } else if (renderedRef.current) {
      setPhase('exiting');
      timer = window.setTimeout(() => {
        setRendered(null);
      }, 280);
    }

    return () => {
      if (raf1 !== null) cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [toast]);

  if (!rendered) return null;

  const isError = rendered.text.startsWith('同步失败') || rendered.text.includes('失败');
  const isSync =
    rendered.text.includes('同步') ||
    rendered.text.includes('构建') ||
    rendered.text.includes('重置');

  const motionStyle: React.CSSProperties =
    phase === 'entering'
      ? {
          opacity: 0,
          transform: 'translate3d(0, -10px, 0) scaleX(0.54) scaleY(0.72)',
          filter: 'blur(4px)',
          transformOrigin: 'top center',
          transition: 'none',
        }
      : phase === 'exiting'
        ? {
            opacity: 0,
            transform: 'translate3d(0, -8px, 0) scaleX(0.56) scaleY(0.74)',
            filter: 'blur(2px)',
            transformOrigin: 'top center',
            transition:
              'transform 260ms cubic-bezier(0.32, 0.72, 0, 1), opacity 240ms cubic-bezier(0.32, 0.72, 0, 1), filter 240ms cubic-bezier(0.32, 0.72, 0, 1)',
          }
        : phase === 'pulsing'
          ? {
              opacity: 1,
              transform: 'translate3d(0, 0, 0) scaleX(1.035) scaleY(1.035)',
              filter: 'blur(0px)',
              transformOrigin: 'top center',
              transition:
                'transform 160ms cubic-bezier(0.32, 0.72, 0, 1), opacity 180ms cubic-bezier(0.32, 0.72, 0, 1), filter 180ms cubic-bezier(0.32, 0.72, 0, 1)',
            }
          : {
              opacity: 1,
              transform: 'translate3d(0, 0, 0) scaleX(1) scaleY(1)',
              filter: 'blur(0px)',
              transformOrigin: 'top center',
              transition:
                'transform 400ms cubic-bezier(0.32, 0.72, 0, 1), opacity 280ms cubic-bezier(0.32, 0.72, 0, 1), filter 280ms cubic-bezier(0.32, 0.72, 0, 1)',
            };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-3.5 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw]"
    >
      <div
        style={motionStyle}
        className="flex items-center gap-2.5 rounded-full bg-[#070a12]/90 backdrop-blur-2xl border border-white/[0.16] pl-2.5 pr-4 py-2 text-xs font-medium text-white shadow-[0_20px_48px_-6px_rgba(0,0,0,0.72),0_0_0_0.5px_rgba(255,255,255,0.08),inset_0_1px_0.5px_rgba(255,255,255,0.32)]"
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isError
              ? 'bg-rose-500/22 text-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
              : isSync
                ? 'bg-[#0A84FF]/24 text-[#409CFF] shadow-[0_0_10px_rgba(10,132,255,0.38)]'
                : 'bg-[#34C759]/24 text-[#30D158] shadow-[0_0_10px_rgba(48,209,88,0.35)]'
          }`}
        >
          {isError ? (
            <AlertCircle className="h-3.5 w-3.5" />
          ) : isSync ? (
            <Sparkles className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
        </span>
        <span className="truncate leading-snug tracking-tight text-slate-100">
          {rendered.text}
        </span>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const [engines, setEngines] = useState<SearchEngine[]>(BUILTIN_SEARCH_ENGINES);
  const [selectedEngineId, setSelectedEngineId] = useState<string>('bing');
  const [wallpaper, setWallpaper] = useState<WallpaperSettings>(
    DEFAULT_WALLPAPER_SETTINGS,
  );
  const [searchBoxStyle, setSearchBoxStyle] = useState<SearchBoxStyleSettings>(
    DEFAULT_SEARCH_BOX_STYLE,
  );
  const [switcherPrefs, setSwitcherPrefs] =
    useState<SwitcherPreferences>(DEFAULT_SWITCHER_PREFS);

  const [isRepositioningSearch, setIsRepositioningSearch] = useState(false);
  const [engineModalOpen, setEngineModalOpen] = useState(false);
  const [wallpaperModalOpen, setWallpaperModalOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogMode | null>(null);
  const [openTabsModal, setOpenTabsModal] = useState<OpenTabsModalConfig | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<ToastPayload | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);
  const scrollContainersRef = useRef<Map<number, HTMLDivElement | null>>(new Map());
  const prevActiveRef = useRef(0);
  const [prevRenderedIndex, setPrevRenderedIndex] = useState(0);

  const showToast = useCallback((msg: string) => {
    toastSeqRef.current += 1;
    setToast({ text: msg, seq: toastSeqRef.current });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const pages = useLiveQuery(() => db.pages.orderBy('order').toArray(), []) ?? [];
  const allSections = useLiveQuery(() => db.sections.toArray(), []) ?? [];
  const allBookmarks = useLiveQuery(() => db.bookmarks.toArray(), []) ?? [];

  const bookmarkScreenCount = Math.max(1, pages.length);
  const totalScreens = 1 + bookmarkScreenCount;
  const anyModalOpen =
    engineModalOpen ||
    wallpaperModalOpen ||
    dialog !== null ||
    openTabsModal !== null ||
    isRepositioningSearch;

  const getScrollContainer = useCallback(
    (screenIdx: number) => scrollContainersRef.current.get(screenIdx) ?? null,
    [],
  );

  const { activeIndex, isTransitioning, overscrollHint, pullOffsetPx, goToScreen } =
    useOverscrollPager({
      totalScreens,
      disabled: anyModalOpen,
      getScrollContainer,
    });

  useEffect(() => {
    if (activeIndex !== prevActiveRef.current) {
      setPrevRenderedIndex(prevActiveRef.current);
      prevActiveRef.current = activeIndex;
    }
  }, [activeIndex]);

  useEffect(() => {
    void (async () => {
      const [
        loadedEngines,
        loadedSelectedId,
        loadedWall,
        loadedSearchStyle,
        loadedSwitcher,
      ] = await Promise.all([
        getSearchEngines(),
        getSelectedEngineId(),
        getWallpaperSettings(),
        getSearchBoxStyle(),
        getSwitcherPrefs(),
      ]);
      setEngines(loadedEngines);
      setSelectedEngineId(loadedSelectedId);
      setWallpaper(loadedWall);
      setSearchBoxStyle(loadedSearchStyle);
      setSwitcherPrefs(loadedSwitcher);

      try {
        const imported = await ensureInitialBookmarksImported();
        if (imported) {
          showToast('已从 Chrome 书签自动构建初始分屏（本地编辑不会修改浏览器书签）');
        }
      } catch {
        // 非扩展环境忽略
      }
    })();
  }, [showToast]);

  const handleGlobalSync = async () => {
    setIsSyncing(true);
    try {
      const summary = await syncAllFromChrome();
      showToast(formatSyncToast('全局同步完成', summary));
    } catch (err) {
      showToast(`同步失败：${err instanceof Error ? err.message : '无法读取浏览器书签'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncSinglePage = async (pageId: string) => {
    setIsSyncing(true);
    try {
      const summary = await syncSinglePageFromChrome(pageId);
      showToast(formatSyncToast('本页同步完成', summary));
    } catch (err) {
      showToast(`同步失败：${err instanceof Error ? err.message : '未知错误'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncSingleSection = async (sectionId: string) => {
    setIsSyncing(true);
    try {
      const summary = await syncSingleSectionFromChrome(sectionId);
      showToast(formatSyncToast('二级分组同步完成', summary));
    } catch (err) {
      showToast(`同步失败：${err instanceof Error ? err.message : '未知错误'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePromoteSection = async (sectionId: string) => {
    const newPageId = await promoteSectionToIndependentPage(sectionId);
    if (newPageId) {
      const updatedPages = await db.pages.orderBy('order').toArray();
      const idx = updatedPages.findIndex((p) => p.id === newPageId);
      if (idx !== -1) {
        goToScreen(idx + 1);
      }
      showToast('已将该二级分组拆分为独立界面');
    }
  };

  const handleMergeBackPage = async (pageId: string) => {
    const parentId = await mergePromotedPageBackToParent(pageId);
    if (parentId) {
      const updatedPages = await db.pages.orderBy('order').toArray();
      const idx = updatedPages.findIndex((p) => p.id === parentId);
      if (idx !== -1) {
        goToScreen(idx + 1);
      }
      showToast('已合并回原一级书签界面');
    }
  };

  /**
   * 景深视差层叠动画样式计算：
   * - 仅挂载相邻与正在退场的最多 3 个界面，杜绝大数量分屏重绘卡顿
   * - 上方界面轻微后退缩放 (-28% Y + scale 0.96 + 渐隐)，下方界面轻盈滑入
   * - 静止且无弹性拉动时，当前激活屏设置 transform: 'none'，确保内部拖拽与字体亚像素渲染绝对纯净
   */
  const getScreenLayerStyle = (screenIdx: number): React.CSSProperties => {
    const isCurrent = screenIdx === activeIndex;
    const isAbove = screenIdx < activeIndex;

    if (isCurrent) {
      const hasPull = Math.abs(pullOffsetPx) >= 0.5;
      if (!hasPull && !isTransitioning) {
        return {
          transform: 'none',
          opacity: 1,
          zIndex: 20,
          pointerEvents: 'auto',
          transition: 'opacity 460ms cubic-bezier(0.32, 0.72, 0, 1)',
        };
      }

      const pullScale = 1 - Math.min(0.025, Math.abs(pullOffsetPx) * 0.00035);
      return {
        transform: hasPull
          ? `translate3d(0, ${pullOffsetPx.toFixed(1)}px, 0) scale(${pullScale.toFixed(4)})`
          : 'translate3d(0, 0px, 0) scale(1)',
        opacity: 1,
        zIndex: 20,
        pointerEvents: 'auto',
        willChange: 'transform, opacity',
        transition: hasPull
          ? 'opacity 200ms ease-out'
          : 'transform 480ms cubic-bezier(0.32, 0.72, 0, 1), opacity 400ms cubic-bezier(0.32, 0.72, 0, 1)',
      };
    }

    if (isAbove) {
      return {
        transform: 'translate3d(0, -26%, 0) scale(0.955)',
        opacity: 0,
        zIndex: 10,
        pointerEvents: 'none',
        willChange: 'transform, opacity',
        transition:
          'transform 480ms cubic-bezier(0.32, 0.72, 0, 1), opacity 360ms cubic-bezier(0.32, 0.72, 0, 1)',
      };
    }

    // 位于当前视口下方的待进入界面：随用户在底部下拉蓄力可微微提前上浮呼应
    const peekOffset =
      screenIdx === activeIndex + 1 && pullOffsetPx < -1
        ? Math.max(88, 100 + pullOffsetPx * 0.18)
        : 100;

    return {
      transform: `translate3d(0, ${peekOffset.toFixed(2)}%, 0) scale(0.985)`,
      opacity: pullOffsetPx < -8 && screenIdx === activeIndex + 1 ? 0.34 : 0,
      zIndex: 25,
      pointerEvents: 'none',
      willChange: 'transform, opacity',
      transition:
        pullOffsetPx < -1
          ? 'none'
          : 'transform 480ms cubic-bezier(0.32, 0.72, 0, 1), opacity 380ms cubic-bezier(0.32, 0.72, 0, 1)',
    };
  };

  const shouldMountScreen = (screenIdx: number): boolean => {
    if (Math.abs(screenIdx - activeIndex) <= 1) return true;
    if (isTransitioning && screenIdx === prevRenderedIndex) return true;
    return false;
  };

  const nextScreenLabel = (() => {
    if (!overscrollHint) return '';
    if (overscrollHint.direction === 'prev') {
      if (activeIndex === 1) return '返回：纯净搜索首屏';
      return `上一界面：${pages[activeIndex - 2]?.title ?? ''}`;
    }
    return `下一界面：${pages[activeIndex]?.title ?? ''}`;
  })();

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <WallpaperLayer settings={wallpaper} isBookmarkView={activeIndex > 0} />

      {/* 三屏虚拟景深视口层 */}
      <div className="relative h-screen w-screen overflow-hidden">
        {/* 第 0 屏：纯净壁纸 + 可定制搜索框 */}
        {shouldMountScreen(0) && (
          <div className="absolute inset-0" style={getScreenLayerStyle(0)}>
            <HeroSearchScreen
              engines={engines}
              selectedEngineId={selectedEngineId}
              searchBoxStyle={searchBoxStyle}
              isRepositioning={isRepositioningSearch}
              onToggleRepositioning={setIsRepositioningSearch}
              onSearchBoxStyleChange={setSearchBoxStyle}
              onSelectEngine={setSelectedEngineId}
              onOpenEngineManager={() => setEngineModalOpen(true)}
              onOpenWallpaperModal={() => setWallpaperModalOpen(true)}
              onEnterBookmarks={() => goToScreen(1)}
              bookmarkPageCount={pages.length}
              showScrollHint={wallpaper.showScrollHint}
            />
          </div>
        )}

        {/* 第 1..N 屏：分级书签画布 */}
        {pages.length === 0 ? (
          shouldMountScreen(1) && (
            <div className="absolute inset-0" style={getScreenLayerStyle(1)}>
              <section className="flex h-screen w-full flex-col items-center justify-center px-6">
                <div className="max-w-md rounded-[28px] ios-modal-sheet ios-specular-rim p-8 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[26%] bg-[#0A84FF]/22 border border-[#409CFF]/35 text-[#64B5FF] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35)]">
                    <Bookmark className="h-6 w-6" />
                  </div>
                  <h2 className="text-lg font-semibold text-white">
                    书签分屏空间尚未初始化
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-300/90">
                    你可以一键从 Chrome 书签栏同步生成多级分屏界面，或直接创建纯本地专属书签页。主页内的一切增删改排均不会修改你的浏览器书签。
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={handleGlobalSync}
                      className="ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#0A84FF] hover:bg-[#339AFF] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(10,132,255,0.38),inset_0_1px_0.5px_rgba(255,255,255,0.36)] cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                      />
                      <span>一键同步 Chrome 书签</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenTabsModal({ mode: 'create-page' })}
                      className="ios-press ios-glass-pill inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.18] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>新建页面 / 收录已开窗口</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )
        ) : (
          pages.map((page, idx) => {
            const screenIdx = idx + 1;
            if (!shouldMountScreen(screenIdx)) return null;

            const pageSections = allSections.filter((s) => s.pageId === page.id);
            const pageItems = allBookmarks.filter((b) => b.pageId === page.id);

            return (
              <div
                key={page.id}
                className="absolute inset-0"
                style={getScreenLayerStyle(screenIdx)}
              >
                <BookmarkScreen
                  page={page}
                  sections={pageSections}
                  items={pageItems}
                  pageIndex={idx + 1}
                  totalBookmarkPages={pages.length}
                  scrollContainerRef={(el) => {
                    scrollContainersRef.current.set(screenIdx, el);
                  }}
                  isSyncing={isSyncing}
                  onSyncPage={handleSyncSinglePage}
                  onSyncSection={handleSyncSingleSection}
                  onPromoteSection={handlePromoteSection}
                  onMergeBackPage={handleMergeBackPage}
                  onResetPage={(pageId) =>
                    setDialog({
                      kind: 'confirm-action',
                      title: '重置本页为 Chrome 原生状态？',
                      description:
                        '该操作会清空本页内的自定义标题、排序和本地删除记录，并严格按 Chrome 当前对应文件夹重新生成本页内容（不影响其他界面）。',
                      confirmLabel: '确认重置',
                      danger: true,
                      onConfirm: async () => {
                        await resetPageToChromeState(pageId);
                        showToast('已重置为 Chrome 原生书签状态');
                      },
                    })
                  }
                  onDeletePage={(pageId) =>
                    setDialog({
                      kind: 'confirm-action',
                      title: '从主页移除此书签界面？',
                      description:
                        '仅从当前主页插件中移除该界面，你的 Chrome 浏览器原生书签栏不会受到任何影响。',
                      confirmLabel: '确认移除',
                      danger: true,
                      onConfirm: async () => {
                        await deleteLocalPage(pageId);
                        showToast('已从主页移除该界面');
                      },
                    })
                  }
                  onRenamePage={(p) =>
                    setDialog({
                      kind: 'rename-page',
                      pageId: p.id,
                      initialTitle: p.title,
                    })
                  }
                  onAddSection={(pageId) =>
                    setDialog({ kind: 'create-section', pageId })
                  }
                  onRenameSection={(sec) =>
                    setDialog({
                      kind: 'rename-section',
                      sectionId: sec.id,
                      initialTitle: sec.title,
                    })
                  }
                  onDeleteSection={(sec) =>
                    setDialog({
                      kind: 'confirm-action',
                      title: `移除分组「${sec.title}」？`,
                      description:
                        '该分组及其书签将从主页隐藏，不会删除 Chrome 浏览器中的原生书签。',
                      confirmLabel: '确认移除',
                      danger: true,
                      onConfirm: async () => {
                        await deleteLocalSection(sec.id);
                        showToast('已移除该分组');
                      },
                    })
                  }
                  onAddBookmark={(pageId, defaultSectionId) =>
                    setDialog({
                      kind: 'add-bookmark',
                      pageId,
                      defaultSectionId,
                      sections: [...pageSections].sort((a, b) => a.order - b.order),
                    })
                  }
                  onOpenWindowImporter={(targetPage) =>
                    setOpenTabsModal({
                      mode: 'import-to-page',
                      page: targetPage,
                      sections: [...pageSections].sort((a, b) => a.order - b.order),
                      existingUrls: pageItems.map((i) => i.url),
                    })
                  }
                  onCreateNewPage={() => setOpenTabsModal({ mode: 'create-page' })}
                  onEditBookmark={(item) =>
                    setDialog({
                      kind: 'edit-bookmark',
                      bookmarkId: item.id,
                      initialTitle: item.title,
                      initialUrl: item.url,
                    })
                  }
                  onDeleteBookmark={async (item) => {
                    await deleteLocalBookmark(item.id);
                    showToast(`已移除「${item.title}」（不影响 Chrome 书签）`);
                  }}
                />
              </div>
            );
          })
        )}
      </div>

      {/* 触底/触顶滚轮翻页蓄力微提示 */}
      {overscrollHint && nextScreenLabel && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center gap-2.5 rounded-full ios-glass ios-specular-rim px-4 py-1.5 text-xs text-sky-100 transition-opacity duration-200 ${
            overscrollHint.direction === 'prev' ? 'top-5' : 'bottom-5'
          }`}
        >
          {overscrollHint.direction === 'prev' ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#409CFF]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#409CFF]" />
          )}
          <span className="font-medium">继续滚动 · {nextScreenLabel}</span>
          <div className="h-1.5 w-12 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0A84FF] to-[#5AC8FA] transition-[width] duration-75"
              style={{ width: `${Math.round(overscrollHint.progress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* 右侧极简分屏锚点导航与全局同步栏 */}
      <SidePageNav
        pages={pages}
        activeScreenIndex={activeIndex}
        isSyncing={isSyncing}
        onSelectScreen={(idx) => {
          setIsRepositioningSearch(false);
          goToScreen(idx);
        }}
        onGlobalSync={handleGlobalSync}
        onCreatePage={() => setOpenTabsModal({ mode: 'create-page' })}
      />

      {/* 顶部居中 iOS Dynamic Island 灵动岛流体通知 */}
      <DynamicIslandToast toast={toast} />

      <EngineManagerModal
        open={engineModalOpen}
        engines={engines}
        onClose={() => setEngineModalOpen(false)}
        onUpdated={setEngines}
      />

      <WallpaperModal
        open={wallpaperModalOpen}
        wallpaper={wallpaper}
        searchBoxStyle={searchBoxStyle}
        switcherPrefs={switcherPrefs}
        onClose={() => setWallpaperModalOpen(false)}
        onStartFreeReposition={() => {
          goToScreen(0);
          setIsRepositioningSearch(true);
        }}
        onWallpaperChange={setWallpaper}
        onSearchBoxStyleChange={setSearchBoxStyle}
        onSwitcherPrefsChange={setSwitcherPrefs}
      />

      <OpenTabsModal
        config={openTabsModal}
        onClose={() => setOpenTabsModal(null)}
        onCreatedPage={async (pageId, title, addedCount) => {
          const updated = await db.pages.orderBy('order').toArray();
          const idx = updated.findIndex((p) => p.id === pageId);
          if (idx !== -1) goToScreen(idx + 1);
          showToast(
            addedCount > 0
              ? `已创建页面「${title}」并导入 ${addedCount} 个已打开网页`
              : `已创建空白自定义页「${title}」`,
          );
        }}
        onImportedToPage={(addedCount) => {
          showToast(
            addedCount > 0
              ? `已将 ${addedCount} 个打开的网页加入当前页`
              : '所选网页已在当前页面内，无需重复添加',
          );
        }}
      />

      <BookmarkEditModal
        dialog={dialog}
        onClose={() => setDialog(null)}
        onSubmitBookmarkAdd={async (params) => {
          await addLocalBookmark(params);
          showToast('已新增主页书签');
        }}
        onSubmitBookmarkEdit={async (bookmarkId, updates) => {
          await updateLocalBookmark(bookmarkId, updates);
          showToast('已保存书签修改');
        }}
        onSubmitPageCreate={async (title) => {
          const created = await createCustomPage(title);
          const updated = await db.pages.orderBy('order').toArray();
          const idx = updated.findIndex((p) => p.id === created.id);
          if (idx !== -1) goToScreen(idx + 1);
          showToast(`已创建界面「${created.title}」`);
        }}
        onSubmitPageRename={async (pageId, title) => {
          await db.pages.update(pageId, {
            title: title.trim(),
            isTitleModified: true,
          });
          showToast('已更新界面名称');
        }}
        onSubmitSectionCreate={async (pageId, title) => {
          await createCustomSection(pageId, title);
          showToast('已新建分组');
        }}
        onSubmitSectionRename={async (sectionId, title) => {
          await db.sections.update(sectionId, {
            title: title.trim(),
            isTitleModified: true,
          });
          showToast('已更新分组名称');
        }}
      />
    </div>
  );
};
