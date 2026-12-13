import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addBatchBookmarksToPage,
  addLocalBookmark,
  commitSectionBookmarkLayout,
  createCustomPageWithTabs,
  deleteLocalBookmark,
  mergePromotedPageBackToParent,
  promoteSectionToIndependentPage,
  reorderBookmarksInSection,
  resetPageToChromeState,
  syncAllFromChrome,
  syncSinglePageFromChrome,
  updateLocalBookmark,
} from '@/lib/bookmark-sync';
import type { ReadonlyBookmarkNode } from '@/lib/chrome-bookmarks-readonly';
import { PureTabDatabase } from '@/lib/db';

function createMockChromeTree(): ReadonlyBookmarkNode[] {
  return [
    {
      id: '0',
      title: '',
      children: [
        {
          id: '1',
          title: '书签栏',
          children: [
            {
              id: 'b_loose_1',
              title: 'V2EX',
              url: 'https://www.v2ex.com',
            },
            {
              id: 'f_dev',
              title: '开发工具',
              children: [
                {
                  id: 'b_dev_direct',
                  title: 'MDN Docs',
                  url: 'https://developer.mozilla.org',
                },
                {
                  id: 'f_frontend',
                  title: '前端生态',
                  children: [
                    {
                      id: 'b_react',
                      title: 'React',
                      url: 'https://react.dev',
                    },
                    {
                      id: 'b_vite',
                      title: 'Vite',
                      url: 'https://vitejs.dev',
                    },
                  ],
                },
                {
                  id: 'f_backend',
                  title: '后端架构',
                  children: [
                    {
                      id: 'b_go',
                      title: 'Go',
                      url: 'https://go.dev',
                    },
                  ],
                },
              ],
            },
            {
              id: 'f_media',
              title: '影音娱乐',
              children: [
                {
                  id: 'b_bili',
                  title: '哔哩哔哩',
                  url: 'https://www.bilibili.com',
                },
              ],
            },
          ],
        },
        {
          id: '2',
          title: '其他书签',
          children: [],
        },
      ],
    },
  ];
}

