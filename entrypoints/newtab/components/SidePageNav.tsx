import React, { useEffect, useState } from 'react';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Home, Plus, RefreshCw } from 'lucide-react';
import { reorderPages } from '@/lib/bookmark-sync';
import type { LocalBookmarkPage } from '@/lib/types';

interface SortableNavPillProps {
  page: LocalBookmarkPage;
  screenIndex: number;
  isActive: boolean;
  expanded: boolean;
  onSelect: (screenIndex: number) => void;
}

const SortableNavPill: React.FC<SortableNavPillProps> = ({
  page,
  screenIndex,
  isActive,
  expanded,
  onSelect,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: page.id,
    transition: {
      duration: 200,
      easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? 'none' : transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center justify-end gap-1.5 ${
        isDragging ? 'opacity-95 z-30 scale-[1.03]' : ''
      }`}
    >
      {expanded ? (
        <button
          type="button"
          onClick={() => onSelect(screenIndex)}
          className={`ios-press group flex items-center gap-2 rounded-2xl px-2.5 py-1.5 text-xs w-full justify-between cursor-pointer ${
            isActive
              ? 'bg-white/[0.16] text-white border border-white/25 shadow-[0_4px_12px_rgba(0,0,0,0.22),inset_0_1px_0.5px_rgba(255,255,255,0.38)] font-semibold'
              : 'text-slate-300 hover:bg-white/[0.1] hover:text-white border border-transparent'
          }`}
        >
          <span className="truncate max-w-32">
            {page.level === 2 ? `↳ ${page.title}` : page.title}
          </span>
          <span
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            className="text-slate-500 hover:text-slate-200 cursor-grab active:cursor-grabbing p-0.5"
            title="按住拖拽调整界面顺序"
          >
            <GripVertical className="h-3 w-3" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSelect(screenIndex)}
          title={page.title}
          className={`rounded-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
            isActive
              ? 'h-6 w-2 bg-white shadow-[0_0_10px_rgba(255,255,255,0.85),0_0_18px_rgba(10,132,255,0.65)]'
              : 'h-2 w-2 bg-white/35 hover:bg-white/75'
          }`}
        />
      )}
    </div>
  );
};

interface SidePageNavProps {
  pages: LocalBookmarkPage[];
  activeScreenIndex: number;
  isSyncing: boolean;
  onSelectScreen: (index: number) => void;
  onGlobalSync: () => void;
  onCreatePage: () => void;
}

export const SidePageNav: React.FC<SidePageNavProps> = ({
  pages,
  activeScreenIndex,
  isSyncing,
  onSelectScreen,
  onGlobalSync,
  onCreatePage,
}) => {
  const [hovered, setHovered] = useState(false);
  const [localPages, setLocalPages] = useState<LocalBookmarkPage[]>(pages);

  useEffect(() => {
    setLocalPages(pages);
  }, [pages]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
  );

  const isPureHeroIdle = activeScreenIndex === 0 && !hovered;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = localPages.findIndex((p) => p.id === active.id);
    const newIdx = localPages.findIndex((p) => p.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;

    const currentPageId =
      activeScreenIndex > 0 ? localPages[activeScreenIndex - 1]?.id : null;
    const reordered = arrayMove(localPages, oldIdx, newIdx);
    setLocalPages(reordered);
    void reorderPages(reordered.map((p) => p.id));

    if (currentPageId) {
      const updatedIdx = reordered.findIndex((p) => p.id === currentPageId);
      if (updatedIdx !== -1) {
        onSelectScreen(updatedIdx + 1);
      }
    }
  };

  return (
    <aside
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`fixed right-4 top-1/2 -translate-y-1/2 z-40 transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] select-none ${
        isPureHeroIdle ? 'opacity-40' : 'opacity-100'
      }`}
    >
      <div
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
          e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
        }}
        className={`ios-specular-rim ios-sheen overflow-hidden flex flex-col gap-2 transition-[width,padding,border-radius,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          hovered
            ? 'w-52 rounded-[26px] ios-modal-sheet p-2.5'
            : 'w-10 items-center rounded-full ios-glass-pill px-2 py-3 shadow-[0_16px_40px_rgba(0,0,0,0.42),inset_0_1px_0.5px_rgba(255,255,255,0.38),inset_0_-0.5px_0_rgba(255,255,255,0.08)]'
        }`}
      >
        {hovered ? (
          <button
            type="button"
            onClick={() => onSelectScreen(0)}
            className={`ios-press flex items-center gap-2 rounded-2xl px-2.5 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
              activeScreenIndex === 0
                ? 'bg-white/[0.16] text-white border border-white/25 shadow-[0_4px_12px_rgba(0,0,0,0.22),inset_0_1px_0.5px_rgba(255,255,255,0.38)] font-semibold'
                : 'text-slate-300 hover:bg-white/[0.1] hover:text-white border border-transparent'
            }`}
          >
            <Home className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">纯净搜索首屏</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectScreen(0)}
            title="纯净搜索首屏"
            className={`rounded-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
              activeScreenIndex === 0
                ? 'h-5 w-2 bg-white shadow-[0_0_10px_rgba(255,255,255,0.85),0_0_18px_rgba(10,132,255,0.65)]'
                : 'h-2.5 w-2.5 bg-white/40 hover:bg-white/80'
            }`}
          />
        )}

        {localPages.length > 0 && <div className="h-px w-full bg-white/12 my-0.5" />}

        <div className="max-h-[52vh] overflow-y-auto pt-scroll-container flex flex-col gap-1.5">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={localPages.map((p) => p.id)}
              strategy={verticalListSortingStrategy}
            >
              {localPages.map((page, idx) => (
                <SortableNavPill
                  key={page.id}
                  page={page}
                  screenIndex={idx + 1}
                  isActive={activeScreenIndex === idx + 1}
                  expanded={hovered}
                  onSelect={onSelectScreen}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>

        <div className="h-px w-full bg-white/12 my-0.5" />

        {hovered ? (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onCreatePage}
              className="ios-press flex items-center gap-2 rounded-2xl bg-[#34C759]/20 hover:bg-[#34C759]/30 border border-[#30D158]/38 px-2.5 py-1.5 text-xs font-medium text-emerald-100 whitespace-nowrap shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">新建自定义页</span>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onGlobalSync}
              className="ios-press flex items-center gap-2 rounded-2xl bg-[#0A84FF]/22 hover:bg-[#0A84FF]/32 border border-[#409CFF]/40 px-2.5 py-1.5 text-xs font-medium text-sky-100 whitespace-nowrap shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.22)] disabled:opacity-50 cursor-pointer"
              title="一口气增量同步所有 Chrome 最新书签"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="truncate">全局同步书签</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onCreatePage}
              title="新建自定义页面（可导入已打开窗口）"
              className="ios-press rounded-full p-1 text-slate-200/85 hover:text-[#30D158] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onGlobalSync}
              title="全局同步最新书签"
              className="ios-press rounded-full p-1 text-slate-200/85 hover:text-[#409CFF] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-[#409CFF]' : ''}`} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
