export interface SearchEngine {
  id: string;
  name: string;
  /** 搜索 URL 模板，使用 %s 代表搜索关键词 */
  searchUrl: string;
  homepageUrl: string;
  iconColor: string;
  customIcon?: string;
  isBuiltin: boolean;
  enabled: boolean;
  order: number;
  /** 搜索结果页内部搜索框选择器（用于实时感知页内改词） */
  querySelectors?: string[];
}

export interface ActiveSearchContext {
  query: string;
  engineId: string;
  updatedAt: number;
}

export type SwitcherDisplayMode = 'capsule' | 'expanded';

export interface SwitcherPreferences {
  enabled: boolean;
  /** 左下角切换器展示形态：折叠胶囊（悬停展开）或常驻展开面板 */
  displayMode: SwitcherDisplayMode;
  /** 距离视口底部的像素高度 */
  bottomOffset: number;
  /** 左键是否直接在新标签页打开（默认 false：左键当前页跳转，中键直接新标签页打开） */
  openInNewTab: boolean;
  /** 用户手动屏蔽悬浮球的域名列表 */
  hiddenDomains: string[];
}

export interface OpenBrowserTab {
  tabId: number;
  windowId: number;
  title: string;
  url: string;
  favIconUrl?: string;
  active: boolean;
}

export interface OpenBrowserWindow {
  windowId: number;
  focused: boolean;
  label: string;
  tabs: OpenBrowserTab[];
}

export interface WallpaperSettings {
  mode: 'preset' | 'custom';
  presetId: string;
  /** 遮罩暗度 0 ~ 0.75 */
  overlayOpacity: number;
  /** 背景毛玻璃模糊像素 0 ~ 24 */
  blurPx: number;
  /** 首屏底部是否展示极简下滑微提示 */
  showScrollHint: boolean;
}

export type SearchBoxShape = 'pill' | 'rounded' | 'soft' | 'sharp';
export type SearchBoxVariant =
  | 'frosted-dark'
  | 'crystal-light'
  | 'minimal-glass'
  | 'obsidian';
export type SearchBoxSize = 'compact' | 'default' | 'large';

export interface SearchBoxStyleSettings {
  shape: SearchBoxShape;
  variant: SearchBoxVariant;
  size: SearchBoxSize;
  /** 搜索框宽度像素 440 ~ 920 */
  widthPx: number;
  /** 水平中心点百分比 20 ~ 80 (50 为水平正居中) */
  horizontalPercent: number;
  /** 垂直中心点百分比 16 ~ 82 (38 为黄金分割偏上位) */
  verticalPercent: number;
  /** 框体材质不透明度 0.35 ~ 0.98 */
  opacity: number;
  /** 聚焦时是否展示引擎品牌色呼吸光晕 */
  focusGlow: boolean;
}

export interface StoredCustomWallpaper {
  id: 'active-custom-wallpaper';
  dataUrl: string;
  fileName: string;
  updatedAt: number;
}

export type BookmarkPageLevel = 'root-loose' | 1 | 2 | 'custom';

export interface LocalBookmarkPage {
  id: string;
  /** 绑定的 Chrome 文件夹 ID（'__root_loose__' 代表书签栏直属未分类书签，纯自建页面为空） */
  chromeFolderId?: string;
  /** 若由二级目录拆分独立成屏，记录其所属原父级一级文件夹 Chrome ID，支持一键合并回父屏 */
  parentChromeFolderId?: string;
  level: BookmarkPageLevel;
  title: string;
  isTitleModified: boolean;
  order: number;
  /** 已从该一级屏拆分为独立界面的二级子文件夹 Chrome ID 集合 */
  promotedSubfolderIds: string[];
  /** 用户在主页内主动删除的 Chrome 书签或子目录 ID 黑名单（增量同步时不复活） */
  ignoredChromeIds: string[];
  lastSyncedAt?: number;
}

export interface LocalBookmarkSection {
  id: string;
  pageId: string;
  /** 绑定的 Chrome 二级文件夹 ID（屏内直属默认分组或自建分组为空） */
  chromeFolderId?: string;
  /** 是否为该界面主文件夹直属书签容器 */
  isDirectRootSection?: boolean;
  title: string;
  isTitleModified: boolean;
  order: number;
}

export interface LocalBookmarkItem {
  id: string;
  pageId: string;
  sectionId: string;
  /** 绑定的 Chrome 原生书签 ID（纯主页自建书签为空） */
  chromeBookmarkId?: string;
  title: string;
  url: string;
  customIcon?: string;
  isModified: boolean;
  order: number;
}

export interface SyncSummary {
  addedPages: number;
  addedSections: number;
  addedBookmarks: number;
  updatedBookmarks: number;
}