describe('bookmark-sync 单向沙盒同步与二级目录拆屏逻辑', () => {
  let testDb: PureTabDatabase;

  beforeEach(() => {
    testDb = new PureTabDatabase(`TestPureTab_${Date.now()}_${Math.random()}`);
  });

  it('首次全局同步正确按书签栏散落项与一级文件夹分屏，并将二级目录作为屏内分组', async () => {
    const summary = await syncAllFromChrome(testDb, createMockChromeTree());
    expect(summary.addedPages).toBe(3); // 常用书签 + 开发工具 + 影音娱乐
    expect(summary.addedBookmarks).toBe(6);

    const pages = await testDb.pages.orderBy('order').toArray();
    expect(pages.map((p) => p.title)).toEqual(['常用书签', '开发工具', '影音娱乐']);

    const devPage = pages[1];
    const devSections = await testDb.sections
      .where('pageId')
      .equals(devPage.id)
      .sortBy('order');
    expect(devSections.map((s) => s.title)).toEqual([
      '常用直属',
      '前端生态',
      '后端架构',
    ]);
  });

  it('本地改名、删除卡片、拖拽调序及新增自建书签后，增量同步严格保护本地改动且不复活已删项', async () => {
    const initialTree = createMockChromeTree();
    await syncAllFromChrome(testDb, initialTree);

    const pages = await testDb.pages.orderBy('order').toArray();
    const devPage = pages.find((p) => p.chromeFolderId === 'f_dev')!;
    const frontendSec = (
      await testDb.sections.where('pageId').equals(devPage.id).toArray()
    ).find((s) => s.chromeFolderId === 'f_frontend')!;

    const feItems = await testDb.bookmarks
      .where('sectionId')
      .equals(frontendSec.id)
      .sortBy('order');
    const reactItem = feItems.find((i) => i.chromeBookmarkId === 'b_react')!;
    const viteItem = feItems.find((i) => i.chromeBookmarkId === 'b_vite')!;

    // 1. 修改 React 标题
    await updateLocalBookmark(
      reactItem.id,
      { title: 'React 官方中文（自改）', url: reactItem.url },
      testDb,
    );

    // 2. 新增纯本地书签
    const localOnly = await addLocalBookmark(
      {
        pageId: devPage.id,
        sectionId: frontendSec.id,
        title: '本地私有内网面板',
        url: 'internal.local/dashboard',
      },
      testDb,
    );

    // 3. 调整顺序：把本地书签排第一，Vite 排第二，React 排第三
    await reorderBookmarksInSection([localOnly.id, viteItem.id, reactItem.id], testDb);

    // 4. 从主页删除 MDN Docs
    const mdnItem = (await testDb.bookmarks.toArray()).find(
      (i) => i.chromeBookmarkId === 'b_dev_direct',
    )!;
    await deleteLocalBookmark(mdnItem.id, testDb);

    // 5. 模拟 Chrome 新增了 Tailwind 书签，并修改了未本地编辑过的 Vite 链接
    const updatedTree = createMockChromeTree();
    const devNode = updatedTree[0].children![0].children![1];
    const feNode = devNode.children![1];
    feNode.children![1].url = 'https://vite.dev';
    feNode.children!.push({
      id: 'b_tailwind',
      title: 'Tailwind CSS',
      url: 'https://tailwindcss.com',
    });

    const syncRes = await syncAllFromChrome(testDb, updatedTree);
    expect(syncRes.addedBookmarks).toBe(1); // 仅新增 Tailwind CSS
    expect(syncRes.updatedBookmarks).toBe(1); // 更新未手动改过的 Vite URL

    // 校验已删除的 MDN 绝未复活
    const allAfter = await testDb.bookmarks.toArray();
    expect(allAfter.find((i) => i.chromeBookmarkId === 'b_dev_direct')).toBeUndefined();

    // 校验前端分组内的排序、自改标题与新增项完全符合预期
    const finalFeItems = await testDb.bookmarks
      .where('sectionId')
      .equals(frontendSec.id)
      .sortBy('order');
    expect(finalFeItems.map((i) => i.title)).toEqual([
      '本地私有内网面板',
      'Vite',
      'React 官方中文（自改）',
      'Tailwind CSS',
    ]);
    expect(finalFeItems[1].url).toBe('https://vite.dev');
  });

  it('支持将二级文件夹独立成屏、单独同步该二级界面，以及合并回原父屏和重置原貌', async () => {
    const tree = createMockChromeTree();
    await syncAllFromChrome(testDb, tree);

    const devPage = (await testDb.pages.toArray()).find(
      (p) => p.chromeFolderId === 'f_dev',
    )!;
    const feSec = (
      await testDb.sections.where('pageId').equals(devPage.id).toArray()
    ).find((s) => s.chromeFolderId === 'f_frontend')!;

    // 拆分为独立界面
    const promotedPageId = await promoteSectionToIndependentPage(feSec.id, testDb);
    expect(promotedPageId).toBeTruthy();

    const pagesAfterSplit = await testDb.pages.orderBy('order').toArray();
    expect(pagesAfterSplit.map((p) => p.title)).toEqual([
      '常用书签',
      '开发工具',
      '前端生态',
      '影音娱乐',
    ]);

    // 模拟在 Chrome 的二级目录「前端生态」里新增 TypeScript 书签，并仅单独同步该二级界面
    const mockSubReader = async (folderId: string): Promise<ReadonlyBookmarkNode | null> => {
      if (folderId === 'f_frontend') {
        return {
          id: 'f_frontend',
          title: '前端生态',
          children: [
            { id: 'b_react', title: 'React', url: 'https://react.dev' },
            { id: 'b_vite', title: 'Vite', url: 'https://vitejs.dev' },
            { id: 'b_ts', title: 'TypeScript', url: 'https://www.typescriptlang.org' },
          ],
        };
      }
      return null;
    };

    const singleSync = await syncSinglePageFromChrome(
      promotedPageId!,
      testDb,
      mockSubReader,
    );
    expect(singleSync.addedBookmarks).toBe(1);

    const promotedItems = await testDb.bookmarks
      .where('pageId')
      .equals(promotedPageId!)
      .toArray();
    expect(promotedItems).toHaveLength(3);

    // 合并回原一级父屏
    const mergedParentId = await mergePromotedPageBackToParent(promotedPageId!, testDb);
    expect(mergedParentId).toBe(devPage.id);

    const pagesAfterMerge = await testDb.pages.orderBy('order').toArray();
    expect(pagesAfterMerge.map((p) => p.title)).toEqual([
      '常用书签',
      '开发工具',
      '影音娱乐',
    ]);

    // 测试重置单页为 Chrome 原貌
    const mediaPage = pagesAfterMerge.find((p) => p.chromeFolderId === 'f_media')!;
    const biliItem = (
      await testDb.bookmarks.where('pageId').equals(mediaPage.id).toArray()
    )[0];
    await deleteLocalBookmark(biliItem.id, testDb);
    expect(
      await testDb.bookmarks.where('pageId').equals(mediaPage.id).count(),
    ).toBe(0);

    await resetPageToChromeState(mediaPage.id, testDb, async () => ({
      id: 'f_media',
      title: '影音娱乐',
      children: [{ id: 'b_bili', title: '哔哩哔哩', url: 'https://www.bilibili.com' }],
    }));
    expect(
      await testDb.bookmarks.where('pageId').equals(mediaPage.id).count(),
    ).toBe(1);
  });

  it('支持同屏跨二级分组拖放书签并持久化排序', async () => {
    await syncAllFromChrome(testDb, createMockChromeTree());
    const devPage = (await testDb.pages.toArray()).find(
      (p) => p.chromeFolderId === 'f_dev',
    )!;
    const sections = await testDb.sections.where('pageId').equals(devPage.id).toArray();
    const feSec = sections.find((s) => s.chromeFolderId === 'f_frontend')!;
    const beSec = sections.find((s) => s.chromeFolderId === 'f_backend')!;

    const reactItem = (await testDb.bookmarks.toArray()).find(
      (b) => b.chromeBookmarkId === 'b_react',
    )!;
    const goItem = (await testDb.bookmarks.toArray()).find(
      (b) => b.chromeBookmarkId === 'b_go',
    )!;

    await commitSectionBookmarkLayout(
      [
        { id: reactItem.id, sectionId: beSec.id, order: 0 },
        { id: goItem.id, sectionId: beSec.id, order: 1 },
      ],
      testDb,
    );

    const beItems = await testDb.bookmarks
      .where('sectionId')
      .equals(beSec.id)
      .sortBy('order');
    expect(beItems.map((b) => b.title)).toEqual(['React', 'Go']);
    expect(
      await testDb.bookmarks.where('sectionId').equals(feSec.id).count(),
    ).toBe(1);
  });

  it('支持新建自定义页面并一键收录已打开窗口标签页（自动去重与整窗分块）', async () => {
    const { page, addedCount } = await createCustomPageWithTabs(
      {
        title: '今日调研台',
        groups: [
          {
            sectionTitle: '当前浏览器窗口',
            items: [
              { title: 'GitHub', url: 'https://github.com' },
              { title: 'WXT Docs', url: 'https://wxt.dev' },
            ],
          },
        ],
      },
      testDb,
    );
    expect(page.level).toBe('custom');
    expect(addedCount).toBe(2);

    // 再次批量导入重叠网址时自动跳过已存在 URL，仅添加新网址
    const secondAdded = await addBatchBookmarksToPage(
      {
        pageId: page.id,
        items: [
          { title: 'GitHub Duplicate', url: 'https://github.com' },
          { title: 'React Docs', url: 'https://react.dev' },
        ],
      },
      testDb,
    );
    expect(secondAdded).toBe(1);

    const totalInCustomPage = await testDb.bookmarks
      .where('pageId')
      .equals(page.id)
      .count();
    expect(totalInCustomPage).toBe(3);
  });
});
