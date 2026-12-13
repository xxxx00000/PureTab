import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getInitialBadgeText } from '@/lib/favicon';
import {
  buildSearchUrl,
  extractQueryFromDomInput,
  extractSearchQueryFromUrl,
} from '@/lib/search-engines';
import {
  DEFAULT_SWITCHER_PREFS,
  getSearchEngines,
  getSwitcherPrefs,
  saveActiveSearchContext,
  saveSwitcherPrefs,
  STORAGE_KEYS,
  subscribeStorageChanges,
} from '@/lib/shared-storage';
import type { SearchEngine, SwitcherPreferences } from '@/lib/types';

export const SwitcherWidget: React.FC = () => {
  const [engines, setEngines] = useState<SearchEngine[]>([]);
  const [prefs, setPrefs] = useState<SwitcherPreferences>(DEFAULT_SWITCHER_PREFS);
  const [matchedEngine, setMatchedEngine] = useState<SearchEngine | null>(null);
  const [pageQuery, setPageQuery] = useState<string>('');
  const [query, setQuery] = useState<string>('');
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ startY: number; startOffset: number } | null>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const loadConfig = useCallback(async () => {
    const [loadedEngines, loadedPrefs] = await Promise.all([
      getSearchEngines(),
      getSwitcherPrefs(),
    ]);
    setEngines(loadedEngines);
    setPrefs(loadedPrefs);
    return loadedEngines;
  }, []);

  const syncQueryFromPage = useCallback((engineList: SearchEngine[]) => {
    if (!engineList.length) return;
    const matched = extractSearchQueryFromUrl(window.location.href, engineList);
    if (!matched) {
      setMatchedEngine(null);
      setPageQuery('');
      return;
    }
    setMatchedEngine(matched.engine);
    const domVal = extractQueryFromDomInput(document, matched.engine);
    const resolved = domVal || matched.query;
    setPageQuery(resolved);
    setQuery(resolved);
  }, []);

  useEffect(() => {
    let activeEngines: SearchEngine[] = [];
    void loadConfig().then((list) => {
      activeEngines = list;
      syncQueryFromPage(list);
    });

    const unsubStorage = subscribeStorageChanges((keys) => {
      if (
        keys.includes(STORAGE_KEYS.ENGINES) ||
        keys.includes(STORAGE_KEYS.SWITCHER_PREFS)
      ) {
        void loadConfig().then((list) => {
          activeEngines = list;
          syncQueryFromPage(list);
        });
      }
    });

    const handleUrlOrInputUpdate = () => {
      if (activeEngines.length > 0) {
        syncQueryFromPage(activeEngines);
      }
    };

    const handleDocInput = (e: Event) => {
      if (!activeEngines.length) return;
      const target = e.target as HTMLInputElement | HTMLTextAreaElement | null;
      if (!target || typeof target.value !== 'string') return;
      const matched = extractSearchQueryFromUrl(window.location.href, activeEngines);
      if (!matched) return;
      const selectors = matched.engine.querySelectors ?? [];
      const isSearchBox = selectors.some((sel) => {
        try {
          return target.matches(sel);
        } catch {
          return false;
        }
      });
      if (isSearchBox && target.value.trim()) {
        const latest = target.value.trim();
        setPageQuery(latest);
        setQuery(latest);
      }
    };

    window.addEventListener('popstate', handleUrlOrInputUpdate);
    document.addEventListener('change', handleDocInput, true);
    document.addEventListener('submit', handleUrlOrInputUpdate, true);

    let lastHref = window.location.href;
    const urlPoll = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        window.location.href !== lastHref
      ) {
        lastHref = window.location.href;
        handleUrlOrInputUpdate();
      }
    }, 700);

    return () => {
      unsubStorage();
      window.removeEventListener('popstate', handleUrlOrInputUpdate);
      document.removeEventListener('change', handleDocInput, true);
      document.removeEventListener('submit', handleUrlOrInputUpdate, true);
      window.clearInterval(urlPoll);
    };
  }, [loadConfig, syncQueryFromPage]);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: MouseEvent) => {
      if (!dragStartRef.current) return;
      const deltaY = dragStartRef.current.startY - e.clientY;
      const nextOffset = Math.max(
        14,
        Math.min(
          window.innerHeight - 120,
          dragStartRef.current.startOffset + deltaY,
        ),
      );
      setPrefs((prev) => ({ ...prev, bottomOffset: nextOffset }));
    };
    const onUp = () => {
      setIsDragging(false);
      setPrefs((latest) => {
        void saveSwitcherPrefs(latest);
        return latest;
      });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging]);

  const enabledEngines = useMemo(
    () => engines.filter((e) => e.enabled),
    [engines],
  );

  const isDomainHidden = useMemo(() => {
    const host = window.location.hostname.toLowerCase();
    return prefs.hiddenDomains.includes(host);
  }, [prefs.hiddenDomains]);

  const effectiveQuery = query.trim() || pageQuery.trim();

  if (!prefs.enabled || isDomainHidden || !matchedEngine || !effectiveQuery) {
    return null;
  }

  const isAlwaysExpanded = prefs.displayMode === 'expanded';
  const showExpandedPanel = isAlwaysExpanded || hoverExpanded;

  const handleMouseEnter = () => {
    if (collapseTimerRef.current) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    if (!isAlwaysExpanded) {
      setHoverExpanded(true);
    }
  };

  const handleMouseLeave = () => {
    if (isDragging || isAlwaysExpanded) return;
    collapseTimerRef.current = window.setTimeout(() => {
      setHoverExpanded(false);
    }, 220);
  };

  const recordSwitchContext = (targetEngine: SearchEngine) => {
    if (!effectiveQuery) return;
    void saveActiveSearchContext({
      query: effectiveQuery,
      engineId: targetEngine.id,
      updatedAt: Date.now(),
    });
  };

  const handleToggleDisplayMode = async () => {
    const nextMode = isAlwaysExpanded ? 'capsule' : 'expanded';
    const nextPrefs: SwitcherPreferences = {
      ...prefs,
      displayMode: nextMode,
    };
    setPrefs(nextPrefs);
    if (nextMode === 'capsule') {
      setHoverExpanded(false);
    }
    await saveSwitcherPrefs(nextPrefs);
  };

  const handleHideOnDomain = async () => {
    const host = window.location.hostname.toLowerCase();
    const nextPrefs: SwitcherPreferences = {
      ...prefs,
      hiddenDomains: Array.from(new Set([...prefs.hiddenDomains, host])),
    };
    setPrefs(nextPrefs);
    await saveSwitcherPrefs(nextPrefs);
  };

  return (
    <div
      className="pt-switcher-root"
      style={{ bottom: `${prefs.bottomOffset}px` }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {!showExpandedPanel ? (
        <div
          className="pt-pill"
          onClick={() => setHoverExpanded(true)}
          title="悬停展开切换平台（可在右上角切换为常驻展开模式）"
        >
          <span
            className="pt-dot"
            style={{
              backgroundColor: matchedEngine.iconColor || '#38bdf8',
              color: matchedEngine.iconColor || '#38bdf8',
            }}
          />
          <span className="pt-pill-label">{effectiveQuery}</span>
          <span className="pt-pill-badge">切换搜索</span>
        </div>
      ) : (
        <div
          className="pt-panel"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
          }}
        >
          <div className="pt-panel-header">
            <div
              className="pt-drag-handle"
              title="按住上下拖拽调整高度位置"
              onMouseDown={(e) => {
                e.preventDefault();
                dragStartRef.current = {
                  startY: e.clientY,
                  startOffset: prefs.bottomOffset,
                };
                setIsDragging(true);
              }}
            >
              <span>⋮⋮</span>
              <span>快速切换搜索</span>
            </div>
            <div className="pt-header-actions">
              <button
                type="button"
                className={`pt-icon-btn ${isAlwaysExpanded ? 'is-pinned' : ''}`}
                title={
                  isAlwaysExpanded
                    ? '当前为常驻展开形式，点击切换为折叠胶囊形式'
                    : '当前为折叠胶囊形式，点击固定为常驻展开形式'
                }
                onClick={handleToggleDisplayMode}
              >
                {isAlwaysExpanded ? '📌 常驻中' : '固定展开'}
              </button>
              <button
                type="button"
                className="pt-icon-btn"
                title="在此网站隐藏左下角切换器（可在新标签页设置中恢复）"
                onClick={handleHideOnDomain}
              >
                隐藏
              </button>
              {!isAlwaysExpanded && (
                <button
                  type="button"
                  className="pt-icon-btn"
                  title="收起为胶囊"
                  onClick={() => setHoverExpanded(false)}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="pt-query-input-wrap">
            <input
              type="text"
              className="pt-query-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="可直接微调关键词后点击引擎切换..."
            />
          </div>

          <div className="pt-engine-grid">
            {enabledEngines.map((eng) => {
              const isCurrent = eng.id === matchedEngine.id;
              const targetUrl = buildSearchUrl(eng.searchUrl, effectiveQuery);
              return (
                <a
                  key={eng.id}
                  href={targetUrl}
                  target={prefs.openInNewTab ? '_blank' : undefined}
                  rel={prefs.openInNewTab ? 'noopener noreferrer' : undefined}
                  className={`pt-engine-btn ${isCurrent ? 'is-current' : ''}`}
                  onClick={() => recordSwitchContext(eng)}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      // 保持原生 <a> 中键行为：直接在新标签页打开，绝不拦截
                      recordSwitchContext(eng);
                    }
                  }}
                  title={`使用 ${eng.name} 搜索「${effectiveQuery}」（左键当前页直切，鼠标中键直接在新标签页打开）`}
                >
                  <span
                    className="pt-engine-badge"
                    style={{ backgroundColor: eng.iconColor || '#334155' }}
                  >
                    {getInitialBadgeText(eng.name)}
                  </span>
                  <span className="pt-engine-name">{eng.name}</span>
                  {isCurrent && <span className="pt-current-tag">当前</span>}
                </a>
              );
            })}
          </div>

          <div className="pt-footer-tip">
            <span>左键当前页直切 · 中键直接新开页</span>
            <span>{isAlwaysExpanded ? '展开模式' : '胶囊模式'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
