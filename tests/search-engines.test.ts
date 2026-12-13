import { describe, expect, it } from 'vitest';
import {
  BUILTIN_SEARCH_ENGINES,
  buildSearchUrl,
  extractSearchQueryFromUrl,
  normalizeCustomEngineUrl,
} from '@/lib/search-engines';
import type { SearchEngine } from '@/lib/types';

describe('search-engines URL 模板正向构建与反向提词', () => {
  it('正确对中文与特殊符号编码并构建目标搜索 URL', () => {
    expect(buildSearchUrl('https://www.baidu.com/s?wd=%s', 'React 19 + Vite')).toBe(
      'https://www.baidu.com/s?wd=React%2019%20%2B%20Vite',
    );
    expect(
      buildSearchUrl('https://search.bilibili.com/all?keyword=%s', 'C# 教程'),
    ).toBe('https://search.bilibili.com/all?keyword=C%23%20%E6%95%99%E7%A8%8B');
  });

  it('能够从百度、Bing、Google 多地区域名与 B站各分栏 URL 中反向提取最新搜索词', () => {
    const baiduMatch = extractSearchQueryFromUrl(
      'https://www.baidu.com/s?ie=utf-8&f=8&wd=%E6%B5%8F%E8%A7%88%E5%99%A8%E6%8F%92%E4%BB%B6&rsv_bp=1',
      BUILTIN_SEARCH_ENGINES,
    );
    expect(baiduMatch?.engine.id).toBe('baidu');
    expect(baiduMatch?.query).toBe('浏览器插件');

    const googleHkMatch = extractSearchQueryFromUrl(
      'https://www.google.com.hk/search?q=chrome+manifest+v3&hl=zh-CN',
      BUILTIN_SEARCH_ENGINES,
    );
    expect(googleHkMatch?.engine.id).toBe('google');
    expect(googleHkMatch?.query).toBe('chrome manifest v3');

    const bilibiliVideoTab = extractSearchQueryFromUrl(
      'https://search.bilibili.com/video?keyword=TypeScript%E8%BF%9B%E9%98%B6&from_source=webtop_search',
      BUILTIN_SEARCH_ENGINES,
    );
    expect(bilibiliVideoTab?.engine.id).toBe('bilibili');
    expect(bilibiliVideoTab?.query).toBe('TypeScript进阶');
  });

  it('在非搜索结果页面（如百度首页或 GitHub 仓库详情页）返回 null，避免误出悬浮球', () => {
    expect(
      extractSearchQueryFromUrl('https://www.baidu.com/', BUILTIN_SEARCH_ENGINES),
    ).toBeNull();
    expect(
      extractSearchQueryFromUrl(
        'https://github.com/facebook/react',
        BUILTIN_SEARCH_ENGINES,
      ),
    ).toBeNull();
    expect(
      extractSearchQueryFromUrl(
        'https://github.com/search?q=wxt&type=repositories',
        BUILTIN_SEARCH_ENGINES,
      )?.query,
    ).toBe('wxt');
  });

  it('支持用户自定义查询参数型与路径型搜索引擎的校验与双向解析', () => {
    const check = normalizeCustomEngineUrl('https://juejin.cn/search?query=%s');
    expect(check.valid).toBe(true);
    expect(check.originPattern).toBe('*://juejin.cn/*');

    const customEngines: SearchEngine[] = [
      ...BUILTIN_SEARCH_ENGINES,
      {
        id: 'custom_juejin',
        name: '掘金',
        searchUrl: check.normalizedUrl,
        homepageUrl: check.homepageUrl,
        iconColor: '#1e80ff',
        isBuiltin: false,
        enabled: true,
        order: 99,
      },
      {
        id: 'custom_path',
        name: '路径搜索示例',
        searchUrl: 'https://example.com/find/%s',
        homepageUrl: 'https://example.com',
        iconColor: '#059669',
        isBuiltin: false,
        enabled: true,
        order: 100,
      },
    ];

    expect(
      extractSearchQueryFromUrl(
        'https://juejin.cn/search?query=%E5%89%8D%E7%AB%AF%E6%9E%B6%E6%9E%84',
        customEngines,
      )?.query,
    ).toBe('前端架构');

    expect(
      extractSearchQueryFromUrl(
        'https://example.com/find/hello%20world',
        customEngines,
      )?.query,
    ).toBe('hello world');
  });
});
