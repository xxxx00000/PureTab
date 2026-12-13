import type { SearchEngine } from './types';

const TOKEN = '__PURETAB_QUERY_TOKEN__';

export const BUILTIN_SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'bing',
    name: 'Bing',
    searchUrl: 'https://www.bing.com/search?q=%s',
    homepageUrl: 'https://www.bing.com',
    iconColor: '#00809d',
    isBuiltin: true,
    enabled: true,
    order: 0,
    querySelectors: ['#sb_form_q', 'input[name="q"]'],
  },
  {
    id: 'baidu',
    name: '百度',
    searchUrl: 'https://www.baidu.com/s?wd=%s',
    homepageUrl: 'https://www.baidu.com',
    iconColor: '#2932e1',
    isBuiltin: true,
    enabled: true,
    order: 1,
    querySelectors: ['#kw', 'input[name="wd"]', 'input[name="word"]'],
  },
  {
    id: 'google',
    name: 'Google',
    searchUrl: 'https://www.google.com/search?q=%s',
    homepageUrl: 'https://www.google.com',
    iconColor: '#4285f4',
    isBuiltin: true,
    enabled: true,
    order: 2,
    querySelectors: ['textarea[name="q"]', 'input[name="q"]'],
  },
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    searchUrl: 'https://search.bilibili.com/all?keyword=%s',
    homepageUrl: 'https://www.bilibili.com',
    iconColor: '#fb7299',
    isBuiltin: true,
    enabled: true,
    order: 3,
    querySelectors: ['.search-input-el', 'input[type="search"]'],
  },
  {
    id: 'github',
    name: 'GitHub',
    searchUrl: 'https://github.com/search?q=%s&type=repositories',
    homepageUrl: 'https://github.com',
    iconColor: '#24292f',
    isBuiltin: true,
    enabled: true,
    order: 4,
    querySelectors: ['input[name="q"]'],
  },
  {
    id: 'zhihu',
    name: '知乎',
    searchUrl: 'https://www.zhihu.com/search?type=content&q=%s',
    homepageUrl: 'https://www.zhihu.com',
    iconColor: '#0066ff',
    isBuiltin: true,
    enabled: true,
    order: 5,
    querySelectors: ['input[type="search"]', 'input.Input'],
  },
];

export function buildSearchUrl(searchUrlTemplate: string, rawQuery: string): string {
  const query = rawQuery.trim();
  const normalized = searchUrlTemplate.replace(/\{query\}/gi, '%s');
  if (!query) {
    try {
      const u = new URL(normalized.replace('%s', ''));
      return u.origin;
    } catch {
      return normalized.replace('%s', '');
    }
  }
  const encoded = encodeURIComponent(query);
  if (normalized.includes('%s')) {
    return normalized.replace(/%s/g, encoded);
  }
  const joiner = normalized.includes('?') ? '&' : '?';
  return `${normalized}${joiner}q=${encoded}`;
}

export function normalizeCustomEngineUrl(rawInput: string): {
  valid: boolean;
  normalizedUrl: string;
  homepageUrl: string;
  originPattern?: string;
  error?: string;
} {
  const trimmed = rawInput.trim().replace(/\{query\}/gi, '%s');
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', homepageUrl: '', error: '请输入搜索 URL 模板' };
  }
  if (!trimmed.includes('%s')) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      homepageUrl: '',
      error: 'URL 模板中必须包含 %s 作为搜索词占位符（例如 https://example.com/search?q=%s）',
    };
  }
  try {
    const parsed = new URL(trimmed.replace(/%s/g, TOKEN));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalizedUrl: trimmed, homepageUrl: '', error: '仅支持 http:// 或 https:// 协议' };
    }
    return {
      valid: true,
      normalizedUrl: trimmed,
      homepageUrl: parsed.origin,
      originPattern: `*://${parsed.hostname}/*`,
    };
  } catch {
    return { valid: false, normalizedUrl: trimmed, homepageUrl: '', error: 'URL 格式不合法，请检查是否包含完整域名' };
  }
}

