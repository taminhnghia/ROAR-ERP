import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Lock, ArrowLeft } from 'lucide-react';
import { AppLauncher } from './components/AppLauncher';
import { AuthGate } from './components/AuthGate';
import { TopBar, NavTab } from './components/TopBar';
import { AccountingModule } from './components/modules/AccountingModule';
import { AppointmentsModule } from './components/modules/AppointmentsModule';
import { CalendarModule } from './components/modules/CalendarModule';
import { ContactsModule } from './components/modules/ContactsModule';
import { CrmModule } from './components/modules/CrmModule';
import { DashboardOverview } from './components/modules/DashboardOverview';
import { DiscussModule } from './components/modules/DiscussModule';
import { EcosystemModuleView } from './components/modules/EcosystemModuleView';
import { HrModule } from './components/modules/HrModule';
import { InventoryModule } from './components/modules/InventoryModule';
import { KnowledgeModule } from './components/modules/KnowledgeModule';
import { MeetingRoomsModule } from './components/modules/MeetingRoomsModule';
import { SalesModule } from './components/modules/SalesModule';
import { SettingsRbacModule } from './components/modules/SettingsRbacModule';
import { TodoModule } from './components/modules/TodoModule';
import { DEFAULT_ROLES } from './data/defaultRoles';
import { ODOO_APP_TILES } from './data/odooApps';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAILS,
  db,
  handleFirestoreError,
  isSuperAdminEmail,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from './firebase';
import { ensureDefaultRolesSeeded, seedErpDemoData } from './services/erpSeed';
import {
  AppModuleTile,
  AppointmentAnswer,
  AppointmentBooking,
  AppointmentClosingDay,
  AppointmentQuestion,
  AppointmentRating,
  AppointmentResource,
  AppointmentType,
  CalendarEvent,
  CalendarReminder,
  CalendarSource,
  CalendarTag,
  CannedResponse,
  Contact,
  ContactCity,
  ContactTag,
  CrmActivityLog,
  CrmActivityPlan,
  CrmActivityType,
  CrmLead,
  CrmLeadMiningRequest,
  CrmLostReason,
  CrmStage,
  CrmTag,
  CrmTeam,
  DiscussCallRecord,
  DiscussCategory,
  DiscussChannel,
  DiscussRole,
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
  SalesProviderConfig,
  SalesQuotationTemplate,
  StockMove,
  TodoItem,
  UserAccount,
  WorkLocation,
} from './types/erp';

