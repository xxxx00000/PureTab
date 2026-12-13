import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  IosSegmentedControl,
  IosSwitch,
} from '@/entrypoints/newtab/components/IosControls';
import { EngineIcon } from '@/entrypoints/newtab/components/EngineIcon';
import { BUILTIN_SEARCH_ENGINES } from '@/lib/search-engines';
import { DEFAULT_WALLPAPER_SETTINGS } from '@/lib/shared-storage';
import { WALLPAPER_PRESETS } from '@/lib/wallpapers';

describe('iOS Liquid Glass 视觉基建、原生控件与安全约束', () => {
  it('保留全部既有壁纸预设 ID 兼容老配置，并包含 iOS 液态流光新预设', () => {
    const ids = WALLPAPER_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('ios-liquid-ribbon');
    expect(ids).toContain('aurora-night');
    expect(ids).toContain('misty-forest');
    expect(ids).toContain('twilight-dune');
    expect(ids).toContain('nordic-glacier');
    expect(ids).toContain('obsidian-minimal');
    expect(ids).toContain('unsplash-mountain');
    expect(
      WALLPAPER_PRESETS.find((p) => p.id === DEFAULT_WALLPAPER_SETTINGS.presetId),
    ).toBeDefined();
  });

  it('IosSwitch 正确渲染无障碍状态、尺寸与色彩变体', () => {
    const htmlOff = renderToStaticMarkup(
      React.createElement(IosSwitch, {
        checked: false,
        onChange: () => {},
        ariaLabel: '测试开关',
      }),
    );
    expect(htmlOff).toContain('role="switch"');
    expect(htmlOff).toContain('aria-checked="false"');
    expect(htmlOff).toContain('data-checked="false"');
    expect(htmlOff).toContain('data-size="md"');
    expect(htmlOff).toContain('data-accent="green"');

    const htmlOnBlueDisabled = renderToStaticMarkup(
      React.createElement(IosSwitch, {
        checked: true,
        disabled: true,
        size: 'sm',
        accent: 'blue',
        onChange: () => {},
        title: '禁用蓝色开关',
      }),
    );
    expect(htmlOnBlueDisabled).toContain('aria-checked="true"');
    expect(htmlOnBlueDisabled).toContain('data-checked="true"');
    expect(htmlOnBlueDisabled).toContain('data-size="sm"');
    expect(htmlOnBlueDisabled).toContain('data-accent="blue"');
    expect(htmlOnBlueDisabled).toContain('disabled=""');
  });

  it('IosSegmentedControl 精确计算滑块百分比并在空数组或未知值边界下保持安全', () => {
    const htmlThree = renderToStaticMarkup(
      React.createElement(IosSegmentedControl, {
        options: [
          { value: 'search', label: '搜索框' },
          { value: 'wallpaper', label: '壁纸' },
          { value: 'switcher', label: '切换器' },
        ],
        value: 'switcher',
        onChange: () => {},
      }),
    );
    expect(htmlThree).toContain('translate3d(200%, 0, 0)');
    expect(htmlThree).toContain('aria-selected="true"');

    // 未知值回退到第 0 项，不会产生 translate3d(-100%, 0, 0) 越界偏移
    const htmlFallback = renderToStaticMarkup(
      React.createElement(IosSegmentedControl, {
        options: [
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ],
        value: 'missing' as 'a',
        onChange: () => {},
      }),
    );
    expect(htmlFallback).toContain('width:50%');
    expect(htmlFallback).toContain('translate3d(0%, 0, 0)');

    // 空选项数组边界不产生 Infinity% 或 NaN%
    const htmlEmpty = renderToStaticMarkup(
      React.createElement(IosSegmentedControl, {
        options: [],
        value: '',
        onChange: () => {},
      }),
    );
    expect(htmlEmpty).not.toContain('Infinity');
    expect(htmlEmpty).not.toContain('NaN');
  });

  it('Content Script Shadow DOM 样式严格仅使用 px/百分比单位且具备 Liquid Glass 光学属性', () => {
    const cssPath = path.resolve(
      __dirname,
      '../entrypoints/search-switcher.content/style.css',
    );
    const rawCss = fs.readFileSync(cssPath, 'utf-8');
    const withoutComments = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(withoutComments).not.toMatch(/\b\d+(\.\d+)?r?em\b/);
    expect(withoutComments).toContain('blur(28px) saturate(190%)');
    expect(withoutComments).toContain('mask-composite: exclude');
    expect(withoutComments).toContain('cubic-bezier(0.32, 0.72, 0, 1)');
    expect(withoutComments).toContain('scale(0.96)');
  });

  it('SortableBookmarkGrid 拖拽包装层严禁挂载 transition-all 以保障 0ms 跟手精度', () => {
    const gridPath = path.resolve(
      __dirname,
      '../entrypoints/newtab/components/SortableBookmarkGrid.tsx',
    );
    const src = fs.readFileSync(gridPath, 'utf-8');
    const withoutComments = src
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(withoutComments).not.toContain('transition-all');
  });

  it('所有样式表中 -webkit-backdrop-filter 均位于标准 backdrop-filter 之前，防止构建压缩器剥离标准属性', () => {
    const cssFiles = [
      path.resolve(__dirname, '../entrypoints/newtab/style.css'),
      path.resolve(__dirname, '../entrypoints/search-switcher.content/style.css'),
    ];
    for (const file of cssFiles) {
      const raw = fs.readFileSync(file, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
      const blocks = raw.match(/\{[^{}]*\}/g) ?? [];
      for (const block of blocks) {
        if (block.includes('backdrop-filter')) {
          const webkitIdx = block.indexOf('-webkit-backdrop-filter');
          const stdMatch = /(?:^|[;\s])backdrop-filter\s*:/.exec(block);
          expect(stdMatch).not.toBeNull();
          if (webkitIdx !== -1 && stdMatch) {
            expect(webkitIdx).toBeLessThan(stdMatch.index);
          }
        }
      }
    }
  });

  it('EngineIcon 超椭圆图标保留内高光且不被 shadow-sm 覆盖', () => {
    for (const eng of BUILTIN_SEARCH_ENGINES) {
      const html = renderToStaticMarkup(
        React.createElement(EngineIcon, { engine: eng, size: 'md' }),
      );
      expect(html).toContain('rounded-[26%]');
      expect(html).toContain('inset_0_1px_0.5px');
      expect(html).not.toContain('shadow-sm');
    }
  });
});
