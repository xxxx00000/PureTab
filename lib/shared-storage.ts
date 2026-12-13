import { BUILTIN_SEARCH_ENGINES } from './search-engines';
import type {
  ActiveSearchContext,
  SearchBoxStyleSettings,
  SearchEngine,
  SwitcherPreferences,
  WallpaperSettings,
} from './types';

export const STORAGE_KEYS = {
  ENGINES: 'puretab_search_engines',
  SELECTED_ENGINE_ID: 'puretab_selected_engine_id',
  ACTIVE_SEARCH: 'puretab_active_search_context',
  SWITCHER_PREFS: 'puretab_switcher_prefs',
  WALLPAPER_SETTINGS: 'puretab_wallpaper_settings',
  SEARCH_BOX_STYLE: 'puretab_search_box_style',
} as const;

export const DEFAULT_SWITCHER_PREFS: SwitcherPreferences = {
  enabled: true,
  displayMode: 'capsule',
  bottomOffset: 28,
  openInNewTab: false,
  hiddenDomains: [],
};

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  mode: 'preset',
  presetId: 'aurora-night',
  overlayOpacity: 0.25,
  blurPx: 0,
  showScrollHint: true,
};

export const DEFAULT_SEARCH_BOX_STYLE: SearchBoxStyleSettings = {
  shape: 'pill',
  variant: 'frosted-dark',
  size: 'default',
  widthPx: 660,
  horizontalPercent: 50,
  verticalPercent: 38,
  opacity: 0.72,
  focusGlow: true,
};

const memoryFallback = new Map<string, unknown>();

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

async function readKey<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeStorage()) {
    const res = await chrome.storage.local.get(key);
    return (res[key] as T | undefined) ?? fallback;
  }
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) as T;
  }
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore
  }
  return fallback;
}

async function writeKey<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  memoryFallback.set(key, value);
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export async function getSearchEngines(): Promise<SearchEngine[]> {
  const stored = await readKey<SearchEngine[] | null>(STORAGE_KEYS.ENGINES, null);
  if (!stored || stored.length === 0) {
    await writeKey(STORAGE_KEYS.ENGINES, BUILTIN_SEARCH_ENGINES);
    return [...BUILTIN_SEARCH_ENGINES];
  }
  return [...stored].sort((a, b) => a.order - b.order);
}

export async function saveSearchEngines(engines: SearchEngine[]): Promise<void> {
  const normalized = engines.map((e, idx) => ({ ...e, order: idx }));
  await writeKey(STORAGE_KEYS.ENGINES, normalized);
}

export async function getSelectedEngineId(): Promise<string> {
  return readKey<string>(STORAGE_KEYS.SELECTED_ENGINE_ID, 'bing');
}

export async function saveSelectedEngineId(engineId: string): Promise<void> {
  await writeKey(STORAGE_KEYS.SELECTED_ENGINE_ID, engineId);
}

export async function getActiveSearchContext(): Promise<ActiveSearchContext | null> {
  return readKey<ActiveSearchContext | null>(STORAGE_KEYS.ACTIVE_SEARCH, null);
}

export async function saveActiveSearchContext(ctx: ActiveSearchContext): Promise<void> {
  await writeKey(STORAGE_KEYS.ACTIVE_SEARCH, ctx);
}

export async function getSwitcherPrefs(): Promise<SwitcherPreferences> {
  const prefs = await readKey<Partial<SwitcherPreferences>>(
    STORAGE_KEYS.SWITCHER_PREFS,
    DEFAULT_SWITCHER_PREFS,
  );
  return { ...DEFAULT_SWITCHER_PREFS, ...prefs };
}

export async function saveSwitcherPrefs(prefs: SwitcherPreferences): Promise<void> {
  await writeKey(STORAGE_KEYS.SWITCHER_PREFS, prefs);
}

export async function getWallpaperSettings(): Promise<WallpaperSettings> {
  const settings = await readKey<Partial<WallpaperSettings>>(
    STORAGE_KEYS.WALLPAPER_SETTINGS,
    DEFAULT_WALLPAPER_SETTINGS,
  );
  return { ...DEFAULT_WALLPAPER_SETTINGS, ...settings };
}

export async function saveWallpaperSettings(settings: WallpaperSettings): Promise<void> {
  await writeKey(STORAGE_KEYS.WALLPAPER_SETTINGS, settings);
}

export async function getSearchBoxStyle(): Promise<SearchBoxStyleSettings> {
  const stored = await readKey<Partial<SearchBoxStyleSettings>>(
    STORAGE_KEYS.SEARCH_BOX_STYLE,
    DEFAULT_SEARCH_BOX_STYLE,
  );
  return { ...DEFAULT_SEARCH_BOX_STYLE, ...stored };
}

export async function saveSearchBoxStyle(
  settings: SearchBoxStyleSettings,
): Promise<void> {
  await writeKey(STORAGE_KEYS.SEARCH_BOX_STYLE, settings);
}

export function subscribeStorageChanges(callback: (changedKeys: string[]) => void): () => void {
  if (!hasChromeStorage() || !chrome.storage?.onChanged) {
    return () => {};
  }
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ) => {
    if (areaName === 'local') {
      callback(Object.keys(changes));
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
