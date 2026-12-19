import React, { useMemo, useState } from 'react';
import { Lock, Search, Database, CheckCircle2 } from 'lucide-react';
import { ODOO_APP_TILES } from '../data/odooApps';
import { AppModuleTile, PermissionKey, RoleDefinition } from '../types/erp';
import { OdooIcon } from './OdooIcon';

interface AppLauncherProps {
  role: RoleDefinition;
  isSuperAdmin?: boolean;
  hasData: boolean;
  seeding: boolean;
  onSeedDemo: () => void;
  onOpenModule: (app: AppModuleTile) => void;
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: 'all', label: 'Tất cả (63)' },
  { id: 'core', label: 'Lõi & Kinh doanh' },
  { id: 'finance', label: 'Kế toán & Tài chính' },
  { id: 'operations', label: 'Kho & Vận hành' },
  { id: 'hr', label: 'Nhân sự' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'productivity', label: 'Cộng tác' },
  { id: 'system', label: 'Hệ thống' },
];

export const AppLauncher: React.FC<AppLauncherProps> = ({
  role,
  isSuperAdmin = false,
  hasData,
  seeding,
  onSeedDemo,
  onOpenModule,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const canAccess = (perm?: PermissionKey): boolean => {
    if (isSuperAdmin) return true;
    if (!perm) return true;
    return Boolean(role[perm]);
  };

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ODOO_APP_TILES.filter((app) => {
      if (categoryFilter !== 'all' && app.category !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !app.label.toLowerCase().includes(q) &&
        !app.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [searchQuery, categoryFilter]);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] odoo-launcher-bg py-3.5 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-3">
        {/* Compact warm-ivory workspace notice bar */}
        <div className="bg-[#FEF3C7]/85 border border-[#F59E0B]/30 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-amber-950">
            <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              <strong>ROAR ERP</strong> · Vai trò:{' '}
              <strong>{isSuperAdmin ? 'Super Admin (Toàn quyền)' : role.name}</strong> · Tích hợp Bán hàng, Kế toán, Kho hàng, Nhân sự & Phân quyền RBAC
            </span>
          </div>
          {!hasData && (isSuperAdmin || role.settingsManageRbac) && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemo}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Database className="w-3 h-3" />
              <span>{seeding ? 'Đang nạp...' : 'Nạp dữ liệu mẫu ERP'}</span>
            </button>
          )}
        </div>

        {/* Compact Search + Category Tabs Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm phân hệ..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white/90 border border-slate-200/90 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-white/75 border border-slate-200/80 rounded-lg overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.id
                    ? 'bg-[#714B67] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact 9-column Desktop Grid — fits all 63 icons comfortably on 1 screen */}
        {filteredApps.length === 0 ? (
          <div className="bg-white/80 border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-xs text-slate-600">
              Không tìm thấy phân hệ phù hợp với "{searchQuery}".
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-9 gap-x-2.5 gap-y-3 pt-1">
            {filteredApps.map((app) => {
              const allowed = canAccess(app.requiredPerm);
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onOpenModule(app)}
                  className={`group flex flex-col items-center text-center focus:outline-none cursor-pointer ${
                    !allowed ? 'opacity-55' : ''
                  }`}
                >
                  <div
                    className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white flex items-center justify-center transition-all duration-150 ${
                      app.implemented
                        ? 'shadow-[0_2px_6px_rgba(15,23,42,0.08)] ring-1 ring-[#714B67]/25 group-hover:-translate-y-0.5 group-hover:shadow-[0_5px_12px_rgba(113,75,103,0.18)]'
                        : 'shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-black/[0.05] group-hover:-translate-y-0.5 group-hover:shadow-[0_4px_10px_rgba(15,23,42,0.10)]'
                    }`}
                  >
                    <OdooIcon iconKey={app.iconKey} sizeClass="w-7 h-7" />
                    {!allowed && (
                      <span
                        title="Không có quyền truy cập"
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-800 text-white flex items-center justify-center shadow-sm"
                      >
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <span
                    className={`mt-1 text-[11px] leading-tight max-w-[82px] truncate ${
                      app.implemented
                        ? 'font-semibold text-slate-900'
                        : 'font-normal text-slate-700'
                    }`}
                  >
                    {app.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
