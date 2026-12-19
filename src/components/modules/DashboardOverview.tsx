import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Star,
} from 'lucide-react';
import {
  ALL_DASHBOARD_ITEMS,
  DASHBOARD_GROUPS,
  DEFAULT_DASHBOARD_PREFS,
  DashboardConfigPrefs,
  DashboardPeriod,
  PERIOD_OPTIONS,
} from './dashboard/dashboardCatalog';
import { DashboardLiveInput, formatMoneyCompact } from './dashboard/dashboardTypes';
import { SalesCrmFinanceViews } from './dashboard/SalesCrmFinanceViews';
import { OpsServiceWebHrViews } from './dashboard/OpsServiceWebHrViews';
import {
  AppointmentBooking,
  AppointmentRating,
  AppointmentType,
  CalendarEvent,
  Contact,
  CrmActivityLog,
  CrmLead,
  CrmLeadMiningRequest,
  CrmLostReason,
  CrmStage,
  CrmTeam,
  DiscussCallRecord,
  DiscussChannel,
  Employee,
  Invoice,
  JournalEntry,
  KnowledgeArticle,
  LeaveRequest,
  MeetingRoom,
  Product,
  RoleDefinition,
  RoomBooking,
  SalesAmazonOffer,
  SalesMarketplace,
  SalesOrder,
  SalesQuotationTemplate,
  StockMove,
  TodoItem,
} from '../../types/erp';

const PREFS_STORAGE_KEY = 'roar_erp_dashboard_prefs_v2';

