import React, { useState } from 'react';
import { LayoutGrid, LogOut, Shield, ChevronDown } from 'lucide-react';
import { RoleDefinition } from '../types/erp';

export interface NavTabSubItem {
  id: string;
  label: string;
  section?: string;
}

export interface NavTab {
  id: string;
  label: string;
  subItems?: NavTabSubItem[];
}

interface TopBarProps {
  activeModule: string;
  moduleTitle: string;
  navTabs: NavTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onNavigateModule: (moduleId: string) => void;
  userDisplayName: string;
  userEmail: string;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  roles: RoleDefinition[];
  effectiveRole: RoleDefinition;
  previewRoleId: string | null;
  onChangePreviewRole: (roleId: string | null) => void;
  onSignOut: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeModule,
  moduleTitle,
  navTabs,
  activeTab,
  onSelectTab,
  onNavigateModule,
  userDisplayName,
  userEmail,
  isAdmin,
  isSuperAdmin = false,
  roles,
  effectiveRole,
  previewRoleId,
  onChangePreviewRole,
  onSignOut,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdownTab, setOpenDropdownTab] = useState<string | null>(null);

  const initials = (userDisplayName || userEmail || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: App Switcher + Single-Line Module Title */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => onNavigateModule('home')}
          title="Màn hình ứng dụng chính"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <LayoutGrid className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onNavigateModule(activeModule)}
          className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {moduleTitle}
        </button>
      </div>

      {/* Zone 2: Clean Single-Line Navigation Links (with optional dropdown submenus like Cấu hình) */}
      <nav className="hidden md:flex items-center gap-6">
        {navTabs.map((tab) => {
          const hasSub = Boolean(tab.subItems && tab.subItems.length > 0);
          const isSubActive = tab.subItems?.some((s) => s.id === activeTab);
          const isCurrent =
            activeModule === 'home'
              ? tab.id === 'home'
              : activeTab === tab.id || Boolean(isSubActive);

          if (hasSub && tab.subItems) {
            return (
              <div key={tab.id} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenDropdownTab((prev) =>
                      prev === tab.id ? null : tab.id
                    )
                  }
                  className={`text-sm font-medium py-1 px-2 rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    openDropdownTab === tab.id || isCurrent
                      ? 'border-teal-600/50 text-slate-900 bg-teal-50/40'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>

                {openDropdownTab === tab.id && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setOpenDropdownTab(null)}
                    />
                    <div className="absolute left-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-50 py-1.5">
                      {tab.subItems.map((sub, idx) => {
                        const prevSection =
                          idx > 0 ? tab.subItems![idx - 1].section : undefined;
                        const showHeader =
                          sub.section && sub.section !== prevSection;
                        return (
                          <React.Fragment key={sub.id}>
                            {showHeader && (
                              <div className="mt-1.5 pt-1.5 border-t border-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-400">
                                {sub.section}
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdownTab(null);
                                onSelectTab(sub.id);
                              }}
                              className={`w-full text-left px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                                activeTab === sub.id
                                  ? 'bg-slate-100 text-slate-900'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {sub.label}
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                activeModule === 'home'
                  ? onNavigateModule(tab.id)
                  : onSelectTab(tab.id)
              }
              className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCurrent
                  ? 'border-[#714B67] text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Primary Account / Role Menu */}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span className="text-xs font-semibold text-slate-700 hidden sm:inline">
            ROAR · {isSuperAdmin && !previewRoleId ? 'Super Admin' : effectiveRole.name}
          </span>
          <span className="w-6 h-6 rounded-md bg-[#714B67] text-white text-xs font-bold flex items-center justify-center">
            {initials}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg z-50 p-3 space-y-3">
              <div className="pb-2.5 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {userDisplayName}
                </p>
                <p className="text-xs text-slate-500 truncate">{userEmail}</p>
                <p className="text-xs text-[#714B67] font-medium mt-1">
                  Vai trò hiện tại:{' '}
                  {isSuperAdmin && !previewRoleId
                    ? 'Super Admin (Quyền cao nhất)'
                    : effectiveRole.name}
                </p>
              </div>

              {isAdmin && (
                <div className="pb-2.5 border-b border-slate-100 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <Shield className="w-3.5 h-3.5 text-[#714B67]" />
                    <span>Xem thử phân quyền theo vai trò</span>
                  </label>
                  <select
                    value={previewRoleId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChangePreviewRole(val ? val : null);
                      setMenuOpen(false);
                    }}
                    className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 text-slate-800 focus:outline-none focus:border-[#714B67]"
                  >
                    <option value="">
                      Vai trò thực tế ({isSuperAdmin ? 'Super Admin' : 'Admin'})
                    </option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        Mô phỏng: {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-1">
                {(isSuperAdmin || effectiveRole.settingsView) && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateModule('settings');
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Cài đặt & Phân quyền RBAC
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  );
};
