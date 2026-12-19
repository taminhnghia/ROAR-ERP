import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  GripVertical,
  LayoutGrid,
  LineChart,
  List as ListIcon,
  Mail,
  MapPin,
  MoreVertical,
  PieChart,
  Plus,
  Search,
  Settings,
  Star,
  Table2,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { DEFAULT_COUNTRIES, DEFAULT_INDUSTRIES } from '../../data/contactsRefData';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureCrmDefaultsSeeded } from '../../services/erpSeed';
import {
  Contact,
  CrmActivityLog,
  CrmActivityPlan,
  CrmActivityType,
  CrmLead,
  CrmLeadMiningRequest,
  CrmLostReason,
  CrmStage,
  CrmTag,
  CrmTeam,
  Invoice,
  Product,
  SalesOrder,
} from '../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../utils/format';

interface CrmModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  leads: CrmLead[];
  stages: CrmStage[];
  teams: CrmTeam[];
  activityTypes: CrmActivityType[];
  activityPlans: CrmActivityPlan[];
  tags: CrmTag[];
  lostReasons: CrmLostReason[];
  miningRequests: CrmLeadMiningRequest[];
  activityLogs: CrmActivityLog[];
  salesOrders: SalesOrder[];
  invoices?: Invoice[];
  contacts: Contact[];
  products: Product[];
  deepLink?: { query: string; nonce: number } | null;
  onNavigateModule?: (moduleId: string, tabId?: string, query?: string) => void;
}

type PipelineViewMode = 'kanban' | 'list' | 'calendar' | 'pivot' | 'graph' | 'map' | 'activity';
type ChartType = 'bar' | 'line' | 'pie';

const TAG_COLORS = ['#714B67', '#0284C7', '#0D9488', '#D97706', '#DC2626', '#4F46E5', '#16A34A'];
const STAGE_BAR_COLORS = ['#3B82F6', '#F59E0B', '#0D9488', '#16A34A', '#8B5CF6', '#EC4899'];

function formatCompactMoney(val: number): string {
  if (!val || val <= 0) return '0';
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  if (val >= 1_000_000) return `${Math.round(val / 1_000_000)}tr`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
}

function getMonthKey(isoDate: string): string {
  if (!isoDate || isoDate.length < 7) return 'unassigned';
  return isoDate.slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'unassigned') return 'Không xác định';
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  return `tháng ${Number(m)} ${y}`;
}

