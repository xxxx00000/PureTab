import {
  readBookmarkSubTree,
  readFullBookmarkTree,
  type ReadonlyBookmarkNode,
} from './chrome-bookmarks-readonly';
import { db, type PureTabDatabase } from './db';
import type {
  LocalBookmarkItem,
  LocalBookmarkPage,
  LocalBookmarkSection,
  SyncSummary,
} from './types';

export const ROOT_LOOSE_FOLDER_ID = '__root_loose__';
const META_INITIALIZED_KEY = 'initial_import_completed';
const META_IGNORED_ROOT_FOLDERS_KEY = 'ignored_root_folder_ids';

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 递归提取某个节点（含更深层三级/四级子目录）下的所有书签链接，确保深层书签不丢失
 */
function collectAllUrlNodes(node: ReadonlyBookmarkNode): ReadonlyBookmarkNode[] {
  const result: ReadonlyBookmarkNode[] = [];
  for (const child of node.children ?? []) {
    if (child.url) {
      result.push(child);
    } else if (child.children) {
      result.push(...collectAllUrlNodes(child));
    }
  }
  return result;
}

function collectDirectUrlNodes(node: ReadonlyBookmarkNode): ReadonlyBookmarkNode[] {
  return (node.children ?? []).filter((c) => Boolean(c.url));
}

function collectDirectFolderNodes(node: ReadonlyBookmarkNode): ReadonlyBookmarkNode[] {
  return (node.children ?? []).filter((c) => !c.url && Array.isArray(c.children));
}

async function getIgnoredRootFolderIds(database: PureTabDatabase): Promise<string[]> {
  const rec = await database.meta.get(META_IGNORED_ROOT_FOLDERS_KEY);
  return Array.isArray(rec?.value) ? (rec.value as string[]) : [];
}

async function addIgnoredRootFolderId(
  database: PureTabDatabase,
  chromeFolderId: string,
): Promise<void> {
  const existing = await getIgnoredRootFolderIds(database);
  if (!existing.includes(chromeFolderId)) {
    await database.meta.put({
      key: META_IGNORED_ROOT_FOLDERS_KEY,
      value: [...existing, chromeFolderId],
    });
  }
}

async function ensureDirectSection(
  database: PureTabDatabase,
  pageId: string,
  title = '直属书签',
): Promise<LocalBookmarkSection> {
  const pageSections = await database.sections.where('pageId').equals(pageId).toArray();
  const existing = pageSections.find((s) => s.isDirectRootSection);
  if (existing) return existing;

  const minOrder = pageSections.length > 0 ? Math.min(...pageSections.map((s) => s.order)) - 1 : 0;
  const created: LocalBookmarkSection = {
    id: createId(),
    pageId,
    isDirectRootSection: true,
    title,
    isTitleModified: false,
    order: minOrder,
  };
  await database.sections.add(created);
  return created;
}

/**
 * 在指定分组内增量合并一组 Chrome 原生书签节点：
 * - 全局查重（即使书签已被拖拽到其他分组或页面，也绝不重复创建）
 * - 严格跳过 ignoredChromeIds 黑名单
 * - 未手动修改过的节点同步最新标题和 URL，始终保留本地 order 排序
 */
async function mergeUrlNodesIntoSection(
  database: PureTabDatabase,
  page: LocalBookmarkPage,
  section: LocalBookmarkSection,
  urlNodes: ReadonlyBookmarkNode[],
  allExistingByChromeId: Map<string, LocalBookmarkItem>,
  summary: SyncSummary,
): Promise<void> {
  const ignoredSet = new Set(page.ignoredChromeIds);
  const currentSectionItems = await database.bookmarks
    .where('sectionId')
    .equals(section.id)
    .toArray();
  let nextOrder =
    currentSectionItems.length > 0
      ? Math.max(...currentSectionItems.map((b) => b.order)) + 1
      : 0;

  for (const node of urlNodes) {
    if (!node.url || ignoredSet.has(node.id)) {
      continue;
    }
    const existing = allExistingByChromeId.get(node.id);
    if (existing) {
      if (!existing.isModified) {
        const nextTitle = node.title || node.url;
        if (existing.title !== nextTitle || existing.url !== node.url) {
          await database.bookmarks.update(existing.id, {
            title: nextTitle,
            url: node.url,
          });
          existing.title = nextTitle;
          existing.url = node.url;
          summary.updatedBookmarks += 1;
        }
      }
      continue;
    }

    const newItem: LocalBookmarkItem = {
      id: createId(),
      pageId: page.id,
      sectionId: section.id,
      chromeBookmarkId: node.id,
      title: node.title || node.url,
      url: node.url,
      isModified: false,
      order: nextOrder++,
    };
    await database.bookmarks.add(newItem);
    allExistingByChromeId.set(node.id, newItem);
    summary.addedBookmarks += 1;
  }
}

