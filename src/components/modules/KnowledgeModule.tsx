import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  FileText,
  Filter,
  FolderTree,
  Heading1,
  Heading2,
  Info,
  Italic,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Lock,
  MessageSquare,
  Minus,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Strikethrough,
  Trash2,
  Undo2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureKnowledgeDefaultsSeeded } from '../../services/erpSeed';
import { KnowledgeArticle, KnowledgeComment } from '../../types/erp';
import { sanitizeId } from '../../utils/format';

interface KnowledgeModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  articles: KnowledgeArticle[];
}

type ArticlesViewMode = 'list' | 'kanban' | 'hierarchy';
type ArticleFilterChip = 'active' | 'favorites' | 'workspace' | 'private' | 'templates' | 'trash';

const EMOJI_PALETTE = ['👋', '🔑', '📋', '📘', '🚀', '💡', '✅', '📊', '🛠️', '📌', '🏢', '🔒', '📝', '🎯', '🧠'];
const TITLE_COLORS = [
  { label: 'Mặc định', value: '#0F172A' },
  { label: 'Vàng hổ phách', value: '#D99B52' },
  { label: 'Tím Odoo', value: '#714B67' },
  { label: 'Xanh ngọc', value: '#0D9488' },
  { label: 'Xanh dương', value: '#2563EB' },
];

const SLASH_COMMANDS = [
  {
    cmd: '/thẻ tiêu đề',
    label: 'Thẻ tiêu đề lớn',
    desc: 'Chuyển dòng thành tiêu đề mục (##)',
    insert: '## Tiêu đề mới',
  },
  {
    cmd: '/danh sách',
    label: 'Danh sách gạch đầu dòng',
    desc: 'Thêm danh sách liệt kê (-)',
    insert: '- Mục mới',
  },
  {
    cmd: '/việc cần làm',
    label: 'Danh sách kiểm tra (Checklist)',
    desc: 'Thêm hộp kiểm hoàn thành (- [ ])',
    insert: '- [ ] Việc cần thực hiện',
  },
  {
    cmd: '/dấu phân cách',
    label: 'Dấu phân cách ngang',
    desc: 'Chèn đường kẻ phân đoạn (---)',
    insert: '---',
  },
  {
    cmd: '/ghi chú',
    label: 'Khối ghi chú nổi bật',
    desc: 'Thêm hộp lưu ý nhanh (>)',
    insert: '> 💡 Lưu ý quan trọng:',
  },
];

function formatCreatedNowLabel(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const dd = now.getDate();
  const month = now.getMonth() + 1;
  return `${hh}:${mm} ${dd} thg ${month}`;
}

