import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Image as ImageIcon,
  Move,
  Plus,
  RotateCcw,
  Search,
  Settings2,
} from 'lucide-react';
import { buildSearchUrl } from '@/lib/search-engines';
import {
  DEFAULT_SEARCH_BOX_STYLE,
  saveActiveSearchContext,
  saveSearchBoxStyle,
  saveSelectedEngineId,
} from '@/lib/shared-storage';
import type { SearchBoxStyleSettings, SearchEngine } from '@/lib/types';
import { EngineIcon } from './EngineIcon';

interface HeroSearchScreenProps {
  engines: SearchEngine[];
  selectedEngineId: string;
  searchBoxStyle: SearchBoxStyleSettings;
  isRepositioning: boolean;
  onToggleRepositioning: (next: boolean) => void;
  onSearchBoxStyleChange: (next: SearchBoxStyleSettings) => void;
  onSelectEngine: (engineId: string) => void;
  onOpenEngineManager: () => void;
  onOpenWallpaperModal: () => void;
  onEnterBookmarks: () => void;
  bookmarkPageCount: number;
  showScrollHint: boolean;
}

const SNAP_THRESHOLD_PERCENT = 1.6;

export const HeroSearchScreen: React.FC<HeroSearchScreenProps> = ({
  engines,
  selectedEngineId,
  searchBoxStyle,
  isRepositioning,
  onToggleRepositioning,
  onSearchBoxStyleChange,
  onSelectEngine,
  onOpenEngineManager,
  onOpenWallpaperModal,
  onEnterBookmarks,
  bookmarkPageCount,
  showScrollHint,
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [draggingPos, setDraggingPos] = useState(false);
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });

  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    startH: number;
    startV: number;
  } | null>(null);

  const enabledEngines = useMemo(
    () => engines.filter((e) => e.enabled),
    [engines],
  );

  const currentEngine = useMemo(
    () =>
      enabledEngines.find((e) => e.id === selectedEngineId) ??
      enabledEngines[0] ??
      engines[0],
    [enabledEngines, engines, selectedEngineId],
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 首屏可视化自由拖拽定位（含水平中心 50% 与垂直黄金位 38%/50% 磁吸辅助线）
  useEffect(() => {
    if (!draggingPos) return;

    const handleMove = (e: PointerEvent) => {
      if (!dragOriginRef.current) return;
      const dxPercent =
        ((e.clientX - dragOriginRef.current.clientX) / window.innerWidth) * 100;
      const dyPercent =
        ((e.clientY - dragOriginRef.current.clientY) / window.innerHeight) * 100;

      let nextH = Math.max(
        18,
        Math.min(82, dragOriginRef.current.startH + dxPercent),
      );
      let nextV = Math.max(
        14,
        Math.min(84, dragOriginRef.current.startV + dyPercent),
      );

      let snappedX = false;
      let snappedY = false;

      if (Math.abs(nextH - 50) <= SNAP_THRESHOLD_PERCENT) {
        nextH = 50;
        snappedX = true;
      }
      if (Math.abs(nextV - 38) <= SNAP_THRESHOLD_PERCENT) {
        nextV = 38;
        snappedY = true;
      } else if (Math.abs(nextV - 50) <= SNAP_THRESHOLD_PERCENT) {
        nextV = 50;
        snappedY = true;
      }

      setSnapGuide({ x: snappedX, y: snappedY });
      onSearchBoxStyleChange({
        ...searchBoxStyle,
        horizontalPercent: Math.round(nextH * 10) / 10,
        verticalPercent: Math.round(nextV * 10) / 10,
      });
    };

    const handleUp = () => {
      setDraggingPos(false);
      setSnapGuide({ x: false, y: false });
      void saveSearchBoxStyle(searchBoxStyle);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingPos, onSearchBoxStyleChange, searchBoxStyle]);

  const handleEngineChange = (engineId: string) => {
    onSelectEngine(engineId);
    void saveSelectedEngineId(engineId);
    setDropdownOpen(false);
    inputRef.current?.focus();
  };

  const handleCycleEngine = () => {
    if (enabledEngines.length <= 1 || !currentEngine) return;
    const idx = enabledEngines.findIndex((e) => e.id === currentEngine.id);
    const next = enabledEngines[(idx + 1) % enabledEngines.length];
    handleEngineChange(next.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRepositioning || !currentEngine) return;
    const trimmed = query.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }

    await saveActiveSearchContext({
      query: trimmed,
      engineId: currentEngine.id,
      updatedAt: Date.now(),
    });
    window.location.href = buildSearchUrl(currentEngine.searchUrl, trimmed);
  };

  // 同心圆角几何映射（外框圆角与内部按钮圆角严格同心呼应）
  const shapeTokens = (() => {
    switch (searchBoxStyle.shape) {
      case 'pill':
        return {
          outer: 'rounded-full',
          inner: 'rounded-full',
          padX: 'px-2.5',
        };
      case 'rounded':
        return {
          outer: 'rounded-[22px]',
          inner: 'rounded-[15px]',
          padX: 'px-2',
        };
      case 'soft':
        return {
          outer: 'rounded-xl',
          inner: 'rounded-lg',
          padX: 'px-2',
        };
      case 'sharp':
        return {
          outer: 'rounded-[4px]',
          inner: 'rounded-[3px]',
          padX: 'px-1.5',
        };
    }
  })();

  const sizeTokens = (() => {
    switch (searchBoxStyle.size) {
      case 'compact':
        return {
          height: 'h-12',
          inputText: 'text-sm',
          btnSize: 'h-9 w-9',
          enginePad: 'px-2.5 py-1.5',
        };
      case 'large':
        return {
          height: 'h-16',
          inputText: 'text-[17px]',
          btnSize: 'h-12 w-12',
          enginePad: 'px-3.5 py-2.5',
        };
      default:
        return {
          height: 'h-[56px]',
          inputText: 'text-[15.5px]',
          btnSize: 'h-10 w-10',
          enginePad: 'px-3 py-2',
        };
    }
  })();

  const isLightCrystal = searchBoxStyle.variant === 'crystal-light';
  const brandColor = currentEngine?.iconColor || '#38bdf8';

  const boxVisualStyle = useMemo<React.CSSProperties>(() => {
    const alpha = searchBoxStyle.opacity;
    const glowActive = focused && searchBoxStyle.focusGlow && !isRepositioning;

    if (searchBoxStyle.variant === 'crystal-light') {
      return {
        background: `linear-gradient(145deg, rgba(255, 255, 255, ${Math.min(0.96, alpha + 0.08)}) 0%, rgba(240, 246, 255, ${alpha}) 100%)`,
        WebkitBackdropFilter: 'blur(36px) saturate(200%) brightness(1.06)',
        backdropFilter: 'blur(36px) saturate(200%) brightness(1.06)',
        boxShadow: glowActive
          ? `0 0 0 2px ${brandColor}78, 0 26px 64px -12px rgba(15, 23, 42, 0.34), inset 0 1.5px 1px rgba(255, 255, 255, 0.96), inset 0 -1px 1px rgba(255, 255, 255, 0.45)`
          : '0 22px 54px -12px rgba(15, 23, 42, 0.28), inset 0 1.5px 1px rgba(255, 255, 255, 0.92), inset 0 -1px 1px rgba(255, 255, 255, 0.4)',
        borderColor: glowActive ? `${brandColor}88` : 'rgba(255, 255, 255, 0.72)',
      };
    }

    if (searchBoxStyle.variant === 'minimal-glass') {
      return {
        background: `linear-gradient(155deg, rgba(30, 41, 66, ${Math.max(0.24, alpha * 0.66)}) 0%, rgba(15, 23, 42, ${Math.max(0.2, alpha * 0.56)}) 100%)`,
        WebkitBackdropFilter: 'blur(30px) saturate(185%) brightness(1.05)',
        backdropFilter: 'blur(30px) saturate(185%) brightness(1.05)',
        boxShadow: glowActive
          ? `0 20px 52px -10px rgba(0, 0, 0, 0.46), 0 2px 0 0 ${brandColor}, inset 0 1px 0.5px rgba(255, 255, 255, 0.28)`
          : '0 14px 40px -10px rgba(0, 0, 0, 0.34), inset 0 1px 0.5px rgba(255, 255, 255, 0.22)',
        borderColor: glowActive
          ? 'rgba(255, 255, 255, 0.3)'
          : 'rgba(255, 255, 255, 0.14)',
      };
    }

    if (searchBoxStyle.variant === 'obsidian') {
      return {
        background: `linear-gradient(160deg, rgba(18, 24, 38, ${Math.max(0.86, alpha)}) 0%, rgba(8, 12, 21, ${Math.max(0.9, alpha)}) 100%)`,
        WebkitBackdropFilter: 'blur(24px) saturate(160%)',
        backdropFilter: 'blur(24px) saturate(160%)',
        boxShadow: glowActive
          ? `0 0 0 1.5px ${brandColor}90, 0 26px 64px -8px rgba(0, 0, 0, 0.68), inset 0 1px 0.5px rgba(255, 255, 255, 0.2)`
          : '0 22px 56px -10px rgba(0, 0, 0, 0.62), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)',
        borderColor: glowActive
          ? `${brandColor}80`
          : 'rgba(255, 255, 255, 0.16)',
      };
    }

    // 默认 frosted-dark：iOS Liquid Glass 液态暗晶透镜材质
    return {
      background: `linear-gradient(145deg, rgba(30, 41, 64, ${Math.max(0.28, alpha * 0.92)}) 0%, rgba(13, 20, 36, ${alpha}) 100%)`,
      WebkitBackdropFilter: 'blur(36px) saturate(195%) brightness(1.06)',
      backdropFilter: 'blur(36px) saturate(195%) brightness(1.06)',
      boxShadow: glowActive
        ? `0 0 0 1.5px ${brandColor}85, 0 24px 68px -10px ${brandColor}40, 0 22px 54px -12px rgba(0, 0, 0, 0.56), inset 0 1px 0.5px rgba(255, 255, 255, 0.36), inset 0 -0.5px 0.5px rgba(255, 255, 255, 0.1)`
        : '0 24px 58px -12px rgba(0, 0, 0, 0.52), inset 0 1px 0.5px rgba(255, 255, 255, 0.32), inset 0 -0.5px 0.5px rgba(255, 255, 255, 0.08)',
      borderColor: glowActive
        ? `${brandColor}72`
        : 'rgba(255, 255, 255, 0.18)',
    };
  }, [
    brandColor,
    focused,
    isRepositioning,
    searchBoxStyle.focusGlow,
    searchBoxStyle.opacity,
    searchBoxStyle.variant,
  ]);

  return (
    <section className="relative h-screen w-full overflow-hidden select-none">
      {/* 自由摆位模式下的中心磁吸十字辅助线 */}
      {isRepositioning && (
        <>
          <div
            className={`pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed transition-opacity duration-150 ${
              snapGuide.x
                ? 'border-sky-400 opacity-90'
                : 'border-white/20 opacity-45'
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-x-0 border-t border-dashed transition-opacity duration-150 ${
              snapGuide.y
                ? 'border-sky-400 opacity-90'
                : 'border-white/20 opacity-40'
            }`}
            style={{ top: `${searchBoxStyle.verticalPercent === 50 ? 50 : 38}%` }}
          />
          <div className="fixed top-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full ios-modal-sheet ios-specular-rim px-4 py-2 text-xs text-slate-100">
            <Move className="h-3.5 w-3.5 text-[#409CFF]" />
            <span>
              按住搜索框任意位置拖动摆位（X: {Math.round(searchBoxStyle.horizontalPercent)}% · Y:{' '}
              {Math.round(searchBoxStyle.verticalPercent)}%）
            </span>
            <button
              type="button"
              onClick={async () => {
                const reset = {
                  ...searchBoxStyle,
                  horizontalPercent: DEFAULT_SEARCH_BOX_STYLE.horizontalPercent,
                  verticalPercent: DEFAULT_SEARCH_BOX_STYLE.verticalPercent,
                };
                onSearchBoxStyleChange(reset);
                await saveSearchBoxStyle(reset);
              }}
              className="ios-press inline-flex items-center gap-1 rounded-full bg-white/12 hover:bg-white/20 px-2.5 py-1 text-[11px] text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>复位</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleRepositioning(false)}
              className="ios-press inline-flex items-center gap-1 rounded-full bg-[#0A84FF] hover:bg-[#339AFF] px-3 py-1 text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(10,132,255,0.4)] cursor-pointer"
            >
              <Check className="h-3 w-3" />
              <span>完成</span>
            </button>
          </div>
        </>
      )}

      {/* 右上角超轻量隐形入口：默认极淡保持壁纸纯净，鼠标靠近时显现 */}
      <div className="absolute top-5 right-6 z-30 flex items-center gap-2 opacity-30 hover:opacity-100 transition-opacity duration-300">
        <button
          type="button"
          onClick={() => onToggleRepositioning(!isRepositioning)}
          className={`ios-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs cursor-pointer ${
            isRepositioning
              ? 'bg-[#0A84FF]/35 border border-[#409CFF]/65 text-white shadow-[0_6px_20px_rgba(10,132,255,0.3)] backdrop-blur-xl'
              : 'ios-glass-pill hover:bg-white/[0.2] text-slate-100'
          }`}
          title="直接在屏幕上拖拽调整搜索框位置"
        >
          <Move className="h-3.5 w-3.5" />
          <span>调整位置</span>
        </button>
        <button
          type="button"
          onClick={onOpenEngineManager}
          className="ios-press ios-glass-pill hover:bg-white/[0.2] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-slate-100 cursor-pointer"
          title="管理与自定义搜索引擎"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>搜索引擎</span>
        </button>
        <button
          type="button"
          onClick={onOpenWallpaperModal}
          className="ios-press ios-glass-pill hover:bg-white/[0.2] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-slate-100 cursor-pointer"
          title="自定义搜索框样式、形状、壁纸与偏好"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>样式与壁纸</span>
        </button>
      </div>

      {/* 可自由定位与定制外观的搜索框容器 */}
      <div
        onPointerDown={(e) => {
          if (!isRepositioning) return;
          e.preventDefault();
          dragOriginRef.current = {
            clientX: e.clientX,
            clientY: e.clientY,
            startH: searchBoxStyle.horizontalPercent,
            startV: searchBoxStyle.verticalPercent,
          };
          setDraggingPos(true);
        }}
        className={`absolute z-20 ${
          isRepositioning
            ? 'cursor-move ring-2 ring-sky-400/75 ring-offset-4 ring-offset-transparent rounded-3xl'
            : ''
        }`}
        style={{
          left: `${searchBoxStyle.horizontalPercent}%`,
          top: `${searchBoxStyle.verticalPercent}%`,
          transform: 'translate(-50%, -50%)',
          width: `min(92vw, ${searchBoxStyle.widthPx}px)`,
        }}
      >
        <form
          onSubmit={handleSubmit}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
          }}
          className={`group relative flex items-center ${shapeTokens.outer} ${shapeTokens.padX} ${sizeTokens.height}`}
        >
          {/* 独立液态玻璃光学底座层：避免父级 form 形成 Backdrop Root 阻断子级 UIMenu 的背景模糊 */}
          <div
            aria-hidden="true"
            style={boxVisualStyle}
            className={`pointer-events-none absolute inset-0 border ${shapeTokens.outer} ios-specular-rim ios-sheen transition-[box-shadow,border-color,background-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]`}
          />

          {/* 左侧搜索引擎选择器 */}
          <div ref={dropdownRef} className="relative z-20">
            <button
              type="button"
              disabled={isRepositioning}
              onClick={() => setDropdownOpen((v) => !v)}
              className={`ios-press flex items-center gap-2.5 ${shapeTokens.inner} ${sizeTokens.enginePad} cursor-pointer ${
                isLightCrystal
                  ? 'hover:bg-slate-900/[0.07] text-slate-800'
                  : 'hover:bg-white/12 text-slate-100'
              }`}
              title="点击切换搜索引擎（输入框内按 Tab 键可快速轮换）"
            >
              <EngineIcon engine={currentEngine} size="md" />
              <span className="max-w-24 truncate text-sm font-medium">
                {currentEngine?.name || '搜索'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  isLightCrystal ? 'text-slate-500' : 'text-slate-400'
                } ${dropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {dropdownOpen && !isRepositioning && (
              <div className="ios-menu-enter ios-modal-sheet ios-specular-rim absolute left-0 top-full mt-3 w-76 rounded-[24px] p-3 z-50">
                <div className="mb-2 flex items-center justify-between px-1.5 py-0.5 text-[11px] text-slate-400">
                  <span>切换搜索引擎 · 按 Tab 快速轮换</span>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenEngineManager();
                    }}
                    className="ios-press inline-flex items-center gap-1 text-[#409CFF] hover:text-sky-300 font-medium cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>自定义</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pt-scroll-container">
                  {enabledEngines.map((eng) => {
                    const active = eng.id === currentEngine?.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => handleEngineChange(eng.id)}
                        className={`ios-press flex items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer ${
                          active
                            ? 'bg-[#0A84FF]/24 text-white border border-[#409CFF]/45 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28)]'
                            : 'text-slate-200 hover:bg-white/[0.1] border border-transparent'
                        }`}
                      >
                        <EngineIcon engine={eng} size="sm" />
                        <span className="truncate">{eng.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div
            className={`relative z-10 h-5 w-px mx-1.5 shrink-0 ${
              isLightCrystal ? 'bg-slate-900/12' : 'bg-white/14'
            }`}
          />

          {/* 搜索关键词输入框 */}
          <input
            ref={inputRef}
            type="text"
            disabled={isRepositioning}
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                handleCycleEngine();
              }
            }}
            autoFocus={!isRepositioning}
            placeholder={
              isRepositioning
                ? '按住此处自由拖动搜索框位置...'
                : `在 ${currentEngine?.name || '网络'} 中探索...`
            }
            className={`relative z-10 flex-1 min-w-0 bg-transparent px-2.5 h-full ${sizeTokens.inputText} focus:outline-none ${
              isRepositioning ? 'pointer-events-none select-none' : 'select-text'
            } ${
              isLightCrystal
                ? 'text-slate-900 placeholder:text-slate-500/85'
                : 'text-white placeholder:text-slate-300/55'
            }`}
          />

          {/* 右侧搜索触发按钮 */}
          <button
            type="submit"
            disabled={isRepositioning}
            className={`ios-press relative z-10 flex shrink-0 items-center justify-center ${sizeTokens.btnSize} ${shapeTokens.inner} cursor-pointer ${
              searchBoxStyle.variant === 'obsidian' || query.trim()
                ? 'text-white shadow-[0_6px_18px_rgba(10,132,255,0.35),inset_0_1px_0.5px_rgba(255,255,255,0.4)] hover:brightness-110'
                : isLightCrystal
                  ? 'text-slate-600 hover:bg-slate-900/[0.08] hover:text-slate-900'
                  : 'text-slate-300 hover:bg-white/14 hover:text-white'
            }`}
            style={
              searchBoxStyle.variant === 'obsidian' || query.trim()
                ? {
                    background: `linear-gradient(135deg, ${brandColor}, #0a84ff)`,
                  }
                : undefined
            }
            title="搜索"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
        </form>
      </div>

      {/* 底部极简下滑引导 */}
      {showScrollHint && !isRepositioning && (
        <button
          type="button"
          onClick={onEnterBookmarks}
          className="ios-press absolute bottom-7 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 rounded-full px-4 py-1.5 text-xs text-slate-200/50 hover:text-white cursor-pointer group"
        >
          <span>
            向下滚动浏览书签
            {bookmarkPageCount > 0 ? ` · ${bookmarkPageCount} 个界面` : ''}
          </span>
          <ChevronDown className="h-4 w-4 group-hover:translate-y-0.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]" />
        </button>
      )}
    </section>
  );
};