/**
 * 同步单个文件夹子树到指定的 LocalBookmarkPage
 */
async function syncFolderNodeIntoPage(
  database: PureTabDatabase,
  page: LocalBookmarkPage,
  folderNode: ReadonlyBookmarkNode,
  allExistingByChromeId: Map<string, LocalBookmarkItem>,
  summary: SyncSummary,
): Promise<void> {
  if (!page.isTitleModified && folderNode.title && page.title !== folderNode.title) {
    await database.pages.update(page.id, { title: folderNode.title });
    page.title = folderNode.title;
  }

  const directUrls = collectDirectUrlNodes(folderNode);
  if (directUrls.length > 0) {
    const directSec = await ensureDirectSection(database, page.id, '常用直属');
    await mergeUrlNodesIntoSection(
      database,
      page,
      directSec,
      directUrls,
      allExistingByChromeId,
      summary,
    );
  }

  const subFolders = collectDirectFolderNodes(folderNode);
  const promotedSet = new Set(page.promotedSubfolderIds);
  const ignoredSet = new Set(page.ignoredChromeIds);

  const pageSections = await database.sections.where('pageId').equals(page.id).toArray();
  const sectionByChromeId = new Map<string, LocalBookmarkSection>();
  for (const sec of pageSections) {
    if (sec.chromeFolderId) {
      sectionByChromeId.set(sec.chromeFolderId, sec);
    }
  }
  let nextSectionOrder =
    pageSections.length > 0 ? Math.max(...pageSections.map((s) => s.order)) + 1 : 1;

  for (const sub of subFolders) {
    if (promotedSet.has(sub.id) || ignoredSet.has(sub.id)) {
      continue;
    }
    const subUrlNodes = collectAllUrlNodes(sub);
    let targetSec = sectionByChromeId.get(sub.id);

    if (!targetSec) {
      if (subUrlNodes.length === 0 && (sub.children?.length ?? 0) === 0) {
        continue;
      }
      targetSec = {
        id: createId(),
        pageId: page.id,
        chromeFolderId: sub.id,
        title: sub.title || '未命名分组',
        isTitleModified: false,
        order: nextSectionOrder++,
      };
      await database.sections.add(targetSec);
      sectionByChromeId.set(sub.id, targetSec);
      summary.addedSections += 1;
    } else if (!targetSec.isTitleModified && sub.title && targetSec.title !== sub.title) {
      await database.sections.update(targetSec.id, { title: sub.title });
      targetSec.title = sub.title;
    }

    await mergeUrlNodesIntoSection(
      database,
      page,
      targetSec,
      subUrlNodes,
      allExistingByChromeId,
      summary,
    );
  }

  await database.pages.update(page.id, { lastSyncedAt: Date.now() });
}

function extractTopLevelRoots(tree: ReadonlyBookmarkNode[]): {
  bookmarksBar: ReadonlyBookmarkNode | null;
  extraRoots: ReadonlyBookmarkNode[];
} {
  const root = tree[0];
  const topChildren = root?.children ?? [];
  const bookmarksBar = topChildren.find((n) => n.id === '1') ?? topChildren[0] ?? null;
  const extraRoots = topChildren.filter(
    (n) => n !== bookmarksBar && collectAllUrlNodes(n).length > 0,
  );
  return { bookmarksBar, extraRoots };
}

