export type PermissionKey =
  | 'salesView'
  | 'salesCreate'
  | 'salesEdit'
  | 'salesDelete'
  | 'salesApprove'
  | 'accountingView'
  | 'accountingCreate'
  | 'accountingEdit'
  | 'accountingDelete'
  | 'accountingPost'
  | 'inventoryView'
  | 'inventoryCreate'
  | 'inventoryEdit'
  | 'inventoryDelete'
  | 'inventoryAdjust'
  | 'hrView'
  | 'hrCreate'
  | 'hrEdit'
  | 'hrDelete'
  | 'hrSalaryView'
  | 'settingsView'
  | 'settingsManageRbac';

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  salesView: boolean;
  salesCreate: boolean;
  salesEdit: boolean;
  salesDelete: boolean;
  salesApprove: boolean;
  accountingView: boolean;
  accountingCreate: boolean;
  accountingEdit: boolean;
  accountingDelete: boolean;
  accountingPost: boolean;
  inventoryView: boolean;
  inventoryCreate: boolean;
  inventoryEdit: boolean;
  inventoryDelete: boolean;
  inventoryAdjust: boolean;
  hrView: boolean;
  hrCreate: boolean;
  hrEdit: boolean;
  hrDelete: boolean;
  hrSalaryView: boolean;
  settingsView: boolean;
  settingsManageRbac: boolean;
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  email: string;
  roleId: string;
  department: string;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  qtyOnHand: number;
  qtyReserved: number;
  minStock: number;
  warehouse: string;
  status: 'active' | 'archived';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMove {
  id: string;
  reference: string;
  productId: string;
  productName: string;
  moveType: 'in' | 'out' | 'adjust';
  quantity: number;
  warehouse: string;
  partnerName: string;
  status: 'draft' | 'done' | 'cancelled';
  note: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesOrderItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  salespersonName: string;
  orderDate: string;
  promisedDelivery?: string;
  activitySummary?: string;
  templateName?: string;
  teamName?: string;
  status: 'quotation' | 'sent' | 'confirmed' | 'delivered' | 'invoiced' | 'cancelled';
  items: SalesOrderItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  invoiceStatus: 'to_invoice' | 'invoiced' | 'nothing';
  deliveryStatus: 'pending' | 'done';
  notes: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SalesMarketplacePlatform = 'lazada' | 'shopee' | 'tiktok' | 'amazon';

export interface SalesMarketplace {
  id: string;
  platform: SalesMarketplacePlatform;
  name: string;
  accountHandle: string;
  region: string;
  defaultSalesperson: string;
  lastOrderSync: string;
  status: 'active' | 'inactive' | 'pending';
  isActive: boolean;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesAmazonOffer {
  id: string;
  marketplaceName: string;
  productId: string;
  productName: string;
  amazonSku: string;
  fulfillmentChannel: 'FBA' | 'FBM';
  syncInventory: boolean;
  price: number;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesQuotationTemplate {
  id: string;
  name: string;
  templateType: 'quotation' | 'order';
  validityDays: number;
  onlineSignature: boolean;
  onlinePayment: boolean;
  notes: string;
  items: SalesOrderItem[];
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesProviderConfig {
  id: string;
  providerType: 'delivery' | 'payment';
  providerKey: string;
  name: string;
  status: 'disabled' | 'test' | 'enabled';
  feeAmount: number;
  apiKeyLabel: string;
  notes: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  type: 'customer_invoice' | 'vendor_bill';
  partnerName: string;
  sourceOrderNumber: string;
  invoiceDate: string;
  dueDate: string;
  untaxedAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  status: 'draft' | 'posted' | 'paid' | 'cancelled';
  paymentMethod: 'bank' | 'cash' | 'transfer';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  date: string;
  journal: string;
  reference: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  status: 'draft' | 'posted';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id: string;
  empCode: string;
  fullName: string;
  department: string;
  jobTitle: string;
  workEmail: string;
  workPhone: string;
  contractType: 'full_time' | 'probation' | 'part_time';
  baseSalary: number;
  joinDate: string;
  status: 'active' | 'on_leave' | 'terminated';
  uid: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: 'annual' | 'sick' | 'unpaid' | 'remote';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'refused';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DiscussChannelType =
  | 'channel'
  | 'chat'
  | 'meeting'
  | 'ai'
  | 'livechat'
  | 'whatsapp';

export interface DiscussChannel {
  id: string;
  name: string;
  channelType: DiscussChannelType;
  description: string;
  categoryName: string;
  isJoined: boolean;
  unreadCount: number;
  lastMessage: string;
  lastMessageDate: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiscussMessage {
  id: string;
  channelId: string;
  authorName: string;
  authorUid: string;
  body: string;
  createdAt?: unknown;
}

export interface DiscussCategory {
  id: string;
  name: string;
  channelsSummary: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CannedResponse {
  id: string;
  shortcut: string;
  substitution: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiscussCallRecord {
  id: string;
  conversationName: string;
  startedAt: string;
  endedAt: string;
  durationLabel: string;
  hasAudio: boolean;
  hasVideo: boolean;
  ownerId: string;
  createdAt?: unknown;
}

export interface DiscussRole {
  id: string;
  name: string;
  membersSummary: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MeetingRoom {
  id: string;
  name: string;
  code: string;
  location: string;
  capacity: number;
  amenities: string;
  color: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomBooking {
  id: string;
  title: string;
  roomId: string;
  roomName: string;
  organizerName: string;
  date: string;
  startHour: number;
  endHour: number;
  attendeesCount: number;
  notes: string;
  status: 'confirmed' | 'cancelled';
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarEvent {
  id: string;
  title: string;
  calendarId: string;
  calendarName: string;
  date: string;
  startHour: number;
  endHour: number;
  allDay: boolean;
  location: string;
  guests: string;
  reminderLabel: string;
  tagLabel: string;
  color: string;
  description: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarSource {
  id: string;
  name: string;
  ownerName: string;
  sharedWith: string;
  visibility: 'Public by default' | 'Private' | 'Internal Users';
  googleSync: boolean;
  color: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppointmentTemplateKey =
  | 'meeting'
  | 'video'
  | 'table'
  | 'resource'
  | 'paid_consulting'
  | 'paid_seats';

export interface AppointmentType {
  id: string;
  title: string;
  templateKey: AppointmentTemplateKey;
  description: string;
  durationMinutes: number;
  location: string;
  price: number;
  bookingsCount: number;
  published: boolean;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentBooking {
  id: string;
  appointmentTypeId: string;
  appointmentTitle: string;
  guestName: string;
  guestEmail: string;
  date: string;
  startHour: number;
  durationMinutes: number;
  status: 'checked_in' | 'booked' | 'cancelled' | 'no_show' | 'requested';
  resourceName?: string;
  staffName?: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentQuestion {
  id: string;
  title: string;
  placeholder: string;
  questionType: 'phone' | 'text' | 'select' | 'checkbox';
  predefinedAnswers: string;
  isDefault: boolean;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentResource {
  id: string;
  name: string;
  availableOn: string;
  linkedResources: string;
  shareable: boolean;
  bookingsCount: number;
  capacity: number;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentClosingDay {
  id: string;
  startDate: string;
  endDate: string;
  reason: string;
  appointmentTitle: string;
  resourceName: string;
  staffName: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentAnswer {
  id: string;
  bookingId: string;
  appointmentTypeId: string;
  appointmentTitle: string;
  questionTitle: string;
  textAnswer: string;
  selectedOption: string;
  guestName: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentRating {
  id: string;
  bookingId: string;
  appointmentTitle: string;
  guestName: string;
  score: number;
  sentiment: 'satisfied' | 'neutral' | 'dissatisfied';
  comment: string;
  ratedDate: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkLocation {
  id: string;
  name: string;
  address: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarReminder {
  id: string;
  name: string;
  channel: 'notification' | 'email' | 'sms';
  subtitle: string;
  minutesBefore: number;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarTag {
  id: string;
  name: string;
  color: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TodoStage = 'inbox' | 'today' | 'this_week' | 'this_month' | 'later';

export interface TodoItem {
  id: string;
  title: string;
  description: string;
  stage: TodoStage;
  priority: number;
  status: 'open' | 'done';
  dueDate: string;
  activitySummary: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  iconEmoji: string;
  titleColor: string;
  category: 'workspace' | 'private';
  parentId: string;
  parentTitle: string;
  body: string;
  isFavorite: boolean;
  isTemplate: boolean;
  isLocked: boolean;
  isTrashed: boolean;
  sharedAccess: 'private' | 'internal' | 'public';
  authorName: string;
  createdDateLabel: string;
  scope: 'company' | 'private';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KnowledgeComment {
  id: string;
  articleId: string;
  authorName: string;
  authorUid: string;
  body: string;
  createdAt?: unknown;
}

export interface Contact {
  id: string;
  name: string;
  isCompany: boolean;
  parentCompany: string;
  jobTitle: string;
  email: string;
  phone: string;
  mobile: string;
  website: string;
  vat: string;
  street: string;
  city: string;
  stateName: string;
  zip: string;
  countryName: string;
  industryName: string;
  tagNames: string;
  activitySummary: string;
  notes: string;
  avatarColor: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactTag {
  id: string;
  name: string;
  categoryName: string;
  color: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactCity {
  id: string;
  name: string;
  zipCode: string;
  countryName: string;
  stateName: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactIndustry {
  id: string;
  name: string;
  fullName: string;
}

export interface ContactCountry {
  name: string;
  code: string;
}

export interface ContactState {
  id: string;
  name: string;
  code: string;
  countryName: string;
}

export interface ContactCountryGroup {
  id: string;
  name: string;
  code: string;
}

export interface CrmLead {
  id: string;
  name: string;
  partnerName: string;
  contactName: string;
  email: string;
  phone: string;
  expectedRevenue: number;
  probability: number;
  stageId: string;
  stageName: string;
  teamId: string;
  teamName: string;
  salespersonName: string;
  priority: number;
  tagNames: string;
  expectedClosing: string;
  nextActivityType: string;
  nextActivitySummary: string;
  nextActivityDate: string;
  status: 'open' | 'won' | 'lost';
  lostReason: string;
  source: string;
  notes: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmStage {
  id: string;
  name: string;
  sequence: number;
  isWon: boolean;
  teamName: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmTeam {
  id: string;
  name: string;
  emailAlias: string;
  leaderName: string;
  inPipeline: boolean;
  inQuotations: boolean;
  accentColor: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmActivityType {
  id: string;
  name: string;
  defaultSummary: string;
  delayCount: number;
  delayUnit: 'days' | 'weeks' | 'months';
  category: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmActivityPlan {
  id: string;
  name: string;
  assignedUsers: string;
  activitiesSummary: string;
  stepsCount: number;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmTag {
  id: string;
  name: string;
  color: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmLostReason {
  id: string;
  name: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmLeadMiningRequest {
  id: string;
  requestCode: string;
  leadCount: number;
  countryName: string;
  industryName: string;
  companySize: string;
  status: 'draft' | 'done';
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmActivityLog {
  id: string;
  leadId: string;
  leadName: string;
  activityType: string;
  summary: string;
  completedBy: string;
  completedMonth: string;
  scope: 'company';
  ownerId: string;
  createdAt?: unknown;
}

export interface AppModuleTile {
  id: string;
  label: string;
  implemented: boolean;
  requiredPerm?: PermissionKey;
  category: 'core' | 'operations' | 'finance' | 'hr' | 'marketing' | 'productivity' | 'system';
  description: string;
  iconKey: string;
}

export const FIELD_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  NAME_MAX: 120,
  SHORT_MAX: 40,
  NOTE_MAX: 300,
  NOTES_LONG_MAX: 500,
  PHONE_MAX: 30,
  EMAIL_MAX: 160,
} as const;
