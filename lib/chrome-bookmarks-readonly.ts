/**
 * 物理级只读 Chrome 书签访问门禁层
 *
 * 严格约束：整个插件仅允许通过此模块读取 Chrome 书签树，
 * 绝不暴露或调用 chrome.bookmarks.create / update / move / remove，
 * 从架构层面保证用户在主页内的一切增删改排 100% 不会反向修改浏览器原生书签。
 */

export interface ReadonlyBookmarkNode {
  id: string;
  parentId?: string;
  index?: number;
  title: string;
  url?: string;
  children?: ReadonlyBookmarkNode[];
}

function assertChromeBookmarksAvailable(): typeof chrome.bookmarks {
  if (typeof chrome === 'undefined' || !chrome.bookmarks) {
    throw new Error('当前环境无法访问 chrome.bookmarks API');
  }
  return chrome.bookmarks;
}

export async function readFullBookmarkTree(): Promise<ReadonlyBookmarkNode[]> {
  const api = assertChromeBookmarksAvailable();
  const tree = await api.getTree();
  return structuredClone(tree) as ReadonlyBookmarkNode[];
}

export async function readBookmarkSubTree(folderId: string): Promise<ReadonlyBookmarkNode | null> {
  const api = assertChromeBookmarksAvailable();
  try {
    const nodes = await api.getSubTree(folderId);
    return nodes[0] ? (structuredClone(nodes[0]) as ReadonlyBookmarkNode) : null;
  } catch {
    return null;
  }
}