async function buildChromeItemLookup(
  database: PureTabDatabase,
): Promise<Map<string, LocalBookmarkItem>> {
  const allItems = await database.bookmarks.toArray();
  const map = new Map<string, LocalBookmarkItem>();
  for (const item of allItems) {
    if (item.chromeBookmarkId) {
      map.set(item.chromeBookmarkId, item);
    }
  }
  return map;
}

/**
 * 首次进入主页时若尚未初始化，则自动拉取一次 Chrome 书签生成分屏
 */
export async function ensureInitialBookmarksImported(
  database: PureTabDatabase = db,
  customTree?: ReadonlyBookmarkNode[],
): Promise<boolean> {
  const initialized = await database.meta.get(META_INITIALIZED_KEY);
  const count = await database.pages.count();
  if (initialized?.value || count > 0) {
    return false;
  }
  await syncAllFromChrome(database, customTree);
  await database.meta.put({ key: META_INITIALIZED_KEY, value: true });
  return true;
}

/**
 * 全局一键增量同步：扫描全部一级文件夹、书签栏散落书签以及已拆分为独立界面的二级文件夹
 */
export async function syncAllFromChrome(
  database: PureTabDatabase = db,
  customTree?: ReadonlyBookmarkNode[],
): Promise<SyncSummary> {
  const tree = customTree ?? (await readFullBookmarkTree());
  const summary: SyncSummary = {
    addedPages: 0,
    addedSections: 0,
    addedBookmarks: 0,
    updatedBookmarks: 0,
  };

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks, database.meta],
    async () => {
      const { bookmarksBar, extraRoots } = extractTopLevelRoots(tree);
      const ignoredRootIds = new Set(await getIgnoredRootFolderIds(database));
      const allPages = await database.pages.orderBy('order').toArray();
      const pageByChromeId = new Map<string, LocalBookmarkPage>();
      for (const p of allPages) {
        if (p.chromeFolderId) {
          pageByChromeId.set(p.chromeFolderId, p);
        }
      }

      let nextPageOrder =
        allPages.length > 0 ? Math.max(...allPages.map((p) => p.order)) + 1 : 0;
      const allExistingByChromeId = await buildChromeItemLookup(database);

      // 1. 书签栏根目录散落直属书签
      if (bookmarksBar) {
        const rootDirectUrls = collectDirectUrlNodes(bookmarksBar);
        if (rootDirectUrls.length > 0 && !ignoredRootIds.has(ROOT_LOOSE_FOLDER_ID)) {
          let loosePage = pageByChromeId.get(ROOT_LOOSE_FOLDER_ID);
          if (!loosePage) {
            loosePage = {
              id: createId(),
              chromeFolderId: ROOT_LOOSE_FOLDER_ID,
              level: 'root-loose',
              title: '常用书签',
              isTitleModified: false,
              order: nextPageOrder++,
              promotedSubfolderIds: [],
              ignoredChromeIds: [],
              lastSyncedAt: Date.now(),
            };
            await database.pages.add(loosePage);
            pageByChromeId.set(ROOT_LOOSE_FOLDER_ID, loosePage);
            summary.addedPages += 1;
          }
          const directSec = await ensureDirectSection(database, loosePage.id, '书签栏直属');
          await mergeUrlNodesIntoSection(
            database,
            loosePage,
            directSec,
            rootDirectUrls,
            allExistingByChromeId,
            summary,
          );
          await database.pages.update(loosePage.id, { lastSyncedAt: Date.now() });
        }

        // 2. 书签栏下的所有一级文件夹
        const level1Folders = collectDirectFolderNodes(bookmarksBar);
        for (const folder of level1Folders) {
          if (ignoredRootIds.has(folder.id)) continue;

          let page = pageByChromeId.get(folder.id);
          if (!page) {
            page = {
              id: createId(),
              chromeFolderId: folder.id,
              level: 1,
              title: folder.title || '未命名分类',
              isTitleModified: false,
              order: nextPageOrder++,
              promotedSubfolderIds: [],
              ignoredChromeIds: [],
            };
            await database.pages.add(page);
            pageByChromeId.set(folder.id, page);
            summary.addedPages += 1;
          }
          await syncFolderNodeIntoPage(
            database,
            page,
            folder,
            allExistingByChromeId,
            summary,
          );

          // 3. 同步从该一级文件夹拆分出去的独立二级界面
          if (page.promotedSubfolderIds.length > 0) {
            const subMap = new Map(
              collectDirectFolderNodes(folder).map((sf) => [sf.id, sf]),
            );
            for (const promotedId of page.promotedSubfolderIds) {
              const promotedPage = pageByChromeId.get(promotedId);
              const subFolderNode = subMap.get(promotedId);
              if (promotedPage && subFolderNode) {
                await syncFolderNodeIntoPage(
                  database,
                  promotedPage,
                  subFolderNode,
                  allExistingByChromeId,
                  summary,
                );
              }
            }
          }
        }
      }

      // 4. 其他书签 / 移动书签（非空时作为独立一级分类）
      for (const extra of extraRoots) {
        if (ignoredRootIds.has(extra.id)) continue;
        let page = pageByChromeId.get(extra.id);
        if (!page) {
          page = {
            id: createId(),
            chromeFolderId: extra.id,
            level: 1,
            title: extra.title || '其他书签',
            isTitleModified: false,
            order: nextPageOrder++,
            promotedSubfolderIds: [],
            ignoredChromeIds: [],
          };
          await database.pages.add(page);
          pageByChromeId.set(extra.id, page);
          summary.addedPages += 1;
        }
        await syncFolderNodeIntoPage(
          database,
          page,
          extra,
          allExistingByChromeId,
          summary,
        );
      }
    },
  );

  return summary;
}

