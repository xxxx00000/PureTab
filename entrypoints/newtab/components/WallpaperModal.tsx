import React, { useRef, useState } from 'react';
import { Move, RotateCcw, Upload, X } from 'lucide-react';
import { db } from '@/lib/db';
import {
  DEFAULT_SEARCH_BOX_STYLE,
  saveSearchBoxStyle,
  saveSwitcherPrefs,
  saveWallpaperSettings,
} from '@/lib/shared-storage';
import type {
  SearchBoxShape,
  SearchBoxSize,
  SearchBoxStyleSettings,
  SearchBoxVariant,
  SwitcherPreferences,
  WallpaperSettings,
} from '@/lib/types';
import { WALLPAPER_PRESETS } from '@/lib/wallpapers';
import { IosSegmentedControl, IosSwitch } from './IosControls';

interface WallpaperModalProps {
  open: boolean;
  wallpaper: WallpaperSettings;
  searchBoxStyle: SearchBoxStyleSettings;
  switcherPrefs: SwitcherPreferences;
  onClose: () => void;
  onStartFreeReposition: () => void;
  onWallpaperChange: (next: WallpaperSettings) => void;
  onSearchBoxStyleChange: (next: SearchBoxStyleSettings) => void;
  onSwitcherPrefsChange: (next: SwitcherPreferences) => void;
}

const SHAPE_OPTIONS: Array<{ id: SearchBoxShape; label: string; previewRadius: string }> = [
  { id: 'pill', label: '全圆胶囊', previewRadius: 'rounded-full' },
  { id: 'rounded', label: '温润大圆角', previewRadius: 'rounded-xl' },
  { id: 'soft', label: '利落微圆角', previewRadius: 'rounded-md' },
  { id: 'sharp', label: '极简直角', previewRadius: 'rounded-[2px]' },
];

const VARIANT_OPTIONS: Array<{ id: SearchBoxVariant; label: string; desc: string }> = [
  { id: 'frosted-dark', label: '深邃暗晶', desc: '高光毛玻璃 + 呼吸光晕' },
  { id: 'crystal-light', label: '冰透琉璃', desc: '通透亮白磨砂质感' },
  { id: 'minimal-glass', label: '无界流光', desc: '轻盈半透 + 聚焦流光底边' },
  { id: 'obsidian', label: '黑曜实心', desc: '深黑高对比 + 炫彩按钮' },
];

const SIZE_OPTIONS: Array<{ id: SearchBoxSize; label: string }> = [
  { id: 'compact', label: '精致紧凑' },
  { id: 'default', label: '标准均衡' },
  { id: 'large', label: '宽大舒展' },
];

const POSITION_PRESETS = [
  { label: '黄金偏上', h: 50, v: 36 },
  { label: '屏幕正中', h: 50, v: 50 },
  { label: '极简偏下', h: 50, v: 70 },
  { label: '左上留白', h: 35, v: 28 },
];

