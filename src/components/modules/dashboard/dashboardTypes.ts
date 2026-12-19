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
} from '../../../types/erp';
import { DashboardPeriod } from './dashboardCatalog';

export interface DashboardLiveInput {
  role: RoleDefinition;
  isSuperAdmin?: boolean;
  period: DashboardPeriod;
  periodOffset: number;
  compactNumbers: boolean;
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

export function formatMoneyCompact(val: number, compact: boolean): string {
  const abs = Math.abs(val);
  if (compact) {
    if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} tỷ`;
    if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
    if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(val)) + ' ₫';
}

export function parseRecordDateMs(rawDate?: unknown): number | null {
  if (!rawDate) return null;
  if (typeof rawDate === 'string') {
    const s = rawDate.trim();
    if (!s) return null;
    const ms = Date.parse(s.length === 10 ? `${s}T12:00:00` : s);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof rawDate === 'object' && rawDate !== null) {
    const maybe = rawDate as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') {
      return maybe.toDate().getTime();
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return null;
}

export function isInPeriod(
  rawDate: unknown,
  period: DashboardPeriod,
  offset: number
): boolean {
  if (period === 'all') return true;
  const ms = parseRecordDateMs(rawDate);
  if (ms === null) return true;
  const days = period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const dayMs = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const end = now + offset * days * dayMs;
  const start = end - days * dayMs;
  return ms >= start && ms <= end;
}

export function groupByMonth<T>(
  items: T[],
  getDate: (item: T) => unknown,
  getValue: (item: T) => number
): { label: string; value: number }[] {
  const buckets = new Map<string, number>();
  items.forEach((item) => {
    const ms = parseRecordDateMs(getDate(item));
    const d = ms ? new Date(ms) : new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    buckets.set(key, (buckets.get(key) || 0) + getValue(item));
  });
  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, value]) => {
      const [y, m] = ym.split('-');
      return { label: `T${Number(m)}/${y.slice(2)}`, value };
    });
}
