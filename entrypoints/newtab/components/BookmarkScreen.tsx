import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import {
  AppWindow,
  ArrowUpLeft,
  FilePlus2,
  FolderPlus,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  SplitSquareVertical,
  Trash2,
} from 'lucide-react';
import { commitSectionBookmarkLayout } from '@/lib/bookmark-sync';
import type {
  LocalBookmarkItem,
  LocalBookmarkPage,
  LocalBookmarkSection,
} from '@/lib/types';
import { BookmarkCardVisual, SortableBookmarkGrid } from './SortableBookmarkGrid';

interface BookmarkScreenProps {
  page: LocalBookmarkPage;
  sections: LocalBookmarkSection[];
  items: LocalBookmarkItem[];
  pageIndex: number;
  totalBookmarkPages: number;
  scrollContainerRef: (el: HTMLDivElement | null) => void;
  isSyncing: boolean;
  onSyncPage: (pageId: string) => void;
  onSyncSection: (sectionId: string) => void;
  onPromoteSection: (sectionId: string) => void;
  onMergeBackPage: (pageId: string) => void;
  onResetPage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onRenamePage: (page: LocalBookmarkPage) => void;
  onAddSection: (pageId: string) => void;
  onRenameSection: (section: LocalBookmarkSection) => void;
  onDeleteSection: (section: LocalBookmarkSection) => void;
  onAddBookmark: (pageId: string, sectionId?: string) => void;
  onOpenWindowImporter: (page: LocalBookmarkPage) => void;
  onCreateNewPage: () => void;
  onEditBookmark: (item: LocalBookmarkItem) => void;
  onDeleteBookmark: (item: LocalBookmarkItem) => void;
}

const dropAnimationConfig = {
  duration: 220,
  easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: { opacity: '0.35' },
    },
  }),
};