export const WallpaperModal: React.FC<WallpaperModalProps> = ({
  open,
  wallpaper,
  searchBoxStyle,
  switcherPrefs,
  onClose,
  onStartFreeReposition,
  onWallpaperChange,
  onSearchBoxStyleChange,
  onSwitcherPrefsChange,
}) => {
  const [activeTab, setActiveTab] = useState<'search' | 'wallpaper' | 'switcher'>('search');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const updateWallpaper = async (patch: Partial<WallpaperSettings>) => {
    const next = { ...wallpaper, ...patch };
    onWallpaperChange(next);
    await saveWallpaperSettings(next);
  };

  const updateSearchStyle = async (patch: Partial<SearchBoxStyleSettings>) => {
    const next = { ...searchBoxStyle, ...patch };
    onSearchBoxStyleChange(next);
    await saveSearchBoxStyle(next);
  };

  const updateSwitcher = async (patch: Partial<SwitcherPreferences>) => {
    const next = { ...switcherPrefs, ...patch };
    onSwitcherPrefsChange(next);
    await saveSwitcherPrefs(next);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      await db.wallpapers.put({
        id: 'active-custom-wallpaper',
        dataUrl,
        fileName: file.name,
        updatedAt: Date.now(),
      });
      await updateWallpaper({ mode: 'custom' });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="ios-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
      <div className="ios-sheet-enter ios-modal-sheet ios-specular-rim w-full max-w-xl rounded-[28px] overflow-hidden flex flex-col max-h-[88vh]">
        {/* 顶栏与 iOS UISegmentedControl 滑动分栏 */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <IosSegmentedControl
            value={activeTab}
            onChange={setActiveTab}
            className="flex-1 max-w-md"
            options={[
              { value: 'search', label: '搜索框样式与位置' },
              { value: 'wallpaper', label: '壁纸与景深' },
              { value: 'switcher', label: '跨站切换器' },
            ]}
          />

          <button
            type="button"
            onClick={onClose}
            className="ios-press rounded-full bg-white/10 hover:bg-white/18 p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pt-scroll-container p-6 space-y-5">
          {activeTab === 'search' && (
            <>
              {/* 框体形状定制 */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  框体几何形状
                </h4>
                <div className="grid grid-cols-4 gap-2.5">
                  {SHAPE_OPTIONS.map((opt) => {
                    const active = searchBoxStyle.shape === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateSearchStyle({ shape: opt.id })}
                        className={`ios-press flex flex-col items-center gap-2 rounded-2xl border p-3 cursor-pointer ${
                          active
                            ? 'bg-[#0A84FF]/20 border-[#409CFF]/70 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32)]'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div
                          className={`h-6 w-16 border-2 ${opt.previewRadius} ${
                            active
                              ? 'border-[#409CFF] bg-[#0A84FF]/25'
                              : 'border-slate-400/60 bg-white/5'
                          }`}
                        />
                        <span className="text-xs font-medium">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 视觉材质风格 */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  视觉材质主题
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  {VARIANT_OPTIONS.map((v) => {
                    const active = searchBoxStyle.variant === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => updateSearchStyle({ variant: v.id })}
                        className={`ios-press rounded-2xl border px-3.5 py-2.5 text-left cursor-pointer ${
                          active
                            ? 'bg-[#0A84FF]/20 border-[#409CFF]/70 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32)]'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{v.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{v.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 尺寸与位置控制 */}
              <div className="rounded-[22px] bg-white/[0.045] border border-white/12 p-4 space-y-4 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    自由位置调节
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartFreeReposition();
                      }}
                      className="ios-press inline-flex items-center gap-1.5 rounded-xl bg-[#0A84FF]/24 hover:bg-[#0A84FF]/34 border border-[#409CFF]/45 px-3 py-1.5 text-xs font-medium text-sky-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.24)] cursor-pointer"
                    >
                      <Move className="h-3.5 w-3.5" />
                      <span>在壁纸上直接拖拽定位</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSearchStyle(DEFAULT_SEARCH_BOX_STYLE)}
                      className="ios-press inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/16 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                      title="恢复默认搜索框外观与位置"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>默认</span>
                    </button>
                  </div>
                </div>

                {/* 快捷坐标预设 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 mr-1">快捷位置：</span>
                  {POSITION_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        updateSearchStyle({
                          horizontalPercent: p.h,
                          verticalPercent: p.v,
                        })
                      }
                      className="ios-press rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-slate-300">垂直高度位置 (Y)</span>
                      <span className="text-slate-400 tabular-nums">
                        {Math.round(searchBoxStyle.verticalPercent)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={84}
                      step={1}
                      value={searchBoxStyle.verticalPercent}
                      onChange={(e) =>
                        updateSearchStyle({ verticalPercent: Number(e.target.value) })
                      }
                      className="ios-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-slate-300">水平左右位置 (X)</span>
                      <span className="text-slate-400 tabular-nums">
                        {Math.round(searchBoxStyle.horizontalPercent)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={18}
                      max={82}
                      step={1}
                      value={searchBoxStyle.horizontalPercent}
                      onChange={(e) =>
                        updateSearchStyle({
                          horizontalPercent: Number(e.target.value),
                        })
                      }
                      className="ios-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-slate-300">搜索框宽度</span>
                      <span className="text-slate-400 tabular-nums">{searchBoxStyle.widthPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={440}
                      max={920}
                      step={10}
                      value={searchBoxStyle.widthPx}
                      onChange={(e) =>
                        updateSearchStyle({ widthPx: Number(e.target.value) })
                      }
                      className="ios-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-slate-300">框体不透明度</span>
                      <span className="text-slate-400 tabular-nums">
                        {Math.round(searchBoxStyle.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={0.98}
                      step={0.03}
                      value={searchBoxStyle.opacity}
                      onChange={(e) =>
                        updateSearchStyle({ opacity: Number(e.target.value) })
                      }
                      className="ios-slider w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-300 shrink-0">框体高度：</span>
                    <IosSegmentedControl
                      size="sm"
                      value={searchBoxStyle.size}
                      onChange={(sz) => updateSearchStyle({ size: sz })}
                      className="w-56"
                      options={SIZE_OPTIONS.map((sz) => ({
                        value: sz.id,
                        label: sz.label,
                      }))}
                    />
                  </div>

                  <div
                    onClick={() =>
                      updateSearchStyle({ focusGlow: !searchBoxStyle.focusGlow })
                    }
                    className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none"
                  >
                    <span>输入时展示品牌色光晕</span>
                    <IosSwitch
                      size="sm"
                      checked={searchBoxStyle.focusGlow}
                      onChange={(checked) => updateSearchStyle({ focusGlow: checked })}
                      ariaLabel="输入时展示品牌色光晕"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'wallpaper' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    精选壁纸与本地上传
                  </h4>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="ios-press inline-flex items-center gap-1.5 rounded-xl bg-[#0A84FF]/22 hover:bg-[#0A84FF]/32 border border-[#409CFF]/40 px-3 py-1.5 text-xs font-medium text-sky-100 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.24)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>上传本地图片</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {WALLPAPER_PRESETS.map((preset) => {
                    const selected =
                      wallpaper.mode === 'preset' && wallpaper.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateWallpaper({ mode: 'preset', presetId: preset.id })
                        }
                        className={`ios-press group relative h-22 rounded-2xl overflow-hidden border text-left p-2.5 flex flex-col justify-end cursor-pointer ${
                          selected
                            ? 'border-[#409CFF] ring-2 ring-[#0A84FF]/45 shadow-[0_8px_24px_rgba(10,132,255,0.25)]'
                            : 'border-white/14 hover:border-white/32'
                        }`}
                        style={{ background: preset.cssBackground }}
                      >
                        {preset.imageUrl && (
                          <img
                            src={preset.imageUrl}
                            alt=""
                            className="absolute inset-0 h-full w-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
                          />
                        )}
                        <div className="relative z-10">
                          <div className="text-xs font-semibold text-white drop-shadow">
                            {preset.name}
                          </div>
                          <div className="text-[10px] text-slate-200/85 truncate">
                            {preset.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[22px] bg-white/[0.045] border border-white/12 p-4 space-y-4 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]">
                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-slate-300">首屏遮罩暗度</span>
                    <span className="text-slate-400 tabular-nums">
                      {Math.round(wallpaper.overlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.05}
                    value={wallpaper.overlayOpacity}
                    onChange={(e) =>
                      updateWallpaper({ overlayOpacity: Number(e.target.value) })
                    }
                    className="ios-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-slate-300">首屏背景毛玻璃模糊度</span>
                    <span className="text-slate-400 tabular-nums">{wallpaper.blurPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={wallpaper.blurPx}
                    onChange={(e) => updateWallpaper({ blurPx: Number(e.target.value) })}
                    className="ios-slider w-full"
                  />
                </div>

                <div
                  onClick={() =>
                    updateWallpaper({ showScrollHint: !wallpaper.showScrollHint })
                  }
                  className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer pt-1 select-none"
                >
                  <span>在纯净首屏底部显示轻微下滑引导提示</span>
                  <IosSwitch
                    checked={wallpaper.showScrollHint}
                    onChange={(checked) => updateWallpaper({ showScrollHint: checked })}
                    ariaLabel="在纯净首屏底部显示轻微下滑引导提示"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'switcher' && (
            <div className="rounded-[22px] bg-white/[0.045] border border-white/12 p-4 space-y-4 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                搜索结果页左下角「免重输切换器」
              </h4>

              <div
                onClick={() => updateSwitcher({ enabled: !switcherPrefs.enabled })}
                className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer select-none"
              >
                <span>在搜索引擎结果页左下角启用快速切换组件</span>
                <IosSwitch
                  checked={switcherPrefs.enabled}
                  onChange={(checked) => updateSwitcher({ enabled: checked })}
                  ariaLabel="在搜索引擎结果页左下角启用快速切换组件"
                />
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-xs text-slate-300">
                  展示形态（也可直接在搜索页左下角面板右上角一键切换）：
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => updateSwitcher({ displayMode: 'capsule' })}
                    className={`ios-press rounded-2xl border p-3 text-left cursor-pointer ${
                      switcherPrefs.displayMode !== 'expanded'
                        ? 'bg-[#0A84FF]/20 border-[#409CFF]/70 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32)]'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">折叠胶囊形式</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      默认收起为小胶囊，鼠标移入展开
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateSwitcher({ displayMode: 'expanded' })}
                    className={`ios-press rounded-2xl border p-3 text-left cursor-pointer ${
                      switcherPrefs.displayMode === 'expanded'
                        ? 'bg-[#0A84FF]/20 border-[#409CFF]/70 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32)]'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">常驻展开形式</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      直接展示完整引擎面板，点击即切
                    </div>
                  </button>
                </div>
              </div>

              <div
                onClick={() =>
                  updateSwitcher({ openInNewTab: !switcherPrefs.openInNewTab })
                }
                className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer pt-1 select-none"
              >
                <span>
                  鼠标左键也直接在新标签页打开（默认：左键当前页直切，鼠标中键直接新开页）
                </span>
                <IosSwitch
                  checked={switcherPrefs.openInNewTab}
                  onChange={(checked) => updateSwitcher({ openInNewTab: checked })}
                  ariaLabel="鼠标左键也直接在新标签页打开"
                />
              </div>

              {switcherPrefs.hiddenDomains.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-[11px] text-slate-400">
                    已手动隐藏的站点（点击恢复显示）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {switcherPrefs.hiddenDomains.map((domain) => (
                      <button
                        key={domain}
                        type="button"
                        onClick={() =>
                          updateSwitcher({
                            hiddenDomains: switcherPrefs.hiddenDomains.filter(
                              (d) => d !== domain,
                            ),
                          })
                        }
                        className="ios-press rounded-xl bg-white/10 hover:bg-[#0A84FF]/24 px-2.5 py-1 text-[11px] text-slate-300 hover:text-sky-100 cursor-pointer"
                      >
                        {domain} ✕
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
