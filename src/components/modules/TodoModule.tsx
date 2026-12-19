import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Filter,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureTodoDefaultsSeeded } from '../../services/erpSeed';
import { TodoItem, TodoStage } from '../../types/erp';
import { sanitizeId, todayISO } from '../../utils/format';

interface TodoModuleProps {
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  items: TodoItem[];
}

type TodoViewMode = 'kanban' | 'list' | 'calendar' | 'activity';

const TODO_STAGES: { id: TodoStage; label: string }[] = [
  { id: 'inbox', label: 'Hộp thư đến' },
  { id: 'today', label: 'Hôm nay' },
  { id: 'this_week', label: 'Tuần này' },
  { id: 'this_month', label: 'Tháng này' },
  { id: 'later', label: 'Để sau' },
];

export const TodoModule: React.FC<TodoModuleProps> = ({
  uid,
  userDisplayName,
  isAdmin,
  items,
}) => {
  const [viewMode, setViewMode] = useState<TodoViewMode>('kanban');
  const [statusFilter, setStatusFilter] = useState<'open' | 'done' | 'all'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Quick inline add per column
  const [quickAddStage, setQuickAddStage] = useState<TodoStage | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // Drag state
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Create/Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<TodoItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formStage, setFormStage] = useState<TodoStage>('inbox');
  const [formPriority, setFormPriority] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<'open' | 'done'>('open');
  const [formDueDate, setFormDueDate] = useState('');
  const [formActivity, setFormActivity] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (uid) {
      ensureTodoDefaultsSeeded(uid, userDisplayName);
    }
  }, [uid, userDisplayName]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const hit =
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.activitySummary.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  const itemsByStage = useMemo(() => {
    const map: Record<TodoStage, TodoItem[]> = {
      inbox: [],
      today: [],
      this_week: [],
      this_month: [],
      later: [],
    };
    for (const it of filteredItems) {
      if (map[it.stage]) {
        map[it.stage].push(it);
      } else {
        map.inbox.push(it);
      }
    }
    return map;
  }, [filteredItems]);

  const openModal = (preset?: { stage?: TodoStage; item?: TodoItem }) => {
    if (preset?.item) {
      const it = preset.item;
      setEditingItem(it);
      setFormTitle(it.title);
      setFormDesc(it.description || '');
      setFormStage(it.stage);
      setFormPriority(it.priority);
      setFormStatus(it.status);
      setFormDueDate(it.dueDate || '');
      setFormActivity(it.activitySummary || '');
    } else {
      setEditingItem(null);
      setFormTitle('');
      setFormDesc('');
      setFormStage(preset?.stage || 'inbox');
      setFormPriority(0);
      setFormStatus('open');
      setFormDueDate('');
      setFormActivity('');
    }
    setShowModal(true);
  };

  const handleQuickAdd = async (e: React.FormEvent, stage: TodoStage) => {
    e.preventDefault();
    if (!quickTitle.trim() || quickSaving) return;
    const id = sanitizeId('todo');
    setQuickSaving(true);
    try {
      await setDoc(doc(db, 'todoItems', id), {
        title: quickTitle.trim().slice(0, 160),
        description: '',
        stage,
        priority: 0,
        status: 'open',
        dueDate: stage === 'today' ? todayISO() : '',
        activitySummary: '',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setQuickTitle('');
      setQuickAddStage(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `todoItems/${id}`);
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || saving) return;
    setSaving(true);
    try {
      if (editingItem) {
        await updateDoc(doc(db, 'todoItems', editingItem.id), {
          title: formTitle.trim().slice(0, 160),
          description: formDesc.trim().slice(0, 500),
          stage: formStage,
          priority: Math.max(0, Math.min(3, formPriority)),
          status: formStatus,
          dueDate: formDueDate.slice(0, 20),
          activitySummary: formActivity.trim().slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = sanitizeId('todo');
        await setDoc(doc(db, 'todoItems', id), {
          title: formTitle.trim().slice(0, 160),
          description: formDesc.trim().slice(0, 500),
          stage: formStage,
          priority: Math.max(0, Math.min(3, formPriority)),
          status: formStatus,
          dueDate: formDueDate.slice(0, 20),
          activitySummary: formActivity.trim().slice(0, 160),
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingItem ? OperationType.UPDATE : OperationType.CREATE,
        editingItem ? `todoItems/${editingItem.id}` : 'todoItems'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSetPriority = async (item: TodoItem, starVal: number) => {
    const nextPriority = item.priority === starVal ? 0 : starVal;
    try {
      await updateDoc(doc(db, 'todoItems', item.id), {
        priority: nextPriority,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `todoItems/${item.id}`);
    }
  };

  const handleToggleDone = async (item: TodoItem) => {
    const nextStatus = item.status === 'open' ? 'done' : 'open';
    try {
      await updateDoc(doc(db, 'todoItems', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `todoItems/${item.id}`);
    }
  };

  const handleMoveStage = async (item: TodoItem, targetStage: TodoStage) => {
    if (item.stage === targetStage) return;
    try {
      await updateDoc(doc(db, 'todoItems', item.id), {
        stage: targetStage,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `todoItems/${item.id}`);
    }
  };

  const handleDeleteItem = async (item: TodoItem) => {
    try {
      await deleteDoc(doc(db, 'todoItems', item.id));
      setShowModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `todoItems/${item.id}`);
    }
  };

  const handleExportCsv = () => {
    const header = 'Tiêu đề,Giai đoạn,Ưu tiên,Trạng thái,Hạn chót,Ghi chú hoạt động\n';
    const rows = filteredItems
      .map((it) => {
        const st = TODO_STAGES.find((s) => s.id === it.stage)?.label || it.stage;
        return `"${it.title}","${st}",${it.priority},${it.status},${it.dueDate || ''},"${it.activitySummary || ''}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viec-can-lam.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
      {/* Toolbar matching image_3171a2e6.png */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openModal({ stage: 'inbox' })}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
          >
            Mới
          </button>
          <h1 className="text-base font-semibold text-slate-900">Việc cần làm</h1>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((p) => !p)}
              title="Tùy chọn"
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showMoreMenu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowMoreMenu(false)} />
                <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('open');
                      setShowMoreMenu(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      statusFilter === 'open' ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Chỉ hiện việc đang mở
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('done');
                      setShowMoreMenu(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      statusFilter === 'done' ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Việc đã hoàn thành
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setShowMoreMenu(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      statusFilter === 'all' ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Tất cả công việc
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleExportCsv();
                    }}
                    className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Xuất danh sách (.csv)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Center Search + Active Filter Chip matching image_3171a2e6.png */}
        <div className="flex-1 max-w-xl w-full flex items-center gap-1.5 px-3 py-1 border border-teal-600/60 rounded-full focus-within:border-[#714B67] bg-white">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          {statusFilter !== 'all' && (
            <span className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded bg-slate-100 text-xs font-medium text-slate-800 shrink-0">
              <span className="w-4 h-4 rounded bg-[#714B67]/20 text-[#714B67] flex items-center justify-center">
                <Filter className="w-2.5 h-2.5" />
              </span>
              <span>{statusFilter === 'open' ? 'Mở' : 'Đã xong'}</span>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Xóa bộ lọc"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 min-w-0 py-0.5 text-sm focus:outline-none bg-transparent"
          />
          {statusFilter === 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('open')}
              className="text-[11px] font-medium text-slate-500 hover:text-[#714B67] px-2 py-0.5 rounded-full hover:bg-slate-100 cursor-pointer shrink-0"
            >
              + Lọc Mở
            </button>
          )}
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end lg:self-auto shrink-0">
          {[
            { id: 'kanban', icon: LayoutGrid, label: 'Kanban' },
            { id: 'list', icon: List, label: 'Danh sách' },
            { id: 'calendar', icon: CalendarIcon, label: 'Lịch hạn' },
            { id: 'activity', icon: Clock, label: 'Hoạt động' },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id as TodoViewMode)}
                title={v.label}
                className={`p-2 cursor-pointer ${
                  viewMode === v.id
                    ? 'bg-slate-200/80 text-slate-900'
                    : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: 5-Column Kanban Board matching image_3171a2e6.png */}
      {viewMode === 'kanban' && (
        <div className="flex-1 overflow-x-auto p-4 sm:p-5 bg-white">
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 min-w-[280px]">
            {TODO_STAGES.map((stage) => {
              const colItems = itemsByStage[stage.id];
              const hasItems = colItems.length > 0;
              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggingId) return;
                    const dragged = items.find((i) => i.id === draggingId);
                    if (dragged) handleMoveStage(dragged, stage.id);
                    setDraggingId(null);
                  }}
                  className="flex flex-col min-h-[320px] rounded-lg"
                >
                  {/* Column Header */}
                  <div className="space-y-2 mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {stage.label}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddStage(stage.id);
                          setQuickTitle('');
                        }}
                        title={`Thêm việc vào ${stage.label}`}
                        className="w-6 h-6 rounded-full border border-slate-200 text-slate-600 hover:border-[#714B67] hover:text-[#714B67] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Progress bar + count aligned to right */}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-sm bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-sm transition-all ${
                            hasItems ? 'bg-slate-400/75 w-full' : 'bg-transparent w-0'
                          }`}
                        />
                      </div>
                      <span className="text-xs font-medium font-mono tabular-nums text-slate-600 w-5 text-right">
                        {colItems.length}
                      </span>
                    </div>
                  </div>

                  {/* Quick inline creation box */}
                  {quickAddStage === stage.id && (
                    <form
                      onSubmit={(e) => handleQuickAdd(e, stage.id)}
                      className="mb-2.5 border border-[#714B67]/50 rounded-md p-2.5 bg-white space-y-2 shadow-xs"
                    >
                      <input
                        autoFocus
                        required
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        placeholder="Tên việc cần làm..."
                        className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={quickSaving}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded cursor-pointer"
                        >
                          Thêm
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickAddStage(null)}
                          className="px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Cards stack */}
                  <div className="space-y-2.5 flex-1">
                    {colItems.map((it) => (
                      <div
                        key={it.id}
                        draggable
                        onDragStart={() => setDraggingId(it.id)}
                        onDragEnd={() => setDraggingId(null)}
                        onClick={() => openModal({ item: it })}
                        className="border border-slate-200 rounded-md p-3 bg-white hover:border-slate-300 transition-colors cursor-pointer space-y-2.5"
                      >
                        <div className="space-y-1">
                          <p
                            className={`text-sm font-semibold leading-snug ${
                              it.status === 'done'
                                ? 'line-through text-slate-400'
                                : 'text-slate-900'
                            }`}
                          >
                            {it.title}
                          </p>
                          {(it.dueDate || it.activitySummary) && (
                            <p className="text-[11px] text-slate-500 truncate">
                              {it.dueDate ? `Hạn: ${it.dueDate}` : ''}
                              {it.dueDate && it.activitySummary ? ' · ' : ''}
                              {it.activitySummary}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3].map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetPriority(it, s);
                                  }}
                                  title={`Ưu tiên ${s} sao`}
                                  className="p-0.5 cursor-pointer"
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${
                                      it.priority >= s
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-300 hover:text-amber-400'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openModal({ item: it });
                              }}
                              title="Lên lịch hoạt động / hạn chót"
                              className={`p-0.5 cursor-pointer ${
                                it.dueDate || it.activitySummary
                                  ? 'text-teal-700'
                                  : 'text-slate-700 hover:text-[#714B67]'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleDone(it);
                            }}
                            title={
                              it.status === 'done'
                                ? 'Đánh dấu đang mở'
                                : 'Đánh dấu hoàn thành'
                            }
                            className={`p-0.5 rounded-full cursor-pointer ${
                              it.status === 'done'
                                ? 'text-emerald-600'
                                : 'text-slate-300 hover:text-emerald-600'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: List View */}
      {viewMode === 'list' && (
        <div className="p-5 sm:p-6">
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium w-10" />
                  <th className="py-2.5 px-4 font-medium">Việc cần làm</th>
                  <th className="py-2.5 px-4 font-medium">Ưu tiên</th>
                  <th className="py-2.5 px-4 font-medium">Giai đoạn</th>
                  <th className="py-2.5 px-4 font-medium">Hạn chót</th>
                  <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                      Chưa có việc cần làm phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((it) => (
                    <tr
                      key={it.id}
                      onClick={() => openModal({ item: it })}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleDone(it);
                          }}
                          className={`cursor-pointer ${
                            it.status === 'done'
                              ? 'text-emerald-600'
                              : 'text-slate-300 hover:text-emerald-600'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td
                        className={`py-2.5 px-4 font-semibold ${
                          it.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {it.title}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                it.priority >= s
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {TODO_STAGES.find((st) => st.id === it.stage)?.label || it.stage}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {it.dueDate || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {(isAdmin || it.ownerId === uid) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteItem(it);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3 & 4: Deadline Calendar / Activity View */}
      {(viewMode === 'calendar' || viewMode === 'activity') && (
        <div className="p-5 sm:p-6 max-w-5xl w-full mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {viewMode === 'calendar'
                ? 'Công việc theo hạn hoàn thành'
                : 'Lịch hoạt động & nhắc việc'}
            </h2>
            <button
              type="button"
              onClick={() => openModal({ stage: 'today' })}
              className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
            >
              + Thêm việc có hạn chót
            </button>
          </div>
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filteredItems.filter((i) =>
              viewMode === 'calendar' ? Boolean(i.dueDate) : Boolean(i.activitySummary || i.dueDate)
            ).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Chưa có công việc nào gắn hạn chót hoặc hoạt động. Nhấn vào biểu tượng đồng hồ trên thẻ để lên lịch.
              </div>
            ) : (
              filteredItems
                .filter((i) =>
                  viewMode === 'calendar'
                    ? Boolean(i.dueDate)
                    : Boolean(i.activitySummary || i.dueDate)
                )
                .map((it) => (
                  <div
                    key={it.id}
                    onClick={() => openModal({ item: it })}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{it.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {TODO_STAGES.find((st) => st.id === it.stage)?.label}
                        {it.activitySummary ? ` · ${it.activitySummary}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                      {it.dueDate || 'Chưa đặt ngày'}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: Create / Edit To-Do */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingItem ? 'Chi tiết Việc cần làm' : 'Thêm Việc cần làm'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tiêu đề công việc *
                </label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="VD: Gửi báo giá cho khách hàng ABC"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giai đoạn
                  </label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as TodoStage)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {TODO_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as 'open' | 'done')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="open">Mở</option>
                    <option value="done">Đã xong</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hạn chót
                  </label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Độ ưu tiên
                  </label>
                  <div className="flex items-center gap-1.5 py-2">
                    {[1, 2, 3].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setFormPriority(formPriority === s ? 0 : s)}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            formPriority >= s
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nhắc nhở hoạt động
                </label>
                <input
                  value={formActivity}
                  onChange={(e) => setFormActivity(e.target.value)}
                  placeholder="VD: Gọi điện xác nhận lúc 14:00"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú chi tiết
                </label>
                <textarea
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingItem && (isAdmin || editingItem.ownerId === uid) ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(editingItem)}
                    className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    Xóa công việc
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