export const CrmModule: React.FC<CrmModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  leads,
  stages,
  teams,
  activityTypes,
  activityPlans,
  tags,
  lostReasons,
  miningRequests,
  activityLogs,
  salesOrders,
  invoices = [],
  contacts,
  products,
  deepLink,
  onNavigateModule,
}) => {
  const shortUserName = useMemo(
    () => (userDisplayName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim',
    [userDisplayName]
  );

  // Normalized active tab
  const currentTab = activeTab === 'sales_menu' ? 'my_pipeline' : activeTab;

  // Seed default stages, teams, lost reasons, and activity types once per user
  useEffect(() => {
    if (!uid) return;
    void ensureCrmDefaultsSeeded(uid, userDisplayName);
  }, [uid, userDisplayName]);

  // Global CRM UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMineFilter, setOnlyMineFilter] = useState(true);
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('all');

  useEffect(() => {
    if (!deepLink?.query) return;
    setSearchQuery(deepLink.query);
    setOnlyMineFilter(false);
  }, [deepLink?.nonce]);
  const [pipelineView, setPipelineView] = useState<PipelineViewMode>('kanban');
  const [activitiesView, setActivitiesView] = useState<'list' | 'kanban' | 'graph' | 'pivot' | 'calendar' | 'activity'>('list');
  const [quotationsView, setQuotationsView] = useState<'list' | 'kanban' | 'calendar' | 'pivot' | 'graph' | 'activity'>('list');
  const [customersView, setCustomersView] = useState<'list' | 'kanban' | 'activity'>('list');
  const [forecastView, setForecastView] = useState<'kanban' | 'graph' | 'pivot' | 'list'>('kanban');
  const [reportView, setReportView] = useState<'graph' | 'pivot' | 'list'>('graph');
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [chartMetric, setChartMetric] = useState<'count' | 'revenue'>('count');
  const [stackedChart, setStackedChart] = useState(true);
  const [allDatesChart, setAllDatesChart] = useState(false);
  const [chartSortDir, setChartSortDir] = useState<'desc' | 'asc'>('desc');
  const [filterClosingUpcoming, setFilterClosingUpcoming] = useState(true);
  const [filterClosingMonthChip, setFilterClosingMonthChip] = useState(true);
  const [filterCreatedYearChip, setFilterCreatedYearChip] = useState(true);
  const [filterActiveChip, setFilterActiveChip] = useState(true);
  const [filter12MonthsChip, setFilter12MonthsChip] = useState(true);
  const [filterMyQuotationsChip, setFilterMyQuotationsChip] = useState(true);
  const [onlyMyActivitiesChip, setOnlyMyActivitiesChip] = useState(true);

  const [showGenerateMenu, setShowGenerateMenu] = useState(false);
  const [showTeamMenu, setShowTeamMenu] = useState(false);
  const [showDotsMenu, setShowDotsMenu] = useState(false);
  const [showMetricMenu, setShowMetricMenu] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Selected/Edit Modals
  const [editingLead, setEditingLead] = useState<CrmLead | null>(null);
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadForm, setLeadForm] = useState({
    name: '',
    partnerName: '',
    contactName: '',
    email: '',
    phone: '',
    expectedRevenue: 0,
    probability: 50,
    stageId: '',
    teamId: '',
    salespersonName: shortUserName,
    priority: 1,
    tagNames: '',
    expectedClosing: plusDaysISO(14),
    nextActivityType: '',
    nextActivitySummary: '',
    nextActivityDate: '',
    notes: '',
  });

  // Lost Reason Modal
  const [lostTargetLead, setLostTargetLead] = useState<CrmLead | null>(null);
  const [lostReasonInput, setLostReasonInput] = useState('');

  // Quick Stage Modal
  const [showStageModal, setShowStageModal] = useState(false);
  const [stageForm, setStageForm] = useState({ id: '', name: '', sequence: 5, isWon: false, teamName: '' });

  // Team Modal
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    id: '',
    name: '',
    emailAlias: '',
    leaderName: shortUserName,
    inPipeline: true,
    inQuotations: true,
    accentColor: '#D97706',
  });

  // Activity Type Modal
  const [showActTypeModal, setShowActTypeModal] = useState(false);
  const [actTypeForm, setActTypeForm] = useState({
    id: '',
    name: '',
    defaultSummary: '',
    delayCount: 3,
    delayUnit: 'days' as 'days' | 'weeks' | 'months',
    category: 'Mặc định',
  });

  // Activity Plan Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: '',
    assignedUsers: shortUserName,
    activitiesSummary: 'Gọi điện giới thiệu · Gửi tài liệu báo giá · Demo sản phẩm',
    stepsCount: 3,
  });

  // CRM Tag Modal
  const [showTagModal, setShowTagModal] = useState(false);
  const [tagForm, setTagForm] = useState({ name: '', color: TAG_COLORS[0] });

  // Lost Reason Config Modal
  const [showLostCfgModal, setShowLostCfgModal] = useState(false);
  const [lostCfgName, setLostCfgName] = useState('');

  // Lead Mining Modal
  const [showMiningModal, setShowMiningModal] = useState(false);
  const [miningForm, setMiningForm] = useState({
    leadCount: 3,
    countryName: 'Việt Nam',
    industryName: DEFAULT_INDUSTRIES[0]?.name || 'IT/Truyền thông',
    companySize: '10 - 50 nhân sự',
    autoCreateLeads: true,
  });

  // Quotation Quick Modal
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [quoteForm, setQuoteForm] = useState({
    customerName: '',
    customerPhone: '',
    productId: products[0]?.id || '',
    qty: 1,
    notes: '',
  });

  // Customer Quick Modal
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [custForm, setCustForm] = useState({
    name: '',
    isCompany: true,
    email: '',
    phone: '',
    countryName: 'Việt Nam',
  });

  // CRM Settings (local preferences)
  const [crmSettings, setCrmSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('roar_crm_settings');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      enableLeadsStage: true,
      enableRecurringRevenue: false,
      autoAssignTeam: true,
      emailGateway: 'info@roar1.odoo.com',
      ruleBasedAssignment: false,
      predictiveLeadScoring: true,
      leadMiningCredits: 250,
    };
  });

  const sortedStages = useMemo(
    () => [...stages].sort((a, b) => (a.sequence || 0) - (b.sequence || 0)),
    [stages]
  );

  const pipelineTeams = useMemo(
    () => teams.filter((t) => t.inPipeline),
    [teams]
  );

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3200);
  };

  // Filtered Leads for Pipeline & Forecasts
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (onlyMineFilter && currentTab === 'my_pipeline') {
        const isMine =
          l.ownerId === uid ||
          l.salespersonName.toLowerCase().includes(shortUserName.toLowerCase()) ||
          l.salespersonName.toLowerCase().includes((userDisplayName || '').toLowerCase());
        if (!isMine && !isAdmin) return false;
      }
      if (selectedTeamFilter !== 'all' && l.teamId !== selectedTeamFilter) {
        return false;
      }
      if (q) {
        const hay = `${l.name} ${l.partnerName} ${l.contactName} ${l.email} ${l.salespersonName} ${l.tagNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, onlyMineFilter, currentTab, selectedTeamFilter, searchQuery, uid, shortUserName, userDisplayName, isAdmin]);

  // Open Lead Modal
  const openCreateLead = (presetStageId?: string) => {
    const stageObj =
      sortedStages.find((s) => s.id === presetStageId) || sortedStages[0];
    const defaultTeam = pipelineTeams[0] || teams[0];
    setEditingLead(null);
    setLeadForm({
      name: '',
      partnerName: '',
      contactName: '',
      email: '',
      phone: '',
      expectedRevenue: 0,
      probability: stageObj?.isWon ? 100 : 30,
      stageId: stageObj?.id || 'crm_stage_new',
      teamId: defaultTeam?.id || '',
      salespersonName: shortUserName,
      priority: 1,
      tagNames: '',
      expectedClosing: plusDaysISO(14),
      nextActivityType: '',
      nextActivitySummary: '',
      nextActivityDate: '',
      notes: '',
    });
    setShowLeadModal(true);
  };

  const openEditLead = (lead: CrmLead) => {
    setEditingLead(lead);
    setLeadForm({
      name: lead.name,
      partnerName: lead.partnerName,
      contactName: lead.contactName,
      email: lead.email,
      phone: lead.phone,
      expectedRevenue: lead.expectedRevenue,
      probability: lead.probability,
      stageId: lead.stageId,
      teamId: lead.teamId,
      salespersonName: lead.salespersonName || shortUserName,
      priority: lead.priority || 0,
      tagNames: lead.tagNames || '',
      expectedClosing: lead.expectedClosing || '',
      nextActivityType: lead.nextActivityType || '',
      nextActivitySummary: lead.nextActivitySummary || '',
      nextActivityDate: lead.nextActivityDate || '',
      notes: lead.notes || '',
    });
    setShowLeadModal(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = leadForm.name.trim().slice(0, 160);
    if (!cleanName) return;
    setBusy(true);
    try {
      const stageObj =
        sortedStages.find((s) => s.id === leadForm.stageId) || sortedStages[0];
      const teamObj = teams.find((t) => t.id === leadForm.teamId);
      const docId = editingLead
        ? editingLead.id
        : sanitizeId(`lead_${Date.now()}_${cleanName.slice(0, 16)}`);

      const status: 'open' | 'won' | 'lost' = editingLead
        ? editingLead.status === 'lost'
          ? 'lost'
          : stageObj?.isWon
          ? 'won'
          : 'open'
        : stageObj?.isWon
        ? 'won'
        : 'open';

      const payload = {
        name: cleanName,
        partnerName: leadForm.partnerName.trim().slice(0, 120),
        contactName: leadForm.contactName.trim().slice(0, 120),
        email: leadForm.email.trim().slice(0, 160),
        phone: leadForm.phone.trim().slice(0, 30),
        expectedRevenue: Math.max(0, Number(leadForm.expectedRevenue) || 0),
        probability: Math.min(100, Math.max(0, Number(leadForm.probability) || 0)),
        stageId: stageObj?.id || 'crm_stage_new',
        stageName: (stageObj?.name || 'Mới').slice(0, 80),
        teamId: teamObj?.id || '',
        teamName: (teamObj?.name || '').slice(0, 80),
        salespersonName: (leadForm.salespersonName.trim() || shortUserName).slice(0, 100),
        priority: Math.min(3, Math.max(0, Number(leadForm.priority) || 0)),
        tagNames: leadForm.tagNames.trim().slice(0, 240),
        expectedClosing: leadForm.expectedClosing.trim().slice(0, 20),
        nextActivityType: leadForm.nextActivityType.trim().slice(0, 60),
        nextActivitySummary: leadForm.nextActivitySummary.trim().slice(0, 160),
        nextActivityDate: leadForm.nextActivityDate.trim().slice(0, 20),
        status,
        lostReason: editingLead?.lostReason || '',
        source: editingLead?.source || 'Thủ công',
        notes: leadForm.notes.trim().slice(0, 500),
        scope: 'company' as const,
      };

      if (editingLead) {
        await updateDoc(doc(db, 'crmLeads', docId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify(`Đã cập nhật cơ hội "${cleanName}".`);
      } else {
        await setDoc(doc(db, 'crmLeads', docId), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Đã tạo cơ hội "${cleanName}".`);
      }
      setShowLeadModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmLeads');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveLeadStage = async (lead: CrmLead, targetStage: CrmStage) => {
    try {
      await updateDoc(doc(db, 'crmLeads', lead.id), {
        stageId: targetStage.id,
        stageName: targetStage.name.slice(0, 80),
        status: targetStage.isWon ? 'won' : 'open',
        lostReason: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `crmLeads/${lead.id}`);
    }
  };

  const handleCyclePriority = async (lead: CrmLead, stars: number) => {
    const nextStars = lead.priority === stars ? 0 : stars;
    try {
      await updateDoc(doc(db, 'crmLeads', lead.id), {
        priority: nextStars,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `crmLeads/${lead.id}`);
    }
  };

  const handleMarkWon = async (lead: CrmLead) => {
    const wonStage = sortedStages.find((s) => s.isWon) || sortedStages[sortedStages.length - 1];
    try {
      await updateDoc(doc(db, 'crmLeads', lead.id), {
        stageId: wonStage?.id || lead.stageId,
        stageName: (wonStage?.name || 'Đạt').slice(0, 80),
        status: 'won',
        probability: 100,
        lostReason: '',
        updatedAt: serverTimestamp(),
      });
      setShowLeadModal(false);
      notify(`Chúc mừng! Đã chốt thành công "${lead.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `crmLeads/${lead.id}`);
    }
  };

  const handleConfirmLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostTargetLead) return;
    try {
      await updateDoc(doc(db, 'crmLeads', lostTargetLead.id), {
        status: 'lost',
        probability: 0,
        lostReason: (lostReasonInput.trim() || 'Không phù hợp').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      setLostTargetLead(null);
      setShowLeadModal(false);
      notify(`Đã đánh dấu mất cơ hội "${lostTargetLead.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `crmLeads/${lostTargetLead.id}`);
    }
  };

  const handleCompleteActivity = async (lead: CrmLead) => {
    try {
      const logId = sanitizeId(`actlog_${Date.now()}_${lead.id.slice(0, 12)}`);
      const actType = (lead.nextActivityType || 'Gọi').slice(0, 60);
      const summary = (lead.nextActivitySummary || `Hoàn tất ${actType}`).slice(0, 160);
      const monthStr = todayISO().slice(0, 7);

      const batch = writeBatch(db);
      batch.update(doc(db, 'crmLeads', lead.id), {
        nextActivityType: '',
        nextActivitySummary: '',
        nextActivityDate: '',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'crmActivityLogs', logId), {
        leadId: lead.id,
        leadName: lead.name.slice(0, 160),
        activityType: actType,
        summary,
        completedBy: shortUserName.slice(0, 100),
        completedMonth: monthStr,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      notify(`Đã hoàn tất hoạt động "${actType}" trên "${lead.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmActivityLogs');
    }
  };

  const handleCreateQuotationFromLead = async (lead: CrmLead) => {
    try {
      const ordId = sanitizeId(`so_crm_${Date.now()}`);
      const ordNum = `S${String(salesOrders.length + 1).padStart(4, '0')}`;
      const prod = products[0];
      const amount = Math.max(0, lead.expectedRevenue || prod?.salePrice || 15000000);
      await setDoc(doc(db, 'salesOrders', ordId), {
        orderNumber: ordNum,
        customerName: (lead.partnerName || lead.contactName || lead.name).slice(0, 120),
        customerPhone: (lead.phone || '').slice(0, 30),
        salespersonName: (lead.salespersonName || shortUserName).slice(0, 80),
        orderDate: todayISO(),
        status: 'quotation',
        items: [
          {
            productId: prod?.id || 'crm_service',
            productName: (lead.name || prod?.name || 'Gói giải pháp ROAR').slice(0, 120),
            qty: 1,
            unitPrice: amount,
            subtotal: amount,
          },
        ],
        subtotal: amount,
        taxRate: 8,
        taxAmount: Math.round(amount * 0.08),
        totalAmount: Math.round(amount * 1.08),
        invoiceStatus: 'nothing',
        deliveryStatus: 'pending',
        notes: `Tạo từ cơ hội CRM: ${lead.name}`.slice(0, 500),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowLeadModal(false);
      notify(`Đã tạo báo giá ${ordNum} từ cơ hội "${lead.name}".`);
      onSelectTab('my_quotations');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'salesOrders');
    }
  };

  const handleGenerateSampleOpportunities = async () => {
    setShowGenerateMenu(false);
    setBusy(true);
    try {
      const defaultTeam = pipelineTeams[0] || teams[0];
      const stageMap = [
        sortedStages[0] || { id: 'crm_stage_new', name: 'Mới', isWon: false },
        sortedStages[1] || sortedStages[0] || { id: 'crm_stage_qualified', name: 'Đủ điều kiện', isWon: false },
        sortedStages[2] || sortedStages[0] || { id: 'crm_stage_proposal', name: 'Đề xuất', isWon: false },
        sortedStages[3] || sortedStages[0] || { id: 'crm_stage_won', name: 'Đạt', isWon: true },
      ];
      const sampleItems = [
        {
          name: 'Cung cấp máy pha & hạt cà phê ROAR 2027',
          partnerName: 'ROAR',
          contactName: 'Ernest Reed',
          email: 'roarcoffee.vn@gmail.com',
          phone: '0903 812 455',
          expectedRevenue: 95000000,
          probability: 45,
          stage: stageMap[0],
          priority: 2,
          tagNames: 'Doanh nghiệp, Cà phê',
          expectedClosing: plusDaysISO(12),
          nextActivityType: 'Gọi',
          nextActivitySummary: 'Gọi xác nhận nhu cầu thiết bị quầy bar',
          nextActivityDate: plusDaysISO(2),
          status: 'open' as const,
        },
        {
          name: 'Gói cung ứng nguyên liệu chuỗi Lunch Supplier',
          partnerName: 'Lunch Supplier',
          contactName: 'Nguyễn Thảo Vy',
          email: 'supply@lunch.vn',
          phone: '0918 224 900',
          expectedRevenue: 145000000,
          probability: 65,
          stage: stageMap[1],
          priority: 3,
          tagNames: 'Hợp đồng năm',
          expectedClosing: plusDaysISO(28),
          nextActivityType: 'Email',
          nextActivitySummary: 'Gửi bảng giá sỉ quý 1/2027',
          nextActivityDate: plusDaysISO(1),
          status: 'open' as const,
        },
        {
          name: 'Triển khai hệ thống POS & Kho đa chi nhánh',
          partnerName: 'Công ty CP Công nghệ Minh Khang',
          contactName: 'Lê Hoàng Nam',
          email: 'nam.le@minhkhang.vn',
          phone: '0987 551 312',
          expectedRevenue: 189000000,
          probability: 80,
          stage: stageMap[2],
          priority: 2,
          tagNames: 'ERP, Tư vấn',
          expectedClosing: plusDaysISO(45),
          nextActivityType: 'Cuộc họp',
          nextActivitySummary: 'Trình bày đề xuất kỹ thuật & SLA',
          nextActivityDate: plusDaysISO(3),
          status: 'open' as const,
        },
        {
          name: 'Nâng cấp gói dịch vụ khách hàng thân thiết',
          partnerName: 'Tập đoàn Bán lẻ Phương Nam',
          contactName: 'Phạm Quốc Bảo',
          email: 'bao.pham@phuongnam.vn',
          phone: '0938 661 404',
          expectedRevenue: 124000000,
          probability: 100,
          stage: stageMap[3],
          priority: 3,
          tagNames: 'VIP',
          expectedClosing: todayISO(),
          nextActivityType: '',
          nextActivitySummary: '',
          nextActivityDate: '',
          status: stageMap[3].isWon ? ('won' as const) : ('open' as const),
        },
      ];

      const batch = writeBatch(db);
      sampleItems.forEach((item, idx) => {
        const docId = sanitizeId(`lead_gen_${Date.now()}_${idx}`);
        batch.set(doc(db, 'crmLeads', docId), {
          name: item.name,
          partnerName: item.partnerName,
          contactName: item.contactName,
          email: item.email,
          phone: item.phone,
          expectedRevenue: item.expectedRevenue,
          probability: item.probability,
          stageId: item.stage.id,
          stageName: item.stage.name,
          teamId: defaultTeam?.id || '',
          teamName: defaultTeam?.name || 'Bán hàng',
          salespersonName: shortUserName,
          priority: item.priority,
          tagNames: item.tagNames,
          expectedClosing: item.expectedClosing,
          nextActivityType: item.nextActivityType,
          nextActivitySummary: item.nextActivitySummary,
          nextActivityDate: item.nextActivityDate,
          status: item.status,
          lostReason: '',
          source: 'Generate',
          notes: 'Cơ hội tạo nhanh từ trợ lý Generate CRM.',
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      notify('Đã tạo 4 cơ hội mẫu vào Quy trình bán hàng.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmLeads');
    } finally {
      setBusy(false);
    }
  };

  // Export CSV helper
  const handleExportCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const blob = new Blob(['\ufeff' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // CRUD for Configuration views
  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = stageForm.name.trim().slice(0, 80);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = stageForm.id || sanitizeId(`crm_stage_${Date.now()}_${cleanName.slice(0, 12)}`);
      const payload = {
        name: cleanName,
        sequence: Math.min(100, Math.max(0, Number(stageForm.sequence) || 1)),
        isWon: Boolean(stageForm.isWon),
        teamName: stageForm.teamName.trim().slice(0, 80),
        scope: 'company' as const,
      };
      if (stageForm.id) {
        await updateDoc(doc(db, 'crmStages', id), { ...payload, updatedAt: serverTimestamp() });
      } else {
        await setDoc(doc(db, 'crmStages', id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowStageModal(false);
      notify(`Đã lưu giai đoạn "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmStages');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = teamForm.name.trim().slice(0, 80);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = teamForm.id || sanitizeId(`crm_team_${Date.now()}_${cleanName.slice(0, 12)}`);
      const payload = {
        name: cleanName,
        emailAlias: teamForm.emailAlias.trim().slice(0, 160),
        leaderName: teamForm.leaderName.trim().slice(0, 100),
        inPipeline: Boolean(teamForm.inPipeline),
        inQuotations: Boolean(teamForm.inQuotations),
        accentColor: teamForm.accentColor || '#D97706',
        scope: 'company' as const,
      };
      if (teamForm.id) {
        await updateDoc(doc(db, 'crmTeams', id), { ...payload, updatedAt: serverTimestamp() });
      } else {
        await setDoc(doc(db, 'crmTeams', id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowTeamModal(false);
      notify(`Đã lưu bộ phận sales "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmTeams');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveActivityType = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = actTypeForm.name.trim().slice(0, 80);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = actTypeForm.id || sanitizeId(`crm_act_${Date.now()}_${cleanName.slice(0, 12)}`);
      const payload = {
        name: cleanName,
        defaultSummary: (actTypeForm.defaultSummary.trim() || cleanName).slice(0, 160),
        delayCount: Math.min(365, Math.max(0, Number(actTypeForm.delayCount) || 0)),
        delayUnit: actTypeForm.delayUnit,
        category: actTypeForm.category.trim().slice(0, 60) || 'Mặc định',
        scope: 'company' as const,
      };
      if (actTypeForm.id) {
        await updateDoc(doc(db, 'crmActivityTypes', id), { ...payload, updatedAt: serverTimestamp() });
      } else {
        await setDoc(doc(db, 'crmActivityTypes', id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowActTypeModal(false);
      notify(`Đã lưu loại hoạt động "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmActivityTypes');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = planForm.name.trim().slice(0, 100);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = sanitizeId(`crm_plan_${Date.now()}_${cleanName.slice(0, 12)}`);
      await setDoc(doc(db, 'crmActivityPlans', id), {
        name: cleanName,
        assignedUsers: planForm.assignedUsers.trim().slice(0, 160) || shortUserName,
        activitiesSummary: planForm.activitiesSummary.trim().slice(0, 300),
        stepsCount: Math.min(50, Math.max(0, Number(planForm.stepsCount) || 1)),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowPlanModal(false);
      setPlanForm({ name: '', assignedUsers: shortUserName, activitiesSummary: '', stepsCount: 2 });
      notify(`Đã tạo kế hoạch hoạt động "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmActivityPlans');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tagForm.name.trim().slice(0, 60);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = sanitizeId(`crm_tag_${Date.now()}_${cleanName.slice(0, 12)}`);
      await setDoc(doc(db, 'crmTags', id), {
        name: cleanName,
        color: tagForm.color || TAG_COLORS[0],
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowTagModal(false);
      setTagForm({ name: '', color: TAG_COLORS[0] });
      notify(`Đã tạo thẻ CRM "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmTags');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLostCfg = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = lostCfgName.trim().slice(0, 120);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = sanitizeId(`crm_lost_${Date.now()}_${cleanName.slice(0, 12)}`);
      await setDoc(doc(db, 'crmLostReasons', id), {
        name: cleanName,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowLostCfgModal(false);
      setLostCfgName('');
      notify(`Đã thêm lý do mất "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmLostReasons');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMiningRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const count = Math.min(20, Math.max(1, Number(miningForm.leadCount) || 3));
      const reqId = sanitizeId(`crm_mine_${Date.now()}`);
      const code = `LM/${new Date().getFullYear()}/${String(miningRequests.length + 1).padStart(3, '0')}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'crmLeadMiningRequests', reqId), {
        requestCode: code,
        leadCount: count,
        countryName: miningForm.countryName.trim().slice(0, 80) || 'Việt Nam',
        industryName: miningForm.industryName.trim().slice(0, 120),
        companySize: miningForm.companySize.trim().slice(0, 60),
        status: miningForm.autoCreateLeads ? 'done' : 'draft',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (miningForm.autoCreateLeads) {
        const firstStage = sortedStages[0] || { id: 'crm_stage_new', name: 'Mới' };
        const defaultTeam = pipelineTeams[0] || teams[0];
        for (let i = 0; i < Math.min(count, 5); i++) {
          const leadId = sanitizeId(`lead_mine_${Date.now()}_${i}`);
          batch.set(doc(db, 'crmLeads', leadId), {
            name: `[${miningForm.industryName}] Khách hàng tiềm năng #${miningRequests.length * 5 + i + 1}`,
            partnerName: `${miningForm.industryName} Partner ${i + 1}`,
            contactName: 'Phòng Mua hàng',
            email: `contact${i + 1}@partner.vn`,
            phone: '',
            expectedRevenue: (i + 2) * 25000000,
            probability: 25,
            stageId: firstStage.id,
            stageName: firstStage.name,
            teamId: defaultTeam?.id || '',
            teamName: defaultTeam?.name || 'Bán hàng',
            salespersonName: shortUserName,
            priority: 1,
            tagNames: miningForm.industryName.slice(0, 40),
            expectedClosing: plusDaysISO(21),
            nextActivityType: 'Email',
            nextActivitySummary: 'Gửi hồ sơ năng lực công ty',
            nextActivityDate: plusDaysISO(2),
            status: 'open',
            lostReason: '',
            source: 'Khai thác lead',
            notes: `Sinh từ yêu cầu ${code} (${miningForm.countryName} · ${miningForm.companySize})`.slice(0, 500),
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      setShowMiningModal(false);
      notify(`Đã tạo yêu cầu khai thác lead ${code}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'crmLeadMiningRequests');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuickQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = quoteForm.customerName.trim().slice(0, 120);
    if (!cust) return;
    setBusy(true);
    try {
      const prod = products.find((p) => p.id === quoteForm.productId) || products[0];
      const qty = Math.max(1, Number(quoteForm.qty) || 1);
      const unitPrice = prod?.salePrice || 12000000;
      const subtotal = unitPrice * qty;
      const ordId = sanitizeId(`so_crm_${Date.now()}`);
      const ordNum = `S${String(salesOrders.length + 1).padStart(4, '0')}`;
      await setDoc(doc(db, 'salesOrders', ordId), {
        orderNumber: ordNum,
        customerName: cust,
        customerPhone: quoteForm.customerPhone.trim().slice(0, 30),
        salespersonName: shortUserName,
        orderDate: todayISO(),
        status: 'quotation',
        items: [
          {
            productId: prod?.id || 'crm_item',
            productName: (prod?.name || 'Dịch vụ / Sản phẩm ROAR').slice(0, 120),
            qty,
            unitPrice,
            subtotal,
          },
        ],
        subtotal,
        taxRate: 8,
        taxAmount: Math.round(subtotal * 0.08),
        totalAmount: Math.round(subtotal * 1.08),
        invoiceStatus: 'nothing',
        deliveryStatus: 'pending',
        notes: quoteForm.notes.trim().slice(0, 500),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowQuotationModal(false);
      setQuoteForm({ customerName: '', customerPhone: '', productId: products[0]?.id || '', qty: 1, notes: '' });
      notify(`Đã tạo báo giá ${ordNum}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'salesOrders');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = custForm.name.trim().slice(0, 120);
    if (!cleanName) return;
    setBusy(true);
    try {
      const id = sanitizeId(`contact_crm_${Date.now()}_${cleanName.slice(0, 12)}`);
      await setDoc(doc(db, 'contacts', id), {
        name: cleanName,
        isCompany: Boolean(custForm.isCompany),
        parentCompany: '',
        jobTitle: '',
        email: custForm.email.trim().slice(0, 160),
        phone: custForm.phone.trim().slice(0, 30),
        mobile: '',
        website: '',
        vat: '',
        street: '',
        city: '',
        stateName: '',
        zip: '',
        countryName: custForm.countryName.trim().slice(0, 80) || 'Việt Nam',
        industryName: '',
        tagNames: '',
        activitySummary: 'Chưa có hoạt động nào',
        notes: '',
        avatarColor: TAG_COLORS[contacts.length % TAG_COLORS.length],
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowCustomerModal(false);
      setCustForm({ name: '', isCompany: true, email: '', phone: '', countryName: 'Việt Nam' });
      notify(`Đã thêm khách hàng "${cleanName}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'contacts');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = () => {
    try {
      localStorage.setItem('roar_crm_settings', JSON.stringify(crmSettings));
    } catch {
      // ignore
    }
    notify('Đã lưu cấu hình CRM.');
  };

  // Reusable Odoo Empty State Overlay
  const OdooEmptyOverlay = ({
    title,
    subtitle,
    emailHint,
  }: {
    title: string;
    subtitle?: string;
    emailHint?: boolean;
  }) => (
    <div className="pointer-events-none flex flex-col items-center justify-center text-center px-6 py-12 select-none">
      <div className="w-20 h-20 mb-4 relative flex items-center justify-center">
        <div className="w-16 h-16 rounded-full bg-[#714B67]/85 flex items-center justify-center">
          <div className="w-11 h-14 bg-white border border-slate-300 rounded-sm shadow-sm flex flex-col items-center justify-center px-1.5 relative -top-1">
            <div className="flex gap-2 mb-1.5 mt-1">
              <span className="w-1 h-1 rounded-full bg-slate-500" />
              <span className="w-1 h-1 rounded-full bg-slate-500" />
            </div>
            <div className="w-4 h-1.5 border-b-2 border-slate-400 rounded-b-full mb-2" />
            <div className="w-full space-y-1">
              <div className="h-1 bg-slate-200 rounded w-full" />
              <div className="h-1 bg-slate-200 rounded w-4/5" />
              <div className="h-1 bg-slate-200 rounded w-3/5" />
            </div>
          </div>
        </div>
      </div>
      <h3 className="text-sm sm:text-base font-bold text-slate-900 max-w-lg">{title}</h3>
      {emailHint ? (
        <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-xl">
          Sử dụng nút <span className="italic">Mới</span> hoặc gửi một email tới{' '}
          <span className="font-semibold text-teal-700">{crmSettings.emailGateway}</span> để kiểm thử cổng email.
        </p>
      ) : subtitle ? (
        <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-xl">{subtitle}</p>
      ) : null}
    </div>
  );

  // Computed derived datasets for sub-views
  const myActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (!l.nextActivityType && !l.nextActivitySummary) return false;
      if (onlyMyActivitiesChip && !isAdmin && l.ownerId !== uid && !l.salespersonName.toLowerCase().includes(shortUserName.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${l.name} ${l.contactName} ${l.email} ${l.nextActivitySummary} ${l.stageName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, onlyMyActivitiesChip, isAdmin, uid, shortUserName, searchQuery]);

  const myQuotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return salesOrders.filter((o) => {
      if (filterMyQuotationsChip && o.status !== 'quotation') return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.salespersonName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [salesOrders, filterMyQuotationsChip, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.email} ${c.phone} ${c.countryName}`.toLowerCase().includes(q);
    });
  }, [contacts, searchQuery]);

  // Chart data helper for Reports
  const reportStats = useMemo(() => {
    if (currentTab === 'report_activities') {
      const counts = new Map<string, number>();
      activityLogs.forEach((log) => {
        const k = log.activityType || 'Khác';
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      const rows = Array.from(counts.entries()).map(([label, value]) => ({ label, value, revenue: value }));
      return rows.sort((a, b) => (chartSortDir === 'desc' ? b.value - a.value : a.value - b.value));
    }

    if (currentTab === 'report_leads') {
      const map = new Map<string, { value: number; revenue: number }>();
      leads.forEach((l) => {
        const mKey = l.expectedClosing ? formatMonthLabel(getMonthKey(l.expectedClosing)) : 'tháng 12 2026';
        const cur = map.get(mKey) || { value: 0, revenue: 0 };
        cur.value += 1;
        cur.revenue += l.expectedRevenue || 0;
        map.set(mKey, cur);
      });
      const rows = Array.from(map.entries()).map(([label, d]) => ({ label, ...d }));
      return rows.sort((a, b) => (chartSortDir === 'desc' ? b.value - a.value : a.value - b.value));
    }

    // Pipeline / Forecast
    const rows = sortedStages.map((s) => {
      const stLeads = filteredLeads.filter((l) => l.stageId === s.id);
      return {
        label: s.name,
        value: stLeads.length,
        revenue: stLeads.reduce((acc, item) => acc + (item.expectedRevenue || 0), 0),
      };
    });
    return rows.sort((a, b) =>
      chartSortDir === 'desc'
        ? (chartMetric === 'revenue' ? b.revenue - a.revenue : b.value - a.value)
        : (chartMetric === 'revenue' ? a.revenue - b.revenue : a.value - b.value)
    );
  }, [currentTab, activityLogs, leads, sortedStages, filteredLeads, chartSortDir, chartMetric]);

  const renderChartCanvas = (emptyTitle: string, emptySubtitle: string) => {
    const hasValues = reportStats.some((r) => (chartMetric === 'revenue' ? r.revenue > 0 : r.value > 0));
    const maxVal = Math.max(
      1,
      ...reportStats.map((r) => (chartMetric === 'revenue' ? r.revenue : r.value))
    );

    return (
      <div className="bg-white border-t border-slate-200 flex-1 min-h-[480px] flex flex-col">
        {/* Sub-toolbar matching Odoo Reporting */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMetricMenu((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
              >
                <span>{chartMetric === 'count' ? 'Số tập dữ liệu' : 'Doanh thu dự kiến'}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showMetricMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowMetricMenu(false)} />
                  <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setChartMetric('count');
                        setShowMetricMenu(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer ${chartMetric === 'count' ? 'font-bold text-[#714B67]' : 'text-slate-700'}`}
                    >
                      Số tập dữ liệu
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChartMetric('revenue');
                        setShowMetricMenu(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer ${chartMetric === 'revenue' ? 'font-bold text-[#714B67]' : 'text-slate-700'}`}
                    >
                      Doanh thu dự kiến
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                handleExportCsv(
                  `crm_${currentTab}.csv`,
                  ['Nhóm', 'Số lượng', 'Doanh thu dự kiến'],
                  reportStats.map((r) => [r.label, r.value, r.revenue])
                );
                notify('Đã xuất dữ liệu báo cáo ra bảng tính CSV.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Bảng tính</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <button
                type="button"
                onClick={() => setAllDatesChart((p) => !p)}
                className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${allDatesChart ? 'bg-emerald-600' : 'bg-slate-300'}`}
              >
                <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${allDatesChart ? 'left-4.5' : 'left-0.5'}`} />
              </button>
              <span>All dates</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <button
                type="button"
                onClick={() => setStackedChart((p) => !p)}
                className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${stackedChart ? 'bg-emerald-600' : 'bg-slate-300'}`}
              >
                <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${stackedChart ? 'left-4.5' : 'left-0.5'}`} />
              </button>
              <span>Chồng</span>
            </label>

            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setChartSortDir('desc')}
                className={`p-1.5 cursor-pointer ${chartSortDir === 'desc' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
                title="Giảm dần"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartSortDir('asc')}
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${chartSortDir === 'asc' ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
                title="Tăng dần"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`p-1.5 cursor-pointer ${chartType === 'bar' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
                title="Biểu đồ cột"
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${chartType === 'line' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
                title="Biểu đồ đường"
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('pie')}
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${chartType === 'pie' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
                title="Biểu đồ tròn"
              >
                <PieChart className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Chart Area */}
        <div className="relative flex-1 p-6 flex items-center justify-center">
          {!hasValues ? (
            <OdooEmptyOverlay title={emptyTitle} subtitle={emptySubtitle} />
          ) : chartType === 'pie' ? (
            <div className="w-full max-w-2xl flex flex-col sm:flex-row items-center justify-center gap-8">
              <div className="w-56 h-56 rounded-full border border-slate-200 relative overflow-hidden flex items-center justify-center bg-slate-50">
                <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                  {(() => {
                    const total = reportStats.reduce((a, b) => a + (chartMetric === 'revenue' ? b.revenue : b.value), 0) || 1;
                    let offset = 0;
                    return reportStats.map((r, i) => {
                      const val = chartMetric === 'revenue' ? r.revenue : r.value;
                      const pct = (val / total) * 100;
                      const el = (
                        <circle
                          key={r.label}
                          cx="18"
                          cy="18"
                          r="15.915"
                          fill="transparent"
                          stroke={STAGE_BAR_COLORS[i % STAGE_BAR_COLORS.length]}
                          strokeWidth="6"
                          strokeDasharray={`${pct} ${100 - pct}`}
                          strokeDashoffset={-offset}
                        />
                      );
                      offset += pct;
                      return el;
                    });
                  })()}
                </svg>
              </div>
              <div className="space-y-2 min-w-[200px]">
                {reportStats.map((r, i) => (
                  <div key={r.label} className="flex items-center justify-between gap-4 text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-700">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: STAGE_BAR_COLORS[i % STAGE_BAR_COLORS.length] }}
                      />
                      <span>{r.label}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {chartMetric === 'revenue' ? formatVND(r.revenue) : r.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="w-full max-w-4xl h-80 flex items-end gap-6 border-b border-l border-slate-200 px-6 pt-6 pb-2">
              {reportStats.map((r, i) => {
                const raw = chartMetric === 'revenue' ? r.revenue : r.value;
                const pct = Math.max(4, Math.round((raw / maxVal) * 100));
                return (
                  <div key={r.label} className="flex-1 h-full flex flex-col items-center justify-end gap-2">
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700">
                      {chartMetric === 'revenue' ? formatCompactMoney(raw) : raw}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className="w-full max-w-[76px] rounded-t-md transition-all"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: STAGE_BAR_COLORS[i % STAGE_BAR_COLORS.length],
                          opacity: chartType === 'line' ? 0.35 : 0.88,
                          borderTop: chartType === 'line' ? `3px solid ${STAGE_BAR_COLORS[i % STAGE_BAR_COLORS.length]}` : 'none',
                        }}
                      />
                    </div>
                    <span className="text-xs text-slate-600 font-medium truncate max-w-full">{r.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // =========================================================================
  // SUB-VIEW ROUTING
  // =========================================================================
  const renderCurrentView = () => {
    // 1. QUY TRÌNH CỦA TÔI (my_pipeline)
    if (currentTab === 'my_pipeline') {
      const activeTeamObj = teams.find((t) => t.id === selectedTeamFilter);
      const hasLeads = filteredLeads.length > 0;

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Control Bar matching image_36821c44.png */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateLead()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md transition-colors cursor-pointer"
            >
              Mới
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowGenerateMenu((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              >
                <span>Generate</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showGenerateMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowGenerateMenu(false)} />
                  <div className="absolute left-0 mt-1 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGenerateSampleOpportunities}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Tạo 4 cơ hội mẫu nhanh
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowGenerateMenu(false);
                        setShowMiningModal(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Khai thác lead theo ngành
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowTeamMenu((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <span>{activeTeamObj ? activeTeamObj.name : 'All Teams'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>
              {showTeamMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowTeamMenu(false)} />
                  <div className="absolute left-0 mt-1 w-52 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeamFilter('all');
                        setShowTeamMenu(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs hover:bg-slate-50 cursor-pointer ${selectedTeamFilter === 'all' ? 'font-bold text-[#714B67]' : 'text-slate-700'}`}
                    >
                      All Teams
                    </button>
                    {teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTeamFilter(t.id);
                          setShowTeamMenu(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs hover:bg-slate-50 cursor-pointer ${selectedTeamFilter === t.id ? 'font-bold text-[#714B67]' : 'text-slate-700'}`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDotsMenu((p) => !p)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                title="Tùy chọn"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {showDotsMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowDotsMenu(false)} />
                  <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDotsMenu(false);
                        handleExportCsv(
                          'crm_pipeline.csv',
                          ['Cơ hội', 'Khách hàng', 'Email', 'Doanh thu dự kiến', 'Giai đoạn', 'Trạng thái'],
                          filteredLeads.map((l) => [l.name, l.partnerName, l.email, l.expectedRevenue, l.stageName, l.status])
                        );
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Xuất CSV quy trình</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDotsMenu(false);
                        setShowStageModal(true);
                        setStageForm({ id: '', name: '', sequence: sortedStages.length + 1, isWon: false, teamName: '' });
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm giai đoạn mới</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Search Bar with My Opportunities chip */}
          <div className="flex-1 max-w-md min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 border border-teal-600/40 rounded-lg bg-white focus-within:border-teal-600">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {onlyMineFilter ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded shrink-0">
                  <Filter className="w-3 h-3 text-[#714B67]" />
                  <span>My Opportunities</span>
                  <button
                    type="button"
                    onClick={() => setOnlyMineFilter(false)}
                    className="hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setOnlyMineFilter(true)}
                  className="text-[11px] text-teal-700 hover:underline px-1 shrink-0 cursor-pointer"
                >
                  + My Opportunities
                </button>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800 min-w-[80px]"
              />
            </div>
          </div>

          {/* 7-View Switcher matching image_36821c44.png */}
          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white shrink-0">
            {(
              [
                { id: 'kanban', Icon: LayoutGrid, label: 'Kanban' },
                { id: 'list', Icon: ListIcon, label: 'Danh sách' },
                { id: 'calendar', Icon: CalendarIcon, label: 'Lịch' },
                { id: 'pivot', Icon: Table2, label: 'Pivot' },
                { id: 'graph', Icon: BarChart3, label: 'Biểu đồ' },
                { id: 'map', Icon: MapPin, label: 'Bản đồ' },
                { id: 'activity', Icon: Clock, label: 'Hoạt động' },
              ] as const
            ).map(({ id, Icon, label }, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => setPipelineView(id)}
                title={label}
                className={`p-1.5 cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  pipelineView === id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        {/* Pipeline Body */}
        {pipelineView === 'kanban' ? (
          <div className="relative flex-1 overflow-x-auto bg-slate-50/40 p-4">
            <div className="flex items-start gap-4 min-w-max min-h-[540px]">
              {sortedStages.map((stage) => {
                const colLeads = filteredLeads.filter((l) => l.stageId === stage.id);
                const colRev = colLeads.reduce((acc, item) => acc + (item.expectedRevenue || 0), 0);
                const openCount = colLeads.filter((l) => l.status === 'open').length;
                const wonCount = colLeads.filter((l) => l.status === 'won').length;
                const lostCount = colLeads.filter((l) => l.status === 'lost').length;
                const total = Math.max(1, colLeads.length);

                return (
                  <div key={stage.id} className="w-[290px] shrink-0 flex flex-col">
                    {/* Stage Header */}
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-sm font-bold text-slate-800 truncate">{stage.name}</h3>
                      <button
                        type="button"
                        onClick={() => openCreateLead(stage.id)}
                        title={`Thêm cơ hội vào ${stage.name}`}
                        className="w-6 h-6 rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:border-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Stage Progress Bar + Total */}
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex-1 h-2 bg-slate-200/80 rounded-sm overflow-hidden flex">
                        {colLeads.length > 0 && (
                          <>
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${(wonCount / total) * 100}%` }}
                            />
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${(openCount / total) * 100}%` }}
                            />
                            <div
                              className="h-full bg-rose-400"
                              style={{ width: `${(lostCount / total) * 100}%` }}
                            />
                          </>
                        )}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {colLeads.length}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 min-w-[36px] text-right">
                        {formatCompactMoney(colRev)}
                      </span>
                    </div>

                    {/* Cards */}
                    <div className="space-y-2.5">
                      {colLeads.map((lead) => {
                        const initials = (lead.salespersonName || shortUserName).charAt(0).toUpperCase();
                        return (
                          <div
                            key={lead.id}
                            onClick={() => openEditLead(lead)}
                            className="bg-white border border-slate-200 rounded-md p-3 hover:border-slate-300 transition-colors cursor-pointer relative overflow-hidden"
                          >
                            {lead.status === 'lost' && (
                              <span className="absolute top-1.5 right-2 text-[10px] font-bold text-rose-600">
                                MẤT
                              </span>
                            )}
                            {lead.status === 'won' && (
                              <span className="absolute top-1.5 right-2 text-[10px] font-bold text-emerald-600">
                                ĐẠT
                              </span>
                            )}

                            <p className="text-xs font-bold text-slate-900 pr-8 truncate">
                              {lead.name}
                            </p>
                            <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                              {formatVND(lead.expectedRevenue)}
                            </p>
                            {(lead.partnerName || lead.contactName) && (
                              <p className="text-[11px] text-slate-500 mt-1 truncate">
                                {lead.partnerName || lead.contactName}
                              </p>
                            )}

                            {lead.tagNames && (
                              <p className="text-[11px] text-[#714B67] mt-1 truncate">
                                {lead.tagNames.split(',').map((t) => t.trim()).filter(Boolean).join(' · ')}
                              </p>
                            )}

                            <div
                              className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3].map((starIdx) => (
                                  <button
                                    key={starIdx}
                                    type="button"
                                    onClick={() => handleCyclePriority(lead, starIdx)}
                                    className="cursor-pointer p-0.5"
                                    title={`Ưu tiên ${starIdx} sao`}
                                  >
                                    <Star
                                      className={`w-3.5 h-3.5 ${
                                        (lead.priority || 0) >= starIdx
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    lead.nextActivityType
                                      ? handleCompleteActivity(lead)
                                      : openEditLead(lead)
                                  }
                                  className="ml-1.5 text-slate-400 hover:text-teal-700 cursor-pointer"
                                  title={
                                    lead.nextActivityType
                                      ? `${lead.nextActivityType}: ${lead.nextActivitySummary} (Nhấp để hoàn tất)`
                                      : 'Lên lịch hoạt động'
                                  }
                                >
                                  <Clock
                                    className={`w-3.5 h-3.5 ${
                                      lead.nextActivityType ? 'text-emerald-600' : 'text-slate-400'
                                    }`}
                                  />
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {sortedStages.length > 1 && (
                                  <select
                                    value={lead.stageId}
                                    onChange={(e) => {
                                      const st = sortedStages.find((x) => x.id === e.target.value);
                                      if (st) handleMoveLeadStage(lead, st);
                                    }}
                                    className="text-[10px] border border-slate-200 rounded px-1 py-0.5 text-slate-600 bg-slate-50 cursor-pointer"
                                  >
                                    {sortedStages.map((st) => (
                                      <option key={st.id} value={st.id}>
                                        {st.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <span className="w-5 h-5 rounded bg-[#714B67] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                  {initials}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Add Stage Quick Button matching >> in image_36821c44.png */}
              <button
                type="button"
                onClick={() => {
                  setStageForm({ id: '', name: '', sequence: sortedStages.length + 1, isWon: false, teamName: '' });
                  setShowStageModal(true);
                }}
                title="Thêm giai đoạn mới"
                className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-md cursor-pointer mt-0.5"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>

            {!hasLeads && (
              <div className="absolute inset-x-0 top-28 flex justify-center pointer-events-none">
                <OdooEmptyOverlay
                  title="Tạo cơ hội để bắt đầu làm quen với quy trình quản lý khách hàng."
                  emailHint
                />
              </div>
            )}
          </div>
        ) : pipelineView === 'list' ? (
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                  <th className="py-2.5 px-4">Cơ hội</th>
                  <th className="py-2.5 px-4">Khách hàng</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Điện thoại</th>
                  <th className="py-2.5 px-4 text-right">Doanh thu dự kiến</th>
                  <th className="py-2.5 px-4">Giai đoạn</th>
                  <th className="py-2.5 px-4">Hoạt động</th>
                  <th className="py-2.5 px-4">Nhân viên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLeads.map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => openEditLead(l)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{l.name}</td>
                    <td className="py-2.5 px-4 text-slate-700">{l.partnerName || l.contactName || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{l.email || '—'}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{l.phone || '—'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatVND(l.expectedRevenue)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{l.stageName}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {l.nextActivityType ? `${l.nextActivityType} (${l.nextActivityDate || 'Hôm nay'})` : 'Chưa lên lịch'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{l.salespersonName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!hasLeads && (
              <OdooEmptyOverlay
                title="Tạo cơ hội để bắt đầu làm quen với quy trình quản lý khách hàng."
                emailHint
              />
            )}
          </div>
        ) : pipelineView === 'calendar' ? (
          <div className="p-6 flex-1 bg-slate-50/40">
            <div className="max-w-5xl mx-auto bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Lịch dự kiến chốt & Hoạt động cơ hội</h3>
              {!hasLeads ? (
                <OdooEmptyOverlay
                  title="Chưa có cơ hội nào trên lịch."
                  subtitle="Thêm ngày đóng dự kiến hoặc hoạt động tiếp theo để theo dõi theo lịch."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredLeads.map((l) => (
                    <div
                      key={l.id}
                      onClick={() => openEditLead(l)}
                      className="p-3.5 border border-slate-200 rounded-lg hover:border-[#714B67]/50 cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Đóng: {l.expectedClosing || 'Chưa đặt'}</span>
                        <span className="font-semibold text-[#714B67]">{l.stageName}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 truncate">{l.name}</p>
                      <p className="text-xs font-mono tabular-nums text-slate-700">
                        {formatVND(l.expectedRevenue)}
                      </p>
                      {l.nextActivityType && (
                        <p className="text-[11px] text-emerald-700">
                          {l.nextActivityType}: {l.nextActivitySummary} ({l.nextActivityDate || 'Hôm nay'})
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : pipelineView === 'pivot' ? (
          <div className="p-6 flex-1">
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4">Giai đoạn</th>
                    {teams.map((t) => (
                      <th key={t.id} className="py-2.5 px-4 text-right">{t.name}</th>
                    ))}
                    <th className="py-2.5 px-4 text-right bg-slate-100">Tổng cộng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedStages.map((st) => {
                    const rowLeads = filteredLeads.filter((l) => l.stageId === st.id);
                    const rowTotal = rowLeads.reduce((a, b) => a + (b.expectedRevenue || 0), 0);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{st.name}</td>
                        {teams.map((t) => {
                          const cellVal = rowLeads
                            .filter((l) => l.teamId === t.id)
                            .reduce((a, b) => a + (b.expectedRevenue || 0), 0);
                          return (
                            <td key={t.id} className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                              {cellVal > 0 ? formatVND(cellVal) : '0'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900 bg-slate-50">
                          {formatVND(rowTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : pipelineView === 'graph' ? (
          renderChartCanvas(
            'Chưa có dữ liệu biểu đồ Quy trình.',
            'Tạo cơ hội hoặc nhấn Generate để phân tích doanh thu theo giai đoạn.'
          )
        ) : pipelineView === 'map' ? (
          <div className="p-6 flex-1 bg-slate-50/40">
            <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Phân bổ cơ hội theo Bộ phận & Khách hàng</h3>
                <span className="text-xs text-slate-500">{filteredLeads.length} cơ hội</span>
              </div>
              {!hasLeads ? (
                <OdooEmptyOverlay
                  title="Chưa có dữ liệu vị trí cơ hội."
                  subtitle="Cơ hội có gắn khách hàng sẽ hiển thị phân bổ tại đây."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredLeads.map((l) => (
                    <div
                      key={l.id}
                      onClick={() => openEditLead(l)}
                      className="p-3.5 border border-slate-200 rounded-lg flex items-start gap-3 hover:border-slate-300 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-[#714B67] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{l.partnerName || l.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {l.teamName || 'Bán hàng'} · {l.stageName}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          // Activity Matrix View
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                  <th className="py-2.5 px-4">Cơ hội</th>
                  {activityTypes.map((at) => (
                    <th key={at.id} className="py-2.5 px-3 text-center">{at.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td
                      onClick={() => openEditLead(l)}
                      className="py-2.5 px-4 font-semibold text-slate-900 cursor-pointer"
                    >
                      {l.name}
                    </td>
                    {activityTypes.map((at) => {
                      const active = l.nextActivityType === at.name;
                      return (
                        <td key={at.id} className="py-2.5 px-3 text-center">
                          {active ? (
                            <button
                              type="button"
                              onClick={() => handleCompleteActivity(l)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{l.nextActivityDate || 'Hôm nay'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                openEditLead({
                                  ...l,
                                  nextActivityType: at.name,
                                  nextActivitySummary: at.defaultSummary,
                                  nextActivityDate: plusDaysISO(at.delayCount || 1),
                                });
                              }}
                              className="text-slate-300 hover:text-slate-600 cursor-pointer"
                              title={`Lên lịch ${at.name}`}
                            >
                              +
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!hasLeads && (
              <OdooEmptyOverlay
                title="Chưa có kế hoạch hoạt động nào."
                subtitle="Tạo cơ hội trước để lên lịch Gọi, Email, hoặc Cuộc họp."
              />
            )}
          </div>
        )}
      </div>
    );
  }

  // 2. HOẠT ĐỘNG CỦA TÔI (my_activities - matching image_612aa62c.png)
  if (currentTab === 'my_activities') {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateLead()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Hoạt động của tôi</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {onlyMyActivitiesChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded shrink-0">
                  <Filter className="w-3 h-3 text-[#714B67]" />
                  <span>Hoạt động của tôi</span>
                  <button
                    type="button"
                    onClick={() => setOnlyMyActivitiesChip(false)}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            {(
              [
                { id: 'list', Icon: ListIcon },
                { id: 'kanban', Icon: LayoutGrid },
                { id: 'graph', Icon: BarChart3 },
                { id: 'pivot', Icon: Table2 },
                { id: 'calendar', Icon: CalendarIcon },
                { id: 'activity', Icon: Clock },
              ] as const
            ).map(({ id, Icon }, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => setActivitiesView(id)}
                className={`p-1.5 cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  activitiesView === id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Cơ hội</th>
                <th className="py-2.5 px-4">Tên liên hệ</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4 text-right">Doanh thu dự kiến</th>
                <th className="py-2.5 px-4">Giai đoạn</th>
                <th className="py-2.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {myActivities.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td
                    onClick={() => openEditLead(l)}
                    className="py-2.5 px-4 font-semibold text-slate-900 cursor-pointer"
                  >
                    <div>{l.name}</div>
                    <div className="text-[11px] font-normal text-emerald-700">
                      {l.nextActivityType}: {l.nextActivitySummary} ({l.nextActivityDate || 'Hôm nay'})
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{l.contactName || l.partnerName || '—'}</td>
                  <td className="py-2.5 px-4 text-slate-600">{l.email || '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatVND(l.expectedRevenue)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{l.stageName}</td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2 text-slate-600">
                      <button
                        type="button"
                        onClick={() => openEditLead(l)}
                        className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        <span>Đặt lại lịch trình</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteActivity(l)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-emerald-700 hover:bg-emerald-50 rounded font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Hoàn tất</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {myActivities.length === 0 && (
            <OdooEmptyOverlay
              title="Có vẻ như không có kế hoạch nào."
              subtitle="Lên lịch các hoạt động để theo dõi mọi việc bạn cần làm."
            />
          )}
        </div>
      </div>
    );
  }

  // 3. BÁO GIÁ CỦA TÔI (my_quotations - matching image_4c5a79b9.png)
  if (currentTab === 'my_quotations') {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQuotationModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Báo giá</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {filterMyQuotationsChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded shrink-0">
                  <Filter className="w-3 h-3 text-[#714B67]" />
                  <span>Báo giá của tôi</span>
                  <button
                    type="button"
                    onClick={() => setFilterMyQuotationsChip(false)}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            {(
              [
                { id: 'list', Icon: ListIcon },
                { id: 'kanban', Icon: LayoutGrid },
                { id: 'calendar', Icon: CalendarIcon },
                { id: 'pivot', Icon: Table2 },
                { id: 'graph', Icon: BarChart3 },
                { id: 'activity', Icon: Clock },
              ] as const
            ).map(({ id, Icon }, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => setQuotationsView(id)}
                className={`p-1.5 cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  quotationsView === id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Số</th>
                <th className="py-2.5 px-4">Ngày đặt hàng</th>
                <th className="py-2.5 px-4">Promised Delivery</th>
                <th className="py-2.5 px-4">Khách hàng</th>
                <th className="py-2.5 px-4 text-right">Tổng</th>
                <th className="py-2.5 px-4">Trạng thái</th>
                <th className="py-2.5 px-4">Trạng thái hóa đơn</th>
                <th className="py-2.5 px-4">Hoạt động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {myQuotations.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{o.orderNumber}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{o.orderDate}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{o.orderDate}</td>
                  <td className="py-2.5 px-4 text-slate-800 font-medium">{o.customerName}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatVND(o.totalAmount)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {o.status === 'quotation' ? 'Báo giá' : o.status === 'confirmed' ? 'Đơn bán hàng' : o.status}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {o.invoiceStatus === 'invoiced'
                      ? 'Đã xuất hoá đơn hết'
                      : o.invoiceStatus === 'to_invoice'
                      ? 'Cần xuất hoá đơn'
                      : 'Không có hóa đơn cần xuất'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">
                    <Clock className="w-3.5 h-3.5" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {myQuotations.length === 0 && (
            <OdooEmptyOverlay
              title="Đánh bại đối thủ bằng các báo giá bắt mắt!"
              subtitle="Tăng doanh số bán hàng nhờ thanh toán hoặc chữ ký online, bán thêm và cổng thông tin khách hàng ưu việt."
            />
          )}
        </div>

        {/* Create Quick Quotation Modal */}
        {showQuotationModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveQuickQuotation}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Tạo Báo giá CRM mới</h3>
                <button type="button" onClick={() => setShowQuotationModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Khách hàng *</label>
                  <input
                    required
                    value={quoteForm.customerName}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, customerName: e.target.value }))}
                    placeholder="Tên khách hàng / Công ty"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sản phẩm / Dịch vụ</label>
                  <select
                    value={quoteForm.productId}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, productId: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  >
                    {products.length === 0 ? (
                      <option value="">Gói sản phẩm tiêu chuẩn (12.000.000đ)</option>
                    ) : (
                      products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatVND(p.salePrice)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Số lượng</label>
                  <input
                    type="number"
                    min={1}
                    value={quoteForm.qty}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, qty: Number(e.target.value) || 1 }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuotationModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu báo giá
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 4. BỘ PHẬN (teams - matching image_a16136e3.png)
  if (currentTab === 'teams') {
    const displayedTeams = pipelineTeams.filter((t) =>
      !searchQuery.trim() ? true : t.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-[#F9F9FB] flex flex-col">
        <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-800">Bộ phận</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              1-{displayedTeams.length} / {displayedTeams.length}
            </span>
            <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
              <span className="p-1.5 text-slate-400">
                <ChevronLeft className="w-3.5 h-3.5" />
              </span>
              <span className="p-1.5 border-l border-slate-200 text-slate-400">
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-wrap gap-4">
          {displayedTeams.map((team, idx) => {
            const teamLeads = leads.filter((l) => l.teamId === team.id && l.status === 'open');
            const totalRev = teamLeads.reduce((a, b) => a + (b.expectedRevenue || 0), 0);
            const isFirst = idx === 0;
            return (
              <div
                key={team.id}
                onClick={() => {
                  setSelectedTeamFilter(team.id);
                  onSelectTab('my_pipeline');
                }}
                className="w-[340px] h-[145px] bg-white border border-slate-200 rounded-md overflow-hidden flex hover:border-slate-300 transition-colors cursor-pointer relative"
              >
                <div
                  className="w-1 shrink-0"
                  style={{ backgroundColor: team.accentColor || (isFirst ? '#D97706' : '#0D9488') }}
                />
                <div className="flex-1 p-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{team.name}</h3>
                    {team.emailAlias && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
                        <Mail className="w-3.5 h-3.5 text-slate-500" />
                        <span>{team.emailAlias}</span>
                      </div>
                    )}
                    {teamLeads.length > 0 && (
                      <p className="text-xs text-teal-700 font-medium mt-2">
                        {teamLeads.length} cơ hội mở · {formatVND(totalRev)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end">
                    {team.leaderName ? (
                      <span
                        title={team.leaderName}
                        className="w-6 h-6 rounded bg-[#714B67] text-white text-xs font-bold flex items-center justify-center"
                      >
                        {team.leaderName.charAt(0).toUpperCase()}
                      </span>
                    ) : (
                      <UserPlus className="w-4 h-4 text-slate-700" />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. KHÁCH HÀNG (customers - matching image_566598fa.png)
  if (currentTab === 'customers') {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomerModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Khách hàng</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-600">
              1-{filteredCustomers.length} / {filteredCustomers.length}
            </span>
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setCustomersView('list')}
                className={`p-1.5 cursor-pointer ${customersView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'}`}
              >
                <ListIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCustomersView('kanban')}
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${customersView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCustomersView('activity')}
                className={`p-1.5 border-l border-slate-200 cursor-pointer ${customersView === 'activity' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'}`}
              >
                <Clock className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {customersView === 'kanban' ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredCustomers.map((c) => (
              <div key={c.id} className="p-3.5 border border-slate-200 rounded-lg bg-white flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-md text-white font-bold text-sm flex items-center justify-center shrink-0"
                  style={{ backgroundColor: c.avatarColor || '#714B67' }}
                >
                  {c.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{c.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{c.email || c.countryName || 'Khách hàng'}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                  <th className="py-2.5 px-4 w-10">
                    <input type="checkbox" className="rounded border-slate-300" readOnly />
                  </th>
                  <th className="py-2.5 px-4">Tên</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Điện thoại</th>
                  <th className="py-2.5 px-4">Hoạt động</th>
                  <th className="py-2.5 px-4">Quốc gia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <input type="checkbox" className="rounded border-slate-300" />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-6 h-6 rounded text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: c.avatarColor || '#714B67' }}
                        >
                          {c.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="font-medium text-slate-900">{c.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{c.email || ''}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{c.phone || ''}</td>
                    <td className="py-2.5 px-4 text-slate-500">
                      <Clock className="w-3.5 h-3.5" />
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{c.countryName || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showCustomerModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveQuickCustomer}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Thêm Khách hàng</h3>
                <button type="button" onClick={() => setShowCustomerModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên khách hàng *</label>
                  <input
                    required
                    value={custForm.name}
                    onChange={(e) => setCustForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Công ty TNHH Cà phê Phương Đông"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={custForm.email}
                      onChange={(e) => setCustForm((p) => ({ ...p, email: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Điện thoại</label>
                    <input
                      value={custForm.phone}
                      onChange={(e) => setCustForm((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu khách hàng
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 6. BÁO CÁO -> DỰ BÁO (report_forecast - matching image_9f9eb475.png)
  if (currentTab === 'report_forecast') {
    const forecastMonths = ['unassigned', '2026-12', '2027-01', '2027-02', '2027-03'];
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateLead()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">All Teams</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-2xl min-w-[260px]">
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {filterClosingUpcoming && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>Hoạt động chốt sắp tới</span>
                  <button type="button" onClick={() => setFilterClosingUpcoming(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {onlyMineFilter && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>My Opportunities</span>
                  <button type="button" onClick={() => setOnlyMineFilter(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {filterClosingMonthChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-teal-600/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>Ngày đóng dự kiến: Tháng</span>
                  <button type="button" onClick={() => setFilterClosingMonthChip(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800 min-w-[80px]"
              />
            </div>
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            {(
              [
                { id: 'kanban', Icon: LayoutGrid },
                { id: 'graph', Icon: BarChart3 },
                { id: 'pivot', Icon: Table2 },
                { id: 'list', Icon: ListIcon },
              ] as const
            ).map(({ id, Icon }, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => setForecastView(id)}
                className={`p-1.5 cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  forecastView === id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        {forecastView === 'graph' ? (
          renderChartCanvas(
            'Không có cơ hội để hiển thị!',
            'Dễ dàng đặt ngày kết thúc dự kiến và tổng quan về luồng doanh thu của bạn.'
          )
        ) : (
          <div className="relative flex-1 overflow-x-auto bg-slate-50/40 p-4">
            <div className="flex items-start gap-4 min-w-max min-h-[500px]">
              {forecastMonths.map((mk) => {
                const colLeads = filteredLeads.filter((l) =>
                  mk === 'unassigned' ? !l.expectedClosing : getMonthKey(l.expectedClosing) === mk
                );
                const colRev = colLeads.reduce((a, b) => a + (b.expectedRevenue || 0), 0);
                return (
                  <div key={mk} className="w-[270px] shrink-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-sm font-bold text-slate-800">{formatMonthLabel(mk)}</h3>
                      <button
                        type="button"
                        onClick={() => openCreateLead()}
                        className="w-6 h-6 rounded-full border border-slate-200 bg-white text-slate-500 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex-1 h-2 bg-slate-200/80 rounded-sm overflow-hidden">
                        {colLeads.length > 0 && <div className="h-full bg-teal-600 w-full" />}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">{colLeads.length}</span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-500">
                        {formatCompactMoney(colRev)}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {colLeads.map((l) => (
                        <div
                          key={l.id}
                          onClick={() => openEditLead(l)}
                          className="bg-white border border-slate-200 rounded-md p-3 hover:border-slate-300 cursor-pointer"
                        >
                          <p className="text-xs font-bold text-slate-900 truncate">{l.name}</p>
                          <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                            {formatVND(l.expectedRevenue)}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1">{l.stageName}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {filteredLeads.length === 0 && (
              <div className="absolute inset-x-0 top-28 flex justify-center pointer-events-none">
                <OdooEmptyOverlay
                  title="Không có cơ hội để hiển thị!"
                  subtitle="Dễ dàng đặt ngày kết thúc dự kiến và tổng quan về luồng doanh thu của bạn."
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 7. BÁO CÁO -> QUY TRÌNH / LEAD / HOẠT ĐỘNG (matching image_595bf95c, image_7bd9fd8e, image_aae23f36)
  if (
    currentTab === 'report_pipeline' ||
    currentTab === 'report_leads' ||
    currentTab === 'report_activities'
  ) {
    const title =
      currentTab === 'report_pipeline'
        ? 'All Teams'
        : currentTab === 'report_leads'
        ? 'Phân tích lead'
        : 'Hoạt động';

    const emptyMsg =
      currentTab === 'report_activities'
        ? {
            title: 'Hãy bắt đầu nào!',
            subtitle: 'Các hoạt động được đánh dấu là Hoàn tất trên Lead sẽ xuất hiện tại đây, cung cấp thông tin tổng quan về các tương tác với lead.',
          }
        : currentTab === 'report_leads'
        ? {
            title: 'Không tìm thấy dữ liệu!',
            subtitle: 'Phân tích này cho bạn thấy có bao nhiêu lead đã được tạo ra mỗi tháng.',
          }
        : {
            title: 'Không tìm thấy dữ liệu quy trình!',
            subtitle: 'Tạo cơ hội bán hàng để phân tích tiến độ chuyển đổi theo giai đoạn.',
          };

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-800">{title}</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-xl min-w-[240px]">
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {currentTab === 'report_leads' && filterActiveChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>Đang hoạt động hay Không hoạt động</span>
                  <button type="button" onClick={() => setFilterActiveChip(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {currentTab !== 'report_activities' && filterCreatedYearChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>Được tạo vào: 2026</span>
                  <button type="button" onClick={() => setFilterCreatedYearChip(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {currentTab === 'report_activities' && filter12MonthsChip && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#714B67]/15 text-slate-800 text-[11px] font-medium rounded">
                  <span>12 tháng liên tiếp</span>
                  <button type="button" onClick={() => setFilter12MonthsChip(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800 min-w-[80px]"
              />
            </div>
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            {(
              [
                { id: 'graph', Icon: BarChart3 },
                { id: 'pivot', Icon: Table2 },
                { id: 'list', Icon: ListIcon },
              ] as const
            ).map(({ id, Icon }, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => setReportView(id)}
                className={`p-1.5 cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  reportView === id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        {reportView === 'graph' ? (
          renderChartCanvas(emptyMsg.title, emptyMsg.subtitle)
        ) : reportView === 'pivot' ? (
          <div className="p-6 flex-1">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4">Phân loại</th>
                    <th className="py-2.5 px-4 text-right">Số lượng</th>
                    <th className="py-2.5 px-4 text-right">Doanh thu dự kiến</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportStats.map((r) => (
                    <tr key={r.label}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{r.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.value}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatVND(r.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto">
            {currentTab === 'report_activities' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4">Cơ hội</th>
                    <th className="py-2.5 px-4">Loại hoạt động</th>
                    <th className="py-2.5 px-4">Tóm tắt</th>
                    <th className="py-2.5 px-4">Người hoàn tất</th>
                    <th className="py-2.5 px-4">Tháng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activityLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{log.leadName}</td>
                      <td className="py-2.5 px-4 text-slate-700">{log.activityType}</td>
                      <td className="py-2.5 px-4 text-slate-600">{log.summary}</td>
                      <td className="py-2.5 px-4 text-slate-700">{log.completedBy}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{log.completedMonth}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-4">Cơ hội</th>
                    <th className="py-2.5 px-4">Khách hàng</th>
                    <th className="py-2.5 px-4 text-right">Doanh thu dự kiến</th>
                    <th className="py-2.5 px-4">Giai đoạn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeads.map((l) => (
                    <tr key={l.id} onClick={() => openEditLead(l)} className="hover:bg-slate-50 cursor-pointer">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{l.name}</td>
                      <td className="py-2.5 px-4 text-slate-700">{l.partnerName || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatVND(l.expectedRevenue)}</td>
                      <td className="py-2.5 px-4 text-slate-700">{l.stageName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    );
  }

  // 8. CẤU HÌNH -> CÀI ĐẶT (config_settings)
  if (currentTab === 'config_settings') {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-[#F9F9FB] p-6">
        {feedback && (
          <div className="max-w-4xl mx-auto mb-4 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Settings className="w-4 h-4 text-[#714B67]" />
              <h2 className="text-sm font-bold text-slate-900">Cài đặt CRM</h2>
            </div>
            <button
              type="button"
              onClick={handleSaveSettings}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Lưu cài đặt
            </button>
          </div>

          <div className="p-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={crmSettings.enableLeadsStage}
                  onChange={(e) => setCrmSettings((p: typeof crmSettings) => ({ ...p, enableLeadsStage: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <p className="font-bold text-slate-900">Lead tiềm năng</p>
                  <p className="text-slate-500 mt-0.5">Thêm bước sàng lọc lead trước khi chuyển đổi thành cơ hội bán hàng.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={crmSettings.enableRecurringRevenue}
                  onChange={(e) => setCrmSettings((p: typeof crmSettings) => ({ ...p, enableRecurringRevenue: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <p className="font-bold text-slate-900">Doanh thu định kỳ</p>
                  <p className="text-slate-500 mt-0.5">Theo dõi MRR/ARR dự kiến trên từng cơ hội hợp đồng dịch vụ.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={crmSettings.predictiveLeadScoring}
                  onChange={(e) => setCrmSettings((p: typeof crmSettings) => ({ ...p, predictiveLeadScoring: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <p className="font-bold text-slate-900">Chấm điểm xác suất chốt đơn</p>
                  <p className="text-slate-500 mt-0.5">Tự động ước tính xác suất thành công dựa trên giai đoạn và lịch sử đội nhóm.</p>
                </div>
              </label>

              <div className="p-3.5 border border-slate-200 rounded-lg">
                <label className="block font-bold text-slate-900 mb-1">Cổng Email tiếp nhận Lead</label>
                <input
                  value={crmSettings.emailGateway}
                  onChange={(e) => setCrmSettings((p: typeof crmSettings) => ({ ...p, emailGateway: e.target.value }))}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 9. CẤU HÌNH -> BỘ PHẬN SALES (config_teams - matching image_8f280afd.png)
  if (currentTab === 'config_teams') {
    const filteredTeams = teams.filter((t) =>
      !searchQuery.trim() ? true : t.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTeamForm({ id: '', name: '', emailAlias: '', leaderName: shortUserName, inPipeline: true, inQuotations: true, accentColor: '#D97706' });
                setShowTeamModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Bộ phận sales</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            1-{filteredTeams.length} / {filteredTeams.length}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-2 w-8" />
                <th className="py-2.5 px-4">Bộ phận sales</th>
                <th className="py-2.5 px-4">Bí danh</th>
                <th className="py-2.5 px-4">Trưởng nhóm</th>
                <th className="py-2.5 px-4 w-20 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTeams.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-2 text-slate-300">
                    <GripVertical className="w-3.5 h-3.5" />
                  </td>
                  <td
                    onClick={() => {
                      setTeamForm({
                        id: t.id,
                        name: t.name,
                        emailAlias: t.emailAlias,
                        leaderName: t.leaderName,
                        inPipeline: t.inPipeline,
                        inQuotations: t.inQuotations,
                        accentColor: t.accentColor,
                      });
                      setShowTeamModal(true);
                    }}
                    className="py-2.5 px-4 font-medium text-slate-900 cursor-pointer"
                  >
                    {t.name}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{t.emailAlias}</td>
                  <td className="py-2.5 px-4">
                    {t.leaderName ? (
                      <span className="inline-flex items-center gap-2 text-slate-800">
                        <span className="w-5 h-5 rounded bg-[#714B67] text-white text-[10px] font-bold flex items-center justify-center">
                          {t.leaderName.charAt(0).toUpperCase()}
                        </span>
                        <span>{t.leaderName}</span>
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmTeams', t.id));
                        notify(`Đã xóa bộ phận "${t.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showTeamModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveTeam}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {teamForm.id ? 'Sửa bộ phận sales' : 'Thêm bộ phận sales'}
                </h3>
                <button type="button" onClick={() => setShowTeamModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên bộ phận *</label>
                  <input
                    required
                    value={teamForm.name}
                    onChange={(e) => setTeamForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bí danh Email</label>
                  <input
                    value={teamForm.emailAlias}
                    onChange={(e) => setTeamForm((p) => ({ ...p, emailAlias: e.target.value }))}
                    placeholder="vd: sales@roar1.odoo.com"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Trưởng nhóm</label>
                  <input
                    value={teamForm.leaderName}
                    onChange={(e) => setTeamForm((p) => ({ ...p, leaderName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teamForm.inPipeline}
                      onChange={(e) => setTeamForm((p) => ({ ...p, inPipeline: e.target.checked }))}
                    />
                    <span>Quy trình (Pipeline)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teamForm.inQuotations}
                      onChange={(e) => setTeamForm((p) => ({ ...p, inQuotations: e.target.checked }))}
                    />
                    <span>Báo giá</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTeamModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu bộ phận
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 10. CẤU HÌNH -> LOẠI HOẠT ĐỘNG (config_activity_types)
  if (currentTab === 'config_activity_types') {
    const unitLabel = (u: string) => (u === 'days' ? 'ngày' : u === 'weeks' ? 'tuần' : 'tháng');
    const filteredTypes = activityTypes.filter((a) =>
      !searchQuery.trim() ? true : a.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActTypeForm({ id: '', name: '', defaultSummary: '', delayCount: 3, delayUnit: 'days', category: 'Mặc định' });
                setShowActTypeModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Loại hoạt động</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            1-{filteredTypes.length} / {filteredTypes.length}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-2 w-8" />
                <th className="py-2.5 px-4">Tên</th>
                <th className="py-2.5 px-4">Tóm tắt mặc định</th>
                <th className="py-2.5 px-4">Đã lên kế hoạch trong</th>
                <th className="py-2.5 px-4">Loại</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTypes.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-2 text-slate-300">
                    <GripVertical className="w-3.5 h-3.5" />
                  </td>
                  <td
                    onClick={() => {
                      setActTypeForm({
                        id: a.id,
                        name: a.name,
                        defaultSummary: a.defaultSummary,
                        delayCount: a.delayCount,
                        delayUnit: a.delayUnit,
                        category: a.category,
                      });
                      setShowActTypeModal(true);
                    }}
                    className="py-2.5 px-4 font-medium text-slate-900 cursor-pointer"
                  >
                    {a.name}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{a.defaultSummary}</td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {a.delayCount} {unitLabel(a.delayUnit)} sau thời hạn hoạt động trước
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{a.category}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmActivityTypes', a.id));
                        notify(`Đã xóa loại hoạt động "${a.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showActTypeModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveActivityType}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Loại hoạt động</h3>
                <button type="button" onClick={() => setShowActTypeModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên *</label>
                  <input
                    required
                    value={actTypeForm.name}
                    onChange={(e) => setActTypeForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tóm tắt mặc định</label>
                  <input
                    value={actTypeForm.defaultSummary}
                    onChange={(e) => setActTypeForm((p) => ({ ...p, defaultSummary: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Hạn mặc định</label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={actTypeForm.delayCount}
                      onChange={(e) => setActTypeForm((p) => ({ ...p, delayCount: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Đơn vị</label>
                    <select
                      value={actTypeForm.delayUnit}
                      onChange={(e) =>
                        setActTypeForm((p) => ({ ...p, delayUnit: e.target.value as 'days' | 'weeks' | 'months' }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    >
                      <option value="days">Ngày</option>
                      <option value="weeks">Tuần</option>
                      <option value="months">Tháng</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowActTypeModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 11. CẤU HÌNH -> KẾ HOẠCH HOẠT ĐỘNG (config_activity_plans - matching image_ff1f159e.png)
  if (currentTab === 'config_activity_plans') {
    const filteredPlans = activityPlans.filter((p) =>
      !searchQuery.trim() ? true : p.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlanModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Lead Activity Plans</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {filteredPlans.length > 0 ? `1-${filteredPlans.length} / ${filteredPlans.length}` : '0 / 0'}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Tên</th>
                <th className="py-2.5 px-4">Người dùng</th>
                <th className="py-2.5 px-4 text-right">Hoạt động</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredPlans.map((pl) => (
                <tr key={pl.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    <div>{pl.name}</div>
                    <div className="text-[11px] font-normal text-slate-500">{pl.activitiesSummary}</div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{pl.assignedUsers}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{pl.stepsCount}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmActivityPlans', pl.id));
                        notify(`Đã xóa kế hoạch "${pl.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredPlans.length === 0 && (
            <OdooEmptyOverlay
              title="Tạo một kế hoạch hoạt động lead"
              subtitle='Kế hoạch hoạt động được sử dụng để chỉ định danh sách hoạt động chỉ trong vài cú nhấp chuột (VD: "Quy trình chuẩn bị Demo", "Chất lượng", ...)'
            />
          )}
        </div>

        {showPlanModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSavePlan}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Tạo Kế hoạch hoạt động Lead</h3>
                <button type="button" onClick={() => setShowPlanModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên kế hoạch *</label>
                  <input
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Quy trình chuẩn bị Demo"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Chuỗi hoạt động</label>
                  <input
                    value={planForm.activitiesSummary}
                    onChange={(e) => setPlanForm((p) => ({ ...p, activitiesSummary: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Người phụ trách</label>
                    <input
                      value={planForm.assignedUsers}
                      onChange={(e) => setPlanForm((p) => ({ ...p, assignedUsers: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Số bước hoạt động</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={planForm.stepsCount}
                      onChange={(e) => setPlanForm((p) => ({ ...p, stepsCount: Number(e.target.value) || 1 }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu kế hoạch
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 12. CẤU HÌNH -> GIAI ĐOẠN (config_stages - matching image_d4b4832c.png)
  if (currentTab === 'config_stages') {
    const filteredStages = sortedStages.filter((s) =>
      !searchQuery.trim() ? true : s.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStageForm({ id: '', name: '', sequence: sortedStages.length + 1, isWon: false, teamName: '' });
                setShowStageModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Giai đoạn</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            1-{filteredStages.length} / {filteredStages.length}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-2 w-8" />
                <th className="py-2.5 px-4">Tên giai đoạn</th>
                <th className="py-2.5 px-4">Là giai đoạn đạt</th>
                <th className="py-2.5 px-4">Bộ phận sales</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredStages.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-2 text-slate-300">
                    <GripVertical className="w-3.5 h-3.5" />
                  </td>
                  <td
                    onClick={() => {
                      setStageForm({
                        id: s.id,
                        name: s.name,
                        sequence: s.sequence,
                        isWon: s.isWon,
                        teamName: s.teamName,
                      });
                      setShowStageModal(true);
                    }}
                    className="py-2.5 px-4 font-medium text-slate-900 cursor-pointer"
                  >
                    {s.name}
                  </td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateDoc(doc(db, 'crmStages', s.id), {
                          isWon: !s.isWon,
                          updatedAt: serverTimestamp(),
                        });
                      }}
                      className={`w-4 h-4 rounded border flex items-center justify-center cursor-pointer ${
                        s.isWon
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {s.isWon && <Check className="w-3 h-3" />}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{s.teamName}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmStages', s.id));
                        notify(`Đã xóa giai đoạn "${s.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 13. CẤU HÌNH -> THẺ (config_tags)
  if (currentTab === 'config_tags') {
    const filteredTags = tags.filter((t) =>
      !searchQuery.trim() ? true : t.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTagModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Thẻ CRM</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {filteredTags.length > 0 ? `1-${filteredTags.length} / ${filteredTags.length}` : '0 / 0'}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Tên thẻ</th>
                <th className="py-2.5 px-4">Màu sắc</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTags.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{t.name}</td>
                  <td className="py-2.5 px-4">
                    <span className="inline-block w-4 h-4 rounded-full" style={{ backgroundColor: t.color }} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmTags', t.id));
                        notify(`Đã xóa thẻ "${t.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredTags.length === 0 && (
            <OdooEmptyOverlay
              title="Tạo thẻ phân loại cơ hội"
              subtitle="Gắn thẻ cho cơ hội và lead để lọc theo nguồn khách, sản phẩm hoặc mức độ ưu tiên."
            />
          )}
        </div>

        {showTagModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveTag}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-sm p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Tạo Thẻ CRM</h3>
                <button type="button" onClick={() => setShowTagModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên thẻ *</label>
                  <input
                    required
                    value={tagForm.name}
                    onChange={(e) => setTagForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Khách hàng VIP"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Màu hiển thị</label>
                  <div className="flex gap-2">
                    {TAG_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setTagForm((p) => ({ ...p, color: c }))}
                        className={`w-6 h-6 rounded-full cursor-pointer ${tagForm.color === c ? 'ring-2 ring-offset-2 ring-slate-700' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTagModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu thẻ
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 14. CẤU HÌNH -> LÝ DO MẤT (config_lost_reasons - matching image_3de9e197.png)
  if (currentTab === 'config_lost_reasons') {
    const filteredReasons = lostReasons.filter((r) =>
      !searchQuery.trim() ? true : r.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLostCfgModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Lý do mất</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            1-{filteredReasons.length} / {filteredReasons.length}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Mô tả</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredReasons.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmLostReasons', r.id));
                        notify(`Đã xóa lý do "${r.name}".`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showLostCfgModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveLostCfg}
              className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-sm p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Thêm Lý do mất</h3>
                <button type="button" onClick={() => setShowLostCfgModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="text-xs">
                <label className="block font-medium text-slate-700 mb-1">Mô tả lý do *</label>
                <input
                  required
                  value={lostCfgName}
                  onChange={(e) => setLostCfgName(e.target.value)}
                  placeholder="VD: Khách chọn đối thủ cạnh tranh"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLostCfgModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 15. CẤU HÌNH -> YÊU CẦU KHAI THÁC LEAD (config_lead_mining - matching image_2f92b91a.png)
  if (currentTab === 'config_lead_mining') {
    const filteredMining = miningRequests.filter((m) =>
      !searchQuery.trim()
        ? true
        : `${m.requestCode} ${m.countryName} ${m.industryName}`.toLowerCase().includes(searchQuery.trim().toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {feedback && (
          <div className="mx-4 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMiningModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-medium text-slate-800">Yêu cầu khai thác lead</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 max-w-md min-w-[220px]">
            <div className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-600/40 rounded-lg bg-white">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800"
              />
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {filteredMining.length > 0 ? `1-${filteredMining.length} / ${filteredMining.length}` : '0 / 0'}
          </span>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                <th className="py-2.5 px-4 w-10">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="py-2.5 px-4">Mã số yêu cầu</th>
                <th className="py-2.5 px-4">Số lượng</th>
                <th className="py-2.5 px-4">Quốc gia</th>
                <th className="py-2.5 px-4">Ngành nghề</th>
                <th className="py-2.5 px-4">Trạng thái</th>
                <th className="py-2.5 px-4 w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredMining.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{m.requestCode}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">{m.leadCount}</td>
                  <td className="py-2.5 px-4 text-slate-700">{m.countryName}</td>
                  <td className="py-2.5 px-4 text-slate-700">{m.industryName}</td>
                  <td className="py-2.5 px-4 font-medium text-emerald-700">
                    {m.status === 'done' ? 'Hoàn tất' : 'Nháp'}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmLeadMiningRequests', m.id));
                        notify(`Đã xóa yêu cầu ${m.requestCode}.`);
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredMining.length === 0 && (
            <OdooEmptyOverlay
              title="Tạo một yêu cầu khai thác lead"
              subtitle="Tạo lead mới dựa trên quốc gia, ngành nghề, quy mô,..."
            />
          )}
        </div>
      </div>
    );
  }

    // Fallback
    return null;
  };

  return (
    <>
      {renderCurrentView()}

      {/* Shared Modal 1: Lead / Opportunity Create & Edit */}
      {showLeadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveLead}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-3xl overflow-hidden my-auto"
          >
            {/* Header + Action Buttons & Stage Bar */}
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {editingLead ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCreateQuotationFromLead(editingLead)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                    >
                      Tạo báo giá
                    </button>
                    {editingLead.status !== 'won' && (
                      <button
                        type="button"
                        onClick={() => handleMarkWon(editingLead)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Đánh dấu Đạt</span>
                      </button>
                    )}
                    {editingLead.status !== 'lost' && (
                      <button
                        type="button"
                        onClick={() => {
                          setLostTargetLead(editingLead);
                          setLostReasonInput(lostReasons[0]?.name || '');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Đánh dấu Mất</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'crmLeads', editingLead.id));
                        setShowLeadModal(false);
                        notify(`Đã xóa cơ hội "${editingLead.name}".`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                      title="Xóa cơ hội"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <h3 className="text-sm font-bold text-slate-900">Tạo Cơ hội bán hàng mới</h3>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowLeadModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Stage Progress Bar */}
            {sortedStages.length > 0 && (
              <div className="px-5 py-2 border-b border-slate-100 bg-white flex flex-wrap items-center gap-1.5">
                {sortedStages.map((st) => {
                  const isActive = leadForm.stageId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setLeadForm((p) => ({
                          ...p,
                          stageId: st.id,
                          probability: st.isWon ? 100 : p.probability,
                        }))
                      }
                      className={`px-3 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#714B67] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}
                {editingLead?.status === 'won' && (
                  <span className="ml-auto px-2 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded">
                    ĐẠT
                  </span>
                )}
                {editingLead?.status === 'lost' && (
                  <span className="ml-auto px-2 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded">
                    MẤT{editingLead.lostReason ? `: ${editingLead.lostReason}` : ''}
                  </span>
                )}
              </div>
            )}

            <div className="p-5 space-y-4 text-xs max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên cơ hội *</label>
                <input
                  required
                  value={leadForm.name}
                  onChange={(e) => setLeadForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: Cung cấp gói cà phê & máy pha cho chuỗi văn phòng"
                  className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Doanh thu dự kiến (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={leadForm.expectedRevenue}
                    onChange={(e) => setLeadForm((p) => ({ ...p, expectedRevenue: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Xác suất chốt (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={leadForm.probability}
                    onChange={(e) => setLeadForm((p) => ({ ...p, probability: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mức ưu tiên</label>
                  <div className="flex items-center gap-1.5 h-[34px] px-2 border border-slate-200 rounded-lg">
                    {[1, 2, 3].map((starIdx) => (
                      <button
                        key={starIdx}
                        type="button"
                        onClick={() =>
                          setLeadForm((p) => ({
                            ...p,
                            priority: p.priority === starIdx ? 0 : starIdx,
                          }))
                        }
                        className="cursor-pointer p-0.5"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            leadForm.priority >= starIdx
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Khách hàng / Công ty</label>
                  <input
                    list="crm-contacts-list"
                    value={leadForm.partnerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = contacts.find((c) => c.name === val);
                      setLeadForm((p) => ({
                        ...p,
                        partnerName: val,
                        email: matched?.email || p.email,
                        phone: matched?.phone || p.phone,
                      }));
                    }}
                    placeholder="Chọn hoặc nhập tên khách hàng"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                  <datalist id="crm-contacts-list">
                    {contacts.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên người liên hệ</label>
                  <input
                    value={leadForm.contactName}
                    onChange={(e) => setLeadForm((p) => ({ ...p, contactName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={leadForm.email}
                    onChange={(e) => setLeadForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Điện thoại</label>
                  <input
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bộ phận sales</label>
                  <select
                    value={leadForm.teamId}
                    onChange={(e) => setLeadForm((p) => ({ ...p, teamId: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  >
                    <option value="">-- Mặc định --</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nhân viên kinh doanh</label>
                  <input
                    value={leadForm.salespersonName}
                    onChange={(e) => setLeadForm((p) => ({ ...p, salespersonName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Ngày đóng dự kiến</label>
                  <input
                    type="date"
                    value={leadForm.expectedClosing}
                    onChange={(e) => setLeadForm((p) => ({ ...p, expectedClosing: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Thẻ (phân cách bởi dấu phẩy)</label>
                <input
                  value={leadForm.tagNames}
                  onChange={(e) => setLeadForm((p) => ({ ...p, tagNames: e.target.value }))}
                  placeholder="VD: VIP, Doanh nghiệp, Tư vấn"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {tags.map((tg) => (
                      <button
                        key={tg.id}
                        type="button"
                        onClick={() => {
                          const current = leadForm.tagNames
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          if (!current.includes(tg.name)) {
                            setLeadForm((p) => ({
                              ...p,
                              tagNames: [...current, tg.name].join(', '),
                            }));
                          }
                        }}
                        className="px-2 py-0.5 text-[11px] rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        + {tg.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Next Activity Block */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Hoạt động tiếp theo</span>
                  {editingLead && editingLead.nextActivityType && (
                    <button
                      type="button"
                      onClick={() => handleCompleteActivity(editingLead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Hoàn tất hoạt động</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={leadForm.nextActivityType}
                    onChange={(e) => {
                      const chosen = activityTypes.find((at) => at.name === e.target.value);
                      setLeadForm((p) => ({
                        ...p,
                        nextActivityType: e.target.value,
                        nextActivitySummary: p.nextActivitySummary || chosen?.defaultSummary || '',
                        nextActivityDate: p.nextActivityDate || plusDaysISO(chosen?.delayCount || 1),
                      }));
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  >
                    <option value="">-- Loại hoạt động --</option>
                    {activityTypes.map((at) => (
                      <option key={at.id} value={at.name}>
                        {at.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={leadForm.nextActivitySummary}
                    onChange={(e) => setLeadForm((p) => ({ ...p, nextActivitySummary: e.target.value }))}
                    placeholder="Tóm tắt công việc..."
                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                  <input
                    type="date"
                    value={leadForm.nextActivityDate}
                    onChange={(e) => setLeadForm((p) => ({ ...p, nextActivityDate: e.target.value }))}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Ghi chú nội bộ</label>
                <textarea
                  rows={2}
                  value={leadForm.notes}
                  onChange={(e) => setLeadForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Thông tin nhu cầu, ngân sách, yêu cầu kỹ thuật..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>

              {editingLead && onNavigateModule && (() => {
                const partnerKey = (editingLead.partnerName || editingLead.contactName || '').trim().toLowerCase();
                const leadNameKey = (editingLead.name || '').trim().toLowerCase();
                const linkedOrders = salesOrders.filter(
                  (o) =>
                    (partnerKey && o.customerName.trim().toLowerCase() === partnerKey) ||
                    (leadNameKey && (o.notes || '').toLowerCase().includes(leadNameKey))
                );
                const linkedInvoices = invoices.filter(
                  (inv) =>
                    (partnerKey && inv.partnerName.trim().toLowerCase() === partnerKey) ||
                    linkedOrders.some(
                      (o) => o.orderNumber.toLowerCase() === (inv.sourceOrderNumber || '').toLowerCase()
                    )
                );
                const linkedContact = contacts.find(
                  (c) => partnerKey && c.name.trim().toLowerCase() === partnerKey
                );
                const targetPartnerName = editingLead.partnerName || editingLead.contactName;

                if (!targetPartnerName && linkedOrders.length === 0 && linkedInvoices.length === 0) {
                  return null;
                }

                return (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Chứng từ liên kết (Đơn bán / Hóa đơn / Liên hệ)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {targetPartnerName && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowLeadModal(false);
                            onNavigateModule(
                              'contacts',
                              'contacts',
                              linkedContact?.name || targetPartnerName
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:border-[#714B67] hover:text-[#714B67] rounded cursor-pointer"
                        >
                          <span>LH: {targetPartnerName}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {linkedOrders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setShowLeadModal(false);
                            onNavigateModule('sales', 'quotations', o.orderNumber);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 rounded cursor-pointer"
                        >
                          <span>Đơn: {o.orderNumber}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      ))}
                      {linkedInvoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            setShowLeadModal(false);
                            onNavigateModule('accounting', 'invoices', inv.invoiceNumber);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
                        >
                          <span>HĐ: {inv.invoiceNumber}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLeadModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                {editingLead ? 'Cập nhật cơ hội' : 'Lưu cơ hội'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shared Modal 2: Lost Reason Modal */}
      {lostTargetLead && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmLost}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Đánh dấu Mất cơ hội</h3>
              <button type="button" onClick={() => setLostTargetLead(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                Chọn hoặc nhập lý do mất cơ hội <span className="font-semibold text-slate-900">"{lostTargetLead.name}"</span>:
              </p>
              {lostReasons.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lostReasons.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setLostReasonInput(r.name)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                        lostReasonInput === r.name
                          ? 'bg-[#714B67] text-white border-[#714B67]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              )}
              <input
                required
                value={lostReasonInput}
                onChange={(e) => setLostReasonInput(e.target.value)}
                placeholder="Nhập lý do mất..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLostTargetLead(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Xác nhận Mất
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shared Modal 3: Stage Add/Edit Modal */}
      {showStageModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStage}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {stageForm.id ? 'Chỉnh sửa Giai đoạn' : 'Thêm Giai đoạn mới'}
              </h3>
              <button type="button" onClick={() => setShowStageModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên giai đoạn *</label>
                <input
                  required
                  value={stageForm.name}
                  onChange={(e) => setStageForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: Đàm phán hợp đồng"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Thứ tự</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={stageForm.sequence}
                    onChange={(e) => setStageForm((p) => ({ ...p, sequence: Number(e.target.value) || 1 }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bộ phận sales</label>
                  <input
                    value={stageForm.teamName}
                    onChange={(e) => setStageForm((p) => ({ ...p, teamName: e.target.value }))}
                    placeholder="Tùy chọn"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={stageForm.isWon}
                  onChange={(e) => setStageForm((p) => ({ ...p, isWon: e.target.checked }))}
                />
                <span>Là giai đoạn Đạt (Won)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStageModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Lưu giai đoạn
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shared Modal 4: Lead Mining Request Modal */}
      {showMiningModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMiningRequest}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Yêu cầu khai thác Lead</h3>
              <button type="button" onClick={() => setShowMiningModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Số lượng lead cần tạo</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={miningForm.leadCount}
                  onChange={(e) => setMiningForm((p) => ({ ...p, leadCount: Number(e.target.value) || 1 }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Quốc gia mục tiêu</label>
                <select
                  value={miningForm.countryName}
                  onChange={(e) => setMiningForm((p) => ({ ...p, countryName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                >
                  {DEFAULT_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ngành nghề</label>
                <select
                  value={miningForm.industryName}
                  onChange={(e) => setMiningForm((p) => ({ ...p, industryName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                >
                  {DEFAULT_INDUSTRIES.map((ind) => (
                    <option key={ind.name} value={ind.name}>
                      {ind.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Quy mô doanh nghiệp</label>
                <select
                  value={miningForm.companySize}
                  onChange={(e) => setMiningForm((p) => ({ ...p, companySize: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                >
                  <option value="1 - 10 nhân sự">1 - 10 nhân sự</option>
                  <option value="10 - 50 nhân sự">10 - 50 nhân sự</option>
                  <option value="50 - 200 nhân sự">50 - 200 nhân sự</option>
                  <option value="200+ nhân sự">200+ nhân sự</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={miningForm.autoCreateLeads}
                  onChange={(e) => setMiningForm((p) => ({ ...p, autoCreateLeads: e.target.checked }))}
                />
                <span>Tự động sinh cơ hội vào Quy trình bán hàng</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMiningModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Gửi yêu cầu khai thác
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