/**
 * 单独同步某一个一级或二级书签界面（不影响其他界面）
 */
export async function syncSinglePageFromChrome(
  pageId: string,
  database: PureTabDatabase = db,
  customSubTreeReader: (folderId: string) => Promise<ReadonlyBookmarkNode | null> = readBookmarkSubTree,
): Promise<SyncSummary> {
  const summary: SyncSummary = {
    addedPages: 0,
    addedSections: 0,
    addedBookmarks: 0,
    updatedBookmarks: 0,
  };

  const page = await database.pages.get(pageId);
  if (!page || !page.chromeFolderId) {
    return summary;
  }

  const targetChromeId =
    page.chromeFolderId === ROOT_LOOSE_FOLDER_ID ? '1' : page.chromeFolderId;
  const folderNode = await customSubTreeReader(targetChromeId);
  if (!folderNode) {
    return summary;
  }

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      const allExistingByChromeId = await buildChromeItemLookup(database);
      if (page.chromeFolderId === ROOT_LOOSE_FOLDER_ID) {
        const directSec = await ensureDirectSection(database, page.id, '书签栏直属');
        await mergeUrlNodesIntoSection(
          database,
          page,
          directSec,
          collectDirectUrlNodes(folderNode),
          allExistingByChromeId,
          summary,
        );
        await database.pages.update(page.id, { lastSyncedAt: Date.now() });
      } else {
        await syncFolderNodeIntoPage(
          database,
          page,
          folderNode,
          allExistingByChromeId,
          summary,
        );
      }
    },
  );

  return summary;
}

/**
 * 单独同步一级界面内部的某一个二级子文件夹分组
 */
export async function syncSingleSectionFromChrome(
  sectionId: string,
  database: PureTabDatabase = db,
  customSubTreeReader: (folderId: string) => Promise<ReadonlyBookmarkNode | null> = readBookmarkSubTree,
): Promise<SyncSummary> {
  const summary: SyncSummary = {
    addedPages: 0,
    addedSections: 0,
    addedBookmarks: 0,
    updatedBookmarks: 0,
  };

  const section = await database.sections.get(sectionId);
  if (!section || !section.chromeFolderId) {
    return summary;
  }
  const page = await database.pages.get(section.pageId);
  if (!page) {
    return summary;
  }

  const subNode = await customSubTreeReader(section.chromeFolderId);
  if (!subNode) {
    return summary;
  }

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      if (!section.isTitleModified && subNode.title && section.title !== subNode.title) {
        await database.sections.update(section.id, { title: subNode.title });
      }
      const allExistingByChromeId = await buildChromeItemLookup(database);
      await mergeUrlNodesIntoSection(
        database,
        page,
        section,
        collectAllUrlNodes(subNode),
        allExistingByChromeId,
        summary,
      );
      await database.pages.update(page.id, { lastSyncedAt: Date.now() });
    },
  );

  return summary;
}