function renderInlineFormatted(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return (
        <del key={idx} className="line-through text-slate-400">
          {part.slice(2, -2)}
        </del>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700 underline decoration-slate-300 underline-offset-2">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1.5 py-0.5 bg-amber-50 text-amber-800 rounded text-[13px] font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const KnowledgeModule: React.FC<KnowledgeModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  articles,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarSearchOpen, setSidebarSearchOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  // Document editing & autosave
  const [isEditingBody, setIsEditingBody] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved'>('idle');
  const [slashOpen, setSlashOpen] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Panels & Popovers
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [rightPanel, setRightPanel] = useState<'none' | 'comments' | 'info'>('none');
  const [subPage, setSubPage] = useState<'editor' | 'templates' | 'trash'>('editor');

  // Comments subcollection
  const [comments, setComments] = useState<KnowledgeComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Articles view (Bài viết tab)
  const [articlesViewMode, setArticlesViewMode] = useState<ArticlesViewMode>('list');
  const [articleFilter, setArticleFilter] = useState<ArticleFilterChip>('active');
  const [articleSearch, setArticleSearch] = useState('');
  const [selectedRows, setSelectedRows] = useState<Record<string, boolean>>({});
  const [showParentCol, setShowParentCol] = useState(true);
  const [showAuthorCol, setShowAuthorCol] = useState(true);
  const [showDateCol, setShowDateCol] = useState(true);
  const [showColMenu, setShowColMenu] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  // Notice toast
  const [notice, setNotice] = useState<string | null>(null);
  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  useEffect(() => {
    if (uid) {
      ensureKnowledgeDefaultsSeeded(uid, userDisplayName);
    }
  }, [uid, userDisplayName]);

  const activeArticles = useMemo(
    () => articles.filter((a) => !a.isTrashed && !a.isTemplate),
    [articles]
  );
  const templateArticles = useMemo(
    () => articles.filter((a) => !a.isTrashed && a.isTemplate),
    [articles]
  );
  const trashedArticles = useMemo(
    () => articles.filter((a) => a.isTrashed),
    [articles]
  );

  // Auto-select first favorite / welcome article
  useEffect(() => {
    if (selectedId && articles.some((a) => a.id === selectedId)) return;
    const preferred =
      activeArticles.find((a) => a.isFavorite) ||
      activeArticles.find((a) => a.category === 'private') ||
      activeArticles[0];
    if (preferred) {
      setSelectedId(preferred.id);
    }
  }, [articles, activeArticles, selectedId]);

  const selectedArticle = useMemo(
    () => articles.find((a) => a.id === selectedId) || null,
    [articles, selectedId]
  );

  // Sync draft state when switching selectedArticle
  useEffect(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (selectedArticle) {
      setDraftTitle(selectedArticle.title);
      setDraftBody(selectedArticle.body);
      setUndoStack([]);
      setSaveState('idle');
      setIsEditingBody(false);
      setSlashOpen(false);
      setShowEmojiPicker(false);
    }
  }, [selectedArticle?.id]);

  // Keep draft synced if updated externally and not currently dirty
  useEffect(() => {
    if (selectedArticle && saveState !== 'dirty' && saveState !== 'saving') {
      setDraftTitle(selectedArticle.title);
      setDraftBody(selectedArticle.body);
    }
  }, [selectedArticle?.title, selectedArticle?.body, saveState]);

  // Subscribe to comments of selected article
  useEffect(() => {
    if (!selectedArticle || rightPanel !== 'comments') {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, 'knowledgeArticles', selectedArticle.id, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<KnowledgeComment, 'id'>),
          }))
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `knowledgeArticles/${selectedArticle.id}/comments`
        )
    );
    return unsub;
  }, [selectedArticle?.id, rightPanel]);

  const canEditArticle = useCallback(
    (art: KnowledgeArticle | null) => {
      if (!art) return false;
      if (isAdmin || art.ownerId === uid) return true;
      return art.scope === 'company' && !art.isLocked;
    },
    [isAdmin, uid]
  );

  const persistTitleBody = useCallback(
    async (art: KnowledgeArticle, nextTitle: string, nextBody: string) => {
      const cleanTitle = nextTitle.trim().slice(0, 160) || 'Bài viết chưa đặt tên';
      const cleanBody = nextBody.slice(0, 15000);
      if (cleanTitle === art.title && cleanBody === art.body) {
        setSaveState('idle');
        return;
      }
      setSaveState('saving');
      try {
        await updateDoc(doc(db, 'knowledgeArticles', art.id), {
          title: cleanTitle,
          body: cleanBody,
          updatedAt: serverTimestamp(),
        });
        setSaveState('saved');
      } catch (error) {
        setSaveState('dirty');
        handleFirestoreError(error, OperationType.UPDATE, `knowledgeArticles/${art.id}`);
      }
    },
    []
  );

  const scheduleAutoSave = useCallback(
    (nextTitle: string, nextBody: string) => {
      if (!selectedArticle || !canEditArticle(selectedArticle)) return;
      setSaveState('dirty');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      const targetArt = selectedArticle;
      saveTimerRef.current = setTimeout(() => {
        persistTitleBody(targetArt, nextTitle, nextBody);
      }, 1100);
    },
    [selectedArticle, canEditArticle, persistTitleBody]
  );

  const pushUndoAndSetBody = (nextBody: string) => {
    setUndoStack((prev) => [...prev.slice(-24), draftBody]);
    setDraftBody(nextBody);
    scheduleAutoSave(draftTitle, nextBody);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevBody = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setDraftBody(prevBody);
    scheduleAutoSave(draftTitle, prevBody);
  };

  const handleCreateArticle = async (opts?: {
    category?: 'workspace' | 'private';
    parent?: KnowledgeArticle | null;
    fromTemplate?: KnowledgeArticle;
    isTemplate?: boolean;
  }) => {
    setShowCreateMenu(false);
    const category = opts?.category ?? opts?.parent?.category ?? 'private';
    const scope = category === 'workspace' ? 'company' : 'private';
    const id = sanitizeId(`know_${Date.now()}`);
    const title = opts?.fromTemplate
      ? `${opts.fromTemplate.title} (Bản mới)`.slice(0, 160)
      : opts?.isTemplate
      ? 'Mẫu bài viết mới'
      : opts?.parent
      ? 'Bài viết con mới'
      : 'Bài viết mới';

    try {
      await setDoc(doc(db, 'knowledgeArticles', id), {
        title,
        iconEmoji: opts?.fromTemplate?.iconEmoji || (category === 'workspace' ? '📘' : '📝'),
        titleColor: opts?.fromTemplate?.titleColor || '#0F172A',
        category,
        parentId: opts?.parent?.id || '',
        parentTitle: opts?.parent?.title || '',
        body:
          opts?.fromTemplate?.body ||
          [
            `## Tổng quan`,
            `---`,
            `Nhập nội dung tài liệu tại đây. Gõ "/" để chèn nhanh tiêu đề, danh sách hoặc hộp kiểm.`,
            ``,
            `- [ ] Đầu mục cần triển khai đầu tiên`,
          ].join('\n'),
        isFavorite: false,
        isTemplate: Boolean(opts?.isTemplate),
        isLocked: false,
        isTrashed: false,
        sharedAccess: category === 'workspace' ? 'internal' : 'private',
        authorName: (userDisplayName || 'Thành viên').slice(0, 100),
        createdDateLabel: formatCreatedNowLabel(),
        scope,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(id);
      setSubPage('editor');
      onSelectTab('home');
      notify(opts?.isTemplate ? 'Đã tạo mẫu bài viết mới.' : 'Đã tạo bài viết mới.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `knowledgeArticles/${id}`);
    }
  };

  const handlePatchArticle = async (
    art: KnowledgeArticle,
    patch: Partial<
      Pick<
        KnowledgeArticle,
        | 'title'
        | 'iconEmoji'
        | 'titleColor'
        | 'category'
        | 'parentId'
        | 'parentTitle'
        | 'body'
        | 'isFavorite'
        | 'isTemplate'
        | 'isLocked'
        | 'isTrashed'
        | 'sharedAccess'
        | 'scope'
      >
    >,
    successMsg?: string
  ) => {
    try {
      await updateDoc(doc(db, 'knowledgeArticles', art.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      if (successMsg) notify(successMsg);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `knowledgeArticles/${art.id}`);
    }
  };

  const handlePermanentDelete = async (art: KnowledgeArticle) => {
    try {
      await deleteDoc(doc(db, 'knowledgeArticles', art.id));
      if (selectedId === art.id) {
        setSelectedId('');
      }
      notify(`Đã xóa vĩnh viễn "${art.title}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `knowledgeArticles/${art.id}`);
    }
  };

  const handleToggleChecklistLine = async (lineIndex: number) => {
    if (!selectedArticle || !canEditArticle(selectedArticle)) return;
    const lines = draftBody.split('\n');
    const line = lines[lineIndex];
    if (line === undefined) return;
    if (line.trimStart().startsWith('- [ ] ')) {
      lines[lineIndex] = line.replace('- [ ] ', '- [x] ');
    } else if (line.trimStart().startsWith('- [x] ') || line.trimStart().startsWith('- [X] ')) {
      lines[lineIndex] = line.replace(/- \[[xX]\] /, '- [ ] ');
    } else {
      return;
    }
    const nextBody = lines.join('\n');
    pushUndoAndSetBody(nextBody);
    await persistTitleBody(selectedArticle, draftTitle, nextBody);
  };

  const insertAtCursor = (snippet: string, replaceTrailingSlash = false) => {
    const el = bodyRef.current;
    let base = draftBody;
    if (replaceTrailingSlash && base.endsWith('/')) {
      base = base.slice(0, -1);
    }
    if (!el) {
      const next = base ? `${base}\n${snippet}` : snippet;
      pushUndoAndSetBody(next);
      setSlashOpen(false);
      return;
    }
    const start = el.selectionStart ?? base.length;
    const end = el.selectionEnd ?? base.length;
    let before = draftBody.slice(0, start);
    if (replaceTrailingSlash && before.endsWith('/')) {
      before = before.slice(0, -1);
    }
    const after = draftBody.slice(end);
    const needNewline = before.length > 0 && !before.endsWith('\n') && snippet.startsWith('#') ? '\n' : '';
    const next = `${before}${needNewline}${snippet}${after}`;
    pushUndoAndSetBody(next);
    setSlashOpen(false);
    setTimeout(() => {
      el.focus();
    }, 10);
  };

  const wrapSelection = (prefix: string, suffix: string, fallbackText: string) => {
    const el = bodyRef.current;
    if (!el) {
      pushUndoAndSetBody(`${draftBody}${draftBody ? ' ' : ''}${prefix}${fallbackText}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? draftBody.length;
    const end = el.selectionEnd ?? draftBody.length;
    const selected = draftBody.slice(start, end) || fallbackText;
    const next = `${draftBody.slice(0, start)}${prefix}${selected}${suffix}${draftBody.slice(end)}`;
    pushUndoAndSetBody(next);
    setTimeout(() => el.focus(), 10);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArticle || !commentText.trim()) return;
    setSendingComment(true);
    const cid = sanitizeId(`c_${Date.now()}`);
    try {
      await setDoc(doc(db, 'knowledgeArticles', selectedArticle.id, 'comments', cid), {
        articleId: selectedArticle.id,
        authorName: (userDisplayName || 'Thành viên').slice(0, 100),
        authorUid: uid,
        body: commentText.trim().slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setCommentText('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `knowledgeArticles/${selectedArticle.id}/comments/${cid}`
      );
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (c: KnowledgeComment) => {
    if (!selectedArticle) return;
    try {
      await deleteDoc(doc(db, 'knowledgeArticles', selectedArticle.id, 'comments', c.id));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `knowledgeArticles/${selectedArticle.id}/comments/${c.id}`
      );
    }
  };

  // Filtered sidebar items
  const sidebarMatches = useCallback(
    (a: KnowledgeArticle) => {
      const q = sidebarSearch.trim().toLowerCase();
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q);
    },
    [sidebarSearch]
  );

  const favoriteArticles = useMemo(
    () => activeArticles.filter((a) => a.isFavorite && sidebarMatches(a)),
    [activeArticles, sidebarMatches]
  );

  const workspaceRoots = useMemo(
    () =>
      activeArticles.filter(
        (a) =>
          a.category === 'workspace' &&
          (!a.parentId || !activeArticles.some((p) => p.id === a.parentId)) &&
          sidebarMatches(a)
      ),
    [activeArticles, sidebarMatches]
  );

  const privateRoots = useMemo(
    () =>
      activeArticles.filter(
        (a) =>
          a.category === 'private' &&
          (!a.parentId || !activeArticles.some((p) => p.id === a.parentId)) &&
          sidebarMatches(a)
      ),
    [activeArticles, sidebarMatches]
  );

  const getChildren = useCallback(
    (parentId: string) =>
      activeArticles.filter((a) => a.parentId === parentId && sidebarMatches(a)),
    [activeArticles, sidebarMatches]
  );

  // Outline headings extracted from draftBody
  const headingsOutline = useMemo(() => {
    return draftBody
      .split('\n')
      .map((line, idx) => ({ line: line.trim(), idx }))
      .filter((item) => item.line.startsWith('# ') || item.line.startsWith('## '))
      .map((item) => ({
        idx: item.idx,
        level: item.line.startsWith('## ') ? 2 : 1,
        text: item.line.replace(/^#{1,2}\s+/, ''),
      }));
  }, [draftBody]);

  // Sub-articles for current article
  const currentChildren = useMemo(
    () => (selectedArticle ? activeArticles.filter((a) => a.parentId === selectedArticle.id) : []),
    [activeArticles, selectedArticle]
  );

  // Filtered articles for "Bài viết" tab
  const filteredArticlesTab = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return articles.filter((a) => {
      if (articleFilter === 'active' && (a.isTrashed || a.isTemplate)) return false;
      if (articleFilter === 'favorites' && (a.isTrashed || a.isTemplate || !a.isFavorite)) return false;
      if (articleFilter === 'workspace' && (a.isTrashed || a.isTemplate || a.category !== 'workspace')) return false;
      if (articleFilter === 'private' && (a.isTrashed || a.isTemplate || a.category !== 'private')) return false;
      if (articleFilter === 'templates' && (a.isTrashed || !a.isTemplate)) return false;
      if (articleFilter === 'trash' && !a.isTrashed) return false;
      if (q) {
        return (
          a.title.toLowerCase().includes(q) ||
          a.authorName.toLowerCase().includes(q) ||
          a.parentTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [articles, articleFilter, articleSearch]);

  const PAGE_SIZE = 20;
  const pagedArticles = filteredArticlesTab.slice(
    pageIndex * PAGE_SIZE,
    pageIndex * PAGE_SIZE + PAGE_SIZE
  );

  const renderSidebarTreeItem = (art: KnowledgeArticle, depth = 0): React.ReactNode => {
    const children = getChildren(art.id);
    const hasChildren = children.length > 0;
    const isCollapsed = Boolean(collapsedIds[art.id]);
    const isSelected = subPage === 'editor' && selectedId === art.id;

    return (
      <div key={art.id}>
        <div
          className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
            isSelected
              ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200/70'
              : 'text-slate-700 hover:bg-slate-200/60 border border-transparent'
          }`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          onClick={() => {
            setSelectedId(art.id);
            setSubPage('editor');
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedIds((prev) => ({ ...prev, [art.id]: !prev[art.id] }));
                }}
                className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            ) : null}
            <span className="shrink-0 text-sm leading-none">{art.iconEmoji}</span>
            <span className="truncate">{art.title}</span>
          </div>

          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              title="Thêm bài viết con"
              onClick={(e) => {
                e.stopPropagation();
                handleCreateArticle({ category: art.category, parent: art });
              }}
              className="p-1 text-slate-400 hover:text-slate-800 rounded hover:bg-white/80 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <div className="mt-0.5 space-y-0.5">
            {children.map((child) => renderSidebarTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderInteractiveBody = () => {
    const lines = draftBody.split('\n');
    const editable = canEditArticle(selectedArticle);

    if (isEditingBody && editable) {
      return (
        <div className="space-y-3">
          {/* Compact Rich Formatting Toolbar */}
          <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg sticky top-2 z-10">
            <button
              type="button"
              onClick={() => insertAtCursor('# Tiêu đề lớn')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Tiêu đề lớn (#)"
            >
              <Heading1 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertAtCursor('## Tiêu đề mục')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Tiêu đề mục (##)"
            >
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-1" />
            <button
              type="button"
              onClick={() => wrapSelection('**', '**', 'chữ đậm')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="In đậm (**text**)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('*', '*', 'chữ nghiêng')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="In nghiêng (*text*)"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('~~', '~~', 'gạch ngang')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Gạch ngang (~~text~~)"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-1" />
            <button
              type="button"
              onClick={() => insertAtCursor('\n- [ ] Việc cần làm')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Hộp kiểm (- [ ])"
            >
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertAtCursor('\n- Mục danh sách')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Danh sách (-)"
            >
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertAtCursor('\n---\n')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
              title="Dấu phân cách (---)"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSlashOpen((v) => !v)}
              className="px-2 py-1 text-xs font-medium text-[#714B67] hover:bg-white rounded cursor-pointer"
              title="Chèn lệnh nhanh (/)"
            >
              / Lệnh
            </button>
            <div className="w-px h-4 bg-slate-200 mx-1" />
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
              title="Hoàn tác (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (selectedArticle) {
                    await persistTitleBody(selectedArticle, draftTitle, draftBody);
                  }
                  setIsEditingBody(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Xong</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <textarea
              ref={bodyRef}
              value={draftBody}
              onChange={(e) => {
                const val = e.target.value;
                pushUndoAndSetBody(val);
                const caret = e.target.selectionStart ?? val.length;
                const beforeCaret = val.slice(0, caret);
                const lastLine = beforeCaret.split('\n').pop() || '';
                setSlashOpen(lastLine === '/' || lastLine.endsWith(' /'));
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                  if (undoStack.length > 0) {
                    e.preventDefault();
                    handleUndo();
                  }
                }
              }}
              onBlur={() => {
                if (selectedArticle) {
                  persistTitleBody(selectedArticle, draftTitle, draftBody);
                }
              }}
              rows={18}
              placeholder='Bắt đầu nhập nội dung hoặc gõ "/" để mở lệnh nhanh...'
              className="w-full text-[15px] leading-relaxed text-slate-800 bg-white border border-slate-200 rounded-xl p-4 outline-none focus:border-teal-600 font-sans resize-y"
            />

            {slashOpen && (
              <div className="mt-1 w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-20">
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 border-b border-slate-100">
                  Lệnh chèn nhanh (/)
                </div>
                {SLASH_COMMANDS.map((sc) => (
                  <button
                    key={sc.cmd}
                    type="button"
                    onClick={() => insertAtCursor(sc.insert, true)}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 flex flex-col gap-0.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>{sc.label}</span>
                      <span className="text-[11px] font-mono text-teal-700">{sc.cmd}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{sc.desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        className="space-y-2 text-[15px] leading-7 text-slate-700"
        onDoubleClick={() => {
          if (editable) setIsEditingBody(true);
        }}
      >
        {lines.map((rawLine, idx) => {
          const line = rawLine;
          const trimmed = line.trim();

          if (trimmed === '') {
            return <div key={idx} className="h-3" />;
          }
          if (trimmed === '---') {
            return <hr key={idx} className="my-4 border-slate-200" />;
          }
          if (trimmed.startsWith('# ')) {
            return (
              <h2 key={idx} className="text-2xl font-bold text-slate-900 pt-2 pb-1">
                {renderInlineFormatted(trimmed.slice(2))}
              </h2>
            );
          }
          if (trimmed.startsWith('## ')) {
            return (
              <h3
                key={idx}
                className="text-lg font-bold text-slate-900 pt-3 pb-1.5 border-b border-slate-200 mb-2"
              >
                {renderInlineFormatted(trimmed.slice(3))}
              </h3>
            );
          }
          if (trimmed.startsWith('> ')) {
            return (
              <div
                key={idx}
                className="my-2 px-4 py-2.5 bg-amber-50/70 border border-amber-200/80 rounded-lg text-sm text-slate-800"
              >
                {renderInlineFormatted(trimmed.slice(2))}
              </div>
            );
          }
          if (trimmed.startsWith('- [ ] ') || trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
            const checked = trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ');
            const label = trimmed.slice(6);
            return (
              <div
                key={idx}
                className="flex items-start gap-2.5 py-0.5 pl-1 group"
              >
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => handleToggleChecklistLine(idx)}
                  className="mt-1 shrink-0 text-slate-500 hover:text-teal-700 disabled:opacity-50 cursor-pointer"
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-teal-600" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
                <span className={checked ? 'line-through text-slate-400' : 'text-slate-800'}>
                  {renderInlineFormatted(label)}
                </span>
              </div>
            );
          }
          if (line.startsWith('  - ') || line.startsWith('    - ')) {
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-7 py-0.5 text-slate-700">
                <Square className="w-3.5 h-3.5 mt-1.5 text-slate-400 shrink-0" />
                <span>{renderInlineFormatted(trimmed.slice(2))}</span>
              </div>
            );
          }
          if (trimmed.startsWith('- ')) {
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-2 py-0.5 text-slate-700">
                <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                <span>{renderInlineFormatted(trimmed.slice(2))}</span>
              </div>
            );
          }
          return (
            <p key={idx} className="text-slate-700">
              {renderInlineFormatted(line)}
            </p>
          );
        })}

        {editable && (
          <div className="pt-6">
            <button
              type="button"
              onClick={() => setIsEditingBody(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Nhấp để chỉnh sửa nội dung (hoặc nhấp đúp vào văn bản)</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderTemplatesView = () => (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[#714B67]" />
            <span>Thư viện Mẫu (Templates)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Sử dụng các mẫu chuẩn hóa để tạo nhanh quy trình SOP, biên bản họp hoặc hướng dẫn nội bộ.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleCreateArticle({ category: 'workspace', isTemplate: true })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo mẫu mới</span>
          </button>
          <button
            type="button"
            onClick={() => setSubPage('editor')}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            Quay lại bài viết
          </button>
        </div>
      </div>

      {templateArticles.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Chưa có mẫu bài viết nào. Hãy tạo mẫu mới hoặc lưu bài viết hiện tại thành mẫu.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templateArticles.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-teal-600/40 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl">{tpl.iconEmoji}</span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{tpl.title}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{tpl.authorName}</span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-3 whitespace-pre-line">
                  {tpl.body.replace(/^#+\s*/gm, '')}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(tpl.id);
                    setSubPage('editor');
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Chỉnh sửa mẫu
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCreateArticle({ category: 'private', fromTemplate: tpl })}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    Dùng (Riêng tư)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateArticle({ category: 'workspace', fromTemplate: tpl })}
                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                  >
                    Dùng (Nhóm)
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderTrashView = () => (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-rose-600" />
            <span>Thùng rác ({trashedArticles.length})</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Bài viết đã xóa tạm thời. Bạn có thể khôi phục lại hoặc xóa vĩnh viễn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSubPage('editor')}
          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
        >
          Quay lại bài viết
        </button>
      </div>

      {trashedArticles.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Thùng rác đang trống.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {trashedArticles.map((art) => (
            <div key={art.id} className="px-4 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xl">{art.iconEmoji}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{art.title}</p>
                  <p className="text-xs text-slate-400">
                    {art.category === 'workspace' ? 'Không gian làm việc' : 'Riêng tư'} · {art.authorName}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handlePatchArticle(art, { isTrashed: false }, `Đã khôi phục "${art.title}".`)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục</span>
                </button>
                {(isAdmin || art.ownerId === uid) && (
                  <button
                    type="button"
                    onClick={() => handlePermanentDelete(art)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa vĩnh viễn</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderHomeWorkspace = () => (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#F9FAFB] flex relative">
      {/* Left Sidebar */}
      {sidebarOpen ? (
        <aside className="w-64 shrink-0 bg-[#F9FAFB] border-r border-slate-200/80 flex flex-col justify-between select-none">
          <div>
            {/* Sidebar Toolbar */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2 relative">
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Thu gọn thanh bên"
                className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSidebarSearchOpen((v) => !v)}
                  title="Tìm kiếm trong cây bài viết"
                  className={`p-1.5 rounded-md border cursor-pointer ${
                    sidebarSearchOpen
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateMenu((v) => !v)}
                  title="Tạo bài viết mới"
                  className="w-7 h-7 flex items-center justify-center bg-[#714B67] hover:bg-[#5e3d55] text-white rounded-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {showCreateMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowCreateMenu(false)} />
                  <div className="absolute right-3 top-11 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleCreateArticle({ category: 'private' })}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Bài viết riêng tư mới</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateArticle({ category: 'workspace' })}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#714B67]" />
                      <span>Bài viết Không gian làm việc</span>
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateMenu(false);
                        setSubPage('templates');
                      }}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5 text-amber-600" />
                      <span>Tạo từ Mẫu (Templates)</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {sidebarSearchOpen && (
              <div className="px-3 pb-2">
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Lọc bài viết..."
                  autoFocus
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
            )}

            {/* Tree Sections */}
            <div className="px-2 py-1 space-y-4 overflow-y-auto max-h-[calc(100vh-11rem)]">
              {/* Danh sách yêu thích */}
              <div>
                <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                  Danh sách yêu thích
                </div>
                <div className="space-y-0.5">
                  {favoriteArticles.length === 0 ? (
                    <p className="px-2.5 py-1 text-[11px] text-slate-400">Chưa có mục yêu thích</p>
                  ) : (
                    favoriteArticles.map((art) => renderSidebarTreeItem(art))
                  )}
                </div>
              </div>

              {/* Không gian làm việc */}
              <div>
                <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Không gian làm việc</span>
                  <button
                    type="button"
                    onClick={() => handleCreateArticle({ category: 'workspace' })}
                    title="Thêm bài viết Không gian làm việc"
                    className="p-0.5 hover:text-slate-800 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {workspaceRoots.map((art) => renderSidebarTreeItem(art))}
                </div>
              </div>

              {/* Riêng tư */}
              <div>
                <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Riêng tư</span>
                  <button
                    type="button"
                    onClick={() => handleCreateArticle({ category: 'private' })}
                    title="Thêm bài viết Riêng tư"
                    className="p-0.5 hover:text-slate-800 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {privateRoots.map((art) => renderSidebarTreeItem(art))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Sidebar Footer: Mẫu & Thùng rác */}
          <div className="px-2 py-2.5 border-t border-slate-200/80 space-y-0.5">
            <button
              type="button"
              onClick={() => setSubPage('templates')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subPage === 'templates'
                  ? 'bg-teal-50 text-teal-900'
                  : 'text-slate-700 hover:bg-slate-200/60'
              }`}
            >
              <span className="flex items-center gap-2">
                <Wrench className="w-3.5 h-3.5 text-slate-600" />
                <span>Mẫu</span>
              </span>
              {templateArticles.length > 0 && (
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {templateArticles.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSubPage('trash')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subPage === 'trash'
                  ? 'bg-rose-50 text-rose-800'
                  : 'text-slate-700 hover:bg-slate-200/60'
              }`}
            >
              <span className="flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5 text-slate-600" />
                <span>Thùng rác</span>
              </span>
              {trashedArticles.length > 0 && (
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {trashedArticles.length}
                </span>
              )}
            </button>
          </div>
        </aside>
      ) : (
        <div className="p-2.5 border-r border-slate-200 bg-[#F9FAFB]">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            title="Mở thanh bên"
            className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main White Card Container */}
      <div className="flex-1 p-2 sm:p-3 flex overflow-hidden">
        <div className="flex-1 bg-white border border-slate-200/90 rounded-xl flex flex-col overflow-hidden">
          {subPage === 'templates' ? (
            <div className="flex-1 overflow-y-auto">{renderTemplatesView()}</div>
          ) : subPage === 'trash' ? (
            <div className="flex-1 overflow-y-auto">{renderTrashView()}</div>
          ) : !selectedArticle ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-3">
              <FileText className="w-10 h-10 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">
                Chọn một bài viết từ thanh bên hoặc tạo bài viết mới.
              </p>
              <button
                type="button"
                onClick={() => handleCreateArticle({ category: 'private' })}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Tạo bài viết mới
              </button>
            </div>
          ) : (
            <>
              {/* Article Top Toolbar */}
              <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {selectedArticle.parentTitle && (
                    <span className="text-xs text-slate-400 truncate hidden sm:inline">
                      {selectedArticle.parentTitle} /
                    </span>
                  )}
                  <span className="text-sm">{selectedArticle.iconEmoji}</span>
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {draftTitle || selectedArticle.title}
                  </span>
                  {selectedArticle.isLocked && (
                    <span title="Bài viết đã khóa" className="inline-flex shrink-0">
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                    </span>
                  )}
                  {selectedArticle.isTemplate && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded">
                      Mẫu
                    </span>
                  )}
                  {saveState === 'saving' && (
                    <span className="text-[11px] text-slate-400 ml-2">Đang lưu...</span>
                  )}
                  {saveState === 'saved' && (
                    <span className="text-[11px] text-teal-600 ml-2">Đã lưu</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCopiedLink(false);
                      setShowShareModal(true);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    Chia sẻ
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePatchArticle(selectedArticle, {
                        isFavorite: !selectedArticle.isFavorite,
                      })
                    }
                    title={selectedArticle.isFavorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                    className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        selectedArticle.isFavorite
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-400'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRightPanel((p) => (p === 'comments' ? 'none' : 'comments'))
                    }
                    title="Bình luận & Trao đổi"
                    className={`p-1.5 rounded-md cursor-pointer ${
                      rightPanel === 'comments'
                        ? 'bg-teal-50 text-teal-700'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanel((p) => (p === 'info' ? 'none' : 'info'))}
                    title="Mục lục & Thuộc tính bài viết"
                    className={`p-1.5 rounded-md cursor-pointer ${
                      rightPanel === 'info'
                        ? 'bg-teal-50 text-teal-700'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <Info className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu((v) => !v)}
                    title="Tùy chọn bài viết"
                    className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {showMoreMenu && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setShowMoreMenu(false)} />
                      <div className="absolute right-0 top-9 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            handleCreateArticle({
                              category: selectedArticle.category,
                              parent: selectedArticle,
                            });
                          }}
                          className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Thêm bài viết con
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            handleCreateArticle({
                              category: selectedArticle.category,
                              fromTemplate: selectedArticle,
                            });
                          }}
                          className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Nhân bản bài viết
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            handleCreateArticle({
                              category: 'workspace',
                              fromTemplate: selectedArticle,
                              isTemplate: true,
                            });
                          }}
                          className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Lưu thành Mẫu (Template)
                        </button>
                        {(isAdmin || selectedArticle.ownerId === uid) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                const nextCat =
                                  selectedArticle.category === 'workspace' ? 'private' : 'workspace';
                                handlePatchArticle(
                                  selectedArticle,
                                  {
                                    category: nextCat,
                                    scope: nextCat === 'workspace' ? 'company' : 'private',
                                  },
                                  nextCat === 'workspace'
                                    ? 'Đã chuyển sang Không gian làm việc chung.'
                                    : 'Đã chuyển về Riêng tư.'
                                );
                              }}
                              className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {selectedArticle.category === 'workspace'
                                ? 'Chuyển về Riêng tư'
                                : 'Chuyển sang Không gian làm việc'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMoreMenu(false);
                                handlePatchArticle(
                                  selectedArticle,
                                  { isLocked: !selectedArticle.isLocked },
                                  selectedArticle.isLocked ? 'Đã mở khóa bài viết.' : 'Đã khóa chỉnh sửa.'
                                );
                              }}
                              className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {selectedArticle.isLocked ? 'Mở khóa bài viết' : 'Khóa chỉnh sửa'}
                            </button>
                          </>
                        )}
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            handlePatchArticle(
                              selectedArticle,
                              { isTrashed: true },
                              'Đã chuyển bài viết vào Thùng rác.'
                            );
                            setSelectedId('');
                          }}
                          className="w-full text-left px-3.5 py-2 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Chuyển vào Thùng rác
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Body + Optional Right Drawer */}
              <div className="flex-1 flex overflow-hidden">
                <div className="flex-1 overflow-y-auto px-6 sm:px-14 py-10">
                  <div className="max-w-3xl mx-auto">
                    {/* Emoji Icon + Color Picker */}
                    <div className="relative inline-block mb-3">
                      <button
                        type="button"
                        disabled={!canEditArticle(selectedArticle)}
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        title="Đổi biểu tượng bài viết"
                        className="text-5xl leading-none hover:scale-105 transition-transform cursor-pointer disabled:cursor-default"
                      >
                        {selectedArticle.iconEmoji}
                      </button>

                      {showEmojiPicker && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setShowEmojiPicker(false)}
                          />
                          <div className="absolute left-0 top-14 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-3 space-y-3">
                            <div className="grid grid-cols-5 gap-1.5">
                              {EMOJI_PALETTE.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => {
                                    setShowEmojiPicker(false);
                                    handlePatchArticle(selectedArticle, { iconEmoji: em });
                                  }}
                                  className="text-xl p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                            <div className="pt-2 border-t border-slate-100">
                              <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                                Màu tiêu đề
                              </p>
                              <div className="flex items-center gap-2">
                                {TITLE_COLORS.map((tc) => (
                                  <button
                                    key={tc.value}
                                    type="button"
                                    title={tc.label}
                                    onClick={() => {
                                      setShowEmojiPicker(false);
                                      handlePatchArticle(selectedArticle, { titleColor: tc.value });
                                    }}
                                    className="w-5 h-5 rounded-full border border-slate-200 cursor-pointer"
                                    style={{ backgroundColor: tc.value }}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Editable Title */}
                    <input
                      type="text"
                      value={draftTitle}
                      disabled={!canEditArticle(selectedArticle)}
                      onChange={(e) => {
                        const val = e.target.value.slice(0, 160);
                        setDraftTitle(val);
                        scheduleAutoSave(val, draftBody);
                      }}
                      onBlur={() => {
                        if (selectedArticle && canEditArticle(selectedArticle)) {
                          persistTitleBody(selectedArticle, draftTitle, draftBody);
                        }
                      }}
                      placeholder="Tiêu đề bài viết..."
                      style={{ color: selectedArticle.titleColor || '#0F172A' }}
                      className="w-full text-3xl sm:text-4xl font-bold tracking-tight bg-transparent outline-none mb-5 border-b border-transparent focus:border-slate-200 pb-1"
                    />

                    {/* Body */}
                    {renderInteractiveBody()}

                    {/* Child Sub-Articles List */}
                    {currentChildren.length > 0 && (
                      <div className="mt-10 pt-6 border-t border-slate-200 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-slate-500">
                            Bài viết con ({currentChildren.length})
                          </h4>
                          <button
                            type="button"
                            onClick={() =>
                              handleCreateArticle({
                                category: selectedArticle.category,
                                parent: selectedArticle,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#714B67] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Thêm bài viết con</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {currentChildren.map((child) => (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => setSelectedId(child.id)}
                              className="flex items-center gap-2.5 px-3.5 py-2.5 text-left bg-slate-50 hover:bg-teal-50/60 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                            >
                              <span className="text-lg">{child.iconEmoji}</span>
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {child.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Panel: Comments OR Info/Outline */}
                {rightPanel !== 'none' && (
                  <aside className="w-80 border-l border-slate-200 bg-slate-50/60 flex flex-col shrink-0">
                    {rightPanel === 'comments' ? (
                      <>
                        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
                          <span className="text-xs font-bold text-slate-800">
                            Thảo luận bài viết ({comments.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setRightPanel('none')}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                          {comments.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-8">
                              Chưa có bình luận nào trên bài viết này.
                            </p>
                          ) : (
                            comments.map((c) => (
                              <div
                                key={c.id}
                                className="bg-white border border-slate-200 rounded-lg p-3 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-800">
                                    {c.authorName}
                                  </span>
                                  {(isAdmin || c.authorUid === uid) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(c)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600 whitespace-pre-line">{c.body}</p>
                              </div>
                            ))
                          )}
                        </div>
                        <form
                          onSubmit={handleAddComment}
                          className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Thêm bình luận..."
                            className="flex-1 text-xs px-2.5 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                          />
                          <button
                            type="submit"
                            disabled={sendingComment || !commentText.trim()}
                            className="p-2 bg-[#714B67] hover:bg-[#5e3d55] text-white rounded-lg disabled:opacity-40 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </>
                    ) : (
                      <>
                        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
                          <span className="text-xs font-bold text-slate-800">
                            Thuộc tính & Mục lục
                          </span>
                          <button
                            type="button"
                            onClick={() => setRightPanel('none')}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
                          <div className="space-y-2">
                            <p className="font-semibold text-slate-500">Thông tin chung</p>
                            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                              <div className="flex justify-between">
                                <span className="text-slate-500">Tác giả:</span>
                                <span className="font-medium text-slate-800">
                                  {selectedArticle.authorName}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Ngày tạo:</span>
                                <span className="font-medium text-slate-800 tabular-nums">
                                  {selectedArticle.createdDateLabel}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Phân loại:</span>
                                <span className="font-medium text-slate-800">
                                  {selectedArticle.category === 'workspace'
                                    ? 'Không gian làm việc'
                                    : 'Riêng tư'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {canEditArticle(selectedArticle) && (
                            <div className="space-y-1.5">
                              <label className="block font-semibold text-slate-500">
                                Bài viết chính (Thư mục cha)
                              </label>
                              <select
                                value={selectedArticle.parentId}
                                onChange={(e) => {
                                  const pid = e.target.value;
                                  const parent = activeArticles.find((a) => a.id === pid);
                                  handlePatchArticle(selectedArticle, {
                                    parentId: pid,
                                    parentTitle: parent?.title || '',
                                  });
                                }}
                                className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-2 outline-none focus:border-teal-600"
                              >
                                <option value="">— Không có (Gốc) —</option>
                                {activeArticles
                                  .filter(
                                    (a) =>
                                      a.id !== selectedArticle.id &&
                                      a.category === selectedArticle.category
                                  )
                                  .map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.iconEmoji} {a.title}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          )}

                          <div className="space-y-2">
                            <p className="font-semibold text-slate-500">Mục lục tiêu đề</p>
                            {headingsOutline.length === 0 ? (
                              <p className="text-slate-400">Chưa có tiêu đề (# hoặc ##)</p>
                            ) : (
                              <div className="space-y-1">
                                {headingsOutline.map((h) => (
                                  <div
                                    key={h.idx}
                                    className={`text-slate-700 truncate ${
                                      h.level === 2 ? 'pl-3 text-[11px]' : 'font-semibold'
                                    }`}
                                  >
                                    {h.text}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </aside>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const renderArticlesView = () => {
    const filterLabelMap: Record<ArticleFilterChip, string> = {
      active: 'Bài viết',
      favorites: 'Yêu thích',
      workspace: 'Không gian làm việc',
      private: 'Riêng tư',
      templates: 'Mẫu',
      trash: 'Thùng rác',
    };

    const startNum = filteredArticlesTab.length === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
    const endNum = Math.min((pageIndex + 1) * PAGE_SIZE, filteredArticlesTab.length);

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {/* Odoo Control Panel (matching screenshot 2) */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => handleCreateArticle({ category: 'workspace' })}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Bài viết</span>
            <button
              type="button"
              onClick={() => setShowFilterMenu((v) => !v)}
              className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showFilterMenu && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowFilterMenu(false)} />
                <div className="absolute left-16 top-9 w-48 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 text-xs">
                  {(
                    [
                      ['active', 'Tất cả bài viết'],
                      ['favorites', 'Danh sách yêu thích'],
                      ['workspace', 'Không gian làm việc'],
                      ['private', 'Riêng tư'],
                      ['templates', 'Mẫu (Templates)'],
                      ['trash', 'Thùng rác'],
                    ] as [ArticleFilterChip, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setArticleFilter(key);
                        setPageIndex(0);
                        setShowFilterMenu(false);
                      }}
                      className={`w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer ${
                        articleFilter === key ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Search bar with active filter chip */}
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1 bg-white border border-teal-600/40 rounded-full focus-within:border-teal-600">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100/70 text-[#714B67] rounded-full text-[11px] font-semibold shrink-0">
                <Filter className="w-3 h-3" />
                <span>{filterLabelMap[articleFilter]}</span>
                {articleFilter !== 'active' && (
                  <button
                    type="button"
                    onClick={() => setArticleFilter('active')}
                    className="hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
              <input
                type="text"
                value={articleSearch}
                onChange={(e) => {
                  setArticleSearch(e.target.value);
                  setPageIndex(0);
                }}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800 py-0.5"
              />
            </div>
          </div>

          {/* Pagination + View Mode Switcher */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-600 tabular-nums">
              <span>
                {startNum}-{endNum} / {filteredArticlesTab.length}
              </span>
              <button
                type="button"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="p-1.5 border border-slate-200 rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={endNum >= filteredArticlesTab.length}
                onClick={() => setPageIndex((p) => p + 1)}
                className="p-1.5 border border-slate-200 rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setArticlesViewMode('list')}
                title="Danh sách"
                className={`p-1.5 cursor-pointer ${
                  articlesViewMode === 'list'
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <ListIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setArticlesViewMode('kanban')}
                title="Kanban"
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${
                  articlesViewMode === 'kanban'
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setArticlesViewMode('hierarchy')}
                title="Phân cấp"
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${
                  articlesViewMode === 'hierarchy'
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <FolderTree className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* View Content */}
        {articlesViewMode === 'list' ? (
          <div className="overflow-x-auto relative">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={
                        pagedArticles.length > 0 &&
                        pagedArticles.every((a) => selectedRows[a.id])
                      }
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const next: Record<string, boolean> = {};
                        if (checked) pagedArticles.forEach((a) => (next[a.id] = true));
                        setSelectedRows(next);
                      }}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="px-3 py-2.5">Tên</th>
                  <th className="w-12 px-2 py-2.5" />
                  {showParentCol && <th className="px-3 py-2.5">Bài viết chính</th>}
                  {showAuthorCol && <th className="px-3 py-2.5">Được tạo bởi</th>}
                  {showDateCol && <th className="px-3 py-2.5">Được tạo vào</th>}
                  <th className="w-10 px-3 py-2.5 text-right relative">
                    <button
                      type="button"
                      onClick={() => setShowColMenu((v) => !v)}
                      title="Tùy chỉnh cột"
                      className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {showColMenu && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setShowColMenu(false)} />
                        <div className="absolute right-3 top-9 w-44 bg-white border border-slate-200 rounded-lg shadow-lg z-30 p-2 text-left space-y-1.5 font-normal">
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showParentCol}
                              onChange={(e) => setShowParentCol(e.target.checked)}
                            />
                            <span>Bài viết chính</span>
                          </label>
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showAuthorCol}
                              onChange={(e) => setShowAuthorCol(e.target.checked)}
                            />
                            <span>Được tạo bởi</span>
                          </label>
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showDateCol}
                              onChange={(e) => setShowDateCol(e.target.checked)}
                            />
                            <span>Được tạo vào</span>
                          </label>
                        </div>
                      </>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedArticles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                      Không tìm thấy bài viết phù hợp.
                    </td>
                  </tr>
                ) : (
                  pagedArticles.map((art) => (
                    <tr
                      key={art.id}
                      onClick={() => {
                        setSelectedId(art.id);
                        setSubPage(art.isTrashed ? 'trash' : 'editor');
                        onSelectTab('home');
                      }}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td
                        className="px-4 py-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selectedRows[art.id])}
                          onChange={(e) =>
                            setSelectedRows((prev) => ({
                              ...prev,
                              [art.id]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        <span className="inline-flex items-center gap-2">
                          <span>{art.iconEmoji}</span>
                          <span>{art.title}</span>
                        </span>
                      </td>
                      <td
                        className="px-2 py-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePatchArticle(art, { isFavorite: !art.isFavorite });
                        }}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            art.isFavorite
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-teal-700/70 hover:text-amber-500'
                          }`}
                        />
                      </td>
                      {showParentCol && (
                        <td className="px-3 py-2.5 text-slate-500">{art.parentTitle || ''}</td>
                      )}
                      {showAuthorCol && (
                        <td className="px-3 py-2.5 text-slate-700">
                          <span className="inline-flex items-center gap-2">
                            <span className="w-5 h-5 rounded bg-teal-600 text-white text-[10px] font-bold flex items-center justify-center">
                              {art.authorName.charAt(0).toUpperCase()}
                            </span>
                            <span>{art.authorName}</span>
                          </span>
                        </td>
                      )}
                      {showDateCol && (
                        <td className="px-3 py-2.5 text-slate-600 tabular-nums">
                          {art.createdDateLabel}
                        </td>
                      )}
                      <td className="px-3 py-2.5" />
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : articlesViewMode === 'kanban' ? (
          <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-5 bg-[#F9FAFB] min-h-[calc(100vh-7.5rem)]">
            {(
              [
                { key: 'workspace', title: 'Không gian làm việc', items: pagedArticles.filter((a) => !a.isTemplate && a.category === 'workspace') },
                { key: 'private', title: 'Riêng tư', items: pagedArticles.filter((a) => !a.isTemplate && a.category === 'private') },
                { key: 'template', title: 'Mẫu (Templates)', items: pagedArticles.filter((a) => a.isTemplate) },
              ] as const
            ).map((col) => (
              <div key={col.key} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-700">{col.title}</span>
                  <span className="text-xs text-slate-400 tabular-nums">{col.items.length}</span>
                </div>
                <div className="space-y-2.5">
                  {col.items.map((art) => (
                    <div
                      key={art.id}
                      onClick={() => {
                        setSelectedId(art.id);
                        setSubPage('editor');
                        onSelectTab('home');
                      }}
                      className="bg-white border border-slate-200 rounded-lg p-3.5 hover:border-teal-600/40 cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {art.iconEmoji} {art.title}
                        </span>
                        <Star
                          className={`w-3.5 h-3.5 shrink-0 ${
                            art.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>{art.authorName}</span>
                        <span className="tabular-nums">{art.createdDateLabel}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 max-w-4xl mx-auto space-y-3">
            {pagedArticles.map((art) => (
              <div
                key={art.id}
                onClick={() => {
                  setSelectedId(art.id);
                  setSubPage('editor');
                  onSelectTab('home');
                }}
                style={{ marginLeft: art.parentId ? '28px' : '0px' }}
                className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-lg hover:border-teal-600/50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">{art.iconEmoji}</span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{art.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {art.parentTitle ? `Thuộc: ${art.parentTitle} · ` : ''}
                      {art.category === 'workspace' ? 'Không gian làm việc' : 'Riêng tư'}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">{art.createdDateLabel}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative">
      {notice && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {activeTab === 'articles' ? renderArticlesView() : renderHomeWorkspace()}

      {/* Share Modal */}
      {showShareModal && selectedArticle && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#714B67]" />
                <span>Chia sẻ bài viết</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-xl">{selectedArticle.iconEmoji}</span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{selectedArticle.title}</p>
                  <p className="text-slate-500">Tác giả: {selectedArticle.authorName}</p>
                </div>
              </div>

              {(isAdmin || selectedArticle.ownerId === uid) && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">Quyền truy cập</label>
                  <select
                    value={selectedArticle.sharedAccess}
                    onChange={(e) => {
                      const val = e.target.value as KnowledgeArticle['sharedAccess'];
                      const nextCat = val === 'private' ? 'private' : 'workspace';
                      handlePatchArticle(selectedArticle, {
                        sharedAccess: val,
                        category: nextCat,
                        scope: nextCat === 'workspace' ? 'company' : 'private',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-800 outline-none focus:border-teal-600"
                  >
                    <option value="private">Chỉ mình tôi (Riêng tư)</option>
                    <option value="internal">Thành viên nội bộ ROAR ERP</option>
                    <option value="public">Bất kỳ ai có liên kết</option>
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">Liên kết bài viết</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-600 truncate font-mono text-[11px]">
                    {`${window.location.origin}/?knowledge=${selectedArticle.id}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(
                        `${window.location.origin}/?knowledge=${selectedArticle.id}`
                      );
                      setCopiedLink(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-[#714B67] hover:bg-[#5e3d55] text-white font-semibold rounded-lg cursor-pointer shrink-0"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