function isHostMatch(currentHost: string, templateHost: string, engineId: string): boolean {
  const ch = currentHost.toLowerCase();
  const th = templateHost.toLowerCase();
  if (ch === th) return true;

  if (engineId === 'google' && /^(www\.)?google\.[a-z.]+$/i.test(ch)) return true;
  if (engineId === 'bing' && /(^|\.)bing\.com$/i.test(ch)) return true;
  if (engineId === 'baidu' && /(^|\.)baidu\.com$/i.test(ch)) return true;
  if (engineId === 'bilibili' && ch === 'search.bilibili.com') return true;

  const stripWww = (h: string) => h.replace(/^www\./, '');
  return stripWww(ch) === stripWww(th);
}

function isPathCompatible(currentPath: string, templatePath: string, engineId: string): boolean {
  if (engineId === 'bilibili') {
    return currentPath.length > 1;
  }
  if (engineId === 'baidu') {
    return currentPath === '/s' || currentPath.startsWith('/s/');
  }
  if (templatePath === '/' || templatePath === '') {
    return true;
  }
  const cleanTemplate = templatePath.replace(/\/+$/, '');
  const cleanCurrent = currentPath.replace(/\/+$/, '');
  return cleanCurrent === cleanTemplate || cleanCurrent.startsWith(`${cleanTemplate}/`);
}

function safeDecode(val: string): string {
  try {
    return decodeURIComponent(val.replace(/\+/g, ' ')).trim();
  } catch {
    return val.trim();
  }
}

/**
 * 从当前浏览器地址栏 URL 反向匹配搜索引擎并提取最新搜索关键词
 */
export function extractSearchQueryFromUrl(
  currentUrl: string,
  engines: SearchEngine[],
): { engine: SearchEngine; query: string } | null {
  let current: URL;
  try {
    current = new URL(currentUrl);
  } catch {
    return null;
  }

  const activeEngines = engines.filter((e) => e.enabled);

  for (const engine of activeEngines) {
    const normalizedTemplate = engine.searchUrl.replace(/\{query\}/gi, '%s');
    let tpl: URL;
    try {
      tpl = new URL(normalizedTemplate.replace(/%s/g, TOKEN));
    } catch {
      continue;
    }

    if (!isHostMatch(current.hostname, tpl.hostname, engine.id)) {
      continue;
    }

    // 1. 查询参数中包含 %s 的情况（最常见：?q=%s, ?wd=%s, ?keyword=%s）
    let queryParamKey: string | null = null;
    for (const [k, v] of tpl.searchParams.entries()) {
      if (v.includes(TOKEN)) {
        queryParamKey = k;
        break;
      }
    }

    if (queryParamKey) {
      if (!isPathCompatible(current.pathname, tpl.pathname, engine.id)) {
        continue;
      }
      const candidateKeys =
        engine.id === 'baidu' ? [queryParamKey, 'wd', 'word'] : [queryParamKey];

      for (const key of candidateKeys) {
        const val = current.searchParams.get(key);
        if (val && val.trim()) {
          return { engine, query: val.trim() };
        }
      }
      continue;
    }

    // 2. 路径段中包含 %s 的情况（如 https://example.com/search/%s）
    const decodedTplPath = decodeURIComponent(tpl.pathname);
    if (decodedTplPath.includes(TOKEN)) {
      const escaped = decodedTplPath
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(TOKEN, '([^/?#]+)');
      const regex = new RegExp(`^${escaped}`);
      const match = current.pathname.match(regex);
      if (match?.[1]) {
        const decoded = safeDecode(match[1]);
        if (decoded) {
          return { engine, query: decoded };
        }
      }
    }
  }

  return null;
}

/**
 * 从搜索结果页内部的搜索输入框读取实时关键词（处理 SPA 搜索页改词但 URL 延迟更新场景）
 */
export function extractQueryFromDomInput(
  doc: Document,
  engine: SearchEngine,
): string | null {
  const selectors = engine.querySelectors?.length
    ? engine.querySelectors
    : ['input[type="search"]', 'input[name="q"]', 'input[name="wd"]', 'input[name="keyword"]'];

  for (const selector of selectors) {
    try {
      const el = doc.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
      if (el && typeof el.value === 'string' && el.value.trim()) {
        return el.value.trim();
      }
    } catch {
      // ignore invalid selector
    }
  }
  return null;
}