/**
 * 将一级界面内的某个二级分组一键拆分为独立一屏（紧跟在原父屏之后）
 */
export async function promoteSectionToIndependentPage(
  sectionId: string,
  database: PureTabDatabase = db,
): Promise<string | null> {
  let createdPageId: string | null = null;

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      const section = await database.sections.get(sectionId);
      if (!section || section.isDirectRootSection) return;
      const parentPage = await database.pages.get(section.pageId);
      if (!parentPage) return;

      const allPages = await database.pages.orderBy('order').toArray();
      const insertOrder = parentPage.order + 1;
      for (const p of allPages) {
        if (p.order >= insertOrder) {
          await database.pages.update(p.id, { order: p.order + 1 });
        }
      }

      const newPageId = createId();
      const newPage: LocalBookmarkPage = {
        id: newPageId,
        chromeFolderId: section.chromeFolderId,
        parentChromeFolderId: parentPage.chromeFolderId,
        level: section.chromeFolderId ? 2 : 'custom',
        title: section.title,
        isTitleModified: section.isTitleModified,
        order: insertOrder,
        promotedSubfolderIds: [],
        ignoredChromeIds: [],
        lastSyncedAt: parentPage.lastSyncedAt,
      };
      await database.pages.add(newPage);

      if (section.chromeFolderId) {
        const nextPromoted = Array.from(
          new Set([...parentPage.promotedSubfolderIds, section.chromeFolderId]),
        );
        await database.pages.update(parentPage.id, {
          promotedSubfolderIds: nextPromoted,
        });
      }

      // 将原分组转为新独立界面的直属分组，迁移旗下书签 pageId
      await database.sections.update(section.id, {
        pageId: newPageId,
        chromeFolderId: undefined,
        isDirectRootSection: true,
        title: '常用直属',
        order: 0,
      });

      const items = await database.bookmarks.where('sectionId').equals(section.id).toArray();
      for (const item of items) {
        await database.bookmarks.update(item.id, { pageId: newPageId });
      }

      createdPageId = newPageId;
    },
  );

  return createdPageId;
}

/**
 * 将已独立成屏的二级界面重新合并回原父级一级界面
 */
export async function mergePromotedPageBackToParent(
  pageId: string,
  database: PureTabDatabase = db,
): Promise<string | null> {
  let targetParentId: string | null = null;

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      const page = await database.pages.get(pageId);
      if (!page || !page.parentChromeFolderId) return;

      const parentPage = await database.pages
        .where('chromeFolderId')
        .equals(page.parentChromeFolderId)
        .first();
      if (!parentPage) return;

      const parentSections = await database.sections
        .where('pageId')
        .equals(parentPage.id)
        .toArray();
      const nextSectionOrder =
        parentSections.length > 0
          ? Math.max(...parentSections.map((s) => s.order)) + 1
          : 1;

      const restoredSectionId = createId();
      const restoredSection: LocalBookmarkSection = {
        id: restoredSectionId,
        pageId: parentPage.id,
        chromeFolderId: page.chromeFolderId,
        title: page.title,
        isTitleModified: page.isTitleModified,
        order: nextSectionOrder,
      };
      await database.sections.add(restoredSection);

      const pageItems = await database.bookmarks.where('pageId').equals(page.id).toArray();
      const sortedItems = [...pageItems].sort((a, b) => a.order - b.order);
      for (let i = 0; i < sortedItems.length; i++) {
        await database.bookmarks.update(sortedItems[i].id, {
          pageId: parentPage.id,
          sectionId: restoredSectionId,
          order: i,
        });
      }

      await database.sections.where('pageId').equals(page.id).delete();
      await database.pages.delete(page.id);

      if (page.chromeFolderId) {
        await database.pages.update(parentPage.id, {
          promotedSubfolderIds: parentPage.promotedSubfolderIds.filter(
            (id) => id !== page.chromeFolderId,
          ),
        });
      }

      targetParentId = parentPage.id;
    },
  );

  return targetParentId;
}

