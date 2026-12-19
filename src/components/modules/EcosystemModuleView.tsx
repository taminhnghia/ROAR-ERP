import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Check, Trash2, Layers } from 'lucide-react';
import { AppModuleTile } from '../../types/erp';
import { OdooIcon } from '../OdooIcon';

interface EcosystemModuleViewProps {
  app: AppModuleTile;
  onBackHome: () => void;
  onNavigateCore: (moduleId: string) => void;
}

interface QuickWorkspaceItem {
  id: string;
  title: string;
  owner: string;
  stage: string;
  date: string;
}

const DEFAULT_SAMPLE_BY_CATEGORY: Record<string, QuickWorkspaceItem[]> = {
  core: [
    { id: '1', title: 'Khách hàng tiềm năng · Công ty Công nghệ Á Châu', owner: 'Kinh doanh', stage: 'Đang trao đổi', date: 'Hôm nay' },
    { id: '2', title: 'Yêu cầu báo giá hệ thống thiết bị văn phòng', owner: 'Kinh doanh', stage: 'Chờ báo giá', date: 'Hôm nay' },
  ],
  operations: [
    { id: '1', title: 'Phiếu đề nghị mua hàng định kỳ tháng 12', owner: 'Kho vận', stage: 'Chờ duyệt', date: 'Hôm nay' },
    { id: '2', title: 'Kiểm tra chất lượng lô thiết bị nhập kho', owner: 'QC', stage: 'Đạt chuẩn', date: 'Hôm nay' },
  ],
  hr: [
    { id: '1', title: 'Chấm công ca hành chính · 08:30 - 17:30', owner: 'Nhân sự', stage: 'Đúng giờ', date: 'Hôm nay' },
    { id: '2', title: 'Hồ sơ ứng viên Vị trí Chuyên viên Kinh doanh', owner: 'Tuyển dụng', stage: 'Phỏng vấn V2', date: 'Hôm nay' },
  ],
  finance: [
    { id: '1', title: 'Đề nghị hoàn ứng chi phí tiếp khách tháng 12', owner: 'Kế toán', stage: 'Chờ duyệt chi', date: 'Hôm nay' },
    { id: '2', title: 'Hợp đồng dịch vụ bảo trì định kỳ hàng năm', owner: 'Tài chính', stage: 'Đang hiệu lực', date: 'Hôm nay' },
  ],
  marketing: [
    { id: '1', title: 'Chiến dịch chăm sóc khách hàng doanh nghiệp Q4', owner: 'Marketing', stage: 'Đang chạy', date: 'Hôm nay' },
  ],
  productivity: [
    { id: '1', title: 'Trao đổi nội bộ: Đồng bộ đơn hàng SO0002 sang Kho', owner: 'Vận hành', stage: 'Mới', date: 'Hôm nay' },
    { id: '2', title: 'Họp giao ban đầu tuần các trưởng bộ phận', owner: 'Điều hành', stage: 'Đã lên lịch', date: 'Thứ Hai' },
  ],
  system: [
    { id: '1', title: 'Cấu hình đồng bộ danh mục và kiểm tra trùng lặp', owner: 'Hệ thống', stage: 'Sẵn sàng', date: 'Hôm nay' },
  ],
};

export const EcosystemModuleView: React.FC<EcosystemModuleViewProps> = ({
  app,
  onBackHome,
  onNavigateCore,
}) => {
  const storageKey = `roar_erp_workspace_${app.id}`;
  const [items, setItems] = useState<QuickWorkspaceItem[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_SAMPLE_BY_CATEGORY[app.category] || DEFAULT_SAMPLE_BY_CATEGORY.core;
  });
  const [titleInput, setTitleInput] = useState('');
  const [stageInput, setStageInput] = useState('Mới');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setItems(JSON.parse(saved));
      } else {
        setItems(DEFAULT_SAMPLE_BY_CATEGORY[app.category] || DEFAULT_SAMPLE_BY_CATEGORY.core);
      }
    } catch {
      setItems(DEFAULT_SAMPLE_BY_CATEGORY[app.category] || DEFAULT_SAMPLE_BY_CATEGORY.core);
    }
  }, [app.id, app.category, storageKey]);

  const persist = (next: QuickWorkspaceItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    const next: QuickWorkspaceItem[] = [
      {
        id: String(Date.now()),
        title: titleInput.trim(),
        owner: app.label,
        stage: stageInput,
        date: 'Vừa xong',
      },
      ...items,
    ];
    persist(next);
    setTitleInput('');
  };

  const handleToggleDone = (id: string) => {
    persist(
      items.map((it) =>
        it.id === id
          ? { ...it, stage: it.stage === 'Hoàn thành' ? 'Đang xử lý' : 'Hoàn thành' }
          : it
      )
    );
  };

  const handleDelete = (id: string) => {
    persist(items.filter((it) => it.id !== id));
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
            <OdooIcon iconKey={app.iconKey} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{app.label}</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {app.description}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Về màn hình chính</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Không gian làm việc nhanh — {app.label}
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {items.length} mục
            </span>
          </div>

          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <input
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder={`Thêm nhanh bản ghi mới trong ${app.label}...`}
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
            />
            <select
              value={stageInput}
              onChange={(e) => setStageInput(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="Mới">Mới</option>
              <option value="Đang xử lý">Đang xử lý</option>
              <option value="Chờ duyệt">Chờ duyệt</option>
              <option value="Hoàn thành">Hoàn thành</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Chưa có bản ghi nào trong phân hệ {app.label}.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        item.stage === 'Hoàn thành'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.owner} · {item.stage} · {item.date}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(item.id)}
                      className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-md hover:bg-emerald-50 cursor-pointer"
                      title="Đổi trạng thái hoàn thành"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                      title="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#714B67]">
              <Layers className="w-4 h-4" />
              <h3 className="text-sm font-semibold text-slate-900">
                Sẵn sàng mở rộng theo hình mẫu
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Phân hệ <strong>{app.label}</strong> đã có mặt trên hệ thống và liên kết với nền tảng ERP. Khi bạn gửi ảnh giao diện tổng thể của phân hệ này, mình sẽ triển khai đầy đủ bảng dữ liệu Firestore, quy trình nghiệp vụ và phân quyền chuyên sâu.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-700">
              Chuyển nhanh phân hệ lõi
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'sales', label: 'Bán hàng' },
                { id: 'accounting', label: 'Kế toán' },
                { id: 'inventory', label: 'Tồn kho' },
                { id: 'hr', label: 'Nhân viên' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onNavigateCore(m.id)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left cursor-pointer"
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
