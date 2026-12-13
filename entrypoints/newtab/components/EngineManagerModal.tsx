import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { normalizeCustomEngineUrl } from '@/lib/search-engines';
import { saveSearchEngines } from '@/lib/shared-storage';
import type { SearchEngine } from '@/lib/types';
import { EngineIcon } from './EngineIcon';
import { IosSwitch } from './IosControls';

interface EngineManagerModalProps {
  open: boolean;
  engines: SearchEngine[];
  onClose: () => void;
  onUpdated: (engines: SearchEngine[]) => void;
}

const QUICK_CUSTOM_TEMPLATES = [
  {
    name: '小红书',
    searchUrl: 'https://www.xiaohongshu.com/search_result?keyword=%s',
    color: '#ff2442',
  },
  {
    name: '微博',
    searchUrl: 'https://s.weibo.com/weibo?q=%s',
    color: '#e6162d',
  },
  {
    name: '掘金',
    searchUrl: 'https://juejin.cn/search?query=%s',
    color: '#1e80ff',
  },
  {
    name: 'YouTube',
    searchUrl: 'https://www.youtube.com/results?search_query=%s',
    color: '#ff0000',
  },
  {
    name: '豆瓣',
    searchUrl: 'https://www.douban.com/search?q=%s',
    color: '#007722',
  },
];

const COLOR_SWATCHES = [
  '#0284c7',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#e11d48',
  '#ea580c',
  '#059669',
  '#334155',
];

export const EngineManagerModal: React.FC<EngineManagerModalProps> = ({
  open,
  engines,
  onClose,
  onUpdated,
}) => {
  const [name, setName] = useState('');
  const [searchUrl, setSearchUrl] = useState('');
  const [iconColor, setIconColor] = useState(COLOR_SWATCHES[0]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const persist = async (next: SearchEngine[]) => {
    const normalized = next.map((e, i) => ({ ...e, order: i }));
    await saveSearchEngines(normalized);
    onUpdated(normalized);
  };

  const handleToggle = async (id: string) => {
    const enabledCount = engines.filter((e) => e.enabled).length;
    const target = engines.find((e) => e.id === id);
    if (target?.enabled && enabledCount <= 1) {
      setError('至少需要保留 1 个启用的搜索引擎');
      return;
    }
    setError(null);
    await persist(
      engines.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e)),
    );
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= engines.length) return;
    const clone = [...engines];
    const [moved] = clone.splice(index, 1);
    clone.splice(targetIdx, 0, moved);
    await persist(clone);
  };

  const handleDelete = async (id: string) => {
    const remaining = engines.filter((e) => e.id !== id);
    if (remaining.filter((e) => e.enabled).length === 0 && remaining.length > 0) {
      remaining[0].enabled = true;
    }
    await persist(remaining);
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('请填写搜索引擎名称');
      return;
    }

    const validation = normalizeCustomEngineUrl(searchUrl);
    if (!validation.valid) {
      setError(validation.error || 'URL 模板格式有误');
      return;
    }

    // 在用户点击事件内按需请求该自定义搜索引擎域名的脚本注入权限，使左下角秒切悬浮球也能在该站点生效
    if (
      validation.originPattern &&
      typeof chrome !== 'undefined' &&
      chrome.permissions?.request
    ) {
      try {
        await chrome.permissions.request({
          origins: [validation.originPattern],
        });
      } catch {
        // 用户拒绝授权不影响主页正向跳转搜索
      }
    }

    const newEngine: SearchEngine = {
      id: `custom_${Date.now()}`,
      name: trimmedName,
      searchUrl: validation.normalizedUrl,
      homepageUrl: validation.homepageUrl,
      iconColor,
      isBuiltin: false,
      enabled: true,
      order: engines.length,
    };

    await persist([...engines, newEngine]);
    setName('');
    setSearchUrl('');
    setError(null);
  };

  return (
    <div className="ios-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
      <div className="ios-sheet-enter ios-modal-sheet ios-specular-rim w-full max-w-2xl rounded-[28px] overflow-hidden flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-white">搜索引擎管理与自定义</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              启用的引擎将同时显示在主页搜索框与搜索结果页左下角跨平台切换器中
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ios-press rounded-full bg-white/10 hover:bg-white/18 p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pt-scroll-container p-6 space-y-6">
          {/* 已有引擎排序与开关 */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              当前引擎列表（共 {engines.length} 个）
            </h4>
            <div className="space-y-2">
              {engines.map((eng, idx) => (
                <div
                  key={eng.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.045] border border-white/12 px-3.5 py-2.5 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IosSwitch
                      size="sm"
                      checked={eng.enabled}
                      onChange={() => handleToggle(eng.id)}
                      title={eng.enabled ? '点击停用' : '点击启用'}
                    />

                    <EngineIcon engine={eng} size="md" />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white truncate">
                          {eng.name}
                        </span>
                        {!eng.isBuiltin && (
                          <span className="rounded-full bg-[#34C759]/20 px-2 py-0.5 text-[10px] text-emerald-300">
                            自定义
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate max-w-md">
                        {eng.searchUrl}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      className="ios-press rounded-xl p-1.5 text-slate-400 hover:bg-white/12 hover:text-white disabled:opacity-30 cursor-pointer"
                      title="上移"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === engines.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      className="ios-press rounded-xl p-1.5 text-slate-400 hover:bg-white/12 hover:text-white disabled:opacity-30 cursor-pointer"
                      title="下移"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    {!eng.isBuiltin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(eng.id)}
                        className="ios-press rounded-xl p-1.5 text-slate-400 hover:bg-rose-500/22 hover:text-rose-300 cursor-pointer"
                        title="删除此自定义引擎"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 新增自定义引擎表单 */}
          <form
            onSubmit={handleAddCustom}
            className="rounded-[22px] bg-white/[0.045] border border-white/12 p-4 space-y-4 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.12)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                添加自定义搜索引擎
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">一键填入模板：</span>
                {QUICK_CUSTOM_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => {
                      setName(tpl.name);
                      setSearchUrl(tpl.searchUrl);
                      setIconColor(tpl.color);
                      setError(null);
                    }}
                    className="ios-press rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 px-2.5 py-0.5 text-[11px] text-slate-200 cursor-pointer"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">引擎名称</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：小红书 / 掘金"
                  className="w-full rounded-2xl bg-black/30 border border-white/14 px-3.5 py-2 text-xs text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">
                  搜索 URL 模板（用 <code className="text-[#64B5FF]">%s</code> 代表关键词）
                </label>
                <input
                  type="text"
                  value={searchUrl}
                  onChange={(e) => setSearchUrl(e.target.value)}
                  placeholder="https://example.com/search?q=%s"
                  className="w-full rounded-2xl bg-black/30 border border-white/14 px-3.5 py-2 text-xs text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">图标色标：</span>
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setIconColor(c)}
                    className={`ios-press h-5 w-5 rounded-full cursor-pointer ${
                      iconColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <button
                type="submit"
                className="ios-press inline-flex items-center gap-1.5 rounded-2xl bg-[#0A84FF] hover:bg-[#339AFF] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(10,132,255,0.36),inset_0_1px_0.5px_rgba(255,255,255,0.35)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>添加搜索引擎</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