/**
 * 将某个分类页强制重置为 Chrome 原生状态（清空黑名单与本地修改，保留已拆分的独立子界面）
 */
export async function resetPageToChromeState(
  pageId: string,
  database: PureTabDatabase = db,
  customSubTreeReader: (folderId: string) => Promise<ReadonlyBookmarkNode | null> = readBookmarkSubTree,
): Promise<SyncSummary> {
  const page = await database.pages.get(pageId);
  if (!page || !page.chromeFolderId) {
    return { addedPages: 0, addedSections: 0, addedBookmarks: 0, updatedBookmarks: 0 };
  }

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      await database.bookmarks.where('pageId').equals(pageId).delete();
      await database.sections.where('pageId').equals(pageId).delete();
      await database.pages.update(pageId, {
        isTitleModified: false,
        ignoredChromeIds: [],
      });
    },
  );

  return syncSinglePageFromChrome(pageId, database, customSubTreeReader);
}

/**
 * 本地删除单个书签卡片（不改动 Chrome 原生书签；若关联了原生 ID 则记入当前页黑名单防复活）
 */
export async function deleteLocalBookmark(
  bookmarkId: string,
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction('rw', [database.pages, database.bookmarks], async () => {
    const item = await database.bookmarks.get(bookmarkId);
    if (!item) return;
    if (item.chromeBookmarkId) {
      const page = await database.pages.get(item.pageId);
      if (page && !page.ignoredChromeIds.includes(item.chromeBookmarkId)) {
        await database.pages.update(page.id, {
          ignoredChromeIds: [...page.ignoredChromeIds, item.chromeBookmarkId],
        });
      }
    }
    await database.bookmarks.delete(bookmarkId);
  });
}

/**
 * 本地删除整个分组（不改动 Chrome；若绑定了二级目录则写入黑名单）
 */
export async function deleteLocalSection(
  sectionId: string,
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      const sec = await database.sections.get(sectionId);
      if (!sec) return;
      const items = await database.bookmarks.where('sectionId').equals(sectionId).toArray();
      const page = await database.pages.get(sec.pageId);
      if (page) {
        const extraIgnored = new Set(page.ignoredChromeIds);
        if (sec.chromeFolderId) extraIgnored.add(sec.chromeFolderId);
        for (const it of items) {
          if (it.chromeBookmarkId) extraIgnored.add(it.chromeBookmarkId);
        }
        await database.pages.update(page.id, {
          ignoredChromeIds: Array.from(extraIgnored),
        });
      }
      await database.bookmarks.where('sectionId').equals(sectionId).delete();
      await database.sections.delete(sectionId);
    },
  );
}

/**
 * 本地删除整个书签界面（若为一级目录页则记入全局黑名单，若为拆分二级页则记入父屏黑名单）
 */
export async function deleteLocalPage(
  pageId: string,
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks, database.meta],
    async () => {
      const page = await database.pages.get(pageId);
      if (!page) return;

      if (page.chromeFolderId) {
        if (page.level === 2 && page.parentChromeFolderId) {
          const parent = await database.pages
            .where('chromeFolderId')
            .equals(page.parentChromeFolderId)
            .first();
          if (parent) {
            await database.pages.update(parent.id, {
              promotedSubfolderIds: parent.promotedSubfolderIds.filter(
                (id) => id !== page.chromeFolderId,
              ),
              ignoredChromeIds: Array.from(
                new Set([...parent.ignoredChromeIds, page.chromeFolderId]),
              ),
            });
          }
        } else {
          await addIgnoredRootFolderId(database, page.chromeFolderId);
        }
      }

      await database.bookmarks.where('pageId').equals(pageId).delete();
      await database.sections.where('pageId').equals(pageId).delete();
      await database.pages.delete(pageId);
    },
  );
}

