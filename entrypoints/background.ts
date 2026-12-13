import { BUILTIN_SEARCH_ENGINES, normalizeCustomEngineUrl } from '@/lib/search-engines';
import { getSearchEngines, STORAGE_KEYS } from '@/lib/shared-storage';

const DYNAMIC_SCRIPT_ID = 'puretab-custom-search-engines';

const STATIC_COVERED_PATTERNS = [
  /\.bing\.com$/i,
  /\.baidu\.com$/i,
  /^google\.[a-z.]+$/i,
  /\.google\.[a-z.]+$/i,
  /^search\.bilibili\.com$/i,
  /\.zhihu\.com$/i,
  /^github\.com$/i,
];

function isStaticallyCovered(hostname: string): boolean {
  return STATIC_COVERED_PATTERNS.some((re) => re.test(hostname));
}

async function syncDynamicSearchEngineScripts(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.registerContentScripts) {
    return;
  }

  const engines = await getSearchEngines();
  const customPatterns = new Set<string>();

  for (const eng of engines) {
    if (!eng.enabled) continue;
    const parsed = normalizeCustomEngineUrl(eng.searchUrl);
    if (!parsed.valid || !parsed.originPattern) continue;

    try {
      const host = new URL(parsed.homepageUrl).hostname;
      if (isStaticallyCovered(host)) continue;

      const hasPerm = await chrome.permissions.contains({
        origins: [parsed.originPattern],
      });
      if (hasPerm) {
        customPatterns.add(parsed.originPattern);
      }
    } catch {
      // ignore malformed URL
    }
  }

  try {
    await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
  } catch {
    // script was not registered yet
  }

  if (customPatterns.size === 0) return;

  const manifestCs = chrome.runtime.getManifest().content_scripts?.[0];
  const jsFiles = manifestCs?.js ?? ['content-scripts/search-switcher.js'];

  try {
    await chrome.scripting.registerContentScripts([
      {
        id: DYNAMIC_SCRIPT_ID,
        matches: Array.from(customPatterns),
        js: jsFiles,
        runAt: 'document_idle',
      },
    ]);
  } catch (err) {
    console.warn('[PureTab] Failed to register dynamic search switcher script:', err);
  }
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(async () => {
    const engines = await getSearchEngines();
    if (!engines.length) {
      await chrome.storage.local.set({ [STORAGE_KEYS.ENGINES]: BUILTIN_SEARCH_ENGINES });
    }
    await syncDynamicSearchEngineScripts();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEYS.ENGINES]) {
      void syncDynamicSearchEngineScripts();
    }
  });

  if (chrome.permissions?.onAdded) {
    chrome.permissions.onAdded.addListener(() => {
      void syncDynamicSearchEngineScripts();
    });
  }

  void syncDynamicSearchEngineScripts();
});
