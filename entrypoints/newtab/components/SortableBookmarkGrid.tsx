import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { getFaviconUrl, getInitialBadgeText } from '@/lib/favicon';
import type { LocalBookmarkItem } from '@/lib/types';

interface BookmarkCardContentProps {
  item: LocalBookmarkItem;
  isOverlay?: boolean;
  onEdit?: (item: LocalBookmarkItem) => void;
  onDelete?: (item: LocalBookmarkItem) => void;
}

export const BookmarkCardVisual: React.FC<BookmarkCardContentProps> = ({
  item,
  isOverlay = false,
  onEdit,
  onDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const iconSrc = item.customIcon || getFaviconUrl(item.url, 64);

  let hostname = '';
  try {
    hostname = new URL(item.url).hostname.replace(/^www\./i, '');
  } catch {
    hostname = item.url;
  }

  return (
    <div
      onPointerMove={(e) => {
        if (isOverlay) return;
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
      }}
      className={`group relative flex items-center gap-3 rounded-[20px] px-3.5 py-3 select-none ${
        isOverlay
          ? 'ios-specular-rim bg-slate-800/90 backdrop-blur-2xl border border-[#64B5FF]/60 shadow-[0_28px_64px_-8px_rgba(0,0,0,0.68),0_0_24px_rgba(10,132,255,0.26),inset_0_1px_1px_rgba(255,255,255,0.42)] scale-[1.05] cursor-grabbing'
          : 'ios-specular-rim ios-sheen ios-press hover:-translate-y-[1.5px] bg-slate-900/48 hover:bg-slate-800/66 backdrop-blur-xl border border-white/[0.13] hover:border-white/[0.26] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.36),inset_0_1px_0.5px_rgba(255,255,255,0.24)] hover:shadow-[0_14px_32px_-8px_rgba(0,0,0,0.48),inset_0_1px_0.5px_rgba(255,255,255,0.34)]'
      }`}
    >
      <a
        href={item.url}
        onClick={(e) => {
          if (isOverlay) e.preventDefault();
        }}
        draggable={false}
        className="relative z-10 flex flex-1 min-w-0 items-center gap-3 cursor-pointer"
        title={`${item.title}\n${item.url}`}
      >
        {/* iOS App Icon 26% 超椭圆玻璃光泽底座 */}
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[26%] bg-gradient-to-b from-white/[0.16] to-white/[0.05] border border-white/[0.18] shadow-[0_4px_10px_rgba(0,0,0,0.26),inset_0_1px_0.5px_rgba(255,255,255,0.4)] overflow-hidden">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.16] to-transparent"
          />
          {iconSrc && !imgFailed ? (
            <img
              src={iconSrc}
              alt=""
              className="relative z-10 h-6 w-6 object-contain pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
              onError={() => setImgFailed(true)}
              draggable={false}
            />
          ) : (
            <span className="relative z-10 text-sm font-bold text-sky-300">
              {getInitialBadgeText(item.title, item.url)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-slate-100 group-hover:text-white">
              {item.title}
            </span>
            {!item.chromeBookmarkId && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#30D158] shadow-[0_0_6px_rgba(48,209,88,0.65)]"
                title="主页自建书签（不影响 Chrome 书签）"
              />
            )}
          </div>
          <p className="truncate text-[11px] text-slate-400/90 mt-0.5">{hostname}</p>
        </div>
      </a>

      {!isOverlay && onEdit && onDelete && (
        <div className="relative z-10 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEdit(item);
            }}
            className="ios-press rounded-lg p-1.5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
            title="编辑书签（仅在主页生效，不修改 Chrome 原生书签）"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDelete(item);
            }}
            className="ios-press rounded-lg p-1.5 text-slate-300 hover:bg-rose-500/25 hover:text-rose-300 cursor-pointer"
            title="从主页移除（不会删除 Chrome 原生书签）"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <span
            className="p-1 text-slate-500 cursor-grab active:cursor-grabbing"
            title="按住直接拖拽调整顺序"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </div>
  );
};

interface SortableBookmarkCardProps {
  item: LocalBookmarkItem;
  onEdit: (item: LocalBookmarkItem) => void;
  onDelete: (item: LocalBookmarkItem) => void;
}

const SortableBookmarkCard: React.FC<SortableBookmarkCardProps> = ({
  item,
  onEdit,
  onDelete,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    transition: {
      duration: 220,
      easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
    },
  });

  // 严禁在拖拽节点上附加 CSS transition-all，确保位移仅受 dnd-kit 硬件加速控制
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? 'none' : transition,
    willChange: transform ? 'transform' : undefined,
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        className="h-[66px] rounded-[20px] border border-dashed border-[#409CFF]/45 bg-[#0A84FF]/[0.07] shadow-[inset_0_1px_10px_rgba(10,132,255,0.12)]"
      />
    );
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <BookmarkCardVisual item={item} onEdit={onEdit} onDelete={onDelete} />
    </div>
  );
};

interface SortableBookmarkGridProps {
  sectionId: string;
  items: LocalBookmarkItem[];
  onEditItem: (item: LocalBookmarkItem) => void;
  onDeleteItem: (item: LocalBookmarkItem) => void;
  onAddClick: () => void;
}

export const SortableBookmarkGrid: React.FC<SortableBookmarkGridProps> = ({
  sectionId,
  items,
  onEditItem,
  onDeleteItem,
  onAddClick,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `section-drop:${sectionId}`,
    data: { type: 'section', sectionId },
  });

  return (
    <SortableContext
      items={items.map((i) => i.id)}
      strategy={rectSortingStrategy}
    >
      <div
        ref={setNodeRef}
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 rounded-2xl transition-colors duration-150 ${
          isOver ? 'bg-sky-500/[0.04] ring-1 ring-sky-400/30 p-1 -m-1' : ''
        }`}
      >
        {items.map((item) => (
          <SortableBookmarkCard
            key={item.id}
            item={item}
            onEdit={onEditItem}
            onDelete={onDeleteItem}
          />
        ))}

        <button
          type="button"
          onClick={onAddClick}
          className="ios-press flex min-h-[66px] items-center justify-center gap-2 rounded-[20px] border border-dashed border-white/[0.16] hover:border-[#409CFF]/55 bg-white/[0.03] hover:bg-[#0A84FF]/[0.12] px-4 py-3 text-xs font-medium text-slate-400 hover:text-sky-200 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>新增书签</span>
        </button>
      </div>
    </SortableContext>
  );
};