interface DashboardOverviewProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  role: RoleDefinition;
  isSuperAdmin?: boolean;
  salesOrders: SalesOrder[];
  invoices: Invoice[];
  journalEntries: JournalEntry[];
  products: Product[];
  stockMoves: StockMove[];
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  crmLeads: CrmLead[];
  crmStages: CrmStage[];
  crmTeams: CrmTeam[];
  crmLostReasons: CrmLostReason[];
  crmActivityLogs: CrmActivityLog[];
  crmLeadMiningRequests: CrmLeadMiningRequest[];
  contacts: Contact[];
  discussChannels: DiscussChannel[];
  discussCallHistory: DiscussCallRecord[];
  appointmentTypes: AppointmentType[];
  appointmentBookings: AppointmentBooking[];
  appointmentRatings: AppointmentRating[];
  todoItems: TodoItem[];
  calendarEvents: CalendarEvent[];
  roomBookings: RoomBooking[];
  meetingRooms: MeetingRoom[];
  knowledgeArticles: KnowledgeArticle[];
  salesMarketplaces: SalesMarketplace[];
  salesAmazonOffers: SalesAmazonOffer[];
  salesQuotationTemplates: SalesQuotationTemplate[];
  onNavigateModule: (moduleId: string, tabId?: string, query?: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  activeTab,
  onSelectTab,
  role,
  isSuperAdmin = false,
  salesOrders,
  invoices,
  journalEntries,
  products,
  stockMoves,
  employees,
  leaveRequests,
  crmLeads,
  crmStages,
  crmTeams,
  crmLostReasons,
  crmActivityLogs,
  crmLeadMiningRequests,
  contacts,
  discussChannels,
  discussCallHistory,
  appointmentTypes,
  appointmentBookings,
  appointmentRatings,
  todoItems,
  calendarEvents,
  roomBookings,
  meetingRooms,
  knowledgeArticles,
  salesMarketplaces,
  salesAmazonOffers,
  salesQuotationTemplates,
  onNavigateModule,
}) => {
  const [prefs, setPrefs] = useState<DashboardConfigPrefs>(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_DASHBOARD_PREFS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_DASHBOARD_PREFS;
  });

  const [selectedId, setSelectedId] = useState<string>(
    prefs.defaultDashboardId || 'sales_main'
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [period, setPeriod] = useState<DashboardPeriod>(prefs.defaultPeriod || 'all');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [shareToast, setShareToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const currentItem = useMemo(
    () =>
      ALL_DASHBOARD_ITEMS.find((i) => i.id === selectedId) ||
      ALL_DASHBOARD_ITEMS[0],
    [selectedId]
  );

  const visibleGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DASHBOARD_GROUPS.map((grp) => ({
      ...grp,
      items: grp.items.filter((item) => {
        if (prefs.hiddenDashboardIds.includes(item.id)) return false;
        if (onlyFavorites && !prefs.favoriteDashboardIds.includes(item.id)) {
          return false;
        }
        if (
          q &&
          !item.label.toLowerCase().includes(q) &&
          !grp.label.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      }),
    })).filter((grp) => grp.items.length > 0);
  }, [searchQuery, onlyFavorites, prefs.hiddenDashboardIds, prefs.favoriteDashboardIds]);

  const isFavorite = prefs.favoriteDashboardIds.includes(currentItem.id);
  const toggleFavorite = (id: string) => {
    setPrefs((prev) => ({
      ...prev,
      favoriteDashboardIds: prev.favoriteDashboardIds.includes(id)
        ? prev.favoriteDashboardIds.filter((x) => x !== id)
        : [...prev.favoriteDashboardIds, id],
    }));
  };

  const toggleHidden = (id: string) => {
    setPrefs((prev) => {
      const hidden = prev.hiddenDashboardIds.includes(id)
        ? prev.hiddenDashboardIds.filter((x) => x !== id)
        : [...prev.hiddenDashboardIds, id];
      return { ...prev, hiddenDashboardIds: hidden };
    });
  };

  const isPermitted =
    isSuperAdmin || !currentItem.requiredPerm || Boolean(role[currentItem.requiredPerm]);

  const periodLabel = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.id === period) || PERIOD_OPTIONS[3];
    if (periodOffset === 0 || period === 'all') return opt.label;
    return `${opt.label} (Kỳ ${periodOffset > 0 ? `+${periodOffset}` : periodOffset})`;
  }, [period, periodOffset]);

  const handleExportCsv = () => {
    const lines = [
      ['Dashboard', currentItem.label],
      ['Category', currentItem.categoryLabel],
      ['Period', periodLabel],
      ['Sales Orders', String(salesOrders.length)],
      ['Invoices', String(invoices.length)],
      ['Products', String(products.length)],
      ['Stock Moves', String(stockMoves.length)],
      ['CRM Leads', String(crmLeads.length)],
      ['Employees', String(employees.length)],
      [
        'Total Confirmed Sales',
        formatMoneyCompact(
          salesOrders
            .filter(
              (o) =>
                o.status !== 'cancelled' &&
                o.status !== 'quotation' &&
                o.status !== 'sent'
            )
            .reduce((s, o) => s + o.totalAmount, 0),
          false
        ),
      ],
    ];
    const csv = lines.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roar-dashboard-${currentItem.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setShareToast(`Đã xuất báo cáo "${currentItem.label}" (.csv)`);
    setTimeout(() => setShareToast(null), 2600);
  };

  const liveCtx: DashboardLiveInput = {
    role,
    isSuperAdmin,
    period,
    periodOffset,
    compactNumbers: prefs.compactNumbers,
    salesOrders,
    invoices,
    journalEntries,
    products,
    stockMoves,
    employees,
    leaveRequests,
    crmLeads,
    crmStages,
    crmTeams,
    crmLostReasons,
    crmActivityLogs,
    crmLeadMiningRequests,
    contacts,
    discussChannels,
    discussCallHistory,
    appointmentTypes,
    appointmentBookings,
    appointmentRatings,
    todoItems,
    calendarEvents,
    roomBookings,
    meetingRooms,
    knowledgeArticles,
    salesMarketplaces,
    salesAmazonOffers,
    salesQuotationTemplates,
    onNavigateModule,
  };

  // ---------------- CẤU HÌNH -> CÀI ĐẶT ----------------
  if (activeTab === 'config_settings') {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Cài đặt Báo cáo tổng quan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Tùy chỉnh kỳ báo cáo mặc định, định dạng hiển thị và bảng điều khiển khởi động
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('dashboards_main')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
          >
            Quay lại Bảng điều hành
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Bảng điều khiển mặc định
              </p>
              <p className="text-xs text-slate-500">
                Mở tự động khi truy cập phân hệ Báo cáo tổng quan
              </p>
            </div>
            <select
              value={prefs.defaultDashboardId}
              onChange={(e) => {
                setPrefs((p) => ({ ...p, defaultDashboardId: e.target.value }));
                setSelectedId(e.target.value);
              }}
              className="text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800"
            >
              {ALL_DASHBOARD_ITEMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.categoryLabel} · {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Khoảng thời gian mặc định
              </p>
              <p className="text-xs text-slate-500">
                Áp dụng lọc ngày chứng từ thực tế trên các biểu đồ & bảng xếp hạng
              </p>
            </div>
            <select
              value={prefs.defaultPeriod}
              onChange={(e) => {
                const next = e.target.value as DashboardPeriod;
                setPrefs((p) => ({ ...p, defaultPeriod: next }));
                setPeriod(next);
              }}
              className="text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 text-slate-800"
            >
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Rút gọn số tiền lớn (k / tr / tỷ)
              </p>
              <p className="text-xs text-slate-500">
                Tắt tùy chọn này để xem chi tiết từng đồng VND chính xác 100%
              </p>
            </div>
            <input
              type="checkbox"
              checked={prefs.compactNumbers}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, compactNumbers: e.target.checked }))
              }
              className="w-4 h-4 accent-[#714B67] cursor-pointer"
            />
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-800">
                Khôi phục cấu hình mặc định
              </p>
              <p className="text-xs text-slate-500">
                Hiển thị lại toàn bộ 31 bảng điều khiển chuẩn Odoo
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPrefs(DEFAULT_DASHBOARD_PREFS);
                setPeriod(DEFAULT_DASHBOARD_PREFS.defaultPeriod);
                setSelectedId(DEFAULT_DASHBOARD_PREFS.defaultDashboardId);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Khôi phục mặc định</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- CẤU HÌNH -> QUẢN LÝ BẢNG ĐIỀU KHIỂN ----------------
  if (activeTab === 'config_manage') {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Quản lý bảng điều khiển ({ALL_DASHBOARD_ITEMS.length})
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Ẩn/hiện, đánh dấu yêu thích hoặc mở nhanh bất kỳ bảng báo cáo nào trong 9 phân hệ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('dashboards_main')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer self-start"
          >
            Xem Báo cáo tổng quan
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Phân hệ</th>
                <th className="py-2.5 px-4 font-semibold">Tên bảng điều khiển</th>
                <th className="py-2.5 px-4 font-semibold hidden md:table-cell">Mô tả</th>
                <th className="py-2.5 px-4 font-semibold text-center">Yêu thích</th>
                <th className="py-2.5 px-4 font-semibold text-center">Hiển thị</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ALL_DASHBOARD_ITEMS.map((item) => {
                const isFav = prefs.favoriteDashboardIds.includes(item.id);
                const isHidden = prefs.hiddenDashboardIds.includes(item.id);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold text-slate-500">
                      {item.categoryLabel}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {item.label}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 hidden md:table-cell">
                      {item.description}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(item.id)}
                        className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => toggleHidden(item.id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                          isHidden
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isHidden ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Đang ẩn</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Đang bật</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (isHidden) toggleHidden(item.id);
                          setSelectedId(item.id);
                          onSelectTab('dashboards_main');
                        }}
                        className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
                      >
                        Mở xem
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ---------------- MAIN ODOO DASHBOARDS WORKSPACE ----------------
  const isSalesCrmFin =
    currentItem.categoryId === 'sales_grp' ||
    currentItem.categoryId === 'subs_grp' ||
    currentItem.categoryId === 'crm_grp' ||
    currentItem.categoryId === 'fin_grp';

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-[#F8F9FA]">
      {/* Odoo Sub-header Control Bar */}
      <div className="bg-white border-b border-slate-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Mở thanh danh mục báo cáo"
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-slate-400 hidden sm:inline">
              {currentItem.categoryLabel} /
            </span>
            <h1 className="text-sm font-bold text-slate-900 truncate">
              {currentItem.label}
            </h1>
            <button
              type="button"
              onClick={() => toggleFavorite(currentItem.id)}
              title={isFavorite ? 'Bỏ khỏi Yêu thích' : 'Thêm vào Yêu thích'}
              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
            >
              <Star
                className={`w-4 h-4 ${
                  isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bảng báo cáo..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50/70 focus:bg-white focus:outline-none focus:border-teal-600 w-40 sm:w-48"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyFavorites((p) => !p)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
              onlyFavorites
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                onlyFavorites ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
              }`}
            />
            <span className="hidden sm:inline">Yêu thích</span>
          </button>

          {/* Period Switcher with Prev/Next */}
          <div className="inline-flex items-center border border-slate-200 rounded-md bg-white overflow-hidden">
            <button
              type="button"
              disabled={period === 'all'}
              onClick={() => setPeriodOffset((p) => p - 1)}
              title="Kỳ trước"
              className="px-1.5 py-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40 cursor-pointer border-r border-slate-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as DashboardPeriod);
                setPeriodOffset(0);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
            >
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={period === 'all' || periodOffset >= 0}
              onClick={() => setPeriodOffset((p) => Math.min(0, p + 1))}
              title="Kỳ tiếp"
              className="px-1.5 py-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40 cursor-pointer border-l border-slate-200"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Chia sẻ</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="In báo cáo"
            className="p-1.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer hidden sm:inline-flex"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule(currentItem.linkedModule)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#714B67] bg-purple-50/60 border border-purple-200/70 hover:bg-purple-100/60 rounded-md cursor-pointer"
          >
            <span>Mở phân hệ</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {shareToast && (
        <div className="bg-emerald-600 text-white text-xs font-medium px-4 py-2 text-center">
          {shareToast}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-h-0">
        {sidebarOpen && (
          <aside className="w-56 shrink-0 bg-white border-r border-slate-200/90 flex flex-col">
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-100">
              <span className="text-xs font-semibold text-slate-500">
                Danh mục ({ALL_DASHBOARD_ITEMS.length - prefs.hiddenDashboardIds.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectTab('config_manage')}
                  title="Quản lý bảng điều khiển"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  title="Thu gọn thanh bên"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-2 px-2 space-y-4">
              {visibleGroups.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-slate-400">
                  Không tìm thấy bảng báo cáo phù hợp.
                </div>
              ) : (
                visibleGroups.map((grp) => (
                  <div key={grp.id}>
                    <div className="px-2 mb-1 text-[11px] font-bold tracking-wide text-slate-800 uppercase">
                      {grp.label}
                    </div>
                    <div className="space-y-0.5">
                      {grp.items.map((item) => {
                        const active = item.id === currentItem.id;
                        const itemFav = prefs.favoriteDashboardIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left text-[12px] transition-colors cursor-pointer ${
                              active
                                ? 'bg-teal-50 text-teal-800 font-semibold'
                                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                            {itemFav && (
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0 ml-1" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        <main className="flex-1 min-w-0 p-4 sm:p-5 overflow-y-auto">
          <div className="max-w-[1380px] mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>{currentItem.description}</span>
              <span className="font-medium text-slate-600">
                Dữ liệu thực tế · Kỳ: {periodLabel} · Vai trò:{' '}
                <strong className="text-slate-800">
                  {isSuperAdmin ? 'Super Admin' : role.name}
                </strong>
              </span>
            </div>

            {!isPermitted ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 max-w-md mx-auto mt-10">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">
                  Giới hạn quyền xem báo cáo
                </h2>
                <p className="text-xs text-slate-500">
                  Vai trò "{role.name}" chưa được cấp quyền xem phân hệ{' '}
                  {currentItem.categoryLabel}. Vui lòng chọn danh mục khác hoặc liên hệ Super Admin.
                </p>
              </div>
            ) : isSalesCrmFin ? (
              <SalesCrmFinanceViews dashboardId={currentItem.id} ctx={liveCtx} />
            ) : (
              <OpsServiceWebHrViews dashboardId={currentItem.id} ctx={liveCtx} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