/**
 * 新建纯本地书签界面
 */
export async function createCustomPage(
  title: string,
  database: PureTabDatabase = db,
): Promise<LocalBookmarkPage> {
  const allPages = await database.pages.toArray();
  const nextOrder =
    allPages.length > 0 ? Math.max(...allPages.map((p) => p.order)) + 1 : 0;
  const pageId = createId();
  const page: LocalBookmarkPage = {
    id: pageId,
    level: 'custom',
    title: title.trim() || '新建分类',
    isTitleModified: true,
    order: nextOrder,
    promotedSubfolderIds: [],
    ignoredChromeIds: [],
  };
  await database.transaction('rw', [database.pages, database.sections], async () => {
    await database.pages.add(page);
    await ensureDirectSection(database, pageId, '默认分组');
  });
  return page;
}

/**
 * 批量将一组网址（如整个已打开窗口或多选的标签页）添加到指定页面中
 */
export async function addBatchBookmarksToPage(
  params: {
    pageId: string;
    sectionId?: string;
    newSectionTitle?: string;
    items: Array<{ title: string; url: string; customIcon?: string }>;
    skipDuplicateUrls?: boolean;
  },
  database: PureTabDatabase = db,
): Promise<number> {
  if (params.items.length === 0) return 0;
  let addedCount = 0;

  await database.transaction(
    'rw',
    [database.pages, database.sections, database.bookmarks],
    async () => {
      const page = await database.pages.get(params.pageId);
      if (!page) return;

      let targetSectionId = params.sectionId;
      if (params.newSectionTitle?.trim()) {
        const secs = await database.sections.where('pageId').equals(page.id).toArray();
        const nextSecOrder =
          secs.length > 0 ? Math.max(...secs.map((s) => s.order)) + 1 : 0;
        const createdSec: LocalBookmarkSection = {
          id: createId(),
          pageId: page.id,
          title: params.newSectionTitle.trim(),
          isTitleModified: true,
          order: nextSecOrder,
        };
        await database.sections.add(createdSec);
        targetSectionId = createdSec.id;
      } else if (!targetSectionId) {
        const direct = await ensureDirectSection(database, page.id, '默认分组');
        targetSectionId = direct.id;
      }

      const pageExisting = await database.bookmarks
        .where('pageId')
        .equals(page.id)
        .toArray();
      const existingUrlSet = new Set(pageExisting.map((b) => b.url));

      const secExisting = pageExisting.filter((b) => b.sectionId === targetSectionId);
      let nextOrder =
        secExisting.length > 0
          ? Math.max(...secExisting.map((b) => b.order)) + 1
          : 0;

      for (const raw of params.items) {
        let normalizedUrl = raw.url.trim();
        if (!normalizedUrl) continue;
        if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(normalizedUrl)) {
          normalizedUrl = `https://${normalizedUrl}`;
        }
        if (params.skipDuplicateUrls !== false && existingUrlSet.has(normalizedUrl)) {
          continue;
        }
        existingUrlSet.add(normalizedUrl);

        await database.bookmarks.add({
          id: createId(),
          pageId: page.id,
          sectionId: targetSectionId!,
          title: raw.title.trim() || normalizedUrl,
          url: normalizedUrl,
          customIcon: raw.customIcon,
          isModified: true,
          order: nextOrder++,
        });
        addedCount += 1;
      }
    },
  );

  return addedCount;
}

/**
 * 新建自定义页面并支持一步将选中的已打开窗口/标签页直接写入该新页面
 */
