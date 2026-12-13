import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { LocalBookmarkSection } from '@/lib/types';

export type DialogMode =
  | {
      kind: 'add-bookmark';
      pageId: string;
      defaultSectionId?: string;
      sections: LocalBookmarkSection[];
    }
  | {
      kind: 'edit-bookmark';
      bookmarkId: string;
      initialTitle: string;
      initialUrl: string;
    }
  | {
      kind: 'create-page';
    }
  | {
      kind: 'rename-page';
      pageId: string;
      initialTitle: string;
    }
  | {
      kind: 'create-section';
      pageId: string;
    }
  | {
      kind: 'rename-section';
      sectionId: string;
      initialTitle: string;
    }
  | {
      kind: 'confirm-action';
      title: string;
      description: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => Promise<void> | void;
    };

interface BookmarkEditModalProps {
  dialog: DialogMode | null;
  onClose: () => void;
  onSubmitBookmarkAdd: (params: {
    pageId: string;
    sectionId?: string;
    title: string;
    url: string;
  }) => Promise<void>;
  onSubmitBookmarkEdit: (
    bookmarkId: string,
    updates: { title: string; url: string },
  ) => Promise<void>;
  onSubmitPageCreate: (title: string) => Promise<void>;
  onSubmitPageRename: (pageId: string, title: string) => Promise<void>;
  onSubmitSectionCreate: (pageId: string, title: string) => Promise<void>;
  onSubmitSectionRename: (sectionId: string, title: string) => Promise<void>;
}

export const BookmarkEditModal: React.FC<BookmarkEditModalProps> = ({
  dialog,
  onClose,
  onSubmitBookmarkAdd,
  onSubmitBookmarkEdit,
  onSubmitPageCreate,
  onSubmitPageRename,
  onSubmitSectionCreate,
  onSubmitSectionRename,
}) => {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [sectionId, setSectionId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!dialog) return;
    if (dialog.kind === 'add-bookmark') {
      setTitle('');
      setUrl('');
      setSectionId(dialog.defaultSectionId ?? dialog.sections[0]?.id);
    } else if (dialog.kind === 'edit-bookmark') {
      setTitle(dialog.initialTitle);
      setUrl(dialog.initialUrl);
    } else if (dialog.kind === 'rename-page' || dialog.kind === 'rename-section') {
      setTitle(dialog.initialTitle);
    } else {
      setTitle('');
      setUrl('');
    }
  }, [dialog]);

  if (!dialog) return null;

  if (dialog.kind === 'confirm-action') {
    return (
      <div className="ios-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
        <div className="ios-sheet-enter ios-modal-sheet ios-specular-rim w-full max-w-md rounded-[28px] p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">{dialog.title}</h3>
          <p className="text-xs leading-relaxed text-slate-300/90">{dialog.description}</p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ios-press rounded-2xl bg-white/10 hover:bg-white/16 border border-white/12 px-4 py-2 text-xs font-medium text-slate-200 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={async () => {
                await dialog.onConfirm();
                onClose();
              }}
              className={`ios-press rounded-2xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                dialog.danger
                  ? 'bg-[#FF453A] hover:bg-[#ff6259] text-white shadow-[0_6px_18px_rgba(255,69,58,0.35),inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
                  : 'bg-[#0A84FF] hover:bg-[#339AFF] text-white shadow-[0_6px_18px_rgba(10,132,255,0.35),inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
              }`}
            >
              {dialog.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isBookmarkForm =
    dialog.kind === 'add-bookmark' || dialog.kind === 'edit-bookmark';

  const modalTitle = (() => {
    switch (dialog.kind) {
      case 'add-bookmark':
        return '新增主页书签（不影响 Chrome 书签）';
      case 'edit-bookmark':
        return '编辑主页书签（不影响 Chrome 书签）';
      case 'create-page':
        return '新建书签界面';
      case 'rename-page':
        return '重命名书签界面';
      case 'create-section':
        return '新建屏内分组';
      case 'rename-section':
        return '重命名分组';
    }
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBookmarkForm && !url.trim()) {
      setError('请输入网址链接');
      return;
    }
    if (!isBookmarkForm && !title.trim()) {
      setError('请输入名称');
      return;
    }

    if (dialog.kind === 'add-bookmark') {
      await onSubmitBookmarkAdd({
        pageId: dialog.pageId,
        sectionId,
        title,
        url,
      });
    } else if (dialog.kind === 'edit-bookmark') {
      await onSubmitBookmarkEdit(dialog.bookmarkId, { title, url });
    } else if (dialog.kind === 'create-page') {
      await onSubmitPageCreate(title);
    } else if (dialog.kind === 'rename-page') {
      await onSubmitPageRename(dialog.pageId, title);
    } else if (dialog.kind === 'create-section') {
      await onSubmitSectionCreate(dialog.pageId, title);
    } else if (dialog.kind === 'rename-section') {
      await onSubmitSectionRename(dialog.sectionId, title);
    }
    onClose();
  };

  return (
    <div className="ios-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
      <form
        onSubmit={handleSubmit}
        className="ios-sheet-enter ios-modal-sheet ios-specular-rim w-full max-w-md rounded-[28px] p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">{modalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="ios-press rounded-full bg-white/10 hover:bg-white/18 p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            {isBookmarkForm ? '显示标题（留空则使用网址）' : '名称'}
          </label>
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isBookmarkForm ? '例如：GitHub / 哔哩哔哩' : '请输入分类名称'}
            className="w-full rounded-2xl bg-black/30 border border-white/14 px-3.5 py-2.5 text-sm text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
          />
        </div>

        {isBookmarkForm && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">目标网址 (URL)</label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-2xl bg-black/30 border border-white/14 px-3.5 py-2.5 text-sm text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
            />
          </div>
        )}

        {dialog.kind === 'add-bookmark' && dialog.sections.length > 1 && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">所属分组</label>
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full rounded-2xl bg-slate-950/90 border border-white/14 px-3.5 py-2.5 text-xs text-white focus:border-[#409CFF] focus:ring-2 focus:ring-[#0A84FF]/25 focus:outline-none transition"
            >
              {dialog.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="ios-press rounded-2xl bg-white/10 hover:bg-white/16 border border-white/12 px-4 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            className="ios-press rounded-2xl bg-[#0A84FF] hover:bg-[#339AFF] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(10,132,255,0.36),inset_0_1px_0.5px_rgba(255,255,255,0.35)] cursor-pointer"
          >
            保存
          </button>
        </div>
      </form>
    </div>
  );
};
