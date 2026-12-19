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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Layers,
  LayoutGrid,
  LineChart,
  List as ListIcon,
  MapPin,
  MoreVertical,
  Package,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShoppingBag,
  Store,
  Table2,
  Trash2,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureCrmDefaultsSeeded } from '../../services/erpSeed';
import {
  Contact,
  CrmLead,
  CrmTeam,
  Invoice,
  Product,
  RoleDefinition,
  SalesAmazonOffer,
  SalesMarketplace,
  SalesMarketplacePlatform,
  SalesOrder,
  SalesOrderItem,
  SalesProviderConfig,
  SalesQuotationTemplate,
  StockMove,
} from '../../types/erp';
import {
  formatNumber,
  formatVND,
  plusDaysISO,
  sanitizeId,
  todayISO,
} from '../../utils/format';

interface SalesModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  role: RoleDefinition;
  salesOrders: SalesOrder[];
  products: Product[];
  contacts: Contact[];
  crmTeams: CrmTeam[];
  crmLeads?: CrmLead[];
  stockMoves?: StockMove[];
  invoices: Invoice[];
  salesMarketplaces: SalesMarketplace[];
  salesAmazonOffers: SalesAmazonOffer[];
  salesQuotationTemplates: SalesQuotationTemplate[];
  salesProviderConfigs: SalesProviderConfig[];
  deepLink?: { query: string; nonce: number } | null;
  onNavigateModule?: (moduleId: string, tabId?: string, query?: string) => void;
}

type OrdersViewMode = 'list' | 'kanban' | 'map' | 'calendar' | 'pivot' | 'graph' | 'activity';
type ReportViewMode = 'graph' | 'pivot' | 'list';
type ChartType = 'bar' | 'line' | 'pie';

interface StaticProviderDef {
  key: string;
  name: string;
  description?: string;
  badgeText?: string;
  badgeTone?: 'amber' | 'sky' | 'teal';
  defaultStatus: 'disabled' | 'test' | 'enabled';
  defaultPublished?: boolean;
  hasSetupButton?: boolean;
}

const DELIVERY_PROVIDERS: StaticProviderDef[] = [
  {
    key: 'in_house',
    name: 'In-house Delivery',
    description: 'Deliver orders with your own drivers.',
    defaultStatus: 'enabled',
    hasSetupButton: false,
  },
  {
    key: 'store_pickup',
    name: 'Nhận hàng tại cửa hàng',
    description: 'Let customers collect their online orders in your stores.',
    defaultStatus: 'disabled',
    hasSetupButton: true,
  },
  { key: 'dhl_express', name: 'DHL Express', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'envia', name: 'Envia', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'fedex', name: 'FedEx', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'shipstation', name: 'ShipStation', defaultStatus: 'enabled', hasSetupButton: false },
  { key: 'starshipit', name: 'Starshipit', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'ups', name: 'UPS', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'ups_legacy', name: 'UPS (Legacy)', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'dhl_legacy', name: 'DHL Express (Legacy)', defaultStatus: 'disabled', hasSetupButton: true },
  {
    key: 'usps_legacy',
    name: 'United States Postal Service (USPS) (Legacy)',
    defaultStatus: 'disabled',
    hasSetupButton: true,
  },
  {
    key: 'usps',
    name: 'United States Postal Service (USPS)',
    defaultStatus: 'disabled',
    hasSetupButton: true,
  },
  { key: 'easypost', name: 'EasyPost', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'sendcloud', name: 'Sendcloud', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'shiprocket', name: 'Shiprocket', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'bpost', name: 'bpost', defaultStatus: 'disabled', hasSetupButton: true },
];

const PAYMENT_PROVIDERS: StaticProviderDef[] = [
  { key: 'demo', name: 'Demo', defaultStatus: 'test', defaultPublished: true, hasSetupButton: false },
  {
    key: 'wire_transfer',
    name: 'Chuyển khoản ngân hàng',
    defaultStatus: 'disabled',
    defaultPublished: false,
    hasSetupButton: false,
  },
  {
    key: 'cod',
    name: 'Thanh toán khi nhận hàng',
    defaultStatus: 'disabled',
    defaultPublished: false,
    hasSetupButton: false,
  },
  {
    key: 'pay_on_invoice',
    name: 'Pay on Invoice',
    defaultStatus: 'disabled',
    defaultPublished: false,
    hasSetupButton: false,
  },
  { key: 'adyen', name: 'Adyen', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'asiapay', name: 'AsiaPay', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'authorize_net', name: 'Authorize.net', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'buckaroo', name: 'Buckaroo', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'dpo_pay', name: 'DPO Pay', defaultStatus: 'disabled', hasSetupButton: true },
  {
    key: 'amazon_pay',
    name: 'Dịch vụ thanh toán Amazon',
    defaultStatus: 'disabled',
    hasSetupButton: true,
  },
  { key: 'ecpay', name: 'ECPay', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'flutterwave', name: 'Flutterwave', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'sepa', name: 'Ghi nợ trực tiếp SEPA', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'iyzico', name: 'Iyzico', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'mercado_pago', name: 'Mercado Pago', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'mollie', name: 'Mollie', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'nuvei', name: 'Nuvei', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'paypal', name: 'PayPal', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'payu', name: 'PayU', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'paymob', name: 'Paymob', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'qfpay', name: 'QFPay', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'razorpay', name: 'Razorpay', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'redsys', name: 'Redsys', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'stripe', name: 'Stripe', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'toss_payments', name: 'Toss Payments', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'worldline', name: 'Worldline', defaultStatus: 'disabled', hasSetupButton: true },
  { key: 'xendit', name: 'Xendit', defaultStatus: 'disabled', hasSetupButton: true },
];

const CHART_COLORS = ['#3B82F6', '#F59E0B', '#0D9488', '#714B67', '#EC4899', '#6366F1', '#16A34A'];

function normalizeSalesTab(tab: string): string {
  if (tab === 'orders_menu') return 'quotations';
  if (tab === 'products_menu') return 'products';
  if (tab === 'marketplaces_menu') return 'mkt_lazada_shops';
  if (tab === 'reporting_menu') return 'report_sales';
  if (tab === 'config_menu') return 'config_settings';
  return tab || 'quotations';
}

function formatOdooShortDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[2])} thg ${Number(parts[1])}, ${parts[0]}`;
}

function getDaysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function orderStatusLabel(status: SalesOrder['status']): { label: string; cls: string } {
  switch (status) {
    case 'quotation':
      return { label: 'Báo giá', cls: 'bg-slate-100 text-slate-700' };
    case 'sent':
      return { label: 'Báo giá đã gửi', cls: 'bg-sky-50 text-sky-700 border border-sky-200' };
    case 'confirmed':
      return { label: 'Đơn bán hàng', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
    case 'delivered':
      return { label: 'Đơn bán hàng', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
    case 'invoiced':
      return { label: 'Đơn bán hàng', cls: 'bg-teal-50 text-teal-700 border border-teal-200' };
    case 'cancelled':
      return { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-600 border border-rose-200' };
    default:
      return { label: 'Báo giá', cls: 'bg-slate-100 text-slate-700' };
  }
}

function invoiceStatusLabel(st: SalesOrder['invoiceStatus'], orderStatus: SalesOrder['status']): { label: string; cls: string } {
  if (orderStatus === 'cancelled') {
    return { label: 'Không có hóa đơn cần xuất', cls: 'bg-slate-100 text-slate-500' };
  }
  if (st === 'to_invoice') {
    return { label: 'Cần xuất hoá đơn', cls: 'bg-cyan-50 text-cyan-800 border border-cyan-200' };
  }
  if (st === 'invoiced') {
    return { label: 'Đã xuất hoá đơn hết', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  }
  return { label: 'Không có hóa đơn cần xuất', cls: 'bg-slate-100 text-slate-600' };
}

export const SalesModule: React.FC<SalesModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  role,
  salesOrders,
  products,
  contacts,
  crmTeams,
  crmLeads = [],
  stockMoves = [],
  invoices,
  salesMarketplaces,
  salesAmazonOffers,
  salesQuotationTemplates,
  salesProviderConfigs,
  deepLink,
  onNavigateModule,
}) => {
  const currentTab = normalizeSalesTab(activeTab);
  const shortUserName = useMemo(
    () => (userDisplayName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim',
    [userDisplayName]
  );

  // Permissions aligned with RBAC + Super Admin
  const canCreate = isAdmin || role.salesCreate;
  const canEdit = isAdmin || role.salesEdit;
  const canDelete = isAdmin || role.salesDelete;
  const canApprove = isAdmin || role.salesApprove;

  // Seed default sales teams when visiting Teams config
  useEffect(() => {
    if (uid && currentTab === 'config_teams') {
      void ensureCrmDefaultsSeeded(uid, userDisplayName);
    }
  }, [uid, userDisplayName, currentTab]);

  // Shared UI states
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quotations / Orders view states
  const [ordersView, setOrdersView] = useState<OrdersViewMode>('list');
  const [chipMyQuotes, setChipMyQuotes] = useState(true);
  const [chipConfirmedOrders, setChipConfirmedOrders] = useState(true);
  const [kpiBucketFilter, setKpiBucketFilter] = useState<'all' | 'to_confirm' | 'to_deliver' | 'to_invoice'>('all');
  const [periodDays, setPeriodDays] = useState<'7' | '30' | '365' | 'all'>('7');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);

  useEffect(() => {
    if (!deepLink?.query) return;
    const q = deepLink.query.trim();
    setSearch(q);
    setKpiBucketFilter('all');
    setChipMyQuotes(false);
    setChipConfirmedOrders(false);
    const matched =
      salesOrders.find((o) => o.orderNumber.toLowerCase() === q.toLowerCase()) ||
      salesOrders.find((o) => o.customerName.toLowerCase() === q.toLowerCase()) ||
      null;
    if (matched) setSelectedOrder(matched);
  }, [deepLink?.nonce]);

  // Customers view states
  const [customersView, setCustomersView] = useState<'list' | 'kanban'>('list');
  const [chipCustomerInvoiced, setChipCustomerInvoiced] = useState(true);
  const [selectedCustomerName, setSelectedCustomerName] = useState<string | null>(null);
  const [showCreateCustomerModal, setShowCreateCustomerModal] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    name: '',
    isCompany: true,
    email: '',
    phone: '',
    street: '',
    city: 'TP. Hồ Chí Minh',
    countryName: 'Việt Nam',
    notes: '',
  });

  // Products view states
  const [productsView, setProductsView] = useState<'kanban' | 'list' | 'activity'>('kanban');
  const [chipProductSales, setChipProductSales] = useState(true);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    sku: '',
    name: '',
    category: 'Sản phẩm bán hàng',
    unit: 'Đơn vị',
    costPrice: 0,
    salePrice: 100000,
    qtyOnHand: 0,
    minStock: 5,
    warehouse: 'Kho Tổng HCM',
    status: 'active' as 'active' | 'archived',
  });

  // Create Quotation / Order modal states
  const [showCreateOrderModal, setShowCreateOrderModal] = useState(false);
  const [orderFormCustomer, setOrderFormCustomer] = useState('');
  const [orderFormPhone, setOrderFormPhone] = useState('');
  const [orderFormPromised, setOrderFormPromised] = useState(plusDaysISO(5));
  const [orderFormTeam, setOrderFormTeam] = useState('Bán hàng');
  const [orderFormTemplate, setOrderFormTemplate] = useState('');
  const [orderFormTaxRate, setOrderFormTaxRate] = useState(8);
  const [orderFormNotes, setOrderFormNotes] = useState('');
  const [orderFormItems, setOrderFormItems] = useState<SalesOrderItem[]>([
    { productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 },
  ]);

  // Marketplace states
  const [chipMktActive, setChipMktActive] = useState(true);
  const [showMarketplaceModal, setShowMarketplaceModal] = useState(false);
  const [mktForm, setMktForm] = useState({
    id: '',
    platform: 'lazada' as SalesMarketplacePlatform,
    name: '',
    accountHandle: '',
    region: 'Việt Nam',
    defaultSalesperson: shortUserName,
    status: 'active' as 'active' | 'inactive' | 'pending',
    isActive: true,
  });

  // Amazon Offer states
  const [showAmazonOfferModal, setShowAmazonOfferModal] = useState(false);
  const [offerForm, setOfferForm] = useState({
    marketplaceName: 'Amazon.com',
    productId: '',
    productName: '',
    amazonSku: '',
    fulfillmentChannel: 'FBA' as 'FBA' | 'FBM',
    syncInventory: true,
    price: 0,
  });

  // Reporting states
  const [reportView, setReportView] = useState<ReportViewMode>('graph');
  const [reportChartType, setReportChartType] = useState<ChartType>('bar');
  const [reportMetric, setReportMetric] = useState<'qty' | 'total' | 'untaxed_to_invoice'>('qty');
  const [reportCumulative, setReportCumulative] = useState(false);
  const [reportStacked, setReportStacked] = useState(true);
  const [reportSortDir, setReportSortDir] = useState<'desc' | 'asc'>('desc');
  const [showMetricDropdown, setShowMetricDropdown] = useState(false);
  const [chipRepOrders, setChipRepOrders] = useState(true);
  const [chipRepNonRecurring, setChipRepNonRecurring] = useState(true);
  const [chipRep365, setChipRep365] = useState(true);
  const [chipRepGroup, setChipRepGroup] = useState(true);

  useEffect(() => {
    setReportChartType(currentTab === 'report_product' ? 'pie' : 'bar');
    setReportView('graph');
    setShowMetricDropdown(false);
  }, [currentTab]);

  // Configuration -> Teams, Providers, Templates, Settings
  const [teamsView, setTeamsView] = useState<'list' | 'kanban'>('list');
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    id: '',
    name: '',
    emailAlias: '',
    leaderName: shortUserName,
    inPipeline: true,
    inQuotations: true,
    accentColor: '#714B67',
  });

  const [providersView, setProvidersView] = useState<'kanban' | 'list'>('kanban');
  const [providerModal, setProviderModal] = useState<{
    type: 'delivery' | 'payment';
    def: StaticProviderDef;
    status: 'disabled' | 'test' | 'enabled';
    feeAmount: number;
    apiKeyLabel: string;
    notes: string;
  } | null>(null);

  const [chipTplQuotes, setChipTplQuotes] = useState(true);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplForm, setTplForm] = useState({
    id: '',
    name: '',
    templateType: 'quotation' as 'quotation' | 'order',
    validityDays: 30,
    onlineSignature: true,
    onlinePayment: true,
    notes: '',
    items: [] as SalesOrderItem[],
  });

  const [salesSettings, setSalesSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('roar_sales_settings_v1');
      if (saved) return JSON.parse(saved) as Record<string, unknown>;
    } catch {
      // ignore
    }
    return {
      uomEnabled: true,
      variantsEnabled: false,
      quotationTemplates: true,
      onlineSignature: true,
      onlinePayment: true,
      defaultValidityDays: 30,
      invoicePolicy: 'ordered',
      discountsPromotions: true,
      customerPortal: true,
    };
  });

  // ---------------------------------------------------------------------------
  // Filtered Quotes & Orders + KPI calculations
  // ---------------------------------------------------------------------------
  const isOrdersMode = currentTab === 'orders';

  const periodCutoffISO = useMemo(() => {
    if (periodDays === 'all') return '';
    return getDaysAgoISO(Number(periodDays));
  }, [periodDays]);

  const kpiStats = useMemo(() => {
    const toConfirm = salesOrders.filter((o) => o.status === 'quotation' || o.status === 'sent').length;
    const toDeliver = salesOrders.filter(
      (o) =>
        (o.status === 'confirmed' || o.status === 'invoiced') &&
        o.deliveryStatus === 'pending'
    ).length;
    const toInvoice = salesOrders.filter(
      (o) => o.status !== 'cancelled' && o.invoiceStatus === 'to_invoice'
    ).length;

    const confirmedPeriodOrders = salesOrders.filter((o) => {
      if (o.status === 'quotation' || o.status === 'sent' || o.status === 'cancelled') return false;
      if (periodCutoffISO && o.orderDate < periodCutoffISO) return false;
      return true;
    });

    const periodOrderCount = confirmedPeriodOrders.length;
    const periodRevenue = confirmedPeriodOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);

    return {
      toConfirm,
      toDeliver,
      toInvoice,
      periodOrderCount,
      periodRevenue,
    };
  }, [salesOrders, periodCutoffISO]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesOrders.filter((o) => {
      if (isOrdersMode) {
        if (chipConfirmedOrders && (o.status === 'quotation' || o.status === 'sent')) {
          return false;
        }
      } else {
        if (chipMyQuotes) {
          const isMine =
            o.ownerId === uid ||
            o.salespersonName.toLowerCase().includes(shortUserName.toLowerCase()) ||
            o.salespersonName.toLowerCase().includes(userDisplayName.toLowerCase());
          if (!isMine && salesOrders.some((x) => x.ownerId === uid)) return false;
        }
      }

      if (kpiBucketFilter === 'to_confirm' && o.status !== 'quotation' && o.status !== 'sent') {
        return false;
      }
      if (
        kpiBucketFilter === 'to_deliver' &&
        !((o.status === 'confirmed' || o.status === 'invoiced') && o.deliveryStatus === 'pending')
      ) {
        return false;
      }
      if (
        kpiBucketFilter === 'to_invoice' &&
        !(o.status !== 'cancelled' && o.invoiceStatus === 'to_invoice')
      ) {
        return false;
      }

      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q) &&
        !(o.salespersonName || '').toLowerCase().includes(q) &&
        !(o.items || []).some((it) => (it.productName || '').toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [
    salesOrders,
    isOrdersMode,
    chipConfirmedOrders,
    chipMyQuotes,
    uid,
    shortUserName,
    userDisplayName,
    kpiBucketFilter,
    search,
  ]);

  // Keep selectedOrder synced with live snapshot
  const liveSelectedOrder = useMemo(() => {
    if (!selectedOrder) return null;
    return salesOrders.find((o) => o.id === selectedOrder.id) || selectedOrder;
  }, [salesOrders, selectedOrder]);

  // ---------------------------------------------------------------------------
  // Customers Directory combined from `contacts` + `salesOrders` + `invoices`
  // ---------------------------------------------------------------------------
  const customersList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const orderMap = new Map<string, { count: number; total: number; phone: string }>();
    salesOrders.forEach((o) => {
      const key = o.customerName.trim();
      const prev = orderMap.get(key) || { count: 0, total: 0, phone: o.customerPhone || '' };
      prev.count += 1;
      if (o.status !== 'cancelled') prev.total += o.totalAmount || 0;
      if (!prev.phone && o.customerPhone) prev.phone = o.customerPhone;
      orderMap.set(key, prev);
    });

    const invoicedSet = new Set<string>();
    invoices.forEach((inv) => {
      if (inv.type === 'customer_invoice') invoicedSet.add(inv.partnerName.trim().toLowerCase());
    });
    salesOrders.forEach((o) => {
      if (o.status !== 'cancelled') invoicedSet.add(o.customerName.trim().toLowerCase());
    });

    const rows: Array<{
      id: string;
      name: string;
      email: string;
      phone: string;
      activity: string;
      country: string;
      orderCount: number;
      totalRevenue: number;
      avatarColor: string;
      isCompany: boolean;
      city: string;
    }> = [];
    const seen = new Set<string>();

    contacts.forEach((c) => {
      const lower = c.name.trim().toLowerCase();
      seen.add(lower);
      const stats = orderMap.get(c.name.trim()) || { count: 0, total: 0, phone: c.phone };
      rows.push({
        id: c.id,
        name: c.name,
        email: c.email || '',
        phone: c.phone || c.mobile || stats.phone || '',
        activity: c.activitySummary || 'Chưa có hoạt động nào',
        country: c.countryName || '',
        orderCount: stats.count,
        totalRevenue: stats.total,
        avatarColor: c.avatarColor || '#714B67',
        isCompany: c.isCompany,
        city: c.city || '',
      });
    });

    salesOrders.forEach((o) => {
      const lower = o.customerName.trim().toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      const stats = orderMap.get(o.customerName.trim()) || { count: 1, total: o.totalAmount, phone: o.customerPhone };
      rows.push({
        id: `so_cust_${lower}`,
        name: o.customerName,
        email: '',
        phone: stats.phone || '',
        activity: o.activitySummary || `Đơn ${o.orderNumber}`,
        country: 'Việt Nam',
        orderCount: stats.count,
        totalRevenue: stats.total,
        avatarColor: '#0284C7',
        isCompany: true,
        city: '',
      });
    });

    return rows.filter((r) => {
      if (chipCustomerInvoiced && !invoicedSet.has(r.name.trim().toLowerCase())) {
        return false;
      }
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.email.toLowerCase().includes(q) &&
        !r.phone.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [contacts, salesOrders, invoices, chipCustomerInvoiced, search]);

  // ---------------------------------------------------------------------------
  // Products filtered list
  // ---------------------------------------------------------------------------
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (chipProductSales && p.status !== 'active') return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, chipProductSales, search]);

  // ---------------------------------------------------------------------------
  // Marketplaces & Amazon Offers
  // ---------------------------------------------------------------------------
  const currentPlatform: SalesMarketplacePlatform | null = useMemo(() => {
    if (currentTab === 'mkt_lazada_shops') return 'lazada';
    if (currentTab === 'mkt_shopee_shops') return 'shopee';
    if (currentTab === 'mkt_tiktok_shops') return 'tiktok';
    if (currentTab === 'mkt_amazon_accounts') return 'amazon';
    return null;
  }, [currentTab]);

  const filteredMarketplaces = useMemo(() => {
    if (!currentPlatform) return [];
    const q = search.trim().toLowerCase();
    return salesMarketplaces.filter((m) => {
      if (m.platform !== currentPlatform) return false;
      if ((currentPlatform === 'lazada' || currentPlatform === 'shopee') && chipMktActive && !m.isActive) {
        return false;
      }
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.accountHandle.toLowerCase().includes(q) &&
        !m.defaultSalesperson.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [salesMarketplaces, currentPlatform, chipMktActive, search]);

  const filteredAmazonOffers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesAmazonOffers.filter((o) => {
      if (
        q &&
        !o.productName.toLowerCase().includes(q) &&
        !o.amazonSku.toLowerCase().includes(q) &&
        !o.marketplaceName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [salesAmazonOffers, search]);

  // ---------------------------------------------------------------------------
  // Reporting Aggregations (4 Sales Reports)
  // ---------------------------------------------------------------------------
  const reportData = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff365 = getDaysAgoISO(365);

    const eligibleOrders = salesOrders.filter((o) => {
      if (chipRepOrders && (o.status === 'quotation' || o.status === 'sent' || o.status === 'cancelled')) {
        return false;
      }
      if (chipRep365 && o.orderDate < cutoff365) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q) &&
        !o.salespersonName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const getOrderMetricValue = (o: SalesOrder) => {
      if (reportMetric === 'qty') {
        return o.items.reduce((sum, i) => sum + (i.qty || 0), 0);
      }
      if (reportMetric === 'untaxed_to_invoice') {
        return o.invoiceStatus === 'to_invoice' ? o.subtotal || 0 : 0;
      }
      return o.totalAmount || 0;
    };

    const buckets = new Map<string, { label: string; value: number; count: number; totalMoney: number }>();

    if (currentTab === 'report_product') {
      eligibleOrders.forEach((o) => {
        o.items.forEach((item) => {
          const key = item.productName || 'Sản phẩm khác';
          const prev = buckets.get(key) || { label: key, value: 0, count: 0, totalMoney: 0 };
          prev.count += item.qty || 0;
          prev.totalMoney += item.subtotal || 0;
          prev.value +=
            reportMetric === 'qty'
              ? item.qty || 0
              : reportMetric === 'untaxed_to_invoice'
              ? o.invoiceStatus === 'to_invoice'
                ? item.subtotal || 0
                : 0
              : item.subtotal || 0;
          buckets.set(key, prev);
        });
      });
    } else if (currentTab === 'report_salesperson') {
      eligibleOrders.forEach((o) => {
        const key = o.salespersonName || 'Chưa phân công';
        const prev = buckets.get(key) || { label: key, value: 0, count: 0, totalMoney: 0 };
        prev.count += 1;
        prev.totalMoney += o.totalAmount || 0;
        prev.value += getOrderMetricValue(o);
        buckets.set(key, prev);
      });
    } else if (currentTab === 'report_customer') {
      eligibleOrders.forEach((o) => {
        const key = o.customerName || 'Khách lẻ';
        const prev = buckets.get(key) || { label: key, value: 0, count: 0, totalMoney: 0 };
        prev.count += 1;
        prev.totalMoney += o.totalAmount || 0;
        prev.value += getOrderMetricValue(o);
        buckets.set(key, prev);
      });
    } else {
      eligibleOrders.forEach((o) => {
        const key = o.orderDate ? o.orderDate.slice(0, 7) : 'Không xác định';
        const label =
          key === 'Không xác định'
            ? key
            : `Thg ${Number(key.slice(5, 7))} ${key.slice(0, 4)}`;
        const prev = buckets.get(key) || { label, value: 0, count: 0, totalMoney: 0 };
        prev.count += 1;
        prev.totalMoney += o.totalAmount || 0;
        prev.value += getOrderMetricValue(o);
        buckets.set(key, prev);
      });
    }

    const sorted = Array.from(buckets.values()).sort((a, b) =>
      reportSortDir === 'desc' ? b.value - a.value : a.value - b.value
    );

    if (reportCumulative && currentTab === 'report_sales') {
      let running = 0;
      return {
        orders: eligibleOrders,
        series: sorted.map((s) => {
          running += s.value;
          return { ...s, value: running };
        }),
      };
    }

    return { orders: eligibleOrders, series: sorted };
  }, [
    salesOrders,
    currentTab,
    search,
    chipRepOrders,
    chipRep365,
    reportMetric,
    reportSortDir,
    reportCumulative,
  ]);

  // ---------------------------------------------------------------------------
  // Handlers: Quotations & Orders
  // ---------------------------------------------------------------------------
  const openNewQuotationModal = () => {
    setOrderFormCustomer('');
    setOrderFormPhone('');
    setOrderFormPromised(plusDaysISO(5));
    setOrderFormTeam(crmTeams[0]?.name || 'Bán hàng');
    setOrderFormTemplate('');
    setOrderFormTaxRate(8);
    setOrderFormNotes('');
    setOrderFormItems([{ productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 }]);
    setShowCreateOrderModal(true);
  };

  const applyTemplateToOrderForm = (tplId: string) => {
    setOrderFormTemplate(tplId);
    const tpl = salesQuotationTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    if (tpl.validityDays > 0) setOrderFormPromised(plusDaysISO(tpl.validityDays));
    if (tpl.notes) setOrderFormNotes(tpl.notes);
    if (tpl.items && tpl.items.length > 0) {
      setOrderFormItems(tpl.items.map((it) => ({ ...it })));
    }
  };

  const updateOrderFormItem = (
    idx: number,
    patch: Partial<SalesOrderItem> & { selectProductId?: string }
  ) => {
    setOrderFormItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (patch.selectProductId !== undefined) {
          const prod = products.find((p) => p.id === patch.selectProductId);
          if (!prod) return row;
          const qty = row.qty || 1;
          return {
            productId: prod.id,
            productName: prod.name,
            qty,
            unitPrice: prod.salePrice,
            subtotal: qty * prod.salePrice,
          };
        }
        const nextQty = patch.qty !== undefined ? Math.max(1, patch.qty) : row.qty;
        const nextPrice =
          patch.unitPrice !== undefined ? Math.max(0, patch.unitPrice) : row.unitPrice;
        return {
          ...row,
          ...patch,
          qty: nextQty,
          unitPrice: nextPrice,
          subtotal: nextQty * nextPrice,
        };
      })
    );
  };

  const draftSubtotal = orderFormItems.reduce((s, i) => s + i.subtotal, 0);
  const draftTax = Math.round((draftSubtotal * orderFormTaxRate) / 100);
  const draftTotal = draftSubtotal + draftTax;

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = orderFormItems.filter((i) => i.productId && i.qty > 0);
    if (!orderFormCustomer.trim() || validItems.length === 0) {
      setFeedback('Vui lòng nhập khách hàng và chọn ít nhất 1 sản phẩm.');
      return;
    }

    const id = sanitizeId('so');
    const orderNum = `S${String(salesOrders.length + 1).padStart(5, '0')}`;
    const tplName = salesQuotationTemplates.find((t) => t.id === orderFormTemplate)?.name || '';
    setBusyId('create_order');
    try {
      await setDoc(doc(db, 'salesOrders', id), {
        orderNumber: orderNum,
        customerName: orderFormCustomer.trim().slice(0, 120),
        customerPhone: orderFormPhone.trim().slice(0, 30),
        salespersonName: (userDisplayName || 'Nhân viên kinh doanh').slice(0, 80),
        orderDate: todayISO(),
        promisedDelivery: orderFormPromised.slice(0, 30),
        activitySummary: '',
        templateName: tplName.slice(0, 120),
        teamName: (orderFormTeam || 'Bán hàng').slice(0, 80),
        status: isOrdersMode ? 'confirmed' : 'quotation',
        items: validItems,
        subtotal: draftSubtotal,
        taxRate: orderFormTaxRate,
        taxAmount: draftTax,
        totalAmount: draftTotal,
        invoiceStatus: isOrdersMode ? 'to_invoice' : 'nothing',
        deliveryStatus: 'pending',
        notes: orderFormNotes.trim().slice(0, 500),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowCreateOrderModal(false);
      setFeedback(`Đã tạo ${isOrdersMode ? 'đơn bán hàng' : 'báo giá'} ${orderNum}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `salesOrders/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkSent = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'salesOrders', order.id), {
        status: 'sent',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã gửi báo giá ${order.orderNumber} cho khách hàng.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'salesOrders', order.id), {
        status: 'confirmed',
        invoiceStatus: 'to_invoice',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã xác nhận đơn hàng ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'salesOrders', order.id), {
        status: 'cancelled',
        invoiceStatus: 'nothing',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã hủy đơn ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeliverOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      const batch = writeBatch(db);
      for (const line of order.items) {
        const prod = products.find((p) => p.id === line.productId);
        if (prod) {
          const moveId = sanitizeId('move');
          batch.set(doc(db, 'stockMoves', moveId), {
            reference: `WH/OUT/${order.orderNumber}`.slice(0, 40),
            productId: prod.id,
            productName: prod.name,
            moveType: 'out',
            quantity: line.qty,
            warehouse: prod.warehouse,
            partnerName: order.customerName,
            status: 'done',
            note: `Xuất kho giao đơn bán ${order.orderNumber}`.slice(0, 300),
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'products', prod.id), {
            qtyOnHand: Math.max(0, prod.qtyOnHand - line.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'salesOrders', order.id), {
        status: order.invoiceStatus === 'invoiced' ? 'invoiced' : 'delivered',
        deliveryStatus: 'done',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`Đã xuất kho giao hàng cho ${order.orderNumber} và cập nhật tồn kho.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateInvoiceFromOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      const batch = writeBatch(db);
      const invId = sanitizeId('inv');
      const invNum = `INV/2026/${String(Math.floor(1000 + Math.random() * 9000))}`;
      batch.set(doc(db, 'invoices', invId), {
        invoiceNumber: invNum,
        type: 'customer_invoice',
        partnerName: order.customerName,
        sourceOrderNumber: order.orderNumber,
        invoiceDate: todayISO(),
        dueDate: plusDaysISO(15),
        untaxedAmount: order.subtotal,
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        amountPaid: 0,
        status: 'draft',
        paymentMethod: 'transfer',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'salesOrders', order.id), {
        status: 'invoiced',
        invoiceStatus: 'invoiced',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`Đã tạo hóa đơn nháp ${invNum} và đồng bộ sang phân hệ Kế toán.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'invoices');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateOrderActivity = async (order: SalesOrder, summary: string) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'salesOrders', order.id), {
        activitySummary: summary.trim().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã cập nhật hoạt động cho ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await deleteDoc(doc(db, 'salesOrders', order.id));
      if (selectedOrder?.id === order.id) setSelectedOrder(null);
      setFeedback(`Đã xóa ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Handlers: Customers
  // ---------------------------------------------------------------------------
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerForm.name.trim()) return;
    const id = sanitizeId('contact');
    setBusyId('create_customer');
    try {
      await setDoc(doc(db, 'contacts', id), {
        name: customerForm.name.trim().slice(0, 120),
        isCompany: customerForm.isCompany,
        parentCompany: '',
        jobTitle: '',
        email: customerForm.email.trim().slice(0, 160),
        phone: customerForm.phone.trim().slice(0, 30),
        mobile: '',
        website: '',
        vat: '',
        street: customerForm.street.trim().slice(0, 160),
        city: customerForm.city.trim().slice(0, 80),
        stateName: customerForm.city.trim().slice(0, 80),
        zip: '',
        countryName: customerForm.countryName.trim().slice(0, 80),
        industryName: 'Bán lẻ / Thương mại',
        tagNames: 'Khách hàng',
        activitySummary: 'Chưa có hoạt động nào',
        notes: customerForm.notes.trim().slice(0, 500),
        avatarColor: '#714B67',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowCreateCustomerModal(false);
      setCustomerForm({
        name: '',
        isCompany: true,
        email: '',
        phone: '',
        street: '',
        city: 'TP. Hồ Chí Minh',
        countryName: 'Việt Nam',
        notes: '',
      });
      setFeedback(`Đã tạo khách hàng "${customerForm.name.trim()}" trong sổ địa chỉ.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contacts/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Handlers: Products
  // ---------------------------------------------------------------------------
  const openProductModal = (prod?: Product) => {
    if (prod) {
      setEditingProduct(prod);
      setProductForm({
        sku: prod.sku,
        name: prod.name,
        category: prod.category,
        unit: prod.unit,
        costPrice: prod.costPrice,
        salePrice: prod.salePrice,
        qtyOnHand: prod.qtyOnHand,
        minStock: prod.minStock,
        warehouse: prod.warehouse,
        status: prod.status,
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        sku: `SP_${String(products.length + 1).padStart(4, '0')}`,
        name: '',
        category: 'Sản phẩm bán hàng',
        unit: 'Đơn vị',
        costPrice: 0,
        salePrice: 100000,
        qtyOnHand: 0,
        minStock: 5,
        warehouse: 'Kho Tổng HCM',
        status: 'active',
      });
    }
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.sku.trim()) return;
    setBusyId('save_product');
    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), {
          sku: productForm.sku.trim().slice(0, 40),
          name: productForm.name.trim().slice(0, 120),
          category: productForm.category.trim().slice(0, 60) || 'Sản phẩm bán hàng',
          unit: productForm.unit.trim().slice(0, 24) || 'Đơn vị',
          costPrice: Math.max(0, Number(productForm.costPrice) || 0),
          salePrice: Math.max(0, Number(productForm.salePrice) || 0),
          minStock: Math.max(0, Number(productForm.minStock) || 0),
          warehouse: productForm.warehouse.trim().slice(0, 80) || 'Kho Tổng HCM',
          status: productForm.status,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã cập nhật sản phẩm "${productForm.name.trim()}".`);
      } else {
        const id = sanitizeId('prod');
        await setDoc(doc(db, 'products', id), {
          sku: productForm.sku.trim().slice(0, 40),
          name: productForm.name.trim().slice(0, 120),
          category: productForm.category.trim().slice(0, 60) || 'Sản phẩm bán hàng',
          unit: productForm.unit.trim().slice(0, 24) || 'Đơn vị',
          costPrice: Math.max(0, Number(productForm.costPrice) || 0),
          salePrice: Math.max(0, Number(productForm.salePrice) || 0),
          qtyOnHand: Math.max(0, Number(productForm.qtyOnHand) || 0),
          qtyReserved: 0,
          minStock: Math.max(0, Number(productForm.minStock) || 0),
          warehouse: productForm.warehouse.trim().slice(0, 80) || 'Kho Tổng HCM',
          status: productForm.status,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã thêm sản phẩm mới "${productForm.name.trim()}".`);
      }
      setShowProductModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Handlers: Marketplaces & Amazon Offers
  // ---------------------------------------------------------------------------
  const openMarketplaceModal = (platform: SalesMarketplacePlatform, existing?: SalesMarketplace) => {
    if (existing) {
      setMktForm({
        id: existing.id,
        platform: existing.platform,
        name: existing.name,
        accountHandle: existing.accountHandle,
        region: existing.region,
        defaultSalesperson: existing.defaultSalesperson,
        status: existing.status,
        isActive: existing.isActive,
      });
    } else {
      setMktForm({
        id: '',
        platform,
        name: '',
        accountHandle: '',
        region: platform === 'amazon' ? 'US / Global' : 'Việt Nam',
        defaultSalesperson: shortUserName,
        status: 'active',
        isActive: true,
      });
    }
    setShowMarketplaceModal(true);
  };

  const handleSaveMarketplace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mktForm.name.trim()) return;
    setBusyId('save_mkt');
    try {
      if (mktForm.id) {
        await updateDoc(doc(db, 'salesMarketplaces', mktForm.id), {
          name: mktForm.name.trim().slice(0, 120),
          accountHandle: mktForm.accountHandle.trim().slice(0, 120),
          region: mktForm.region.trim().slice(0, 60),
          defaultSalesperson: mktForm.defaultSalesperson.trim().slice(0, 100),
          lastOrderSync: todayISO(),
          status: mktForm.status,
          isActive: mktForm.isActive,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã cập nhật gian hàng "${mktForm.name.trim()}".`);
      } else {
        const id = sanitizeId('mkt');
        await setDoc(doc(db, 'salesMarketplaces', id), {
          platform: mktForm.platform,
          name: mktForm.name.trim().slice(0, 120),
          accountHandle: mktForm.accountHandle.trim().slice(0, 120),
          region: mktForm.region.trim().slice(0, 60),
          defaultSalesperson: mktForm.defaultSalesperson.trim().slice(0, 100),
          lastOrderSync: todayISO(),
          status: mktForm.status,
          isActive: mktForm.isActive,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã kết nối gian hàng "${mktForm.name.trim()}".`);
      }
      setShowMarketplaceModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'salesMarketplaces');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncMarketplace = async (mkt: SalesMarketplace) => {
    setBusyId(mkt.id);
    try {
      await updateDoc(doc(db, 'salesMarketplaces', mkt.id), {
        lastOrderSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
        status: 'active',
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã đồng bộ đơn hàng từ "${mkt.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesMarketplaces/${mkt.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMarketplace = async (mkt: SalesMarketplace) => {
    setBusyId(mkt.id);
    try {
      await deleteDoc(doc(db, 'salesMarketplaces', mkt.id));
      setFeedback(`Đã xóa gian hàng "${mkt.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesMarketplaces/${mkt.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateAmazonOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerForm.amazonSku.trim()) return;
    const prod = products.find((p) => p.id === offerForm.productId);
    const prodName = prod?.name || offerForm.productName.trim();
    if (!prodName) return;

    const id = sanitizeId('amz_offer');
    setBusyId('save_offer');
    try {
      await setDoc(doc(db, 'salesAmazonOffers', id), {
        marketplaceName: offerForm.marketplaceName.trim().slice(0, 100) || 'Amazon.com',
        productId: prod?.id || '',
        productName: prodName.slice(0, 120),
        amazonSku: offerForm.amazonSku.trim().slice(0, 60),
        fulfillmentChannel: offerForm.fulfillmentChannel,
        syncInventory: offerForm.syncInventory,
        price: Math.max(0, Number(offerForm.price) || prod?.salePrice || 0),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowAmazonOfferModal(false);
      setOfferForm({
        marketplaceName: 'Amazon.com',
        productId: '',
        productName: '',
        amazonSku: '',
        fulfillmentChannel: 'FBA',
        syncInventory: true,
        price: 0,
      });
      setFeedback(`Đã tạo ưu đãi Amazon SKU "${offerForm.amazonSku.trim()}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `salesAmazonOffers/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleOfferSync = async (offer: SalesAmazonOffer) => {
    setBusyId(offer.id);
    try {
      await updateDoc(doc(db, 'salesAmazonOffers', offer.id), {
        syncInventory: !offer.syncInventory,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesAmazonOffers/${offer.id}`);
    } finally {
      setBusyId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Handlers: Teams, Providers, Quotation Templates, Settings
  // ---------------------------------------------------------------------------
  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamForm.name.trim()) return;
    setBusyId('save_team');
    try {
      if (teamForm.id) {
        await updateDoc(doc(db, 'crmTeams', teamForm.id), {
          name: teamForm.name.trim().slice(0, 80),
          emailAlias: teamForm.emailAlias.trim().slice(0, 160),
          leaderName: teamForm.leaderName.trim().slice(0, 100),
          inPipeline: teamForm.inPipeline,
          inQuotations: teamForm.inQuotations,
          accentColor: teamForm.accentColor,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã cập nhật bộ phận "${teamForm.name.trim()}".`);
      } else {
        const id = sanitizeId('crm_team');
        await setDoc(doc(db, 'crmTeams', id), {
          name: teamForm.name.trim().slice(0, 80),
          emailAlias: teamForm.emailAlias.trim().slice(0, 160),
          leaderName: teamForm.leaderName.trim().slice(0, 100),
          inPipeline: teamForm.inPipeline,
          inQuotations: teamForm.inQuotations,
          accentColor: teamForm.accentColor,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã thêm bộ phận "${teamForm.name.trim()}".`);
      }
      setShowTeamModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'crmTeams');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTeam = async (team: CrmTeam) => {
    setBusyId(team.id);
    try {
      await deleteDoc(doc(db, 'crmTeams', team.id));
      setFeedback(`Đã xóa bộ phận "${team.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `crmTeams/${team.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const openProviderConfigModal = (type: 'delivery' | 'payment', def: StaticProviderDef) => {
    const existing = salesProviderConfigs.find(
      (c) => c.providerType === type && c.providerKey === def.key
    );
    setProviderModal({
      type,
      def,
      status: existing?.status || def.defaultStatus,
      feeAmount: existing?.feeAmount ?? 0,
      apiKeyLabel: existing?.apiKeyLabel || '',
      notes: existing?.notes || '',
    });
  };

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerModal) return;
    const { type, def, status, feeAmount, apiKeyLabel, notes } = providerModal;
    const id = `prov_${type}_${def.key}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const existing = salesProviderConfigs.find((c) => c.id === id);
    setBusyId('save_provider');
    try {
      if (existing) {
        await updateDoc(doc(db, 'salesProviderConfigs', id), {
          status,
          feeAmount: Math.max(0, Number(feeAmount) || 0),
          apiKeyLabel: apiKeyLabel.trim().slice(0, 120),
          notes: notes.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'salesProviderConfigs', id), {
          providerType: type,
          providerKey: def.key,
          name: def.name.slice(0, 100),
          status,
          feeAmount: Math.max(0, Number(feeAmount) || 0),
          apiKeyLabel: apiKeyLabel.trim().slice(0, 120),
          notes: notes.trim().slice(0, 300),
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setProviderModal(null);
      setFeedback(`Đã lưu cấu hình "${def.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `salesProviderConfigs/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplForm.name.trim()) return;
    setBusyId('save_tpl');
    try {
      const validItems = tplForm.items.filter((i) => i.productId && i.qty > 0);
      if (tplForm.id) {
        await updateDoc(doc(db, 'salesQuotationTemplates', tplForm.id), {
          name: tplForm.name.trim().slice(0, 120),
          templateType: tplForm.templateType,
          validityDays: Math.min(365, Math.max(0, Number(tplForm.validityDays) || 30)),
          onlineSignature: tplForm.onlineSignature,
          onlinePayment: tplForm.onlinePayment,
          notes: tplForm.notes.trim().slice(0, 500),
          items: validItems,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã cập nhật mẫu "${tplForm.name.trim()}".`);
      } else {
        const id = sanitizeId('tpl');
        await setDoc(doc(db, 'salesQuotationTemplates', id), {
          name: tplForm.name.trim().slice(0, 120),
          templateType: tplForm.templateType,
          validityDays: Math.min(365, Math.max(0, Number(tplForm.validityDays) || 30)),
          onlineSignature: tplForm.onlineSignature,
          onlinePayment: tplForm.onlinePayment,
          notes: tplForm.notes.trim().slice(0, 500),
          items: validItems,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã tạo mẫu báo giá "${tplForm.name.trim()}".`);
      }
      setShowTemplateModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'salesQuotationTemplates');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTemplate = async (tpl: SalesQuotationTemplate) => {
    setBusyId(tpl.id);
    try {
      await deleteDoc(doc(db, 'salesQuotationTemplates', tpl.id));
      setFeedback(`Đã xóa mẫu "${tpl.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesQuotationTemplates/${tpl.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportOrdersCSV = () => {
    const header = ['Số', 'Ngày đặt hàng', 'Promised Delivery', 'Khách hàng', 'Chuyên viên', 'Tổng', 'Trạng thái', 'Trạng thái hóa đơn'];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      o.orderDate,
      o.promisedDelivery || '',
      o.customerName,
      o.salespersonName,
      String(o.totalAmount || 0),
      orderStatusLabel(o.status).label,
      invoiceStatusLabel(o.invoiceStatus, o.status).label,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab}_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportReportCSV = () => {
    const header = ['Nhóm', 'Số đơn / SL', 'Giá trị'];
    const rows = reportData.series.map((s) => [s.label, String(s.count), String(s.value)]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTab}_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveSalesSettings = () => {
    try {
      localStorage.setItem('roar_sales_settings_v1', JSON.stringify(salesSettings));
    } catch {
      // ignore
    }
    setFeedback('Đã lưu cài đặt phân hệ Bán hàng.');
  };

  // Feedback Banner
  const renderFeedback = () =>
    feedback ? (
      <div className="mx-4 sm:mx-6 mt-3 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
        <span>{feedback}</span>
        <button
          type="button"
          onClick={() => setFeedback(null)}
          className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : null;

  // ===========================================================================
  // VIEW 1: QUOTATIONS & ORDERS (Báo giá / Đơn bán hàng)
  // ===========================================================================
  const renderQuotationsAndOrders = () => {
    const viewIcons: Array<{ id: OrdersViewMode; icon: React.ReactNode; label: string }> = [
      { id: 'list', icon: <ListIcon className="w-3.5 h-3.5" />, label: 'Danh sách' },
      { id: 'kanban', icon: <LayoutGrid className="w-3.5 h-3.5" />, label: 'Kanban' },
      { id: 'map', icon: <MapPin className="w-3.5 h-3.5" />, label: 'Bản đồ' },
      { id: 'calendar', icon: <CalendarIcon className="w-3.5 h-3.5" />, label: 'Lịch' },
      { id: 'pivot', icon: <Table2 className="w-3.5 h-3.5" />, label: 'Pivot' },
      { id: 'graph', icon: <BarChart3 className="w-3.5 h-3.5" />, label: 'Biểu đồ' },
      { id: 'activity', icon: <Clock className="w-3.5 h-3.5" />, label: 'Hoạt động' },
    ];

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {renderFeedback()}

        {/* Odoo Control Panel */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {canCreate && (
              <button
                type="button"
                onClick={openNewQuotationModal}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md transition-colors cursor-pointer"
              >
                Mới
              </button>
            )}
            <h1 className="text-base font-semibold text-slate-900">
              {isOrdersMode ? 'Đơn bán hàng' : 'Báo giá'}
            </h1>
            <button
              type="button"
              onClick={handleExportOrdersCSV}
              title="Xuất Excel / CSV"
              className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* Search Pill */}
          <div className="flex-1 max-w-xl min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg focus-within:border-teal-600">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {!isOrdersMode && chipMyQuotes && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Báo giá của tôi</span>
                  <button
                    type="button"
                    onClick={() => setChipMyQuotes(false)}
                    className="hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {isOrdersMode && chipConfirmedOrders && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Đơn bán hàng</span>
                  <button
                    type="button"
                    onClick={() => setChipConfirmedOrders(false)}
                    className="hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {kpiBucketFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-sky-100 text-sky-800 rounded">
                  <span>
                    {kpiBucketFilter === 'to_confirm'
                      ? 'To Confirm'
                      : kpiBucketFilter === 'to_deliver'
                      ? 'To Deliver'
                      : 'Cần xuất hoá đơn'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setKpiBucketFilter('all')}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5 text-slate-800"
              />
            </div>
          </div>

          {/* Right Pager & 7-icon Switcher */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-mono tabular-nums hidden sm:inline">
              {filteredOrders.length > 0 ? `1-${filteredOrders.length} / ${filteredOrders.length}` : '0 / 0'}
            </span>
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
              {viewIcons.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  title={v.label}
                  onClick={() => setOrdersView(v.id)}
                  className={`p-1.5 transition-colors cursor-pointer ${
                    ordersView === v.id
                      ? 'bg-slate-200/80 text-slate-900'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  {v.icon}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Odoo Sales KPI Pastel Summary Strip */}
        <div className="px-4 sm:px-6 py-3 flex flex-wrap items-stretch justify-between gap-3 border-b border-slate-100 bg-slate-50/40">
          <div className="flex flex-wrap items-center gap-2.5">
            {!isOrdersMode && (
              <button
                type="button"
                onClick={() =>
                  setKpiBucketFilter((p) => (p === 'to_confirm' ? 'all' : 'to_confirm'))
                }
                className={`min-w-[116px] px-4 py-2 rounded-lg text-center transition-all cursor-pointer border ${
                  kpiBucketFilter === 'to_confirm'
                    ? 'border-amber-500 ring-2 ring-amber-200'
                    : 'border-amber-200/60'
                } bg-[#FDEBD8]`}
              >
                <div className="text-sm font-bold text-amber-800 tabular-nums">
                  {kpiStats.toConfirm}
                </div>
                <div className="text-xs font-medium text-amber-900">To Confirm</div>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setKpiBucketFilter((p) => (p === 'to_deliver' ? 'all' : 'to_deliver'))
              }
              className={`min-w-[116px] px-4 py-2 rounded-lg text-center transition-all cursor-pointer border ${
                kpiBucketFilter === 'to_deliver'
                  ? 'border-violet-500 ring-2 ring-violet-200'
                  : 'border-violet-200/60'
              } bg-[#EAE4F7]`}
            >
              <div className="text-sm font-bold text-violet-900 tabular-nums">
                {kpiStats.toDeliver}
              </div>
              <div className="text-xs font-medium text-violet-950">To Deliver</div>
            </button>
            <button
              type="button"
              onClick={() =>
                setKpiBucketFilter((p) => (p === 'to_invoice' ? 'all' : 'to_invoice'))
              }
              className={`min-w-[140px] px-4 py-2 rounded-lg text-center transition-all cursor-pointer border ${
                kpiBucketFilter === 'to_invoice'
                  ? 'border-cyan-600 ring-2 ring-cyan-200'
                  : 'border-cyan-200/70'
              } bg-[#DCF1F6]`}
            >
              <div className="text-sm font-bold text-cyan-900 tabular-nums">
                {kpiStats.toInvoice}
              </div>
              <div className="text-xs font-medium text-cyan-950">Cần xuất hoá đơn</div>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg px-4 py-2 flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={periodDays}
                onChange={(e) => setPeriodDays(e.target.value as '7' | '30' | '365' | 'all')}
                className="text-xs font-medium bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="7">7 ngày qua</option>
                <option value="30">30 ngày qua</option>
                <option value="365">365 ngày qua</option>
                <option value="all">Toàn thời gian</option>
              </select>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Đơn bán hàng</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {kpiStats.periodOrderCount}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  {kpiStats.periodOrderCount > 0 ? 'đơn' : 'N/A'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Sales Revenue</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {formatVND(kpiStats.periodRevenue)}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  {kpiStats.periodRevenue > 0 ? '' : 'N/A'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content + Optional Detail Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className={liveSelectedOrder ? 'lg:col-span-7 border-r border-slate-200' : 'lg:col-span-12'}>
            {ordersView === 'list' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={
                            filteredOrders.length > 0 &&
                            selectedOrderIds.length === filteredOrders.length
                          }
                          onChange={(e) =>
                            setSelectedOrderIds(
                              e.target.checked ? filteredOrders.map((o) => o.id) : []
                            )
                          }
                        />
                      </th>
                      <th className="py-2.5 px-3 font-semibold">Số</th>
                      <th className="py-2.5 px-3 font-semibold">Ngày đặt hàng</th>
                      <th className="py-2.5 px-3 font-semibold">Promised Delivery</th>
                      <th className="py-2.5 px-3 font-semibold">Khách hàng</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Tổng</th>
                      <th className="py-2.5 px-3 font-semibold">Trạng thái</th>
                      <th className="py-2.5 px-3 font-semibold">Trạng thái hóa đơn</th>
                      <th className="py-2.5 px-3 font-semibold">Hoạt động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-16 px-6">
                          <div className="max-w-md mx-auto text-center space-y-3">
                            <div className="w-16 h-16 rounded-full bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mx-auto">
                              <ShoppingBag className="w-8 h-8" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900">
                              {isOrdersMode
                                ? 'Tạo một báo giá mới, bước đầu tiên trong hoạt động bán hàng!'
                                : 'Đánh bại đối thủ bằng các báo giá bắt mắt!'}
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              {isOrdersMode
                                ? 'Sau khi báo giá được xác nhận, nó sẽ trở thành một đơn bán hàng. Bạn sẽ có thể tạo hóa đơn và nhận thanh toán.'
                                : 'Tăng doanh số bán hàng nhờ thanh toán hoặc chữ ký online, bán thêm và cổng thông tin khách hàng ưu việt.'}
                            </p>
                            {canCreate && (
                              <button
                                type="button"
                                onClick={openNewQuotationModal}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Tạo báo giá mới</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => {
                        const st = orderStatusLabel(o.status);
                        const invSt = invoiceStatusLabel(o.invoiceStatus, o.status);
                        const checked = selectedOrderIds.includes(o.id);
                        return (
                          <tr
                            key={o.id}
                            onClick={() => setSelectedOrder(o)}
                            className={`cursor-pointer transition-colors ${
                              liveSelectedOrder?.id === o.id
                                ? 'bg-[#714B67]/[0.06]'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td
                              className="py-2.5 px-3"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedOrderIds((prev) =>
                                    e.target.checked
                                      ? [...prev, o.id]
                                      : prev.filter((x) => x !== o.id)
                                  )
                                }
                              />
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 font-mono">
                              {o.orderNumber}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                              {formatOdooShortDate(o.orderDate)}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                              {o.promisedDelivery ? formatOdooShortDate(o.promisedDelivery) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-800">
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded bg-[#714B67]/15 text-[#714B67] text-[10px] font-bold flex items-center justify-center shrink-0">
                                  {o.customerName.charAt(0).toUpperCase()}
                                </span>
                                <span className="truncate max-w-[180px]">{o.customerName}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                              {formatVND(o.totalAmount)}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${st.cls}`}>
                                {st.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${invSt.cls}`}>
                                {invSt.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500">
                              <div className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate max-w-[120px]">
                                  {o.activitySummary || 'Chưa lên lịch'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {ordersView === 'kanban' && (
              <div className="p-4 sm:p-6 bg-slate-50/50 grid grid-cols-1 md:grid-cols-4 gap-4 overflow-x-auto">
                {[
                  { id: 'quotation', title: 'Báo giá', statuses: ['quotation'] },
                  { id: 'sent', title: 'Báo giá đã gửi', statuses: ['sent'] },
                  { id: 'confirmed', title: 'Đơn bán hàng', statuses: ['confirmed', 'delivered'] },
                  { id: 'invoiced', title: 'Đã xuất HĐ', statuses: ['invoiced'] },
                ].map((col) => {
                  const colOrders = filteredOrders.filter((o) => col.statuses.includes(o.status));
                  const colSum = colOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
                  return (
                    <div key={col.id} className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-bold text-slate-800">{col.title}</span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {colOrders.length} · {formatVND(colSum)}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {colOrders.length === 0 ? (
                          <p className="text-[11px] text-slate-400 py-4 text-center">Trống</p>
                        ) : (
                          colOrders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => setSelectedOrder(o)}
                              className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#714B67] bg-white transition-colors cursor-pointer space-y-1"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-900">{o.customerName}</span>
                                <span className="text-[11px] font-mono text-slate-500">{o.orderNumber}</span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-500">
                                <span>{formatOdooShortDate(o.orderDate)}</span>
                                <span className="font-semibold text-slate-800">{formatVND(o.totalAmount)}</span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {ordersView === 'calendar' && (
              <div className="p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Lịch đặt hàng & Ngày giao dự kiến</h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredOrders.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">Chưa có đơn hàng nào trong lịch.</div>
                  ) : (
                    filteredOrders.map((o) => (
                      <div
                        key={o.id}
                        onClick={() => setSelectedOrder(o)}
                        className="p-3.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-1 rounded bg-[#714B67]/10 text-[#714B67] font-mono font-semibold">
                            {o.promisedDelivery || o.orderDate}
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900">{o.orderNumber} · {o.customerName}</p>
                            <p className="text-slate-500">Ngày đặt: {o.orderDate} · NV: {o.salespersonName}</p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-slate-900">{formatVND(o.totalAmount)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {ordersView === 'pivot' && (
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Bảng Pivot Khách hàng × Doanh số</h3>
                  <button
                    type="button"
                    onClick={handleExportOrdersCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất CSV</span>
                  </button>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Khách hàng</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Báo giá</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Đơn xác nhận</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Tổng tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {Array.from(
                        filteredOrders.reduce((acc, o) => {
                          const cur = acc.get(o.customerName) || { quotes: 0, confirmed: 0, total: 0 };
                          if (o.status === 'quotation' || o.status === 'sent') cur.quotes += 1;
                          else if (o.status !== 'cancelled') cur.confirmed += 1;
                          if (o.status !== 'cancelled') cur.total += o.totalAmount || 0;
                          acc.set(o.customerName, cur);
                          return acc;
                        }, new Map<string, { quotes: number; confirmed: number; total: number }>())
                      ).map(([cust, val]) => (
                        <tr key={cust}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{cust}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{val.quotes}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{val.confirmed}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                            {formatVND(val.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {ordersView === 'graph' && (
              <div className="p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Biểu đồ doanh số theo đơn hàng</h3>
                {filteredOrders.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">Chưa có dữ liệu biểu đồ.</p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredOrders.map((o) => {
                      const maxVal = Math.max(...filteredOrders.map((x) => x.totalAmount || 1), 1);
                      const pct = Math.max(4, Math.round(((o.totalAmount || 0) / maxVal) * 100));
                      return (
                        <div key={o.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-800">{o.orderNumber} · {o.customerName}</span>
                            <span className="font-mono font-semibold text-slate-900">{formatVND(o.totalAmount)}</span>
                          </div>
                          <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-[#714B67] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {ordersView === 'map' && (
              <div className="p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Phân bố địa lý khách hàng</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredOrders.map((o) => {
                    const matched = contacts.find(
                      (c) => c.name.trim().toLowerCase() === o.customerName.trim().toLowerCase()
                    );
                    return (
                      <div
                        key={o.id}
                        onClick={() => setSelectedOrder(o)}
                        className="p-3.5 border border-slate-200 rounded-xl hover:border-[#714B67] cursor-pointer space-y-1"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <MapPin className="w-3.5 h-3.5 text-[#714B67]" />
                          <span>{matched?.city || matched?.countryName || 'Việt Nam'}</span>
                        </div>
                        <p className="text-xs text-slate-700">{o.customerName}</p>
                        <p className="text-xs font-mono font-semibold text-slate-900">{formatVND(o.totalAmount)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {ordersView === 'activity' && (
              <div className="p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Hoạt động tiếp theo trên báo giá & đơn hàng</h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {filteredOrders.map((o) => (
                    <div key={o.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{o.orderNumber} · {o.customerName}</p>
                        <p className="text-slate-500">Hoạt động: {o.activitySummary || 'Chưa lên lịch'}</p>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderActivity(o, 'Gọi điện xác nhận báo giá')}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-slate-700 cursor-pointer"
                          >
                            + Gọi điện
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderActivity(o, 'Hoàn tất theo dõi')}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded cursor-pointer"
                          >
                            Hoàn tất
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Detail Slide / Right Pane */}
          {liveSelectedOrder && (
            <div className="lg:col-span-5 p-5 bg-white space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {liveSelectedOrder.orderNumber} · {liveSelectedOrder.orderDate}
                    {liveSelectedOrder.teamName ? ` · ${liveSelectedOrder.teamName}` : ''}
                  </p>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {liveSelectedOrder.customerName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chuyên viên: {liveSelectedOrder.salespersonName}
                    {liveSelectedOrder.customerPhone ? ` · ${liveSelectedOrder.customerPhone}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Action Buttons respecting RBAC */}
              <div className="flex flex-wrap gap-2">
                {liveSelectedOrder.status === 'quotation' && (canEdit || canApprove) && (
                  <button
                    type="button"
                    disabled={busyId === liveSelectedOrder.id}
                    onClick={() => handleMarkSent(liveSelectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi báo giá</span>
                  </button>
                )}

                {(liveSelectedOrder.status === 'quotation' || liveSelectedOrder.status === 'sent') &&
                  canApprove && (
                    <button
                      type="button"
                      disabled={busyId === liveSelectedOrder.id}
                      onClick={() => handleConfirmOrder(liveSelectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Xác nhận đơn</span>
                    </button>
                  )}

                {(liveSelectedOrder.status === 'confirmed' ||
                  liveSelectedOrder.status === 'invoiced') &&
                  liveSelectedOrder.deliveryStatus === 'pending' &&
                  canApprove &&
                  (isAdmin || role.inventoryAdjust) && (
                    <button
                      type="button"
                      disabled={busyId === liveSelectedOrder.id}
                      onClick={() => handleDeliverOrder(liveSelectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Xuất kho giao hàng</span>
                    </button>
                  )}

                {(liveSelectedOrder.status === 'confirmed' ||
                  liveSelectedOrder.status === 'delivered') &&
                  liveSelectedOrder.invoiceStatus !== 'invoiced' &&
                  canApprove &&
                  (isAdmin || role.accountingCreate) && (
                    <button
                      type="button"
                      disabled={busyId === liveSelectedOrder.id}
                      onClick={() => handleCreateInvoiceFromOrder(liveSelectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Xuất hóa đơn</span>
                    </button>
                  )}

                {liveSelectedOrder.status !== 'cancelled' &&
                  liveSelectedOrder.status !== 'invoiced' &&
                  canApprove && (
                    <button
                      type="button"
                      disabled={busyId === liveSelectedOrder.id}
                      onClick={() => handleCancelOrder(liveSelectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Hủy</span>
                    </button>
                  )}

                {(liveSelectedOrder.status === 'quotation' || liveSelectedOrder.status === 'sent') &&
                  canDelete && (
                    <button
                      type="button"
                      disabled={busyId === liveSelectedOrder.id}
                      onClick={() => handleDeleteOrder(liveSelectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa</span>
                    </button>
                  )}
              </div>

              {/* Luồng chứng từ liên kết */}
              {onNavigateModule && (() => {
                const orderNumLower = liveSelectedOrder.orderNumber.toLowerCase();
                const custLower = liveSelectedOrder.customerName.trim().toLowerCase();
                const linkedInvoices = invoices.filter(
                  (inv) =>
                    (inv.sourceOrderNumber || '').toLowerCase() === orderNumLower ||
                    (inv.partnerName || '').trim().toLowerCase() === custLower
                );
                const exactInvoices = linkedInvoices.filter(
                  (inv) => (inv.sourceOrderNumber || '').toLowerCase() === orderNumLower
                );
                const displayInvoices = exactInvoices.length > 0 ? exactInvoices : linkedInvoices;
                const linkedMoves = stockMoves.filter(
                  (m) =>
                    (m.reference || '').toLowerCase().includes(orderNumLower) ||
                    (m.note || '').toLowerCase().includes(orderNumLower)
                );
                const linkedLeads = crmLeads.filter(
                  (l) =>
                    (l.partnerName || '').trim().toLowerCase() === custLower ||
                    (liveSelectedOrder.notes || '').toLowerCase().includes((l.name || '').toLowerCase())
                );
                const linkedContact = contacts.find(
                  (c) => c.name.trim().toLowerCase() === custLower
                );

                return (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Luồng chứng từ liên kết
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateModule(
                            'contacts',
                            'contacts',
                            linkedContact?.name || liveSelectedOrder.customerName
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:border-[#714B67] hover:text-[#714B67] rounded cursor-pointer"
                      >
                        <Users className="w-3 h-3" />
                        <span>KH: {liveSelectedOrder.customerName}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>

                      {linkedLeads.map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => onNavigateModule('crm', 'my_pipeline', lead.name)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded cursor-pointer"
                        >
                          <span>CRM: {lead.name}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      ))}

                      {linkedMoves.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateModule(
                              'inventory',
                              'moves',
                              linkedMoves[0].reference || liveSelectedOrder.orderNumber
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 rounded cursor-pointer"
                        >
                          <Truck className="w-3 h-3" />
                          <span>
                            Kho ({linkedMoves.length}): {linkedMoves[0].reference}
                          </span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      )}

                      {displayInvoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() =>
                            onNavigateModule('accounting', 'invoices', inv.invoiceNumber)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
                        >
                          <CreditCard className="w-3 h-3" />
                          <span>HĐ: {inv.invoiceNumber}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Line Items */}
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-700 mb-2">Chi tiết sản phẩm</p>
                <div className="divide-y divide-slate-100 text-xs">
                  {liveSelectedOrder.items.map((item, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{item.productName}</p>
                        <p className="text-slate-500 font-mono tabular-nums">
                          {item.qty} × {formatVND(item.unitPrice)}
                        </p>
                      </div>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                        {formatVND(item.subtotal)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Tiền hàng trước thuế</span>
                  <span className="font-mono tabular-nums">{formatVND(liveSelectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Thuế VAT ({liveSelectedOrder.taxRate}%)</span>
                  <span className="font-mono tabular-nums">{formatVND(liveSelectedOrder.taxAmount)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                  <span>Tổng thanh toán</span>
                  <span className="font-mono tabular-nums">{formatVND(liveSelectedOrder.totalAmount)}</span>
                </div>
              </div>

              {liveSelectedOrder.notes && (
                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                  {liveSelectedOrder.notes}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // ===========================================================================
  // VIEW 2: CUSTOMERS (Khách hàng)
  // ===========================================================================
  const renderCustomers = () => {
    const selectedCustomerOrders = selectedCustomerName
      ? salesOrders.filter(
          (o) => o.customerName.trim().toLowerCase() === selectedCustomerName.trim().toLowerCase()
        )
      : [];

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {renderFeedback()}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowCreateCustomerModal(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
              >
                Mới
              </button>
            )}
            <h1 className="text-base font-semibold text-slate-900">Khách hàng</h1>
          </div>

          <div className="flex-1 max-w-xl min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {chipCustomerInvoiced && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Hóa đơn bán hàng</span>
                  <button
                    type="button"
                    onClick={() => setChipCustomerInvoiced(false)}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-mono">
              {customersList.length > 0 ? `1-${customersList.length} / ${customersList.length}` : '0 / 0'}
            </span>
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setCustomersView('list')}
                className={`p-1.5 cursor-pointer ${
                  customersView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCustomersView('kanban')}
                className={`p-1.5 cursor-pointer ${
                  customersView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className={selectedCustomerName ? 'lg:col-span-8 border-r border-slate-200' : 'lg:col-span-12'}>
            {customersList.length === 0 ? (
              <div className="py-20 px-6 text-center max-w-md mx-auto space-y-3">
                <div className="w-16 h-16 rounded-full bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mx-auto">
                  <Users className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Tạo một khách hàng mới trong sổ địa chỉ của bạn
                </h3>
                <p className="text-xs text-slate-500">
                  Odoo giúp bạn dễ dàng theo dõi tất cả hoạt động liên quan đến khách hàng.
                </p>
              </div>
            ) : customersView === 'list' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Tên</th>
                      <th className="py-2.5 px-4 font-semibold">Email</th>
                      <th className="py-2.5 px-4 font-semibold">Điện thoại</th>
                      <th className="py-2.5 px-4 font-semibold">Hoạt động</th>
                      <th className="py-2.5 px-4 font-semibold">Quốc gia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customersList.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCustomerName(c.name)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-6 h-6 rounded text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: c.avatarColor }}
                            >
                              {c.name.charAt(0).toUpperCase()}
                            </span>
                            <span>{c.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{c.email || '—'}</td>
                        <td className="py-2.5 px-4 text-slate-600 font-mono">{c.phone || '—'}</td>
                        <td className="py-2.5 px-4 text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{c.activity}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{c.country || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50/40">
                {customersList.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustomerName(c.name)}
                    className="p-3.5 bg-white border border-slate-200 rounded-lg hover:border-[#714B67] text-left flex items-start gap-3 cursor-pointer"
                  >
                    <span
                      className="w-10 h-10 rounded-lg text-white text-sm font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: c.avatarColor }}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1 text-xs space-y-0.5">
                      <p className="font-bold text-slate-900 truncate">{c.name}</p>
                      <p className="text-slate-500 truncate">{c.email || c.phone || 'Khách hàng'}</p>
                      <p className="font-mono text-[#714B67] font-semibold">
                        {c.orderCount} đơn · {formatVND(c.totalRevenue)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedCustomerName && (
            <div className="lg:col-span-4 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{selectedCustomerName}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedCustomerOrders.length} báo giá / đơn bán hàng
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomerName(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {selectedCustomerOrders.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa phát sinh đơn bán hàng.</p>
                ) : (
                  selectedCustomerOrders.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => {
                        onSelectTab('quotations');
                        setSelectedOrder(o);
                      }}
                      className="p-2.5 border border-slate-200 rounded-lg hover:border-[#714B67] cursor-pointer text-xs flex items-center justify-between"
                    >
                      <div>
                        <p className="font-mono font-semibold text-slate-900">{o.orderNumber}</p>
                        <p className="text-slate-500">{o.orderDate}</p>
                      </div>
                      <span className="font-mono font-bold text-slate-900">{formatVND(o.totalAmount)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ===========================================================================
  // VIEW 3: PRODUCTS (Sản phẩm - Kanban matching image_433a041e.png)
  // ===========================================================================
  const renderProducts = () => (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#F9FAFB]">
      {renderFeedback()}
      <div className="bg-white px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {(canCreate || role.inventoryCreate) && (
            <button
              type="button"
              onClick={() => openProductModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
          )}
          <h1 className="text-base font-semibold text-slate-900">Sản phẩm</h1>
        </div>

        <div className="flex-1 max-w-xl min-w-[240px]">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {chipProductSales && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                <Filter className="w-2.5 h-2.5" />
                <span>Bán hàng</span>
                <button
                  type="button"
                  onClick={() => setChipProductSales(false)}
                  className="cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-mono">
            {filteredProducts.length > 0 ? `1-${filteredProducts.length} / ${filteredProducts.length}` : '0 / 0'}
          </span>
          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setProductsView('kanban')}
              className={`p-1.5 cursor-pointer ${
                productsView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setProductsView('list')}
              className={`p-1.5 cursor-pointer ${
                productsView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setProductsView('activity')}
              className={`p-1.5 cursor-pointer ${
                productsView === 'activity' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="py-20 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Chưa có sản phẩm bán hàng nào.</p>
        </div>
      ) : productsView === 'kanban' ? (
        <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredProducts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (canEdit || role.inventoryEdit) openProductModal(p);
              }}
              className="bg-white border border-slate-200 rounded-md p-3.5 text-left hover:border-[#714B67] transition-colors flex items-start justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                <p className="text-xs text-slate-700 font-mono">
                  {formatVND(p.salePrice)}{' '}
                  <span className="text-slate-400 text-[11px] ml-1">{p.sku}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatNumber(p.qtyOnHand)} {p.unit} On Hand
                </p>
              </div>
              <div className="w-11 h-11 rounded bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
            </button>
          ))}
        </div>
      ) : productsView === 'list' ? (
        <div className="bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Tên sản phẩm</th>
                <th className="py-2.5 px-4 font-semibold">Mã SKU</th>
                <th className="py-2.5 px-4 font-semibold">Danh mục</th>
                <th className="py-2.5 px-4 font-semibold text-right">Giá bán</th>
                <th className="py-2.5 px-4 font-semibold text-right">Tồn kho</th>
                <th className="py-2.5 px-4 font-semibold">Kho hàng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => {
                    if (canEdit || role.inventoryEdit) openProductModal(p);
                  }}
                  className="hover:bg-slate-50 cursor-pointer"
                >
                  <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{p.sku}</td>
                  <td className="py-2.5 px-4 text-slate-600">{p.category}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                    {formatVND(p.salePrice)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                    {p.qtyOnHand} {p.unit}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">{p.warehouse}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-6 bg-white text-xs text-slate-600">
          Có {filteredProducts.length} sản phẩm đang theo dõi hoạt động bán hàng.
        </div>
      )}
    </div>
  );

  // ===========================================================================
  // VIEW 4: MARKETPLACES (Lazada, Shopee, TikTok, Amazon Accounts & Offers)
  // ===========================================================================
  const renderMarketplaces = () => {
    if (currentTab === 'mkt_amazon_offers') {
      return (
        <div className="min-h-[calc(100vh-3.5rem)] bg-white">
          {renderFeedback()}
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {canCreate && (
                <button
                  type="button"
                  onClick={() => setShowAmazonOfferModal(true)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                >
                  Mới
                </button>
              )}
              <h1 className="text-base font-semibold text-slate-900">Ưu đãi</h1>
            </div>
            <div className="flex-1 max-w-xl min-w-[240px]">
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm kiếm..."
                  className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Sàn thương mại điện tử</th>
                  <th className="py-2.5 px-4 font-semibold">Sản phẩm</th>
                  <th className="py-2.5 px-4 font-semibold">SKU Amazon</th>
                  <th className="py-2.5 px-4 font-semibold">Kênh xử lý đơn hàng</th>
                  <th className="py-2.5 px-4 font-semibold">Đồng bộ tồn kho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAmazonOffers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      Chưa có ưu đãi Amazon nào. Nhấn &quot;Mới&quot; để liên kết SKU.
                    </td>
                  </tr>
                ) : (
                  filteredAmazonOffers.map((offer) => (
                    <tr key={offer.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{offer.marketplaceName}</td>
                      <td className="py-2.5 px-4 text-slate-800">{offer.productName}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{offer.amazonSku}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {offer.fulfillmentChannel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          disabled={!canEdit || busyId === offer.id}
                          onClick={() => handleToggleOfferSync(offer)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
                            offer.syncInventory
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {offer.syncInventory ? 'Đang đồng bộ' : 'Tắt đồng bộ'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    const meta =
      currentTab === 'mkt_lazada_shops'
        ? {
            btn: 'New',
            title: 'Lazada Shops',
            platform: 'lazada' as SalesMarketplacePlatform,
            hasActiveChip: true,
            cols: ['Tên', 'Trạng thái', 'Nhân viên sales mặc định', 'Ngày đồng bộ đơn hàng'],
          }
        : currentTab === 'mkt_shopee_shops'
        ? {
            btn: 'Mới',
            title: 'Cửa hàng Shopee',
            platform: 'shopee' as SalesMarketplacePlatform,
            hasActiveChip: true,
            cols: ['Tên', 'Tài khoản Shopee', 'Chuyên viên sales mặc định', 'Ngày đồng bộ đơn hàng', 'Trạng thái'],
          }
        : currentTab === 'mkt_tiktok_shops'
        ? {
            btn: 'New',
            title: 'TikTok Shops',
            platform: 'tiktok' as SalesMarketplacePlatform,
            hasActiveChip: false,
            cols: ['Name', 'Status', 'Shop Region', 'Default Salesperson', 'Last Order Synchronization'],
          }
        : {
            btn: 'Mới',
            title: 'Tài khoản Amazon',
            platform: 'amazon' as SalesMarketplacePlatform,
            hasActiveChip: false,
            cols: ['Tên', 'Sàn thương mại điện tử', 'Trạng thái'],
          };

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {renderFeedback()}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {canCreate && (
              <button
                type="button"
                onClick={() => openMarketplaceModal(meta.platform)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
              >
                {meta.btn}
              </button>
            )}
            <h1 className="text-base font-semibold text-slate-900">{meta.title}</h1>
          </div>

          <div className="flex-1 max-w-xl min-w-[240px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {meta.hasActiveChip && chipMktActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Đang hoạt động</span>
                  <button
                    type="button"
                    onClick={() => setChipMktActive(false)}
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                {meta.cols.map((c) => (
                  <th key={c} className="py-2.5 px-4 font-semibold">
                    {c}
                  </th>
                ))}
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMarketplaces.length === 0 ? (
                <tr>
                  <td colSpan={meta.cols.length + 1} className="py-14 px-6 text-center">
                    {meta.platform === 'amazon' ? (
                      <div className="max-w-md mx-auto space-y-2.5">
                        <div className="w-14 h-14 rounded-full bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mx-auto">
                          <Globe className="w-7 h-7" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          Đăng ký tài khoản Amazon của bạn
                        </h3>
                        <p className="text-xs text-slate-500">
                          Tài khoản Amazon tương ứng với tài khoản Amazon Seller Central. Hãy đăng ký
                          tài khoản của bạn để bắt đầu đồng bộ đơn hàng vào Odoo.
                        </p>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">
                        Chưa có gian hàng {meta.title}. Nhấn &quot;{meta.btn}&quot; để kết nối.
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filteredMarketplaces.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    {meta.platform === 'lazada' && (
                      <>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                            {m.isActive ? 'Đang hoạt động' : 'Tạm dừng'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{m.defaultSalesperson || '—'}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{m.lastOrderSync || '—'}</td>
                      </>
                    )}
                    {meta.platform === 'shopee' && (
                      <>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">{m.accountHandle || '—'}</td>
                        <td className="py-2.5 px-4 text-slate-700">{m.defaultSalesperson || '—'}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{m.lastOrderSync || '—'}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                            {m.isActive ? 'Đang hoạt động' : 'Tạm dừng'}
                          </span>
                        </td>
                      </>
                    )}
                    {meta.platform === 'tiktok' && (
                      <>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                            {m.status === 'active' ? 'Connected' : m.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{m.region || 'VN'}</td>
                        <td className="py-2.5 px-4 text-slate-700">{m.defaultSalesperson || '—'}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{m.lastOrderSync || '—'}</td>
                      </>
                    )}
                    {meta.platform === 'amazon' && (
                      <>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                        <td className="py-2.5 px-4 text-slate-700">{m.region || 'Amazon.com'}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                            {m.isActive ? 'Đã liên kết' : 'Chưa kích hoạt'}
                          </span>
                        </td>
                      </>
                    )}
                    <td className="py-2.5 px-4 text-right space-x-2">
                      {canEdit && (
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleSyncMarketplace(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Đồng bộ</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleDeleteMarketplace(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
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
    );
  };

  // ===========================================================================
  // VIEW 5: REPORTING (4 Sales Analytics Views)
  // ===========================================================================
  const renderReporting = () => {
    const title =
      currentTab === 'report_salesperson'
        ? 'Phân tích bán hàng theo chuyên viên sales'
        : currentTab === 'report_product'
        ? 'Phân tích bán hàng theo sản phẩm'
        : currentTab === 'report_customer'
        ? 'Phân tích bán hàng theo khách hàng'
        : 'Phân tích bán hàng';

    const metricLabel =
      currentTab === 'report_product' && reportMetric === 'qty'
        ? 'Chỉ số'
        : reportMetric === 'qty'
        ? 'SL đã đặt'
        : reportMetric === 'total'
        ? 'Tổng'
        : 'Chưa xuất hóa đơn';

    const maxVal = Math.max(...reportData.series.map((s) => s.value), 1);
    const totalSum = reportData.series.reduce((s, x) => s + x.value, 0);

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {renderFeedback()}
        {/* Top Reporting Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {currentTab === 'report_product' && (
              <button
                type="button"
                onClick={() => onSelectTab('report_sales')}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-base font-semibold text-slate-900">{title}</h1>
          </div>

          <div className="flex-1 max-w-2xl min-w-[240px]">
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {(currentTab === 'report_sales' || currentTab === 'report_product') && chipRepOrders && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Đơn bán hàng</span>
                  <button type="button" onClick={() => setChipRepOrders(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {currentTab === 'report_sales' && chipRepNonRecurring && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Không định kỳ</span>
                  <button type="button" onClick={() => setChipRepNonRecurring(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {chipRep365 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Ngày đặt hàng: 365 ngày qua</span>
                  <button type="button" onClick={() => setChipRep365(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {(currentTab === 'report_salesperson' || currentTab === 'report_customer') && chipRepGroup && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-teal-50 text-teal-800 rounded">
                  <Layers className="w-2.5 h-2.5" />
                  <span>{currentTab === 'report_salesperson' ? 'Chuyên viên sales' : 'Khách hàng'}</span>
                  <button type="button" onClick={() => setChipRepGroup(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5 min-w-[80px]"
              />
            </div>
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setReportView('graph')}
              className={`p-1.5 cursor-pointer ${
                reportView === 'graph' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReportView('pivot')}
              className={`p-1.5 cursor-pointer ${
                reportView === 'pivot' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
            </button>
            {currentTab === 'report_sales' && (
              <button
                type="button"
                onClick={() => setReportView('list')}
                className={`p-1.5 cursor-pointer ${
                  reportView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Reporting Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setShowMetricDropdown((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              <span>{metricLabel}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {showMetricDropdown && (
              <div className="absolute left-0 top-9 z-30 w-48 bg-white border border-slate-200 rounded-lg shadow-lg py-1 text-xs">
                {[
                  { id: 'qty' as const, label: 'SL đã đặt' },
                  { id: 'total' as const, label: 'Tổng doanh số (đ)' },
                  { id: 'untaxed_to_invoice' as const, label: 'Chưa xuất hóa đơn (đ)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setReportMetric(m.id);
                      setShowMetricDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer ${
                      reportMetric === m.id ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleExportReportCSV}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Bảng tính
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
            {currentTab === 'report_sales' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reportCumulative}
                  onChange={(e) => setReportCumulative(e.target.checked)}
                />
                <span>Tích lũy</span>
              </label>
            )}
            {currentTab !== 'report_product' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reportStacked}
                  onChange={(e) => setReportStacked(e.target.checked)}
                />
                <span>Chồng</span>
              </label>
            )}
            {currentTab !== 'report_product' && (
              <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => setReportSortDir('desc')}
                  className={`p-1.5 cursor-pointer ${
                    reportSortDir === 'desc' ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                  }`}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportSortDir('asc')}
                  className={`p-1.5 cursor-pointer ${
                    reportSortDir === 'asc' ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setReportChartType('bar')}
                className={`p-1.5 cursor-pointer ${
                  reportChartType === 'bar' ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReportChartType('line')}
                className={`p-1.5 cursor-pointer ${
                  reportChartType === 'line' ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                }`}
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReportChartType('pie')}
                className={`p-1.5 cursor-pointer ${
                  reportChartType === 'pie' ? 'bg-slate-100 text-slate-900' : 'text-slate-500'
                }`}
              >
                <PieChart className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Reporting Content */}
        <div className="flex-1 p-6">
          {reportData.series.length === 0 ? (
            <div className="h-[55vh] flex items-center justify-center">
              <div className="max-w-xl text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 leading-relaxed">
                  Báo cáo này thực hiện việc phân tích báo giá và đơn bán hàng của bạn. Kiểm tra phân tích
                  doanh số bán hàng và sắp xếp nó theo tiêu chí nhóm khác nhau (chuyên viên sales, đối tác,
                  sản phẩm,...). Sử dụng báo cáo này để thực hiện phân tích trên đơn hàng chưa xuất hoá đơn.
                  Nếu bạn muốn phân tích doanh thu, bạn nên sử dụng báo cáo Phân tích hoá đơn trong ứng dụng
                  Kế toán.
                </p>
              </div>
            </div>
          ) : reportView === 'pivot' ? (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Tiêu chí nhóm</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Số lượng / Số đơn</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.series.map((s) => (
                    <tr key={s.label}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{s.label}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{s.count}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                        {formatVND(s.totalMoney)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportView === 'list' ? (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Số đơn</th>
                    <th className="py-2.5 px-4 font-semibold">Ngày đặt hàng</th>
                    <th className="py-2.5 px-4 font-semibold">Khách hàng</th>
                    <th className="py-2.5 px-4 font-semibold">Chuyên viên sales</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Tổng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold">{o.orderNumber}</td>
                      <td className="py-2.5 px-4">{o.orderDate}</td>
                      <td className="py-2.5 px-4">{o.customerName}</td>
                      <td className="py-2.5 px-4">{o.salespersonName}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold">
                        {formatVND(o.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportChartType === 'pie' ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center max-w-4xl mx-auto py-6">
              <div className="md:col-span-6 flex justify-center">
                {(() => {
                  let accPct = 0;
                  const stops = reportData.series.map((s, idx) => {
                    const start = accPct;
                    const pct = totalSum > 0 ? (s.value / totalSum) * 100 : 0;
                    accPct += pct;
                    return `${CHART_COLORS[idx % CHART_COLORS.length]} ${start.toFixed(1)}% ${accPct.toFixed(1)}%`;
                  });
                  return (
                    <div
                      className="w-64 h-64 rounded-full border border-slate-200 shadow-inner"
                      style={{ background: `conic-gradient(${stops.join(', ')})` }}
                    />
                  );
                })()}
              </div>
              <div className="md:col-span-6 space-y-2">
                {reportData.series.map((s, idx) => (
                  <div key={s.label} className="flex items-center justify-between text-xs p-2 rounded hover:bg-slate-50">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="font-medium text-slate-800">{s.label}</span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900">
                      {reportMetric === 'qty' ? `${formatNumber(s.value)} SL` : formatVND(s.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : reportChartType === 'line' ? (
            <div className="max-w-4xl mx-auto py-6 space-y-4">
              <svg viewBox="0 0 600 220" className="w-full h-56 overflow-visible">
                <line x1="30" y1="190" x2="580" y2="190" stroke="#E2E8F0" strokeWidth="1" />
                <line x1="30" y1="20" x2="30" y2="190" stroke="#E2E8F0" strokeWidth="1" />
                {reportData.series.length > 0 && (
                  <polyline
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="2.5"
                    points={reportData.series
                      .map((s, idx) => {
                        const x =
                          reportData.series.length === 1
                            ? 300
                            : 50 + (idx * 500) / (reportData.series.length - 1);
                        const y = 180 - Math.round((s.value / maxVal) * 145);
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}
                {reportData.series.map((s, idx) => {
                  const x =
                    reportData.series.length === 1
                      ? 300
                      : 50 + (idx * 500) / (reportData.series.length - 1);
                  const y = 180 - Math.round((s.value / maxVal) * 145);
                  return (
                    <g key={s.label}>
                      <circle cx={x} cy={y} r="4.5" fill="#714B67" />
                      <text x={x} y={208} textAnchor="middle" fontSize="10" fill="#475569">
                        {s.label.slice(0, 14)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto py-6 space-y-3">
              {reportData.series.map((s, idx) => {
                const pct = Math.max(4, Math.round((s.value / maxVal) * 100));
                return (
                  <div key={s.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">{s.label}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {reportMetric === 'qty' ? `${formatNumber(s.value)} SL` : formatVND(s.value)}
                      </span>
                    </div>
                    <div className="h-5 bg-slate-100 rounded overflow-hidden">
                      <div
                        className="h-full rounded transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: reportStacked
                            ? CHART_COLORS[idx % CHART_COLORS.length]
                            : '#3B82F6',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // ===========================================================================
  // VIEW 6: CONFIGURATION (Settings, Teams, Deliveries, Payments, Templates)
  // ===========================================================================
  const renderConfigTeams = () => (
    <div className="min-h-[calc(100vh-3.5rem)] bg-white">
      {renderFeedback()}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setTeamForm({
                  id: '',
                  name: '',
                  emailAlias: '',
                  leaderName: shortUserName,
                  inPipeline: true,
                  inQuotations: true,
                  accentColor: '#714B67',
                });
                setShowTeamModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
          )}
          <h1 className="text-base font-semibold text-slate-900">Bộ phận sales</h1>
        </div>

        <div className="flex-1 max-w-xl min-w-[220px]">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-mono">
            {crmTeams.length > 0 ? `1-${crmTeams.length} / ${crmTeams.length}` : '0 / 0'}
          </span>
          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setTeamsView('list')}
              className={`p-1.5 cursor-pointer ${
                teamsView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTeamsView('kanban')}
              className={`p-1.5 cursor-pointer ${
                teamsView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {teamsView === 'list' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Bộ phận sales</th>
                <th className="py-2.5 px-4 font-semibold">Bí danh</th>
                <th className="py-2.5 px-4 font-semibold">Trưởng nhóm</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {crmTeams
                .filter(
                  (t) =>
                    !search.trim() ||
                    t.name.toLowerCase().includes(search.trim().toLowerCase()) ||
                    t.emailAlias.toLowerCase().includes(search.trim().toLowerCase())
                )
                .map((team) => (
                  <tr key={team.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{team.name}</td>
                    <td className="py-2.5 px-4 text-slate-600 font-mono">{team.emailAlias || '—'}</td>
                    <td className="py-2.5 px-4">
                      {team.leaderName ? (
                        <span className="inline-flex items-center gap-2 text-slate-800">
                          <span className="w-5 h-5 rounded bg-[#714B67] text-white text-[10px] font-bold flex items-center justify-center">
                            {team.leaderName.charAt(0).toUpperCase()}
                          </span>
                          <span>{team.leaderName}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setTeamForm({
                              id: team.id,
                              name: team.name,
                              emailAlias: team.emailAlias,
                              leaderName: team.leaderName,
                              inPipeline: team.inPipeline,
                              inQuotations: team.inQuotations,
                              accentColor: team.accentColor || '#714B67',
                            });
                            setShowTeamModal(true);
                          }}
                          className="text-slate-500 hover:text-[#714B67] cursor-pointer"
                        >
                          Sửa
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTeam(team)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          Xóa
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/40">
          {crmTeams.map((team) => (
            <div key={team.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">{team.name}</h3>
                <span className="text-xs text-slate-500">{team.leaderName || '—'}</span>
              </div>
              <p className="text-xs text-slate-500 font-mono">{team.emailAlias || 'Chưa đặt bí danh'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderProvidersCatalog = (type: 'delivery' | 'payment') => {
    const baseList = type === 'delivery' ? DELIVERY_PROVIDERS : PAYMENT_PROVIDERS;
    const q = search.trim().toLowerCase();
    const list = baseList.filter((d) => !q || d.name.toLowerCase().includes(q));
    const title =
      type === 'delivery' ? 'Delivery Providers' : 'Nhà cung cấp dịch vụ thanh toán';

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-[#F9FAFB]">
        {renderFeedback()}
        <div className="bg-white px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-slate-900">{title}</h1>
          </div>

          <div className="flex-1 max-w-xl min-w-[220px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-mono">
              1-{list.length} / {baseList.length}
            </span>
            <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setProvidersView('kanban')}
                className={`p-1.5 cursor-pointer ${
                  providersView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setProvidersView('list')}
                className={`p-1.5 cursor-pointer ${
                  providersView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {providersView === 'kanban' ? (
          <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {list.map((def) => {
              const cfg = salesProviderConfigs.find(
                (c) => c.providerType === type && c.providerKey === def.key
              );
              const effStatus = cfg?.status || def.defaultStatus;
              return (
                <div
                  key={def.key}
                  className="bg-white border border-slate-200 rounded-md p-3.5 flex items-start gap-3 hover:border-slate-300"
                >
                  <div className="w-11 h-11 rounded border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-[10px] font-bold text-[#714B67]">
                    {type === 'delivery' ? (
                      <Truck className="w-5 h-5" />
                    ) : (
                      <CreditCard className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 leading-snug">{def.name}</p>
                      <button
                        type="button"
                        onClick={() => openProviderConfigModal(type, def)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {def.description && (
                      <p className="text-[11px] text-slate-500 leading-snug">{def.description}</p>
                    )}

                    {/* Status badges or Cài đặt button */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {type === 'payment' && effStatus === 'test' && (
                        <>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                            Test
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            Đã hiển thị
                          </span>
                        </>
                      )}
                      {type === 'payment' && effStatus === 'enabled' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          Đang bật
                        </span>
                      )}
                      {type === 'delivery' && effStatus === 'enabled' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          Đã kích hoạt
                        </span>
                      )}
                      {type === 'payment' &&
                        effStatus === 'disabled' &&
                        def.defaultPublished === false && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 text-sky-800">
                            Đã huỷ hiển thị
                          </span>
                        )}
                      {(def.hasSetupButton || cfg) && effStatus === 'disabled' && (
                        <button
                          type="button"
                          onClick={() => openProviderConfigModal(type, def)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded cursor-pointer"
                        >
                          Cài đặt
                        </button>
                      )}
                      {(!def.hasSetupButton || effStatus !== 'disabled') && (
                        <button
                          type="button"
                          onClick={() => openProviderConfigModal(type, def)}
                          className="text-[11px] font-medium text-[#714B67] hover:underline cursor-pointer"
                        >
                          Cấu hình
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Nhà cung cấp</th>
                  <th className="py-2.5 px-4 font-semibold">Trạng thái</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((def) => {
                  const cfg = salesProviderConfigs.find(
                    (c) => c.providerType === type && c.providerKey === def.key
                  );
                  const effStatus = cfg?.status || def.defaultStatus;
                  return (
                    <tr key={def.key} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{def.name}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-700">
                          {effStatus === 'enabled'
                            ? 'Đã kích hoạt'
                            : effStatus === 'test'
                            ? 'Test'
                            : 'Chưa kích hoạt'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openProviderConfigModal(type, def)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#714B67] rounded cursor-pointer"
                        >
                          Cài đặt
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderTemplates = () => {
    const q = search.trim().toLowerCase();
    const list = salesQuotationTemplates.filter((t) => {
      if (chipTplQuotes && t.templateType !== 'quotation') return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {renderFeedback()}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setTplForm({
                    id: '',
                    name: '',
                    templateType: 'quotation',
                    validityDays: 30,
                    onlineSignature: true,
                    onlinePayment: true,
                    notes: '',
                    items: [],
                  });
                  setShowTemplateModal(true);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
              >
                Mới
              </button>
            )}
            <h1 className="text-base font-semibold text-slate-900">Templates</h1>
          </div>

          <div className="flex-1 max-w-xl min-w-[220px]">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-600/40 rounded-lg">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              {chipTplQuotes && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/12 text-[#714B67] rounded">
                  <Filter className="w-2.5 h-2.5" />
                  <span>Mẫu báo giá</span>
                  <button type="button" onClick={() => setChipTplQuotes(false)} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="flex-1 text-xs bg-transparent focus:outline-none py-0.5"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Template</th>
                <th className="py-2.5 px-4 font-semibold">Type</th>
                <th className="py-2.5 px-4 font-semibold">Hiệu lực</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-20 px-6 text-center">
                    <div className="max-w-md mx-auto space-y-2.5">
                      <div className="w-16 h-16 rounded-full bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mx-auto">
                        <Store className="w-8 h-8" />
                      </div>
                      <h3 className="text-base font-bold text-slate-900">Tạo mẫu báo giá</h3>
                      <p className="text-xs text-slate-500">
                        Dùng mẫu để tạo báo giá chuyên nghiệp, đẹp mắt chỉ trong vài phút. Gửi báo giá
                        qua email và cho phép khách hàng ký online.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                list.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {t.templateType === 'quotation' ? 'Mẫu báo giá' : 'Mẫu đơn hàng'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{t.validityDays} ngày</td>
                    <td className="py-2.5 px-4 text-right space-x-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setTplForm({
                              id: t.id,
                              name: t.name,
                              templateType: t.templateType,
                              validityDays: t.validityDays,
                              onlineSignature: t.onlineSignature,
                              onlinePayment: t.onlinePayment,
                              notes: t.notes,
                              items: t.items || [],
                            });
                            setShowTemplateModal(true);
                          }}
                          className="text-slate-600 hover:text-[#714B67] cursor-pointer"
                        >
                          Sửa
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(t)}
                          className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          Xóa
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
    );
  };

  const renderSettings = () => (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {renderFeedback()}
      <div className="bg-white px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={saveSalesSettings}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
          >
            Lưu
          </button>
          <h1 className="text-base font-semibold text-slate-900">Cài đặt · Bán hàng</h1>
        </div>
        <Settings className="w-4 h-4 text-slate-400" />
      </div>

      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Báo giá & Đặt hàng
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              {
                key: 'quotationTemplates',
                title: 'Mẫu báo giá',
                desc: 'Tạo mẫu báo giá chuẩn với dòng sản phẩm và điều khoản có sẵn',
              },
              {
                key: 'onlineSignature',
                title: 'Chữ ký online',
                desc: 'Yêu cầu khách hàng ký điện tử để xác nhận đơn bán hàng',
              },
              {
                key: 'onlinePayment',
                title: 'Thanh toán online',
                desc: 'Cho phép thanh toán trực tuyến qua cổng thanh toán đã kích hoạt',
              },
              {
                key: 'discountsPromotions',
                title: 'Chiết khấu & Khuyến mãi',
                desc: 'Bật chiết khấu theo dòng sản phẩm và chương trình khuyến mãi',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(salesSettings[item.key])}
                  onChange={(e) =>
                    setSalesSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold text-slate-900">{item.title}</div>
                  <div className="text-slate-500 mt-0.5">{item.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Xuất hóa đơn & Sản phẩm
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Chính sách xuất hóa đơn mặc định
              </label>
              <select
                value={String(salesSettings.invoicePolicy || 'ordered')}
                onChange={(e) =>
                  setSalesSettings((prev) => ({ ...prev, invoicePolicy: e.target.value }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="ordered">Xuất hóa đơn theo số lượng đã đặt</option>
                <option value="delivered">Xuất hóa đơn theo số lượng đã giao</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Số ngày hiệu lực báo giá mặc định
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={Number(salesSettings.defaultValidityDays || 30)}
                onChange={(e) =>
                  setSalesSettings((prev) => ({
                    ...prev,
                    defaultValidityDays: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ===========================================================================
  // RENDER ACTIVE TAB + SHARED MODALS
  // ===========================================================================
  return (
    <>
      {(currentTab === 'quotations' || currentTab === 'orders') && renderQuotationsAndOrders()}
      {currentTab === 'customers' && renderCustomers()}
      {currentTab === 'products' && renderProducts()}
      {(currentTab === 'mkt_lazada_shops' ||
        currentTab === 'mkt_shopee_shops' ||
        currentTab === 'mkt_tiktok_shops' ||
        currentTab === 'mkt_amazon_accounts' ||
        currentTab === 'mkt_amazon_offers') &&
        renderMarketplaces()}
      {(currentTab === 'report_sales' ||
        currentTab === 'report_salesperson' ||
        currentTab === 'report_product' ||
        currentTab === 'report_customer') &&
        renderReporting()}
      {currentTab === 'config_teams' && renderConfigTeams()}
      {currentTab === 'config_deliveries' && renderProvidersCatalog('delivery')}
      {currentTab === 'config_payments' && renderProvidersCatalog('payment')}
      {currentTab === 'config_templates' && renderTemplates()}
      {currentTab === 'config_settings' && renderSettings()}

      {/* MODAL 1: Create Quotation / Order */}
      {showCreateOrderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {isOrdersMode ? 'Tạo đơn bán hàng mới' : 'Tạo báo giá mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateOrderModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4">
              {salesQuotationTemplates.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mẫu báo giá (tuỳ chọn)
                  </label>
                  <select
                    value={orderFormTemplate}
                    onChange={(e) => applyTemplateToOrderForm(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Không dùng mẫu --</option>
                    {salesQuotationTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Khách hàng *
                  </label>
                  <input
                    required
                    list="sales-customers-datalist"
                    value={orderFormCustomer}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOrderFormCustomer(val);
                      const c = contacts.find((x) => x.name === val);
                      if (c?.phone) setOrderFormPhone(c.phone);
                    }}
                    placeholder="Chọn hoặc nhập tên khách hàng"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <datalist id="sales-customers-datalist">
                    {contacts.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    value={orderFormPhone}
                    onChange={(e) => setOrderFormPhone(e.target.value)}
                    placeholder="090x xxx xxx"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Promised Delivery
                  </label>
                  <input
                    type="date"
                    value={orderFormPromised}
                    onChange={(e) => setOrderFormPromised(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bộ phận sales
                  </label>
                  <select
                    value={orderFormTeam}
                    onChange={(e) => setOrderFormTeam(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {crmTeams.length === 0 ? (
                      <option value="Bán hàng">Bán hàng</option>
                    ) : (
                      crmTeams.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Chi tiết sản phẩm *</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (orderFormItems.length < 20) {
                        setOrderFormItems((prev) => [
                          ...prev,
                          { productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 },
                        ]);
                      }
                    }}
                    className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
                  >
                    + Thêm sản phẩm
                  </button>
                </div>
                {orderFormItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg">
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => updateOrderFormItem(idx, { selectProductId: e.target.value })}
                      className="col-span-6 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="">-- Chọn sản phẩm --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatVND(p.salePrice)} · Tồn {p.qtyOnHand})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) => updateOrderFormItem(idx, { qty: Number(e.target.value) })}
                      className="col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded font-mono"
                    />
                    <div className="col-span-3 text-right text-xs font-mono font-semibold text-slate-800">
                      {formatVND(item.subtotal)}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (orderFormItems.length > 1) {
                          setOrderFormItems((prev) => prev.filter((_, i) => i !== idx));
                        }
                      }}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Thuế VAT (%)</label>
                  <select
                    value={orderFormTaxRate}
                    onChange={(e) => setOrderFormTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={0}>0%</option>
                    <option value={8}>8%</option>
                    <option value={10}>10%</option>
                  </select>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-right">
                  <div className="text-[11px] text-slate-500">Tổng cộng</div>
                  <div className="text-base font-bold text-slate-900 font-mono">
                    {formatVND(draftTotal)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú</label>
                <textarea
                  rows={2}
                  value={orderFormNotes}
                  onChange={(e) => setOrderFormNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateOrderModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create_order'}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  {busyId === 'create_order' ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Create Customer */}
      {showCreateCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo khách hàng mới</h2>
              <button
                type="button"
                onClick={() => setShowCreateCustomerModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div className="flex gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={!customerForm.isCompany}
                    onChange={() => setCustomerForm((p) => ({ ...p, isCompany: false }))}
                  />
                  <span>Cá nhân</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={customerForm.isCompany}
                    onChange={() => setCustomerForm((p) => ({ ...p, isCompany: true }))}
                  />
                  <span>Công ty</span>
                </label>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên khách hàng *</label>
                <input
                  required
                  value={customerForm.name}
                  onChange={(e) => setCustomerForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={customerForm.email}
                    onChange={(e) => setCustomerForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Điện thoại</label>
                  <input
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Thành phố</label>
                  <input
                    value={customerForm.city}
                    onChange={(e) => setCustomerForm((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Quốc gia</label>
                  <input
                    value={customerForm.countryName}
                    onChange={(e) => setCustomerForm((p) => ({ ...p, countryName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateCustomerModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create_customer'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu khách hàng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Create / Edit Product */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingProduct ? 'Cập nhật sản phẩm' : 'Tạo sản phẩm mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên sản phẩm *</label>
                  <input
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mã tham chiếu (SKU) *</label>
                  <input
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm((p) => ({ ...p, sku: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Giá bán (đ)</label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.salePrice}
                    onChange={(e) => setProductForm((p) => ({ ...p, salePrice: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Giá vốn (đ)</label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm((p) => ({ ...p, costPrice: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Đơn vị tính</label>
                  <input
                    value={productForm.unit}
                    onChange={(e) => setProductForm((p) => ({ ...p, unit: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Danh mục</label>
                  <input
                    value={productForm.category}
                    onChange={(e) => setProductForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              {!editingProduct && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Số lượng tồn ban đầu</label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.qtyOnHand}
                    onChange={(e) => setProductForm((p) => ({ ...p, qtyOnHand: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_product'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu sản phẩm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Marketplace Shop / Account */}
      {showMarketplaceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Kết nối gian hàng {mktForm.platform.toUpperCase()}
              </h2>
              <button
                type="button"
                onClick={() => setShowMarketplaceModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMarketplace} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên gian hàng / Tài khoản *</label>
                <input
                  required
                  value={mktForm.name}
                  onChange={(e) => setMktForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: ROAR Official Store"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {mktForm.platform === 'shopee' ? 'Tài khoản Shopee' : 'Mã / Handle gian hàng'}
                </label>
                <input
                  value={mktForm.accountHandle}
                  onChange={(e) => setMktForm((p) => ({ ...p, accountHandle: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Khu vực / Sàn</label>
                  <input
                    value={mktForm.region}
                    onChange={(e) => setMktForm((p) => ({ ...p, region: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nhân viên sales mặc định</label>
                  <input
                    value={mktForm.defaultSalesperson}
                    onChange={(e) => setMktForm((p) => ({ ...p, defaultSalesperson: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMarketplaceModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_mkt'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu kết nối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Amazon Offer */}
      {showAmazonOfferModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo ưu đãi Amazon</h2>
              <button
                type="button"
                onClick={() => setShowAmazonOfferModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAmazonOffer} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sàn thương mại điện tử</label>
                <input
                  required
                  value={offerForm.marketplaceName}
                  onChange={(e) => setOfferForm((p) => ({ ...p, marketplaceName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sản phẩm *</label>
                <select
                  value={offerForm.productId}
                  onChange={(e) => {
                    const prod = products.find((p) => p.id === e.target.value);
                    setOfferForm((p) => ({
                      ...p,
                      productId: e.target.value,
                      productName: prod?.name || '',
                      price: prod?.salePrice || p.price,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Chọn sản phẩm --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SKU Amazon *</label>
                  <input
                    required
                    value={offerForm.amazonSku}
                    onChange={(e) => setOfferForm((p) => ({ ...p, amazonSku: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Kênh xử lý</label>
                  <select
                    value={offerForm.fulfillmentChannel}
                    onChange={(e) =>
                      setOfferForm((p) => ({
                        ...p,
                        fulfillmentChannel: e.target.value as 'FBA' | 'FBM',
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="FBA">FBA</option>
                    <option value="FBM">FBM</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={offerForm.syncInventory}
                  onChange={(e) => setOfferForm((p) => ({ ...p, syncInventory: e.target.checked }))}
                />
                <span>Đồng bộ tồn kho tự động</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAmazonOfferModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_offer'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu ưu đãi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: Sales Team */}
      {showTeamModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {teamForm.id ? 'Cập nhật bộ phận sales' : 'Thêm bộ phận sales'}
              </h2>
              <button
                type="button"
                onClick={() => setShowTeamModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTeam} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên bộ phận *</label>
                <input
                  required
                  value={teamForm.name}
                  onChange={(e) => setTeamForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bí danh email</label>
                <input
                  value={teamForm.emailAlias}
                  onChange={(e) => setTeamForm((p) => ({ ...p, emailAlias: e.target.value }))}
                  placeholder="sales@roar.vn"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trưởng nhóm</label>
                <input
                  value={teamForm.leaderName}
                  onChange={(e) => setTeamForm((p) => ({ ...p, leaderName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTeamModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_team'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: Delivery / Payment Provider Config */}
      {providerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Cấu hình · {providerModal.def.name}
              </h2>
              <button
                type="button"
                onClick={() => setProviderModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProviderConfig} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái</label>
                <select
                  value={providerModal.status}
                  onChange={(e) =>
                    setProviderModal((p) =>
                      p ? { ...p, status: e.target.value as 'disabled' | 'test' | 'enabled' } : null
                    )
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="disabled">Vô hiệu hóa / Huỷ hiển thị</option>
                  <option value="test">Chế độ Test</option>
                  <option value="enabled">Đã kích hoạt (Production)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {providerModal.type === 'delivery' ? 'Phí vận chuyển mặc định (đ)' : 'Phí giao dịch (đ)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={providerModal.feeAmount}
                  onChange={(e) =>
                    setProviderModal((p) => (p ? { ...p, feeAmount: Number(e.target.value) } : null))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mã tài khoản / Merchant ID</label>
                <input
                  value={providerModal.apiKeyLabel}
                  onChange={(e) =>
                    setProviderModal((p) => (p ? { ...p, apiKeyLabel: e.target.value } : null))
                  }
                  placeholder="VD: ROAR_MERCHANT_01"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ghi chú hướng dẫn</label>
                <textarea
                  rows={2}
                  value={providerModal.notes}
                  onChange={(e) =>
                    setProviderModal((p) => (p ? { ...p, notes: e.target.value } : null))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProviderModal(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_provider'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu cấu hình
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: Quotation Template */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {tplForm.id ? 'Cập nhật mẫu báo giá' : 'Tạo mẫu báo giá mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTemplate} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên mẫu *</label>
                <input
                  required
                  value={tplForm.name}
                  onChange={(e) => setTplForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: Gói setup thiết bị văn phòng tiêu chuẩn"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Loại</label>
                  <select
                    value={tplForm.templateType}
                    onChange={(e) =>
                      setTplForm((p) => ({
                        ...p,
                        templateType: e.target.value as 'quotation' | 'order',
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="quotation">Mẫu báo giá</option>
                    <option value="order">Mẫu đơn hàng</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Hiệu lực (ngày)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={tplForm.validityDays}
                    onChange={(e) =>
                      setTplForm((p) => ({ ...p, validityDays: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplForm.onlineSignature}
                    onChange={(e) =>
                      setTplForm((p) => ({ ...p, onlineSignature: e.target.checked }))
                    }
                  />
                  <span>Chữ ký online</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplForm.onlinePayment}
                    onChange={(e) =>
                      setTplForm((p) => ({ ...p, onlinePayment: e.target.checked }))
                    }
                  />
                  <span>Thanh toán online</span>
                </label>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Điều khoản & ghi chú</label>
                <textarea
                  rows={2}
                  value={tplForm.notes}
                  onChange={(e) => setTplForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'save_tpl'}
                  className="px-4 py-2 font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                >
                  Lưu mẫu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