export async function createCustomPageWithTabs(
  params: {
    title: string;
    groups?: Array<{
      sectionTitle: string;
      items: Array<{ title: string; url: string; customIcon?: string }>;
    }>;
    flatItems?: Array<{ title: string; url: string; customIcon?: string }>;
  },
  database: PureTabDatabase = db,
): Promise<{ page: LocalBookmarkPage; addedCount: number }> {
  const page = await createCustomPage(params.title, database);
  let addedCount = 0;

  if (params.flatItems && params.flatItems.length > 0) {
    addedCount += await addBatchBookmarksToPage(
      {
        pageId: page.id,
        items: params.flatItems,
      },
      database,
    );
  }

  if (params.groups && params.groups.length > 0) {
    for (const grp of params.groups) {
      if (grp.items.length === 0) continue;
      addedCount += await addBatchBookmarksToPage(
        {
          pageId: page.id,
          newSectionTitle: grp.sectionTitle,
          items: grp.items,
        },
        database,
      );
    }
  }

  return { page, addedCount };
}

/**
 * 在指定界面新建本地分组
 */
export async function createCustomSection(
  pageId: string,
  title: string,
  database: PureTabDatabase = db,
): Promise<LocalBookmarkSection> {
  const sections = await database.sections.where('pageId').equals(pageId).toArray();
  const nextOrder =
    sections.length > 0 ? Math.max(...sections.map((s) => s.order)) + 1 : 0;
  const section: LocalBookmarkSection = {
    id: createId(),
    pageId,
    title: title.trim() || '新建分组',
    isTitleModified: true,
    order: nextOrder,
  };
  await database.sections.add(section);
  return section;
}

/**
 * 在主页新增本地书签卡片（不会写入 Chrome 书签栏）
 */
export async function addLocalBookmark(
  params: {
    pageId: string;
    sectionId?: string;
    title: string;
    url: string;
    customIcon?: string;
  },
  database: PureTabDatabase = db,
): Promise<LocalBookmarkItem> {
  let targetSectionId = params.sectionId;
  if (!targetSectionId) {
    const direct = await ensureDirectSection(database, params.pageId, '默认分组');
    targetSectionId = direct.id;
  }
  const existing = await database.bookmarks
    .where('sectionId')
    .equals(targetSectionId)
    .toArray();
  const nextOrder =
    existing.length > 0 ? Math.max(...existing.map((b) => b.order)) + 1 : 0;

  let normalizedUrl = params.url.trim();
  if (normalizedUrl && !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  const item: LocalBookmarkItem = {
    id: createId(),
    pageId: params.pageId,
    sectionId: targetSectionId,
    title: params.title.trim() || normalizedUrl,
    url: normalizedUrl,
    customIcon: params.customIcon,
    isModified: true,
    order: nextOrder,
  };
  await database.bookmarks.add(item);
  return item;
}

/**
 * 编辑本地书签（标记 isModified = true，后续同步绝不覆盖）
 */
export async function updateLocalBookmark(
  bookmarkId: string,
  updates: { title: string; url: string; customIcon?: string },
  database: PureTabDatabase = db,
): Promise<void> {
  let normalizedUrl = updates.url.trim();
  if (normalizedUrl && !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }
  await database.bookmarks.update(bookmarkId, {
    title: updates.title.trim() || normalizedUrl,
    url: normalizedUrl,
    customIcon: updates.customIcon,
    isModified: true,
  });
}

/**
 * 保存同一分组内拖拽调整后的卡片顺序
 */
export async function reorderBookmarksInSection(
  orderedBookmarkIds: string[],
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.bookmarks, async () => {
    for (let i = 0; i < orderedBookmarkIds.length; i++) {
      await database.bookmarks.update(orderedBookmarkIds[i], { order: i });
    }
  });
}

/**
 * 批量保存同屏内（含跨分组拖放后）的书签所属分组与顺序
 */
export async function commitSectionBookmarkLayout(
  patches: Array<{ id: string; sectionId: string; order: number }>,
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.bookmarks, async () => {
    for (const p of patches) {
      await database.bookmarks.update(p.id, {
        sectionId: p.sectionId,
        order: p.order,
      });
    }
  });
}

/**
 * 保存整屏界面的先后顺序
 */
export async function reorderPages(
  orderedPageIds: string[],
  database: PureTabDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.pages, async () => {
    for (let i = 0; i < orderedPageIds.length; i++) {
      await database.pages.update(orderedPageIds[i], { order: i });
    }
  });
}