const MODULE_NAV_TABS: Record<string, { title: string; tabs: NavTab[] }> = {
  home: {
    title: 'ROAR ERP',
    tabs: [
      { id: 'overview', label: 'Tổng quan' },
      { id: 'sales', label: 'Bán hàng' },
      { id: 'accounting', label: 'Kế toán' },
      { id: 'inventory', label: 'Tồn kho' },
      { id: 'hr', label: 'Nhân viên' },
    ],
  },
  discuss: {
    title: 'Thảo luận',
    tabs: [
      { id: 'discuss', label: 'Thảo luận' },
      { id: 'channels', label: 'Kênh' },
      { id: 'call_history', label: 'Lịch sử cuộc gọi' },
      {
        id: 'config',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_settings', label: 'Cài đặt' },
          { id: 'config_categories', label: 'Danh mục' },
          { id: 'config_canned', label: 'Câu trả lời soạn sẵn' },
          { id: 'config_roles', label: 'Vai trò' },
          { id: 'config_notifications', label: 'Thông báo', section: 'Cài đặt người dùng' },
          { id: 'config_voice_video', label: 'Giọng nói & video', section: 'Cài đặt người dùng' },
        ],
      },
    ],
  },
  meeting: {
    title: 'Phòng họp',
    tabs: [
      { id: 'bookings', label: 'Đặt trước' },
      { id: 'rooms', label: 'Phòng' },
    ],
  },
  calendar: {
    title: 'Lịch',
    tabs: [
      { id: 'calendar', label: 'Lịch' },
      { id: 'appointments', label: 'Lịch hẹn' },
      { id: 'reporting', label: 'Báo cáo' },
      {
        id: 'config',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_settings', label: 'Cài đặt' },
          { id: 'config_calendars', label: 'Calendars' },
          { id: 'config_work_locations', label: 'Work Locations' },
          { id: 'config_reminders', label: 'Nhắc nhở' },
          { id: 'config_tags', label: 'Thẻ' },
        ],
      },
    ],
  },
  todo: {
    title: 'Việc cần làm',
    tabs: [],
  },
  appointments: {
    title: 'Lịch hẹn',
    tabs: [
      { id: 'appointments', label: 'Lịch hẹn' },
      {
        id: 'schedule',
        label: 'Lịch trình',
        subItems: [
          { id: 'schedule_resources', label: 'Tài nguyên' },
          { id: 'schedule_staff', label: 'Staff' },
        ],
      },
      {
        id: 'reporting',
        label: 'Báo cáo',
        subItems: [
          { id: 'report_bookings', label: 'Đặt lịch' },
          { id: 'report_answers', label: 'Câu trả lời' },
          { id: 'report_ratings', label: 'Đánh giá' },
        ],
      },
      {
        id: 'config',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_questions', label: 'Câu hỏi' },
          { id: 'config_reminders', label: 'Nhắc nhở' },
          { id: 'config_resources', label: 'Tài nguyên' },
          { id: 'config_closing_days', label: 'Closing Days' },
        ],
      },
    ],
  },
  knowledge: {
    title: 'Kiến thức',
    tabs: [
      { id: 'home', label: 'Trang chủ' },
      { id: 'articles', label: 'Bài viết' },
    ],
  },
  contacts: {
    title: 'Liên hệ',
    tabs: [
      { id: 'contacts', label: 'Liên hệ' },
      {
        id: 'config',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_tags', label: 'Thẻ liên hệ' },
          { id: 'config_industries', label: 'Ngành nghề' },
          { id: 'config_countries', label: 'Quốc gia', section: 'Bản địa hóa' },
          { id: 'config_states', label: 'Tỉnh thành/Bang', section: 'Bản địa hóa' },
          { id: 'config_cities', label: 'Cities', section: 'Bản địa hóa' },
          { id: 'config_country_groups', label: 'Nhóm quốc gia', section: 'Bản địa hóa' },
        ],
      },
    ],
  },
  crm: {
    title: 'CRM',
    tabs: [
      {
        id: 'sales_menu',
        label: 'Bán hàng',
        subItems: [
          { id: 'my_pipeline', label: 'Quy trình của tôi' },
          { id: 'my_activities', label: 'Hoạt động của tôi' },
          { id: 'my_quotations', label: 'Báo giá của tôi' },
          { id: 'teams', label: 'Bộ phận' },
          { id: 'customers', label: 'Khách hàng' },
        ],
      },
      {
        id: 'reporting_menu',
        label: 'Báo cáo',
        subItems: [
          { id: 'report_forecast', label: 'Dự báo' },
          { id: 'report_pipeline', label: 'Quy trình' },
          { id: 'report_leads', label: 'Lead' },
          { id: 'report_activities', label: 'Hoạt động' },
        ],
      },
      {
        id: 'config_menu',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_settings', label: 'Cài đặt' },
          { id: 'config_teams', label: 'Bộ phận sales' },
          { id: 'config_activity_types', label: 'Loại hoạt động', section: 'Hoạt động' },
          { id: 'config_activity_plans', label: 'Kế hoạch hoạt động', section: 'Hoạt động' },
          { id: 'config_stages', label: 'Giai đoạn', section: 'Quy trình' },
          { id: 'config_tags', label: 'Thẻ', section: 'Quy trình' },
          { id: 'config_lost_reasons', label: 'Lý do mất', section: 'Quy trình' },
          { id: 'config_lead_mining', label: 'Yêu cầu khai thác lead', section: 'Tạo lead' },
        ],
      },
    ],
  },
  overview: {
    title: 'Báo cáo tổng quan',
    tabs: [
      { id: 'dashboards_main', label: 'Báo cáo tổng quan' },
      {
        id: 'config_menu',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_settings', label: 'Cài đặt' },
          { id: 'config_manage', label: 'Quản lý bảng điều khiển' },
        ],
      },
    ],
  },
  sales: {
    title: 'Bán hàng',
    tabs: [
      {
        id: 'orders_menu',
        label: 'Đơn hàng',
        subItems: [
          { id: 'quotations', label: 'Báo giá' },
          { id: 'orders', label: 'Đơn hàng' },
          { id: 'customers', label: 'Khách hàng' },
        ],
      },
      {
        id: 'products_menu',
        label: 'Sản phẩm',
        subItems: [{ id: 'products', label: 'Sản phẩm' }],
      },
      {
        id: 'marketplaces_menu',
        label: 'Marketplaces',
        subItems: [
          { id: 'mkt_lazada_shops', label: 'Cửa hàng', section: 'Lazada' },
          { id: 'mkt_shopee_shops', label: 'Cửa hàng', section: 'Shopee' },
          { id: 'mkt_tiktok_shops', label: 'Shops', section: 'TikTok Shop' },
          { id: 'mkt_amazon_accounts', label: 'Các tài khoản', section: 'Amazon' },
          { id: 'mkt_amazon_offers', label: 'Ưu đãi', section: 'Amazon' },
        ],
      },
      {
        id: 'reporting_menu',
        label: 'Báo cáo',
        subItems: [
          { id: 'report_sales', label: 'Bán hàng' },
          { id: 'report_salesperson', label: 'Chuyên viên sales' },
          { id: 'report_product', label: 'Sản phẩm' },
          { id: 'report_customer', label: 'Khách hàng' },
        ],
      },
      {
        id: 'config_menu',
        label: 'Cấu hình',
        subItems: [
          { id: 'config_settings', label: 'Cài đặt' },
          { id: 'config_teams', label: 'Teams' },
          { id: 'config_deliveries', label: 'Deliveries' },
          { id: 'config_payments', label: 'Payments' },
          { id: 'config_templates', label: 'Templates' },
        ],
      },
    ],
  },
  accounting: {
    title: 'Kế toán',
    tabs: [
      { id: 'invoices', label: 'Hóa đơn' },
      { id: 'journals', label: 'Bút toán nhật ký' },
      { id: 'accounts', label: 'Hệ thống tài khoản' },
    ],
  },
  inventory: {
    title: 'Tồn kho',
    tabs: [
      { id: 'products', label: 'Sản phẩm & Tồn' },
      { id: 'moves', label: 'Phiếu Nhập / Xuất' },
    ],
  },
  hr: {
    title: 'Nhân viên',
    tabs: [
      { id: 'directory', label: 'Hồ sơ nhân viên' },
      { id: 'leaves', label: 'Ngày nghỉ' },
    ],
  },
  timeoff: {
    title: 'Ngày nghỉ',
    tabs: [{ id: 'leaves', label: 'Đơn xin nghỉ phép' }],
  },
  approvals: {
    title: 'Phê duyệt',
    tabs: [{ id: 'approvals', label: 'Chờ phê duyệt' }],
  },
  settings: {
    title: 'Cài đặt',
    tabs: [
      { id: 'rbac', label: 'Ma trận phân quyền' },
      { id: 'users', label: 'Người dùng & Vai trò' },
      { id: 'company', label: 'Thông tin công ty' },
    ],
  },
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccount | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const [roles, setRoles] = useState<RoleDefinition[]>(DEFAULT_ROLES);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMoves, setStockMoves] = useState<StockMove[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [discussChannels, setDiscussChannels] = useState<DiscussChannel[]>([]);
  const [discussCategories, setDiscussCategories] = useState<DiscussCategory[]>([]);
  const [cannedResponses, setCannedResponses] = useState<CannedResponse[]>([]);
  const [discussCallHistory, setDiscussCallHistory] = useState<DiscussCallRecord[]>([]);
  const [discussRoles, setDiscussRoles] = useState<DiscussRole[]>([]);
  const [discussModalPref, setDiscussModalPref] = useState<'notifications' | 'voice_video' | null>(null);
  const [meetingRooms, setMeetingRooms] = useState<MeetingRoom[]>([]);
  const [roomBookings, setRoomBookings] = useState<RoomBooking[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [calendarSources, setCalendarSources] = useState<CalendarSource[]>([]);
  const [appointmentTypes, setAppointmentTypes] = useState<AppointmentType[]>([]);
  const [appointmentBookings, setAppointmentBookings] = useState<AppointmentBooking[]>([]);
  const [workLocations, setWorkLocations] = useState<WorkLocation[]>([]);
  const [calendarReminders, setCalendarReminders] = useState<CalendarReminder[]>([]);
  const [calendarTags, setCalendarTags] = useState<CalendarTag[]>([]);
  const [todoItems, setTodoItems] = useState<TodoItem[]>([]);
  const [appointmentQuestions, setAppointmentQuestions] = useState<AppointmentQuestion[]>([]);
  const [appointmentResources, setAppointmentResources] = useState<AppointmentResource[]>([]);
  const [appointmentClosingDays, setAppointmentClosingDays] = useState<AppointmentClosingDay[]>([]);
  const [appointmentAnswers, setAppointmentAnswers] = useState<AppointmentAnswer[]>([]);
  const [appointmentRatings, setAppointmentRatings] = useState<AppointmentRating[]>([]);
  const [knowledgeArticles, setKnowledgeArticles] = useState<KnowledgeArticle[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactTags, setContactTags] = useState<ContactTag[]>([]);
  const [contactCities, setContactCities] = useState<ContactCity[]>([]);
  const [crmLeads, setCrmLeads] = useState<CrmLead[]>([]);
  const [crmStages, setCrmStages] = useState<CrmStage[]>([]);
  const [crmTeams, setCrmTeams] = useState<CrmTeam[]>([]);
  const [crmActivityTypes, setCrmActivityTypes] = useState<CrmActivityType[]>([]);
  const [crmActivityPlans, setCrmActivityPlans] = useState<CrmActivityPlan[]>([]);
  const [crmTags, setCrmTags] = useState<CrmTag[]>([]);
  const [crmLostReasons, setCrmLostReasons] = useState<CrmLostReason[]>([]);
  const [crmLeadMiningRequests, setCrmLeadMiningRequests] = useState<CrmLeadMiningRequest[]>([]);
  const [crmActivityLogs, setCrmActivityLogs] = useState<CrmActivityLog[]>([]);
  const [salesMarketplaces, setSalesMarketplaces] = useState<SalesMarketplace[]>([]);
  const [salesAmazonOffers, setSalesAmazonOffers] = useState<SalesAmazonOffer[]>([]);
  const [salesQuotationTemplates, setSalesQuotationTemplates] = useState<SalesQuotationTemplate[]>([]);
  const [salesProviderConfigs, setSalesProviderConfigs] = useState<SalesProviderConfig[]>([]);

  const [activeModule, setActiveModule] = useState<string>('home');
  const [activeTab, setActiveTab] = useState<string>('home');
  const [deepLink, setDeepLink] = useState<{
    module: string;
    query: string;
    nonce: number;
  } | null>(null);
  const [previewRoleId, setPreviewRoleId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);

  // 1. Auth & Bootstrap Profile Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setUserProfile(null);
        setIsAdmin(false);
        setProfileReady(false);
        return;
      }

      try {
        const isSuperUser = Boolean(fbUser.email && isSuperAdminEmail(fbUser.email));
        const isBootstrapEmail =
          Boolean(fbUser.email && BOOTSTRAP_ADMIN_EMAILS.includes(fbUser.email.trim().toLowerCase())) &&
          fbUser.emailVerified;

        if (isSuperUser || isBootstrapEmail) {
          if (fbUser.emailVerified) {
            const adminRef = doc(db, 'admins', fbUser.uid);
            const adminSnap = await getDoc(adminRef);
            if (!adminSnap.exists()) {
              await setDoc(adminRef, {
                uid: fbUser.uid,
                email: fbUser.email || SUPER_ADMIN_EMAIL,
                createdAt: serverTimestamp(),
              });
            }
            await ensureDefaultRolesSeeded();
          }
          setIsAdmin(true);
        } else {
          const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
          setIsAdmin(adminSnap.exists());
        }

        const userRef = doc(db, 'users', fbUser.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          const newProfile: UserAccount = {
            uid: fbUser.uid,
            displayName: (fbUser.displayName || fbUser.email || 'Thành viên').slice(0, 100),
            email: fbUser.email || '',
            roleId: isSuperUser || isBootstrapEmail ? 'admin' : 'viewer',
            department: isSuperUser ? 'Chủ sở hữu / Super Admin' : isBootstrapEmail ? 'Ban Giám Đốc' : 'Văn phòng',
            status: 'active',
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        } else {
          const existingProfile = userSnap.data() as UserAccount;
          if (
            isSuperUser &&
            (existingProfile.roleId !== 'admin' ||
              existingProfile.status !== 'active' ||
              existingProfile.department !== 'Chủ sở hữu / Super Admin')
          ) {
            await setDoc(
              userRef,
              {
                ...existingProfile,
                roleId: 'admin',
                department: 'Chủ sở hữu / Super Admin',
                status: 'active',
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
            setUserProfile({
              ...existingProfile,
              roleId: 'admin',
              department: 'Chủ sở hữu / Super Admin',
              status: 'active',
            });
          } else {
            setUserProfile(existingProfile);
          }
        }
        setProfileReady(true);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
      }
    });
    return unsub;
  }, []);

  const isSuperAdmin = useMemo(
    () => Boolean(user?.email && isSuperAdminEmail(user.email)),
    [user?.email]
  );

  const hasAdminAccess = isSuperAdmin || isAdmin;

  // Real role derived from Firestore profile + roles collection
  // Super Admin (taminhnghia.com@gmail.com) always retains all permissions unrestricted
  const realRole = useMemo(() => {
    if (isSuperAdmin) {
      return {
        ...DEFAULT_ROLES[0],
        name: 'Super Admin',
        description: 'Quyền cao nhất trên toàn hệ thống, truy cập không giới hạn mọi phân hệ.',
      };
    }
    if (isAdmin) {
      return roles.find((r) => r.id === 'admin') || DEFAULT_ROLES[0];
    }
    const assigned = roles.find((r) => r.id === userProfile?.roleId);
    return assigned || roles.find((r) => r.id === 'viewer') || DEFAULT_ROLES[6];
  }, [isSuperAdmin, isAdmin, roles, userProfile?.roleId]);

  // Effective role (allows Admin / Super Admin to simulate any role in UI)
  const effectiveRole = useMemo(() => {
    if (hasAdminAccess && previewRoleId) {
      return roles.find((r) => r.id === previewRoleId) || realRole;
    }
    return realRole;
  }, [hasAdminAccess, previewRoleId, roles, realRole]);

  // 2. Live Subscriptions gated on auth + profileReady + realRole permissions
  useEffect(() => {
    if (!authReady || !profileReady || !user) return;

    const unsubs: (() => void)[] = [];

    // Roles subscription
    const rolesQ = hasAdminAccess
      ? query(collection(db, 'roles'), limit(50))
      : query(collection(db, 'roles'), where('isSystem', 'in', [true, false]), limit(50));
    unsubs.push(
      onSnapshot(
        rolesQ,
        (snap) => {
          if (!snap.empty) {
            setRoles(snap.docs.map((d) => d.data() as RoleDefinition));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'roles')
      )
    );

    // User profile self-listener
    unsubs.push(
      onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          if (snap.exists()) setUserProfile(snap.data() as UserAccount);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
      )
    );

    // Users list (Admin & Super Admin)
    if (hasAdminAccess) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            setUsersList(snap.docs.map((d) => d.data() as UserAccount));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    }

    // Inventory Products
    const prodQ =
      hasAdminAccess || realRole.inventoryView || realRole.salesView
        ? query(collection(db, 'products'), limit(100))
        : query(collection(db, 'products'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        prodQ,
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    // Stock Moves
    const moveQ =
      isAdmin || realRole.inventoryView
        ? query(collection(db, 'stockMoves'), limit(100))
        : query(collection(db, 'stockMoves'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        moveQ,
        (snap) => setStockMoves(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMove, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'stockMoves')
      )
    );

    // Sales Orders
    const salesQ =
      isAdmin || realRole.salesView || realRole.accountingView
        ? query(collection(db, 'salesOrders'), limit(100))
        : query(collection(db, 'salesOrders'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        salesQ,
        (snap) => setSalesOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesOrder, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'salesOrders')
      )
    );

    // Accounting Invoices
    const invQ =
      isAdmin || realRole.accountingView
        ? query(collection(db, 'invoices'), limit(100))
        : query(collection(db, 'invoices'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        invQ,
        (snap) => setInvoices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
      )
    );

    // Accounting Journal Entries
    const jeQ =
      isAdmin || realRole.accountingView
        ? query(collection(db, 'journalEntries'), limit(100))
        : query(collection(db, 'journalEntries'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        jeQ,
        (snap) => setJournalEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'journalEntries')
      )
    );

    // HR Employees
    const empQ =
      isAdmin || realRole.hrView
        ? query(collection(db, 'employees'), limit(100))
        : query(collection(db, 'employees'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        empQ,
        (snap) => setEmployees(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Employee, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'employees')
      )
    );

    // Leave Requests
    const lvQ =
      isAdmin || realRole.hrView
        ? query(collection(db, 'leaveRequests'), limit(100))
        : query(collection(db, 'leaveRequests'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        lvQ,
        (snap) => setLeaveRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'leaveRequests')
      )
    );

    // Discuss Channels
    const dChanQ = isAdmin
      ? query(collection(db, 'discussChannels'), limit(100))
      : query(
          collection(db, 'discussChannels'),
          where('channelType', 'in', ['channel', 'chat', 'meeting', 'ai', 'livechat', 'whatsapp']),
          limit(100)
        );
    unsubs.push(
      onSnapshot(
        dChanQ,
        (snap) => setDiscussChannels(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiscussChannel, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'discussChannels')
      )
    );

    // Discuss Categories
    const dCatQ = isAdmin
      ? query(collection(db, 'discussCategories'), limit(50))
      : query(collection(db, 'discussCategories'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        dCatQ,
        (snap) => setDiscussCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiscussCategory, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'discussCategories')
      )
    );

    // Discuss Canned Responses
    const dCanQ = isAdmin
      ? query(collection(db, 'cannedResponses'), limit(50))
      : query(collection(db, 'cannedResponses'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        dCanQ,
        (snap) => setCannedResponses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CannedResponse, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'cannedResponses')
      )
    );

    // Discuss Call History
    const dCallQ = isAdmin
      ? query(collection(db, 'discussCallHistory'), limit(100))
      : query(collection(db, 'discussCallHistory'), where('ownerId', '==', user.uid), limit(100));
    unsubs.push(
      onSnapshot(
        dCallQ,
        (snap) => setDiscussCallHistory(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiscussCallRecord, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'discussCallHistory')
      )
    );

    // Discuss Roles
    const dRoleQ = isAdmin
      ? query(collection(db, 'discussRoles'), limit(50))
      : query(collection(db, 'discussRoles'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        dRoleQ,
        (snap) => setDiscussRoles(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiscussRole, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'discussRoles')
      )
    );

    // Meeting Rooms
    const mRoomQ = isAdmin
      ? query(collection(db, 'meetingRooms'), limit(50))
      : query(collection(db, 'meetingRooms'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        mRoomQ,
        (snap) => setMeetingRooms(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MeetingRoom, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'meetingRooms')
      )
    );

    // Room Bookings
    const rBookQ = isAdmin
      ? query(collection(db, 'roomBookings'), limit(100))
      : query(collection(db, 'roomBookings'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        rBookQ,
        (snap) => setRoomBookings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomBooking, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'roomBookings')
      )
    );

    // Calendar Events
    const calEvQ = isAdmin
      ? query(collection(db, 'calendarEvents'), limit(100))
      : query(collection(db, 'calendarEvents'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        calEvQ,
        (snap) => setCalendarEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEvent, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarEvents')
      )
    );

    // Calendar Sources
    const calSrcQ = isAdmin
      ? query(collection(db, 'calendarSources'), limit(50))
      : query(collection(db, 'calendarSources'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        calSrcQ,
        (snap) => setCalendarSources(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarSource, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarSources')
      )
    );

    // Appointment Types
    const apptTypeQ = isAdmin
      ? query(collection(db, 'appointmentTypes'), limit(50))
      : query(collection(db, 'appointmentTypes'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        apptTypeQ,
        (snap) => setAppointmentTypes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentType, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentTypes')
      )
    );

    // Appointment Bookings
    const apptBookQ = isAdmin
      ? query(collection(db, 'appointmentBookings'), limit(100))
      : query(collection(db, 'appointmentBookings'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        apptBookQ,
        (snap) => setAppointmentBookings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentBooking, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentBookings')
      )
    );

    // Work Locations
    const wLocQ = isAdmin
      ? query(collection(db, 'workLocations'), limit(50))
      : query(collection(db, 'workLocations'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        wLocQ,
        (snap) => setWorkLocations(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkLocation, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'workLocations')
      )
    );

    // Calendar Reminders
    const calRemQ = isAdmin
      ? query(collection(db, 'calendarReminders'), limit(50))
      : query(collection(db, 'calendarReminders'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        calRemQ,
        (snap) => setCalendarReminders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarReminder, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarReminders')
      )
    );

    // Calendar Tags
    const calTagQ = isAdmin
      ? query(collection(db, 'calendarTags'), limit(50))
      : query(collection(db, 'calendarTags'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        calTagQ,
        (snap) => setCalendarTags(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarTag, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarTags')
      )
    );

    // Personal To-Do Items
    const todoQ = query(
      collection(db, 'todoItems'),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        todoQ,
        (snap) => setTodoItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TodoItem, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'todoItems')
      )
    );

    // Appointment Questions
    const apptQQ = isAdmin
      ? query(collection(db, 'appointmentQuestions'), limit(50))
      : query(collection(db, 'appointmentQuestions'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        apptQQ,
        (snap) => setAppointmentQuestions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentQuestion, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentQuestions')
      )
    );

    // Appointment Resources
    const apptResQ = isAdmin
      ? query(collection(db, 'appointmentResources'), limit(50))
      : query(collection(db, 'appointmentResources'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        apptResQ,
        (snap) => setAppointmentResources(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentResource, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentResources')
      )
    );

    // Appointment Closing Days
    const apptCloseQ = isAdmin
      ? query(collection(db, 'appointmentClosingDays'), limit(50))
      : query(collection(db, 'appointmentClosingDays'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        apptCloseQ,
        (snap) => setAppointmentClosingDays(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentClosingDay, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentClosingDays')
      )
    );

    // Appointment Answers
    const apptAnsQ = isAdmin
      ? query(collection(db, 'appointmentAnswers'), limit(100))
      : query(collection(db, 'appointmentAnswers'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        apptAnsQ,
        (snap) => setAppointmentAnswers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentAnswer, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentAnswers')
      )
    );

    // Appointment Ratings
    const apptRatQ = isAdmin
      ? query(collection(db, 'appointmentRatings'), limit(100))
      : query(collection(db, 'appointmentRatings'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        apptRatQ,
        (snap) => setAppointmentRatings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppointmentRating, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'appointmentRatings')
      )
    );

    // Knowledge Articles
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'knowledgeArticles'), limit(100)),
          (snap) => setKnowledgeArticles(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KnowledgeArticle, 'id'>) }))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'knowledgeArticles')
        )
      );
    } else {
      let companyDocs: KnowledgeArticle[] = [];
      let privateDocs: KnowledgeArticle[] = [];
      const syncMerged = () => {
        const merged = new Map<string, KnowledgeArticle>();
        companyDocs.forEach((a) => merged.set(a.id, a));
        privateDocs.forEach((a) => merged.set(a.id, a));
        setKnowledgeArticles(Array.from(merged.values()));
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'knowledgeArticles'), where('scope', '==', 'company'), limit(100)),
          (snap) => {
            companyDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KnowledgeArticle, 'id'>) }));
            syncMerged();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'knowledgeArticles')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'knowledgeArticles'), where('ownerId', '==', user.uid), limit(100)),
          (snap) => {
            privateDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KnowledgeArticle, 'id'>) }));
            syncMerged();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'knowledgeArticles')
        )
      );
    }

    // Contacts
    const contactQ = isAdmin
      ? query(collection(db, 'contacts'), limit(100))
      : query(collection(db, 'contacts'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        contactQ,
        (snap) => setContacts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contact, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'contacts')
      )
    );

    // Contact Tags
    const contactTagQ = isAdmin
      ? query(collection(db, 'contactTags'), limit(50))
      : query(collection(db, 'contactTags'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        contactTagQ,
        (snap) => setContactTags(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactTag, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'contactTags')
      )
    );

    // Contact Cities
    const contactCityQ = isAdmin
      ? query(collection(db, 'contactCities'), limit(50))
      : query(collection(db, 'contactCities'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        contactCityQ,
        (snap) => setContactCities(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactCity, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'contactCities')
      )
    );

    // CRM Leads
    const crmLeadQ = isAdmin
      ? query(collection(db, 'crmLeads'), limit(100))
      : query(collection(db, 'crmLeads'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        crmLeadQ,
        (snap) => setCrmLeads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmLead, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmLeads')
      )
    );

    // CRM Stages
    const crmStageQ = isAdmin
      ? query(collection(db, 'crmStages'), limit(50))
      : query(collection(db, 'crmStages'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmStageQ,
        (snap) => setCrmStages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmStage, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmStages')
      )
    );

    // CRM Teams
    const crmTeamQ = isAdmin
      ? query(collection(db, 'crmTeams'), limit(50))
      : query(collection(db, 'crmTeams'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmTeamQ,
        (snap) => setCrmTeams(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmTeam, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmTeams')
      )
    );

    // CRM Activity Types
    const crmActTypeQ = isAdmin
      ? query(collection(db, 'crmActivityTypes'), limit(50))
      : query(collection(db, 'crmActivityTypes'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmActTypeQ,
        (snap) => setCrmActivityTypes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmActivityType, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmActivityTypes')
      )
    );

    // CRM Activity Plans
    const crmPlanQ = isAdmin
      ? query(collection(db, 'crmActivityPlans'), limit(50))
      : query(collection(db, 'crmActivityPlans'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmPlanQ,
        (snap) => setCrmActivityPlans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmActivityPlan, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmActivityPlans')
      )
    );

    // CRM Tags
    const crmTagQ = isAdmin
      ? query(collection(db, 'crmTags'), limit(50))
      : query(collection(db, 'crmTags'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmTagQ,
        (snap) => setCrmTags(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmTag, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmTags')
      )
    );

    // CRM Lost Reasons
    const crmLostQ = isAdmin
      ? query(collection(db, 'crmLostReasons'), limit(50))
      : query(collection(db, 'crmLostReasons'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmLostQ,
        (snap) => setCrmLostReasons(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmLostReason, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmLostReasons')
      )
    );

    // CRM Lead Mining Requests
    const crmMineQ = isAdmin
      ? query(collection(db, 'crmLeadMiningRequests'), limit(50))
      : query(collection(db, 'crmLeadMiningRequests'), where('scope', '==', 'company'), limit(50));
    unsubs.push(
      onSnapshot(
        crmMineQ,
        (snap) => setCrmLeadMiningRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmLeadMiningRequest, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmLeadMiningRequests')
      )
    );

    // CRM Activity Logs
    const crmActLogQ = isAdmin
      ? query(collection(db, 'crmActivityLogs'), limit(100))
      : query(collection(db, 'crmActivityLogs'), where('scope', '==', 'company'), limit(100));
    unsubs.push(
      onSnapshot(
        crmActLogQ,
        (snap) => setCrmActivityLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmActivityLog, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'crmActivityLogs')
      )
    );

    // Sales Marketplaces, Amazon Offers, Quotation Templates, Provider Configs
    if (hasAdminAccess || realRole.salesView) {
      const mktQ = hasAdminAccess
        ? query(collection(db, 'salesMarketplaces'), limit(100))
        : query(collection(db, 'salesMarketplaces'), where('scope', '==', 'company'), limit(100));
      unsubs.push(
        onSnapshot(
          mktQ,
          (snap) => setSalesMarketplaces(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesMarketplace, 'id'>) }))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'salesMarketplaces')
        )
      );

      const amzOfferQ = hasAdminAccess
        ? query(collection(db, 'salesAmazonOffers'), limit(100))
        : query(collection(db, 'salesAmazonOffers'), where('scope', '==', 'company'), limit(100));
      unsubs.push(
        onSnapshot(
          amzOfferQ,
          (snap) => setSalesAmazonOffers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesAmazonOffer, 'id'>) }))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'salesAmazonOffers')
        )
      );

      const tplQ = hasAdminAccess
        ? query(collection(db, 'salesQuotationTemplates'), limit(100))
        : query(collection(db, 'salesQuotationTemplates'), where('scope', '==', 'company'), limit(100));
      unsubs.push(
        onSnapshot(
          tplQ,
          (snap) => setSalesQuotationTemplates(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesQuotationTemplate, 'id'>) }))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'salesQuotationTemplates')
        )
      );

      const provQ = hasAdminAccess
        ? query(collection(db, 'salesProviderConfigs'), limit(100))
        : query(collection(db, 'salesProviderConfigs'), where('scope', '==', 'company'), limit(100));
      unsubs.push(
        onSnapshot(
          provQ,
          (snap) => setSalesProviderConfigs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesProviderConfig, 'id'>) }))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'salesProviderConfigs')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, profileReady, user, isAdmin, isSuperAdmin, hasAdminAccess, realRole]);

  const navigateToModule = (moduleId: string, targetTab?: string, targetQuery?: string) => {
    setAccessNotice(null);
    const tile = ODOO_APP_TILES.find((t) => t.id === moduleId);
    const isActiveSuperAdmin = isSuperAdmin && !previewRoleId;
    if (!isActiveSuperAdmin && tile?.requiredPerm && !effectiveRole[tile.requiredPerm]) {
      setAccessNotice(
        `Vai trò "${effectiveRole.name}" hiện không có quyền truy cập phân hệ "${tile.label}".`
      );
      setActiveModule(moduleId);
      setActiveTab('restricted');
      return;
    }

    setActiveModule(moduleId);
    if (targetQuery !== undefined) {
      setDeepLink({ module: moduleId, query: targetQuery, nonce: Date.now() });
    } else {
      setDeepLink(null);
    }

    if (targetTab) {
      setActiveTab(targetTab);
      return;
    }

    const meta = MODULE_NAV_TABS[moduleId];
    if (meta && meta.tabs.length > 0) {
      const firstTab = meta.tabs[0];
      setActiveTab(firstTab.subItems?.length ? firstTab.subItems[0].id : firstTab.id);
    } else {
      setActiveTab('workspace');
    }
  };

  const handleOpenTile = (app: AppModuleTile) => {
    navigateToModule(app.id);
  };

  const handleSeedDemo = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await ensureDefaultRolesSeeded();
      await seedErpDemoData(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen odoo-launcher-bg flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">
          Đang khởi tạo hệ thống ROAR ERP...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const currentTile = ODOO_APP_TILES.find((t) => t.id === activeModule);
  const navMeta = MODULE_NAV_TABS[activeModule] || {
    title: currentTile?.label || 'ROAR ERP',
    tabs: [{ id: 'workspace', label: 'Không gian làm việc' }],
  };

  const hasData =
    products.length > 0 ||
    salesOrders.length > 0 ||
    invoices.length > 0 ||
    employees.length > 0;

  return (
    <div className="min-h-screen bg-[#F6F6F9] text-slate-900">
      <TopBar
        activeModule={activeModule}
        moduleTitle={navMeta.title}
        navTabs={navMeta.tabs}
        activeTab={activeTab}
        onSelectTab={(tabId) => {
          if (tabId === 'config_notifications') {
            setDiscussModalPref('notifications');
          } else if (tabId === 'config_voice_video') {
            setDiscussModalPref('voice_video');
          } else {
            setActiveTab(tabId);
          }
        }}
        onNavigateModule={navigateToModule}
        userDisplayName={userProfile?.displayName || user.displayName || 'Người dùng'}
        userEmail={user.email || ''}
        isAdmin={hasAdminAccess}
        isSuperAdmin={isSuperAdmin}
        roles={roles}
        effectiveRole={effectiveRole}
        previewRoleId={previewRoleId}
        onChangePreviewRole={setPreviewRoleId}
        onSignOut={() => signOut(auth)}
      />

      {activeTab === 'restricted' && accessNotice ? (
        <div className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Giới hạn quyền truy cập (RBAC)
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">{accessNotice}</p>
          <button
            type="button"
            onClick={() => navigateToModule('home')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại màn hình chính</span>
          </button>
        </div>
      ) : activeModule === 'home' ? (
        <AppLauncher
          role={effectiveRole}
          isSuperAdmin={isSuperAdmin && !previewRoleId}
          hasData={hasData}
          seeding={seeding}
          onSeedDemo={handleSeedDemo}
          onOpenModule={handleOpenTile}
        />
      ) : activeModule === 'discuss' ? (
        <DiscussModule
          activeTab={activeTab}
          onSelectTab={(tabId) => {
            if (tabId === 'config_notifications') {
              setDiscussModalPref('notifications');
            } else if (tabId === 'config_voice_video') {
              setDiscussModalPref('voice_video');
            } else {
              setActiveTab(tabId);
            }
          }}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Thành viên'}
          channels={discussChannels}
          categories={discussCategories}
          cannedResponses={cannedResponses}
          callHistory={discussCallHistory}
          discussRoles={discussRoles}
          modalPref={discussModalPref}
          onCloseModalPref={() => setDiscussModalPref(null)}
        />
      ) : activeModule === 'meeting' ? (
        <MeetingRoomsModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Thành viên'}
          isAdmin={hasAdminAccess}
          rooms={meetingRooms}
          bookings={roomBookings}
        />
      ) : activeModule === 'calendar' ? (
        <CalendarModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Thành viên'}
          isAdmin={hasAdminAccess}
          events={calendarEvents}
          calendars={calendarSources}
          appointmentTypes={appointmentTypes}
          appointmentBookings={appointmentBookings}
          workLocations={workLocations}
          reminders={calendarReminders}
          tags={calendarTags}
        />
      ) : activeModule === 'todo' ? (
        <TodoModule
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Tim'}
          isAdmin={hasAdminAccess}
          items={todoItems}
        />
      ) : activeModule === 'appointments' ? (
        <AppointmentsModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Thành viên'}
          isAdmin={hasAdminAccess}
          appointmentTypes={appointmentTypes}
          appointmentBookings={appointmentBookings}
          questions={appointmentQuestions}
          resources={appointmentResources}
          closingDays={appointmentClosingDays}
          answers={appointmentAnswers}
          ratings={appointmentRatings}
          reminders={calendarReminders}
          employees={employees}
        />
      ) : activeModule === 'knowledge' ? (
        <KnowledgeModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Tim'}
          isAdmin={hasAdminAccess}
          articles={knowledgeArticles}
        />
      ) : activeModule === 'contacts' ? (
        <ContactsModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Tim'}
          isAdmin={hasAdminAccess}
          contacts={contacts}
          tags={contactTags}
          cities={contactCities}
          deepLink={deepLink?.module === 'contacts' ? deepLink : null}
        />
      ) : activeModule === 'crm' ? (
        <CrmModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Tim'}
          isAdmin={hasAdminAccess}
          leads={crmLeads}
          stages={crmStages}
          teams={crmTeams}
          activityTypes={crmActivityTypes}
          activityPlans={crmActivityPlans}
          tags={crmTags}
          lostReasons={crmLostReasons}
          miningRequests={crmLeadMiningRequests}
          activityLogs={crmActivityLogs}
          salesOrders={salesOrders}
          invoices={invoices}
          contacts={contacts}
          products={products}
          deepLink={deepLink?.module === 'crm' ? deepLink : null}
          onNavigateModule={navigateToModule}
        />
      ) : activeModule === 'overview' ? (
        <DashboardOverview
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          role={effectiveRole}
          isSuperAdmin={isSuperAdmin && !previewRoleId}
          salesOrders={salesOrders}
          invoices={invoices}
          journalEntries={journalEntries}
          products={products}
          stockMoves={stockMoves}
          employees={employees}
          leaveRequests={leaveRequests}
          crmLeads={crmLeads}
          crmStages={crmStages}
          crmTeams={crmTeams}
          crmLostReasons={crmLostReasons}
          crmActivityLogs={crmActivityLogs}
          crmLeadMiningRequests={crmLeadMiningRequests}
          contacts={contacts}
          discussChannels={discussChannels}
          discussCallHistory={discussCallHistory}
          appointmentTypes={appointmentTypes}
          appointmentBookings={appointmentBookings}
          appointmentRatings={appointmentRatings}
          todoItems={todoItems}
          calendarEvents={calendarEvents}
          roomBookings={roomBookings}
          meetingRooms={meetingRooms}
          knowledgeArticles={knowledgeArticles}
          salesMarketplaces={salesMarketplaces}
          salesAmazonOffers={salesAmazonOffers}
          salesQuotationTemplates={salesQuotationTemplates}
          onNavigateModule={navigateToModule}
        />
      ) : activeModule === 'sales' ? (
        <SalesModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || 'Tim'}
          isAdmin={hasAdminAccess}
          role={effectiveRole}
          salesOrders={salesOrders}
          products={products}
          contacts={contacts}
          crmTeams={crmTeams}
          crmLeads={crmLeads}
          stockMoves={stockMoves}
          invoices={invoices}
          salesMarketplaces={salesMarketplaces}
          salesAmazonOffers={salesAmazonOffers}
          salesQuotationTemplates={salesQuotationTemplates}
          salesProviderConfigs={salesProviderConfigs}
          deepLink={deepLink?.module === 'sales' ? deepLink : null}
          onNavigateModule={navigateToModule}
        />
      ) : activeModule === 'accounting' ? (
        <AccountingModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          role={effectiveRole}
          invoices={invoices}
          journalEntries={journalEntries}
          salesOrders={salesOrders}
          stockMoves={stockMoves}
          deepLink={deepLink?.module === 'accounting' ? deepLink : null}
          onNavigateModule={navigateToModule}
        />
      ) : activeModule === 'inventory' ? (
        <InventoryModule
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          uid={user.uid}
          role={effectiveRole}
          products={products}
          stockMoves={stockMoves}
          salesOrders={salesOrders}
          invoices={invoices}
          deepLink={deepLink?.module === 'inventory' ? deepLink : null}
          onNavigateModule={navigateToModule}
        />
      ) : activeModule === 'hr' ||
        activeModule === 'timeoff' ||
        activeModule === 'approvals' ? (
        <HrModule
          activeTab={
            activeModule === 'timeoff'
              ? 'leaves'
              : activeModule === 'approvals'
              ? 'approvals'
              : activeTab
          }
          uid={user.uid}
          userDisplayName={userProfile?.displayName || user.displayName || ''}
          role={effectiveRole}
          employees={employees}
          leaveRequests={leaveRequests}
          deepLink={deepLink?.module === 'hr' ? deepLink : null}
        />
      ) : activeModule === 'settings' ? (
        <SettingsRbacModule
          activeTab={activeTab}
          isAdmin={hasAdminAccess}
          isSuperAdmin={isSuperAdmin}
          role={effectiveRole}
          roles={roles}
          users={usersList}
          currentUid={user.uid}
        />
      ) : currentTile ? (
        <EcosystemModuleView
          app={currentTile}
          onBackHome={() => navigateToModule('home')}
          onNavigateCore={navigateToModule}
        />
      ) : null}
    </div>
  );
}
