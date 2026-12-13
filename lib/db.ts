import Dexie, { type EntityTable } from 'dexie';
import type {
  LocalBookmarkItem,
  LocalBookmarkPage,
  LocalBookmarkSection,
  StoredCustomWallpaper,
} from './types';

export interface SandboxMetaRecord {
  key: string;
  value: unknown;
}

export class PureTabDatabase extends Dexie {
  pages!: EntityTable<LocalBookmarkPage, 'id'>;
  sections!: EntityTable<LocalBookmarkSection, 'id'>;
  bookmarks!: EntityTable<LocalBookmarkItem, 'id'>;
  wallpapers!: EntityTable<StoredCustomWallpaper, 'id'>;
  meta!: EntityTable<SandboxMetaRecord, 'key'>;

  constructor(dbName = 'PureTabSandboxDB') {
    super(dbName);
    this.version(1).stores({
      pages: 'id, chromeFolderId, parentChromeFolderId, level, order',
      sections: 'id, pageId, chromeFolderId, order',
      bookmarks: 'id, pageId, sectionId, chromeBookmarkId, order',
      wallpapers: 'id',
      meta: 'key',
    });
  }
}

export const db = new PureTabDatabase();