export const BookmarkScreen: React.FC<BookmarkScreenProps> = ({
  page,
  sections,
  items,
  pageIndex,
  totalBookmarkPages,
  scrollContainerRef,
  isSyncing,
  onSyncPage,
  onSyncSection,
  onPromoteSection,
  onMergeBackPage,
  onResetPage,
  onDeletePage,
  onRenamePage,
  onAddSection,
  onRenameSection,
  onDeleteSection,
  onAddBookmark,
  onOpenWindowImporter,
  onCreateNewPage,
  onEditBookmark,
  onDeleteBookmark,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isCondensed, setIsCondensed] = useState(false);
  const [condensedMinHeight, setCondensedMinHeight] = useState(0);
  const [optimisticItems, setOptimisticItems] = useState<LocalBookmarkItem[]>(items);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const localScrollRef = useRef<HTMLDivElement | null>(null);
  const contentWrapRef = useRef<HTMLDivElement | null>(null);
  const scrollRefCallback = useRef(scrollContainerRef);
  scrollRefCallback.current = scrollContainerRef;

  const updateCondenseForScroll = useCallback((el: HTMLDivElement) => {
    const y = el.scrollTop;
    setIsCondensed((prev) => {
      if (prev) {
        if (y < 16) {
          setCondensedMinHeight(0);
          return false;
        }
        return true;
      }
      if (y > 36 && el.scrollHeight - el.clientHeight > 36) {
        setCondensedMinHeight(contentWrapRef.current?.offsetHeight ?? 0);
        return true;
      }
      return false;
    });
  }, []);

  const bindScrollContainer = useCallback(
    (el: HTMLDivElement | null) => {
      localScrollRef.current = el;
      scrollRefCallback.current(el);
      if (el) {
        updateCondenseForScroll(el);
      }
    },
    [updateCondenseForScroll],
  );

  useEffect(() => {
    const el = localScrollRef.current;
    if (!el) return;
    if (el.scrollTop < 16) {
      setIsCondensed(false);
      setCondensedMinHeight(0);
    }
  }, [optimisticItems.length, sections.length]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  // 非拖拽态实时同步数据库变更；拖拽态使用内存乐观状态零延迟跟手
  useEffect(() => {
    if (!activeDragId) {
      setOptimisticItems([...items].sort((a, b) => a.order - b.order));
    }
  }, [items, activeDragId]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
  );

  const sortedSections = useMemo(
    () => [...sections].sort((a, b) => a.order - b.order),
    [sections],
  );

  const activeDragItem = useMemo(
    () =>
      activeDragId
        ? optimisticItems.find((i) => i.id === activeDragId) ?? null
        : null,
    [activeDragId, optimisticItems],
  );

  const findSectionIdForTarget = (targetId: string, list: LocalBookmarkItem[]): string | null => {
    if (targetId.startsWith('section-drop:')) {
      return targetId.replace('section-drop:', '');
    }
    return list.find((i) => i.id === targetId)?.sectionId ?? null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    setOptimisticItems((prev) => {
      const sourceSecId = findSectionIdForTarget(activeId, prev);
      const destSecId = findSectionIdForTarget(overId, prev);
      if (!sourceSecId || !destSecId || sourceSecId === destSecId) {
        return prev;
      }

      const activeIdx = prev.findIndex((i) => i.id === activeId);
      if (activeIdx === -1) return prev;

      const movedItem: LocalBookmarkItem = {
        ...prev[activeIdx],
        sectionId: destSecId,
      };
      const withoutActive = prev.filter((i) => i.id !== activeId);

      const overIdx = withoutActive.findIndex((i) => i.id === overId);
      if (overIdx === -1) {
        return [...withoutActive, movedItem];
      }
      const next = [...withoutActive];
      next.splice(overIdx, 0, movedItem);
      return next;
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeId = String(active.id);

    if (!over) {
      setActiveDragId(null);
      return;
    }

    const overId = String(over.id);

    setOptimisticItems((prev) => {
      let nextList = [...prev];
      const activeItem = nextList.find((i) => i.id === activeId);
      if (!activeItem) return prev;

      const targetSecId = findSectionIdForTarget(overId, nextList) ?? activeItem.sectionId;

      if (activeId !== overId && !overId.startsWith('section-drop:')) {
        const secItems = nextList.filter((i) => i.sectionId === targetSecId);
        const oldIdx = secItems.findIndex((i) => i.id === activeId);
        const newIdx = secItems.findIndex((i) => i.id === overId);
        if (oldIdx !== -1 && newIdx !== -1) {
          const reorderedSec = arrayMove(secItems, oldIdx, newIdx).map((it, idx) => ({
            ...it,
            order: idx,
          }));
          const otherItems = nextList.filter((i) => i.sectionId !== targetSecId);
          nextList = [...otherItems, ...reorderedSec];
        }
      }

      // 整理各分组最新顺序并异步写入 IndexedDB，UI 同步零延迟就位
      const patches: Array<{ id: string; sectionId: string; order: number }> = [];
      const bySec = new Map<string, LocalBookmarkItem[]>();
      for (const item of nextList) {
        const bucket = bySec.get(item.sectionId) ?? [];
        bucket.push(item);
        bySec.set(item.sectionId, bucket);
      }
      const normalizedAll: LocalBookmarkItem[] = [];
      for (const [secId, bucket] of bySec.entries()) {
        bucket.forEach((it, idx) => {
          const updated = { ...it, sectionId: secId, order: idx };
          normalizedAll.push(updated);
          patches.push({ id: it.id, sectionId: secId, order: idx });
        });
      }

      void commitSectionBookmarkLayout(patches);
      return normalizedAll;
    });

    setActiveDragId(null);
  };

  const levelBadge = (() => {
    if (page.level === 'root-loose') {
      return {
        text: '书签栏直属',
        color: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      };
    }
    if (page.level === 1) {
      return {
        text: '一级书签界面',
        color: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      };
    }
    if (page.level === 2) {
      return {
        text: '二级独立界面',
        color: 'bg-violet-500/20 text-violet-300 border-violet-400/30',
      };
    }
    return {
      text: '主页自建界面',
      color: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    };
  })();

  return (
    <section className="relative h-screen w-full flex flex-col">
      <div
        ref={bindScrollContainer}
        onScroll={(e) => {
          updateCondenseForScroll(e.currentTarget);
        }}
        className="pt-scroll-container flex-1 overflow-y-auto px-6 sm:px-12 lg:px-20 pr-16 sm:pr-24 py-8"
      >
        <div
          ref={contentWrapRef}
          style={
            isCondensed && condensedMinHeight > 0
              ? { minHeight: `${condensedMinHeight}px` }
              : undefined
          }
          className="mx-auto max-w-6xl pb-16"
        >
          {/* iOS Dynamic Chrome 自适应悬浮顶栏：下滑自动收拢为液态玻璃胶囊导航栏，回顶舒展还原 */}
          <header
            onPointerMove={(e) => {
              if (!isCondensed) return;
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
              e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
            }}
            className={`group sticky top-3 z-30 mb-7 min-h-[58px] flex flex-wrap items-center justify-between gap-3 transition-[padding,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
              isCondensed
                ? 'rounded-[22px] px-4 py-2'
                : 'border-b border-white/10 pb-4 pt-1 px-0.5'
            }`}
          >
            {/* 独立液态玻璃背景层：避免 header 成为 Backdrop Root 导致更多菜单丢失模糊 */}
            {isCondensed && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[22px] ios-glass ios-specular-rim ios-sheen"
              />
            )}
            <div className="relative z-10 flex items-center gap-2.5 min-w-0">
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.2)] ${levelBadge.color}`}
              >
                <Layers className="h-3 w-3" />
                {!isCondensed && <span>{levelBadge.text}</span>}
              </span>

              <h2
                className={`truncate font-semibold tracking-tight text-white transition-[font-size] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  isCondensed ? 'text-[17px]' : 'text-2xl'
                }`}
              >
                {page.title}
              </h2>

              <button
                type="button"
                onClick={() => onRenamePage(page)}
                className="ios-press rounded-xl p-1.5 text-slate-400 hover:bg-white/12 hover:text-white cursor-pointer"
                title="修改界面名称（不会改动 Chrome 书签文件夹名）"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>

              <span className="hidden sm:inline text-xs text-slate-400/90">
                {pageIndex} / {totalBookmarkPages} 屏 · 共 {optimisticItems.length} 项
              </span>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2">
              {page.chromeFolderId && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => onSyncPage(page.id)}
                  className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#0A84FF]/22 hover:bg-[#0A84FF]/34 border border-[#409CFF]/40 text-xs font-medium text-sky-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.24)] disabled:opacity-50 cursor-pointer ${
                    isCondensed ? 'px-3 py-1.5' : 'px-3.5 py-2'
                  }`}
                  title="仅增量同步此分类下的最新 Chrome 书签（保留你在主页内的改名、排序与删减）"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>同步本页</span>
                </button>
              )}

              {page.level === 2 && page.parentChromeFolderId && (
                <button
                  type="button"
                  onClick={() => onMergeBackPage(page.id)}
                  className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-violet-500/22 hover:bg-violet-500/32 border border-violet-400/38 text-xs font-medium text-violet-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                    isCondensed ? 'px-2.5 py-1.5' : 'px-3 py-2'
                  }`}
                  title="将该二级界面重新合并回原一级书签界面的分组中"
                >
                  <ArrowUpLeft className="h-3.5 w-3.5" />
                  <span>合并回原父屏</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenWindowImporter(page)}
                className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#34C759]/20 hover:bg-[#34C759]/30 border border-[#30D158]/38 text-xs font-medium text-emerald-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                  isCondensed ? 'px-2.5 py-1.5' : 'px-3 py-2'
                }`}
                title="快速将当前浏览器已打开的窗口或标签页加入到本页面"
              >
                <AppWindow className="h-3.5 w-3.5" />
                <span>收录已开窗口</span>
              </button>

              <button
                type="button"
                onClick={() => onAddBookmark(page.id)}
                className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-medium text-slate-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                  isCondensed ? 'px-2.5 py-1.5' : 'px-3 py-2'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新增书签</span>
              </button>

              <button
                type="button"
                onClick={() => onAddSection(page.id)}
                className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-medium text-slate-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                  isCondensed ? 'px-2.5 py-1.5' : 'px-3 py-2'
                }`}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>新建分组</span>
              </button>

              <button
                type="button"
                onClick={onCreateNewPage}
                className={`ios-press inline-flex items-center gap-1.5 rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-medium text-slate-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                  isCondensed ? 'px-2.5 py-1.5' : 'px-3 py-2'
                }`}
                title="新建一个独立的自定义页面（支持一键导入已打开窗口）"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>新建页面</span>
              </button>

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className={`ios-press rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-slate-200 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer ${
                    isCondensed ? 'p-1.5' : 'p-2'
                  }`}
                  title="更多页面操作"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                {menuOpen && (
                  <div className="ios-menu-enter-right ios-modal-sheet ios-specular-rim absolute right-0 top-full mt-2 w-58 rounded-[20px] p-1.5 z-40">
                    {page.chromeFolderId && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onResetPage(page.id);
                        }}
                        className="ios-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs text-slate-100 hover:bg-white/12 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                        <span>重置本页为 Chrome 原貌</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeletePage(page.id);
                      }}
                      className="ios-press flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>删除此界面（不删浏览器书签）</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* 单屏统一拖拽上下文：支持组内零延迟跟手调序 + 跨二级分组拖放 */}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
          >
            {optimisticItems.length === 0 ? (
              <div className="rounded-[28px] ios-glass ios-specular-rim p-12 text-center space-y-4">
                <p className="text-sm text-slate-200">
                  当前页面还是空的，你可以一键把浏览器已打开的窗口收进来，或手动添加网址
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenWindowImporter(page)}
                    className="ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#34C759]/24 hover:bg-[#34C759]/34 border border-[#30D158]/42 px-4 py-2.5 text-xs font-medium text-emerald-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28)] cursor-pointer"
                  >
                    <AppWindow className="h-4 w-4" />
                    <span>快速收录已打开的浏览器窗口</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddBookmark(page.id)}
                    className="ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#0A84FF]/24 hover:bg-[#0A84FF]/34 border border-[#409CFF]/45 px-4 py-2.5 text-xs font-medium text-sky-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28)] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>手动新增单个书签</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {sortedSections.map((sec) => {
                  const secItems = optimisticItems.filter(
                    (i) => i.sectionId === sec.id,
                  );
                  const showSectionHeader =
                    !sec.isDirectRootSection || sortedSections.length > 1;

                  if (
                    sec.isDirectRootSection &&
                    secItems.length === 0 &&
                    sortedSections.length > 1
                  ) {
                    return null;
                  }

                  return (
                    <div key={sec.id} className="space-y-3.5">
                      {showSectionHeader && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-200 tracking-wide">
                              {sec.title}
                            </h3>
                            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-400">
                              {secItems.length}
                            </span>
                            {!sec.isDirectRootSection && (
                              <button
                                type="button"
                                onClick={() => onRenameSection(sec)}
                                className="ios-press rounded-xl p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                                title="重命名分组"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>

                          {!sec.isDirectRootSection && (
                            <div className="flex items-center gap-1.5">
                              {sec.chromeFolderId && (
                                <button
                                  type="button"
                                  disabled={isSyncing}
                                  onClick={() => onSyncSection(sec.id)}
                                  className="ios-press inline-flex items-center gap-1 rounded-xl bg-white/[0.08] hover:bg-[#0A84FF]/22 border border-white/[0.12] hover:border-[#409CFF]/40 px-2.5 py-1 text-[11px] text-slate-200 hover:text-sky-100 cursor-pointer"
                                  title="单独增量同步该二级书签文件夹"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>同步此组</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onPromoteSection(sec.id)}
                                className="ios-press inline-flex items-center gap-1 rounded-xl bg-white/[0.08] hover:bg-violet-500/24 border border-white/[0.12] hover:border-violet-400/40 px-2.5 py-1 text-[11px] text-slate-200 hover:text-violet-100 cursor-pointer"
                                title="将该二级文件夹拆分为独立的一屏界面"
                              >
                                <SplitSquareVertical className="h-3 w-3" />
                                <span>独立成屏</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onDeleteSection(sec)}
                                className="ios-press rounded-xl p-1 text-slate-400 hover:bg-rose-500/22 hover:text-rose-300 cursor-pointer"
                                title="从主页移除此分组（不删除 Chrome 原生书签）"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <SortableBookmarkGrid
                        sectionId={sec.id}
                        items={secItems}
                        onEditItem={onEditBookmark}
                        onDeleteItem={onDeleteBookmark}
                        onAddClick={() => onAddBookmark(page.id, sec.id)}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* 挂载到 document.body 顶层的拖拽浮层，彻底脱离祖先 transform，实现 0ms 紧贴鼠标跟手 */}
            {typeof document !== 'undefined' &&
              createPortal(
                <DragOverlay dropAnimation={dropAnimationConfig}>
                  {activeDragItem ? (
                    <BookmarkCardVisual item={activeDragItem} isOverlay />
                  ) : null}
                </DragOverlay>,
                document.body,
              )}
          </DndContext>
        </div>
      </div>
    </section>
  );
};
