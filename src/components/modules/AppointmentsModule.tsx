import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Expand,
  GripVertical,
  LayoutGrid,
  Link2,
  List,
  MoreVertical,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Smile,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureAppointmentsDefaultsSeeded } from '../../services/erpSeed';
import {
  AppointmentAnswer,
  AppointmentBooking,
  AppointmentClosingDay,
  AppointmentQuestion,
  AppointmentRating,
  AppointmentResource,
  AppointmentTemplateKey,
  AppointmentType,
  CalendarReminder,
  Employee,
} from '../../types/erp';
import { formatVND, sanitizeId, todayISO } from '../../utils/format';

interface AppointmentsModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  appointmentTypes: AppointmentType[];
  appointmentBookings: AppointmentBooking[];
  questions: AppointmentQuestion[];
  resources: AppointmentResource[];
  closingDays: AppointmentClosingDay[];
  answers: AppointmentAnswer[];
  ratings: AppointmentRating[];
  reminders: CalendarReminder[];
  employees: Employee[];
}

const APPOINTMENT_TEMPLATES: {
  key: AppointmentTemplateKey;
  title: string;
  subtitle: string;
  duration: number;
  price: number;
  location: string;
}[] = [
  {
    key: 'meeting',
    title: 'Cuộc họp',
    subtitle: 'Let others book a meeting in your calendar',
    duration: 30,
    price: 0,
    location: 'Office',
  },
  {
    key: 'video',
    title: 'Cuộc gọi video',
    subtitle: 'Schedule a video meeting in a virtual room with one or more participants',
    duration: 45,
    price: 0,
    location: 'Phòng họp trực tuyến',
  },
  {
    key: 'table',
    title: 'Đặt bàn',
    subtitle: 'Let customers book a table in your restaurant or bar',
    duration: 90,
    price: 0,
    location: 'Khu vực tiếp khách',
  },
  {
    key: 'resource',
    title: 'Đặt một tài nguyên',
    subtitle: 'Let customers book a resource such as a room, a tennis court, etc.',
    duration: 60,
    price: 0,
    location: 'ROAR Facility',
  },
  {
    key: 'paid_consulting',
    title: 'Dịch vụ tư vấn trả phí',
    subtitle: 'Let customers book a paid slot in your calendar with you',
    duration: 60,
    price: 500000,
    location: 'Văn phòng / Online',
  },
  {
    key: 'paid_seats',
    title: 'Chỗ đã thanh toán',
    subtitle: 'Let customers book a fee per person for activities such as a theater, etc.',
    duration: 120,
    price: 250000,
    location: 'Hội trường ROAR',
  },
];

const STATUS_META: Record<
  AppointmentBooking['status'],
  { label: string; badge: string }
> = {
  checked_in: { label: 'Đã check-in', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  booked: { label: 'Đã đặt', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  cancelled: { label: 'Đã hủy', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  no_show: { label: 'Vắng mặt', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  requested: { label: 'Yêu cầu', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function formatDateVi(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function TemplateArtwork({ type }: { type: AppointmentTemplateKey }) {
  switch (type) {
    case 'meeting':
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <circle cx="32" cy="18" r="9" fill="#E0EDF8" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M18 46c0-8 6-14 14-14s14 6 14 14v4H18v-4z" fill="#90BBE8" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M30 32l2 10 2-10" stroke="#3B4252" strokeWidth="1.8" fill="#fff" />
        </svg>
      );
    case 'video':
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <path d="M18 34c0-9 6-16 14-16s14 7 14 16" stroke="#3B4252" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="13" y="30" width="7" height="14" rx="3.5" fill="#B5D4F1" stroke="#3B4252" strokeWidth="1.8" />
          <rect x="44" y="30" width="7" height="14" rx="3.5" fill="#B5D4F1" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M47 44c0 6-6 9-14 9" stroke="#3B4252" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'table':
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <path d="M33 16h16l-3 22H36l-3-22z" fill="#D5E8F7" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M37 16v22M41 16v22M45 16v22" stroke="#6293C8" strokeWidth="1.3" />
          <path d="M13 36c0-5 5-9 12-9s12 4 12 9H13z" fill="#9FC5EC" stroke="#3B4252" strokeWidth="1.8" />
          <rect x="11" y="36" width="28" height="5" rx="2.5" fill="#6F9FD6" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M13 41c0 4 4 7 12 7s12-3 12-7" stroke="#3B4252" strokeWidth="1.8" />
        </svg>
      );
    case 'resource':
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <circle cx="32" cy="32" r="18" fill="#F2E4EC" stroke="#3B4252" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="12" fill="#FFFFFF" stroke="#8F6B82" strokeWidth="1.5" />
          <path d="M32 23v10l6 4" stroke="#3B4252" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'paid_consulting':
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <rect x="18" y="16" width="24" height="34" rx="2.5" fill="#EAF4FC" stroke="#3B4252" strokeWidth="1.8" />
          <rect x="25" y="12" width="10" height="6" rx="1.5" fill="#B5D4F1" stroke="#3B4252" strokeWidth="1.6" />
          <text x="30" y="38" textAnchor="middle" fill="#3B4252" fontSize="14" fontWeight="700">$</text>
          <path d="M45 20l5-5 3 3-5 5-4 1 1-4z" fill="#9FC5EC" stroke="#3B4252" strokeWidth="1.5" />
        </svg>
      );
    case 'paid_seats':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12 mx-auto" fill="none">
          <path d="M22 14h20l-2 19H24l-2-19z" fill="#C7DDF4" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M20 33h24l4 8H16l4-8z" fill="#96BFE9" stroke="#3B4252" strokeWidth="1.8" />
          <path d="M21 41v11M43 41v11M25 41v8M39 41v8" stroke="#3B4252" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

export const AppointmentsModule: React.FC<AppointmentsModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  appointmentTypes,
  appointmentBookings,
  questions,
  resources,
  closingDays,
  answers,
  ratings,
  reminders,
  employees,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showDotsMenu, setShowDotsMenu] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Main Lịch hẹn state
  const [mainView, setMainView] = useState<'kanban' | 'list'>('kanban');
  const [showTemplatesView, setShowTemplatesView] = useState(false);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editingType, setEditingType] = useState<AppointmentType | null>(null);
  const [apptTitle, setApptTitle] = useState('');
  const [apptTpl, setApptTpl] = useState<AppointmentTemplateKey>('meeting');
  const [apptDesc, setApptDesc] = useState('');
  const [apptDuration, setApptDuration] = useState('30');
  const [apptLocation, setApptLocation] = useState('Office');
  const [apptPrice, setApptPrice] = useState('0');
  const [apptPublished, setApptPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  // Share modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareTarget, setShareTarget] = useState<AppointmentType | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Booking modal (create booking + answer intake questions)
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bkTypeId, setBkTypeId] = useState('');
  const [bkGuestName, setBkGuestName] = useState('');
  const [bkGuestEmail, setBkGuestEmail] = useState('');
  const [bkDate, setBkDate] = useState(todayISO());
  const [bkHour, setBkHour] = useState('9');
  const [bkResourceName, setBkResourceName] = useState('');
  const [bkStaffName, setBkStaffName] = useState('');
  const [bkQuestionAnswers, setBkQuestionAnswers] = useState<Record<string, string>>({});

  // Schedule (Tài nguyên / Staff) state
  const [scheduleView, setScheduleView] = useState<
    'timeline' | 'calendar' | 'list' | 'kanban' | 'pivot' | 'graph' | 'activity'
  >('timeline');
  const [scheduleDate, setScheduleDate] = useState(todayISO());
  const [scheduleScale, setScheduleScale] = useState<'day' | 'week'>('day');
  const [schedulePillActive, setSchedulePillActive] = useState(true);
  const [compactTimeline, setCompactTimeline] = useState(false);

  // Reporting state
  const [reportBookingsView, setReportBookingsView] = useState<'pivot' | 'graph' | 'calendar' | 'list'>('pivot');
  const [reportPivotPill, setReportPivotPill] = useState(true);
  const [pivotMeasure, setPivotMeasure] = useState<'count' | 'duration'>('count');
  const [pivotFlip, setPivotFlip] = useState(false);
  const [reportAnswersView, setReportAnswersView] = useState<'list' | 'graph' | 'pivot'>('list');
  const [reportAnswersPill, setReportAnswersPill] = useState(true);
  const [reportRatingsView, setReportRatingsView] = useState<'kanban' | 'list' | 'pivot' | 'graph'>('kanban');

  // Rating modal
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingBookingId, setRatingBookingId] = useState('');
  const [ratingScore, setRatingScore] = useState('5');
  const [ratingSentiment, setRatingSentiment] = useState<'satisfied' | 'neutral' | 'dissatisfied'>('satisfied');
  const [ratingComment, setRatingComment] = useState('');

  // Config -> Questions modal
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AppointmentQuestion | null>(null);
  const [qTitle, setQTitle] = useState('');
  const [qPlaceholder, setQPlaceholder] = useState('');
  const [qType, setQType] = useState<'phone' | 'text' | 'select' | 'checkbox'>('text');
  const [qPredefined, setQPredefined] = useState('');
  const [qDefault, setQDefault] = useState(false);

  // Config -> Reminders view & modal
  const [reminderView, setReminderView] = useState<'kanban' | 'list'>('kanban');
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [remName, setRemName] = useState('');
  const [remChannel, setRemChannel] = useState<'notification' | 'email' | 'sms'>('notification');
  const [remSubtitle, setRemSubtitle] = useState('');
  const [remMinutes, setRemMinutes] = useState('15');

  // Config -> Resources modal
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [editingResource, setEditingResource] = useState<AppointmentResource | null>(null);
  const [resName, setResName] = useState('');
  const [resAvailableOn, setResAvailableOn] = useState('Thứ 2 - Thứ 6 (08:00 - 17:00)');
  const [resLinked, setResLinked] = useState('');
  const [resShareable, setResShareable] = useState(true);
  const [resCapacity, setResCapacity] = useState('1');

  // Config -> Closing Days modal
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [cdStartDate, setCdStartDate] = useState(todayISO());
  const [cdEndDate, setCdEndDate] = useState(todayISO());
  const [cdReason, setCdReason] = useState('');
  const [cdApptTitle, setCdApptTitle] = useState('');
  const [cdResourceName, setCdResourceName] = useState('');
  const [cdStaffName, setCdStaffName] = useState('');

  useEffect(() => {
    if (uid) {
      ensureAppointmentsDefaultsSeeded(uid);
    }
  }, [uid]);

  useEffect(() => {
    setSchedulePillActive(true);
    setShowDotsMenu(false);
  }, [activeTab]);

  const currentHour = new Date().getHours();

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const openTypeModal = (tpl?: (typeof APPOINTMENT_TEMPLATES)[number], existing?: AppointmentType) => {
    if (existing) {
      setEditingType(existing);
      setApptTitle(existing.title);
      setApptTpl(existing.templateKey);
      setApptDesc(existing.description);
      setApptDuration(String(existing.durationMinutes));
      setApptLocation(existing.location);
      setApptPrice(String(existing.price));
      setApptPublished(existing.published);
    } else if (tpl) {
      setEditingType(null);
      setApptTitle(tpl.title);
      setApptTpl(tpl.key);
      setApptDesc(tpl.subtitle);
      setApptDuration(String(tpl.duration));
      setApptLocation(tpl.location);
      setApptPrice(String(tpl.price));
      setApptPublished(true);
    } else {
      setEditingType(null);
      setApptTitle('');
      setApptTpl('meeting');
      setApptDesc('');
      setApptDuration('30');
      setApptLocation('Office');
      setApptPrice('0');
      setApptPublished(true);
    }
    setShowTypeModal(true);
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: apptTitle.trim().slice(0, 100),
        templateKey: apptTpl,
        description: apptDesc.trim().slice(0, 240),
        durationMinutes: Math.min(480, Math.max(5, Number(apptDuration) || 30)),
        location: apptLocation.trim().slice(0, 120),
        price: Math.max(0, Number(apptPrice) || 0),
        published: apptPublished,
        updatedAt: serverTimestamp(),
      };
      if (editingType) {
        await updateDoc(doc(db, 'appointmentTypes', editingType.id), payload);
        notify(`Đã cập nhật lịch hẹn "${payload.title}".`);
      } else {
        const id = sanitizeId('appt');
        await setDoc(doc(db, 'appointmentTypes', id), {
          ...payload,
          bookingsCount: 0,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
        notify(`Đã tạo loại lịch hẹn "${payload.title}".`);
      }
      setShowTypeModal(false);
      setShowTemplatesView(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointmentTypes');
    } finally {
      setSaving(false);
    }
  };

  const openBookingModal = (preset?: {
    typeId?: string;
    date?: string;
    hour?: number;
    resourceName?: string;
    staffName?: string;
  }) => {
    const firstType = preset?.typeId
      ? appointmentTypes.find((t) => t.id === preset.typeId)
      : appointmentTypes[0];
    setBkTypeId(firstType?.id || '');
    setBkGuestName('');
    setBkGuestEmail('');
    setBkDate(preset?.date || scheduleDate || todayISO());
    setBkHour(String(preset?.hour ?? 9));
    setBkResourceName(preset?.resourceName || '');
    setBkStaffName(preset?.staffName || '');
    setBkQuestionAnswers({});
    setShowBookingModal(true);
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetType = appointmentTypes.find((t) => t.id === bkTypeId) || appointmentTypes[0];
    if (!targetType || !bkGuestName.trim()) return;

    setSaving(true);
    try {
      const bookingId = sanitizeId('ab');
      await setDoc(doc(db, 'appointmentBookings', bookingId), {
        appointmentTypeId: targetType.id,
        appointmentTitle: targetType.title.slice(0, 100),
        guestName: bkGuestName.trim().slice(0, 100),
        guestEmail: bkGuestEmail.trim().slice(0, 160),
        date: bkDate,
        startHour: Math.min(23, Math.max(0, Number(bkHour) || 9)),
        durationMinutes: targetType.durationMinutes,
        status: 'booked',
        resourceName: bkResourceName.trim().slice(0, 100),
        staffName: bkStaffName.trim().slice(0, 100),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'appointmentTypes', targetType.id), {
        bookingsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      if (bkResourceName.trim()) {
        const resMatch = resources.find((r) => r.name === bkResourceName.trim());
        if (resMatch) {
          await updateDoc(doc(db, 'appointmentResources', resMatch.id), {
            bookingsCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Record any answered intake questions sequentially after booking doc is created
      const defaultQuestions = questions.filter((q) => q.isDefault || bkQuestionAnswers[q.id]?.trim());
      for (const q of defaultQuestions) {
        const rawAns = (bkQuestionAnswers[q.id] || '').trim();
        if (!rawAns) continue;
        const ansId = sanitizeId('ans');
        await setDoc(doc(db, 'appointmentAnswers', ansId), {
          bookingId,
          appointmentTypeId: targetType.id,
          appointmentTitle: targetType.title.slice(0, 100),
          questionTitle: q.title.slice(0, 120),
          textAnswer: q.questionType === 'select' ? '' : rawAns.slice(0, 500),
          selectedOption: q.questionType === 'select' ? rawAns.slice(0, 200) : '',
          guestName: bkGuestName.trim().slice(0, 100),
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setShowBookingModal(false);
      notify(`Đã đặt lịch "${targetType.title}" cho ${bkGuestName.trim()}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'appointmentBookings');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qTitle.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: qTitle.trim().slice(0, 120),
        placeholder: qPlaceholder.trim().slice(0, 120),
        questionType: qType,
        predefinedAnswers: qPredefined.trim().slice(0, 300),
        isDefault: qDefault,
        updatedAt: serverTimestamp(),
      };
      if (editingQuestion) {
        await updateDoc(doc(db, 'appointmentQuestions', editingQuestion.id), payload);
        notify(`Đã cập nhật câu hỏi "${payload.title}".`);
      } else {
        const id = sanitizeId('q');
        await setDoc(doc(db, 'appointmentQuestions', id), {
          ...payload,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
        notify(`Đã thêm câu hỏi "${payload.title}".`);
      }
      setShowQuestionModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointmentQuestions');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remName.trim()) return;
    setSaving(true);
    try {
      const id = sanitizeId('rem');
      await setDoc(doc(db, 'calendarReminders', id), {
        name: remName.trim().slice(0, 80),
        channel: remChannel,
        subtitle: remSubtitle.trim().slice(0, 100),
        minutesBefore: Math.min(43200, Math.max(1, Number(remMinutes) || 15)),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowReminderModal(false);
      setRemName('');
      setRemSubtitle('');
      notify('Đã tạo lời nhắc mới.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `calendarReminders`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: resName.trim().slice(0, 100),
        availableOn: resAvailableOn.trim().slice(0, 120),
        linkedResources: resLinked.trim().slice(0, 160),
        shareable: resShareable,
        capacity: Math.min(1000, Math.max(1, Number(resCapacity) || 1)),
        updatedAt: serverTimestamp(),
      };
      if (editingResource) {
        await updateDoc(doc(db, 'appointmentResources', editingResource.id), {
          ...payload,
          bookingsCount: editingResource.bookingsCount,
        });
        notify(`Đã cập nhật tài nguyên "${payload.name}".`);
      } else {
        const id = sanitizeId('res');
        await setDoc(doc(db, 'appointmentResources', id), {
          ...payload,
          bookingsCount: 0,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
        notify(`Đã tạo tài nguyên "${payload.name}".`);
      }
      setShowResourceModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointmentResources');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClosingDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cdStartDate || !cdEndDate) return;
    setSaving(true);
    try {
      const id = sanitizeId('cd');
      await setDoc(doc(db, 'appointmentClosingDays', id), {
        startDate: cdStartDate,
        endDate: cdEndDate,
        reason: cdReason.trim().slice(0, 200),
        appointmentTitle: cdApptTitle.trim().slice(0, 120),
        resourceName: cdResourceName.trim().slice(0, 120),
        staffName: cdStaffName.trim().slice(0, 120),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowClosingModal(false);
      setCdReason('');
      notify('Đã thêm ngày đóng lịch (Closing Day).');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'appointmentClosingDays');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRating = async (e: React.FormEvent) => {
    e.preventDefault();
    const booking = appointmentBookings.find((b) => b.id === ratingBookingId) || appointmentBookings[0];
    if (!booking) return;
    setSaving(true);
    try {
      const id = sanitizeId('rat');
      await setDoc(doc(db, 'appointmentRatings', id), {
        bookingId: booking.id,
        appointmentTitle: booking.appointmentTitle.slice(0, 100),
        guestName: booking.guestName.slice(0, 100),
        score: Math.min(5, Math.max(1, Number(ratingScore) || 5)),
        sentiment: ratingSentiment,
        comment: ratingComment.trim().slice(0, 500),
        ratedDate: todayISO(),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowRatingModal(false);
      setRatingComment('');
      notify(`Đã ghi nhận đánh giá từ ${booking.guestName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'appointmentRatings');
    } finally {
      setSaving(false);
    }
  };

  const filteredTypes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointmentTypes.filter(
      (t) =>
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [appointmentTypes, searchQuery]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointmentBookings.filter(
      (b) =>
        !q ||
        b.appointmentTitle.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        (b.resourceName || '').toLowerCase().includes(q) ||
        (b.staffName || '').toLowerCase().includes(q)
    );
  }, [appointmentBookings, searchQuery]);

  const pivotGroups = useMemo(() => {
    const groups: Record<string, Record<AppointmentBooking['status'], number>> = {};
    for (const b of filteredBookings) {
      const key = pivotFlip ? b.date.slice(0, 7) : b.appointmentTitle;
      if (!groups[key]) {
        groups[key] = { checked_in: 0, booked: 0, cancelled: 0, no_show: 0, requested: 0 };
      }
      groups[key][b.status] += pivotMeasure === 'count' ? 1 : b.durationMinutes;
    }
    return groups;
  }, [filteredBookings, pivotFlip, pivotMeasure]);

  const renderMainAppointments = () => {
    const showHero = appointmentTypes.length === 0 || showTemplatesView;

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {/* Odoo Control Panel */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => openTypeModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <button
              type="button"
              onClick={() => {
                setShareTarget(appointmentTypes[0] || null);
                setCopiedLink(false);
                setShowShareModal(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Chia sẻ
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Lịch hẹn</span>
            <button
              type="button"
              onClick={() => setShowDotsMenu((v) => !v)}
              className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer"
              title="Tùy chọn"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showDotsMenu && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowDotsMenu(false)} />
                <div className="absolute left-24 top-9 w-52 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      setShowTemplatesView((v) => !v);
                    }}
                    className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {showHero ? 'Xem danh sách lịch hẹn' : 'Xem 6 mẫu gợi ý tạo nhanh'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      openBookingModal();
                    }}
                    disabled={appointmentTypes.length === 0}
                    className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Đặt lịch hẹn nhanh
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full focus-within:border-teal-600">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setMainView('kanban')}
              title="Kanban"
              className={`px-2.5 py-1.5 cursor-pointer ${
                mainView === 'kanban'
                  ? 'bg-slate-200 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMainView('list')}
              title="Danh sách"
              className={`px-2.5 py-1.5 cursor-pointer ${
                mainView === 'list'
                  ? 'bg-slate-200 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        {showHero ? (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 text-center">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Bạn đã sẵn sàng khiến việc lên lịch trở nên thật dễ dàng chưa?
            </h1>
            <p className="text-sm text-slate-500 mt-1.5 mb-8">
              Create a Schedule from scratch or use one of our templates
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              {APPOINTMENT_TEMPLATES.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => openTypeModal(tpl)}
                  className="bg-white border border-slate-200 hover:border-[#714B67]/50 hover:shadow-md rounded-xl p-6 text-center transition-all cursor-pointer flex flex-col items-center"
                >
                  <div className="mb-3">
                    <TemplateArtwork type={tpl.key} />
                  </div>
                  <div className="text-sm font-bold text-slate-900 mb-1.5">{tpl.title}</div>
                  <p className="text-xs text-slate-500 leading-relaxed">{tpl.subtitle}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
              {APPOINTMENT_TEMPLATES.slice(4).map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => openTypeModal(tpl)}
                  className="bg-white border border-slate-200 hover:border-[#714B67]/50 hover:shadow-md rounded-xl p-6 text-center transition-all cursor-pointer flex flex-col items-center"
                >
                  <div className="mb-3">
                    <TemplateArtwork type={tpl.key} />
                  </div>
                  <div className="text-sm font-bold text-slate-900 mb-1.5">{tpl.title}</div>
                  <p className="text-xs text-slate-500 leading-relaxed">{tpl.subtitle}</p>
                </button>
              ))}
            </div>

            {appointmentTypes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTemplatesView(false)}
                className="mt-6 text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
              >
                Quay lại {appointmentTypes.length} lịch hẹn đang hoạt động
              </button>
            )}
          </div>
        ) : mainView === 'kanban' ? (
          <div className="p-4 sm:p-6 bg-[#F6F6F9] min-h-[calc(100vh-7rem)]">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTypes.map((ap) => (
                <div
                  key={ap.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                        <TemplateArtwork type={ap.templateKey} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{ap.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {ap.description || ap.location}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'appointmentTypes', ap.id), {
                            published: !ap.published,
                            updatedAt: serverTimestamp(),
                          });
                        } catch (err) {
                          handleFirestoreError(err, OperationType.UPDATE, `appointmentTypes/${ap.id}`);
                        }
                      }}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border cursor-pointer shrink-0 ${
                        ap.published
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {ap.published ? 'Đã xuất bản' : 'Nháp'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {ap.durationMinutes} phút
                    </span>
                    <span>• {ap.location}</span>
                    {ap.price > 0 && (
                      <span className="font-semibold text-[#714B67]">• {formatVND(ap.price)}</span>
                    )}
                    <span className="ml-auto font-semibold text-slate-800">
                      {ap.bookingsCount} lượt hẹn
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openBookingModal({ typeId: ap.id })}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                      >
                        Đặt lịch
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShareTarget(ap);
                          setCopiedLink(false);
                          setShowShareModal(true);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Chia sẻ</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openTypeModal(undefined, ap)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        Cấu hình
                      </button>
                      {(isAdmin || ap.ownerId === uid) && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteDoc(doc(db, 'appointmentTypes', ap.id));
                              notify(`Đã xóa lịch hẹn "${ap.title}".`);
                            } catch (err) {
                              handleFirestoreError(err, OperationType.DELETE, `appointmentTypes/${ap.id}`);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="Xóa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-semibold">
                  <th className="text-left px-4 py-2.5">Loại lịch hẹn</th>
                  <th className="text-left px-4 py-2.5">Thời lượng</th>
                  <th className="text-left px-4 py-2.5">Địa điểm</th>
                  <th className="text-right px-4 py-2.5">Chi phí</th>
                  <th className="text-right px-4 py-2.5">Lượt hẹn</th>
                  <th className="text-left px-4 py-2.5">Trạng thái</th>
                  <th className="text-right px-4 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTypes.map((ap) => (
                  <tr key={ap.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-semibold text-slate-900">{ap.title}</td>
                    <td className="px-4 py-3 text-slate-600">{ap.durationMinutes} phút</td>
                    <td className="px-4 py-3 text-slate-600">{ap.location}</td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {ap.price > 0 ? formatVND(ap.price) : 'Miễn phí'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {ap.bookingsCount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          ap.published
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {ap.published ? 'Đã xuất bản' : 'Nháp'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openBookingModal({ typeId: ap.id })}
                        className="text-[#714B67] font-semibold hover:underline cursor-pointer"
                      >
                        Đặt lịch
                      </button>
                      <button
                        type="button"
                        onClick={() => openTypeModal(undefined, ap)}
                        className="text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderSchedule = (mode: 'resources' | 'staff') => {
    const isResource = mode === 'resources';
    const title = isResource ? 'Đặt lịch tài nguyên' : 'Đặt lịch của nhân viên';
    const pillLabel = isResource ? 'Tài nguyên' : 'Người tham dự';

    const rowNames: string[] = ['Unassigned'];
    if (isResource) {
      resources.forEach((r) => {
        if (!rowNames.includes(r.name)) rowNames.push(r.name);
      });
    } else {
      if (userDisplayName && !rowNames.includes(userDisplayName)) {
        rowNames.push(userDisplayName);
      }
      employees.forEach((e) => {
        if (!rowNames.includes(e.fullName)) rowNames.push(e.fullName);
      });
    }

    const dayBookings = filteredBookings.filter((b) => b.date === scheduleDate);

    const viewButtons: { id: typeof scheduleView; icon: React.ReactNode; title: string }[] = [
      { id: 'timeline', icon: <SlidersHorizontal className="w-4 h-4" />, title: 'Dòng thời gian' },
      { id: 'calendar', icon: <CalendarIcon className="w-4 h-4" />, title: 'Lịch' },
      { id: 'list', icon: <List className="w-4 h-4" />, title: 'Danh sách' },
      { id: 'kanban', icon: <LayoutGrid className="w-4 h-4" />, title: 'Kanban' },
      { id: 'pivot', icon: <Table2 className="w-4 h-4" />, title: 'Pivot' },
      { id: 'graph', icon: <BarChart3 className="w-4 h-4" />, title: 'Biểu đồ' },
      { id: 'activity', icon: <Clock className="w-4 h-4" />, title: 'Hoạt động' },
    ];

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {/* Control Panel */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openBookingModal({ date: scheduleDate })}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <button
              type="button"
              onClick={() => {
                setCdStartDate(scheduleDate);
                setCdEndDate(scheduleDate);
                setShowClosingModal(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Add Closing Day
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">{title}</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {schedulePillActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded">
                  <span>{pillLabel}</span>
                  <button
                    type="button"
                    onClick={() => setSchedulePillActive(false)}
                    className="hover:text-teal-950 cursor-pointer"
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
                className="w-full text-xs bg-transparent outline-none text-slate-800 py-0.5"
              />
            </div>
          </div>

          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
            {viewButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                title={btn.title}
                onClick={() => setScheduleView(btn.id)}
                className={`px-2 py-1.5 cursor-pointer ${
                  scheduleView === btn.id
                    ? 'bg-slate-200 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {btn.icon}
              </button>
            ))}
          </div>
        </div>

        {/* Date Navigation Sub-toolbar */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2 flex items-center gap-2 bg-white">
          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setScheduleDate((d) => addDays(d, scheduleScale === 'week' ? -7 : -1))}
              className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setScheduleDate((d) => addDays(d, scheduleScale === 'week' ? 7 : 1))}
              className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <select
            value={scheduleScale}
            onChange={(e) => setScheduleScale(e.target.value as 'day' | 'week')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md outline-none cursor-pointer"
          >
            <option value="day">Ngày</option>
            <option value="week">Tuần</option>
          </select>

          <button
            type="button"
            onClick={() => setScheduleDate(todayISO())}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            Hôm nay
          </button>

          <button
            type="button"
            onClick={() => setCompactTimeline((v) => !v)}
            title="Thu gọn / Mở rộng"
            className="px-2.5 py-1.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            <Expand className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Main Content */}
        {scheduleView === 'timeline' ? (
          <div className="overflow-x-auto bg-white">
            <div className="min-w-[1040px]">
              {/* Header */}
              <div className="grid grid-cols-[180px_1fr] border-b border-slate-200">
                <div className="px-4 py-3 text-xs font-bold text-slate-800 border-r border-slate-200 flex items-center justify-center">
                  Tài nguyên
                </div>
                <div>
                  <div className="px-3 py-1.5 text-xs font-medium text-slate-700 border-b border-slate-200 capitalize">
                    {formatDateVi(scheduleDate)}
                  </div>
                  <div className="grid grid-cols-[repeat(24,minmax(0,1fr))]">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className={`text-center py-1 text-[11px] border-r border-slate-100 last:border-r-0 ${
                          h === currentHour
                            ? 'bg-amber-50/80 text-amber-800 font-bold border-b-2 border-b-amber-500'
                            : 'text-slate-600'
                        }`}
                      >
                        {h}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Rows */}
              {rowNames.map((rowName) => {
                const rowBookings = dayBookings.filter((b) => {
                  const assigned = isResource ? b.resourceName || 'Unassigned' : b.staffName || 'Unassigned';
                  return assigned === rowName;
                });
                const isClosed = closingDays.some(
                  (c) =>
                    scheduleDate >= c.startDate &&
                    scheduleDate <= c.endDate &&
                    ((isResource && (!c.resourceName || c.resourceName === rowName)) ||
                      (!isResource && (!c.staffName || c.staffName === rowName)))
                );

                return (
                  <div
                    key={rowName}
                    className={`grid grid-cols-[180px_1fr] border-b border-slate-200 ${
                      compactTimeline ? 'min-h-[36px]' : 'min-h-[48px]'
                    }`}
                  >
                    <div className="px-4 py-2 text-xs text-slate-800 border-r border-slate-200 flex items-center justify-between gap-2">
                      <span className="truncate">{rowName}</span>
                      {isClosed && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          Đóng
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] relative">
                      {HOURS.map((h) => {
                        const slotBookings = rowBookings.filter((b) => b.startHour === h);
                        return (
                          <button
                            key={h}
                            type="button"
                            onClick={() =>
                              openBookingModal({
                                date: scheduleDate,
                                hour: h,
                                resourceName: isResource && rowName !== 'Unassigned' ? rowName : '',
                                staffName: !isResource && rowName !== 'Unassigned' ? rowName : '',
                              })
                            }
                            className={`border-r border-slate-100 last:border-r-0 hover:bg-teal-50/40 transition-colors text-left p-0.5 cursor-pointer relative ${
                              isClosed
                                ? 'bg-slate-100/80'
                                : h === currentHour
                                ? 'bg-amber-50/50'
                                : ''
                            }`}
                          >
                            {slotBookings.map((sb) => (
                              <div
                                key={sb.id}
                                className="text-[10px] font-semibold bg-[#714B67] text-white rounded px-1 py-0.5 truncate shadow-xs"
                                title={`${sb.appointmentTitle} - ${sb.guestName}`}
                              >
                                {sb.guestName}
                              </div>
                            ))}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-6 bg-[#F6F6F9] min-h-[420px]">
            {filteredBookings.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                Chưa có lượt đặt lịch nào. Nhấp <strong>Mới</strong> hoặc nhấp trực tiếp vào ô giờ trên dòng thời gian để tạo đặt lịch.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                      <th className="text-left px-4 py-2.5">Loại lịch hẹn</th>
                      <th className="text-left px-4 py-2.5">Khách hàng</th>
                      <th className="text-left px-4 py-2.5">
                        {isResource ? 'Tài nguyên' : 'Nhân viên'}
                      </th>
                      <th className="text-left px-4 py-2.5">Ngày & Giờ</th>
                      <th className="text-left px-4 py-2.5">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-semibold text-slate-900">{b.appointmentTitle}</td>
                        <td className="px-4 py-3 text-slate-700">{b.guestName}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {(isResource ? b.resourceName : b.staffName) || 'Unassigned'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {b.date} • {b.startHour}:00 ({b.durationMinutes}p)
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_META[b.status].badge}`}
                          >
                            {STATUS_META[b.status].label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderReportBookings = () => {
    const statuses: AppointmentBooking['status'][] = [
      'checked_in',
      'booked',
      'cancelled',
      'no_show',
      'requested',
    ];
    const groupEntries = Object.entries(pivotGroups);

    const exportBookingsCsv = () => {
      const lines = [
        ['Loại lịch hẹn', 'Khách hàng', 'Email', 'Ngày', 'Giờ', 'Thời lượng', 'Trạng thái'].join(','),
        ...filteredBookings.map((b) =>
          [
            `"${b.appointmentTitle}"`,
            `"${b.guestName}"`,
            `"${b.guestEmail}"`,
            b.date,
            `${b.startHour}:00`,
            b.durationMinutes,
            b.status,
          ].join(',')
        ),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lich-hen-${todayISO()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">Lịch hẹn</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {reportPivotPill && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#714B67]/15 text-[#4c2e44] rounded">
                  <span>Lịch hẹn</span>
                  <button
                    type="button"
                    onClick={() => setReportPivotPill(false)}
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
                className="w-full text-xs bg-transparent outline-none text-slate-800 py-0.5"
              />
            </div>
          </div>

          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
            {[
              { id: 'pivot' as const, icon: <Table2 className="w-4 h-4" />, title: 'Pivot' },
              { id: 'graph' as const, icon: <BarChart3 className="w-4 h-4" />, title: 'Biểu đồ' },
              { id: 'calendar' as const, icon: <CalendarIcon className="w-4 h-4" />, title: 'Lịch' },
              { id: 'list' as const, icon: <List className="w-4 h-4" />, title: 'Danh sách' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                title={v.title}
                onClick={() => setReportBookingsView(v.id)}
                className={`px-2.5 py-1.5 cursor-pointer ${
                  reportBookingsView === v.id
                    ? 'bg-slate-200 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {v.icon}
              </button>
            ))}
          </div>
        </div>

        {/* Pivot Controls */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2">
          <select
            value={pivotMeasure}
            onChange={(e) => setPivotMeasure(e.target.value as 'count' | 'duration')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md outline-none cursor-pointer"
          >
            <option value="count">Chỉ số: Số lượng</option>
            <option value="duration">Chỉ số: Thời lượng (phút)</option>
          </select>
          <button
            type="button"
            onClick={exportBookingsCsv}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            Bảng tính
          </button>
          <button
            type="button"
            onClick={() => setPivotFlip((v) => !v)}
            title="Đảo trục nhóm"
            className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={exportBookingsCsv}
            title="Tải xuống CSV"
            className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>

        {filteredBookings.length === 0 ? (
          <div className="relative min-h-[420px] flex items-center justify-center p-8 overflow-hidden">
            {/* Faded Odoo skeleton pivot backdrop */}
            <div className="absolute inset-0 opacity-15 pointer-events-none p-6 text-xs text-slate-400">
              <div className="grid grid-cols-7 border-b border-slate-200 py-2 font-semibold">
                <span />
                <span>Đã check-in</span>
                <span>Đã đặt</span>
                <span>Đã hủy</span>
                <span>Vắng mặt</span>
                <span>Yêu cầu</span>
                <span>Tổng</span>
              </div>
              {['Tổng', 'tháng 1 2027', 'tháng 12 2026', 'tháng 11 2026'].map((m) => (
                <div key={m} className="grid grid-cols-7 border-b border-slate-100 py-3">
                  <span>{m}</span>
                  <span>2</span>
                  <span>4</span>
                  <span>5</span>
                  <span>1</span>
                  <span>4</span>
                  <span>16</span>
                </div>
              ))}
            </div>
            <div className="relative z-10 text-center max-w-md space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#714B67]/10 flex items-center justify-center text-[#714B67]">
                <Smile className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Chưa có dữ liệu nào!</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sử dụng menu này để xem tổng quan về Lịch hẹn của bạn sau khi bạn nhận được một số lượt đặt lịch.
              </p>
            </div>
          </div>
        ) : reportBookingsView === 'pivot' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                  <th className="text-left px-4 py-2.5">
                    {pivotFlip ? 'Tháng' : 'Loại lịch hẹn'}
                  </th>
                  {statuses.map((st) => (
                    <th key={st} className="text-right px-4 py-2.5">
                      {STATUS_META[st].label}
                    </th>
                  ))}
                  <th className="text-right px-4 py-2.5">Tổng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupEntries.map(([label, counts]) => {
                  const rowSum = statuses.reduce((s, st) => s + counts[st], 0);
                  return (
                    <tr key={label} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{label}</td>
                      {statuses.map((st) => (
                        <td key={st} className="px-4 py-2.5 text-right text-slate-700">
                          {counts[st]}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">{rowSum}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : reportBookingsView === 'graph' ? (
          <div className="p-6 max-w-3xl space-y-3">
            {groupEntries.map(([label, counts]) => {
              const total = statuses.reduce((s, st) => s + counts[st], 0);
              const maxVal = Math.max(
                1,
                ...groupEntries.map(([, c]) => statuses.reduce((s, st) => s + c[st], 0))
              );
              const pct = Math.round((total / maxVal) * 100);
              return (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">{label}</span>
                    <span className="text-slate-600">{total}</span>
                  </div>
                  <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#714B67] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="text-left px-4 py-2.5">Loại lịch hẹn</th>
                  <th className="text-left px-4 py-2.5">Khách hàng</th>
                  <th className="text-left px-4 py-2.5">Ngày & Giờ</th>
                  <th className="text-left px-4 py-2.5">Trạng thái</th>
                  <th className="text-right px-4 py-2.5">Cập nhật</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-semibold text-slate-900">{b.appointmentTitle}</td>
                    <td className="px-4 py-3 text-slate-700">{b.guestName}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {b.date} • {b.startHour}:00
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_META[b.status].badge}`}
                      >
                        {STATUS_META[b.status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={b.status}
                        onChange={async (e) => {
                          try {
                            await updateDoc(doc(db, 'appointmentBookings', b.id), {
                              status: e.target.value,
                              updatedAt: serverTimestamp(),
                            });
                          } catch (err) {
                            handleFirestoreError(err, OperationType.UPDATE, `appointmentBookings/${b.id}`);
                          }
                        }}
                        className="text-xs border border-slate-200 rounded px-2 py-1 bg-white cursor-pointer"
                      >
                        {statuses.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderReportAnswers = () => {
    const filteredAnswers = answers.filter((a) => {
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        a.appointmentTitle.toLowerCase().includes(q) ||
        a.questionTitle.toLowerCase().includes(q) ||
        a.textAnswer.toLowerCase().includes(q) ||
        a.selectedOption.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">Phân tích câu trả lời</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {reportAnswersPill && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded">
                  <span>Câu hỏi</span>
                  <button
                    type="button"
                    onClick={() => setReportAnswersPill(false)}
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
                className="w-full text-xs bg-transparent outline-none text-slate-800 py-0.5"
              />
            </div>
          </div>

          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
            {[
              { id: 'list' as const, icon: <List className="w-4 h-4" />, title: 'Danh sách' },
              { id: 'graph' as const, icon: <BarChart3 className="w-4 h-4" />, title: 'Biểu đồ' },
              { id: 'pivot' as const, icon: <Table2 className="w-4 h-4" />, title: 'Pivot' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                title={v.title}
                onClick={() => setReportAnswersView(v.id)}
                className={`px-2.5 py-1.5 cursor-pointer ${
                  reportAnswersView === v.id
                    ? 'bg-slate-200 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {v.icon}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-xs border-b border-slate-200">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
              <th className="w-10 px-4 py-2.5 text-left">
                <input type="checkbox" readOnly className="rounded border-slate-300" />
              </th>
              <th className="text-left px-4 py-2.5">Loại lịch hẹn</th>
              <th className="text-left px-4 py-2.5">Câu trả lời bằng Văn bản</th>
              <th className="text-left px-4 py-2.5">Câu trả lời được Lựa chọn</th>
              <th className="text-right px-4 py-2.5 text-slate-400">
                <SlidersHorizontal className="w-3.5 h-3.5 inline" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAnswers.map((ans) => (
              <tr key={ans.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3">
                  <input type="checkbox" className="rounded border-slate-300" />
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {ans.appointmentTitle}
                  <div className="text-[11px] font-normal text-slate-500">
                    {ans.questionTitle} • {ans.guestName}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-700">{ans.textAnswer || '—'}</td>
                <td className="px-4 py-3 text-slate-700">{ans.selectedOption || '—'}</td>
                <td className="px-4 py-3 text-right" />
              </tr>
            ))}
          </tbody>
        </table>

        {filteredAnswers.length === 0 && (
          <div className="py-20 text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#714B67]/10 flex items-center justify-center text-[#714B67]">
              <Smile className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Chưa có câu trả lời nào!</h3>
          </div>
        )}
      </div>
    );
  };

  const renderReportRatings = () => {
    const filteredRatings = ratings.filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        r.appointmentTitle.toLowerCase().includes(q) ||
        r.guestName.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 relative">
            <span className="text-sm font-semibold text-slate-800">Appointment Ratings</span>
            <button
              type="button"
              onClick={() => setShowDotsMenu((v) => !v)}
              className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showDotsMenu && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowDotsMenu(false)} />
                <div className="absolute left-0 top-9 w-52 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 text-xs">
                  <button
                    type="button"
                    disabled={appointmentBookings.length === 0}
                    onClick={() => {
                      setShowDotsMenu(false);
                      setRatingBookingId(appointmentBookings[0]?.id || '');
                      setShowRatingModal(true);
                    }}
                    className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Ghi nhận đánh giá mới
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
            {[
              { id: 'kanban' as const, icon: <LayoutGrid className="w-4 h-4" />, title: 'Kanban' },
              { id: 'list' as const, icon: <List className="w-4 h-4" />, title: 'Danh sách' },
              { id: 'pivot' as const, icon: <Table2 className="w-4 h-4" />, title: 'Pivot' },
              { id: 'graph' as const, icon: <BarChart3 className="w-4 h-4" />, title: 'Biểu đồ' },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                title={v.title}
                onClick={() => setReportRatingsView(v.id)}
                className={`px-2.5 py-1.5 cursor-pointer ${
                  reportRatingsView === v.id
                    ? 'bg-slate-200 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {v.icon}
              </button>
            ))}
          </div>
        </div>

        {filteredRatings.length === 0 ? (
          <div className="relative min-h-[420px] flex items-center justify-center p-8 overflow-hidden">
            <div className="absolute inset-0 opacity-20 pointer-events-none p-6 grid grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-24 rounded-xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
            <div className="relative z-10 text-center max-w-md space-y-2">
              <h3 className="text-base font-bold text-slate-900">No ratings yet!</h3>
              <p className="text-xs text-slate-600">
                Ratings given by bookers after their appointments will appear here.
              </p>
            </div>
          </div>
        ) : reportRatingsView === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="text-left px-4 py-2.5">Lịch hẹn</th>
                  <th className="text-left px-4 py-2.5">Khách hàng</th>
                  <th className="text-left px-4 py-2.5">Điểm</th>
                  <th className="text-left px-4 py-2.5">Nhận xét</th>
                  <th className="text-left px-4 py-2.5">Ngày</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRatings.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.appointmentTitle}</td>
                    <td className="px-4 py-3 text-slate-700">{r.guestName}</td>
                    <td className="px-4 py-3 text-amber-500 font-bold">{r.score}/5</td>
                    <td className="px-4 py-3 text-slate-600">{r.comment || '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{r.ratedDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 sm:p-6 bg-[#F6F6F9] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredRatings.map((r) => (
              <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{r.appointmentTitle}</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-500 text-xs font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {r.score}
                  </span>
                </div>
                <div className="text-xs text-slate-600">bởi {r.guestName}</div>
                {r.comment && <p className="text-xs text-slate-500 italic">"{r.comment}"</p>}
                <div className="text-[11px] text-slate-400">{r.ratedDate}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderConfigQuestions = () => {
    const filteredQuestions = questions.filter((qItem) => {
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        qItem.title.toLowerCase().includes(q) ||
        qItem.placeholder.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setQTitle('');
                setQPlaceholder('');
                setQType('text');
                setQPredefined('');
                setQDefault(false);
                setShowQuestionModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Câu hỏi</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>
              {filteredQuestions.length > 0 ? `1-${filteredQuestions.length}` : '0'} / {filteredQuestions.length}
            </span>
            <div className="inline-flex border border-slate-200 rounded-md overflow-hidden">
              <button type="button" className="px-2 py-1 text-slate-400 border-r border-slate-200">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button type="button" className="px-2 py-1 text-slate-400">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
              <th className="w-10 px-4 py-2.5 text-left">
                <input type="checkbox" readOnly className="rounded border-slate-300" />
              </th>
              <th className="w-8 px-1 py-2.5" />
              <th className="text-left px-4 py-2.5">Câu hỏi</th>
              <th className="text-left px-4 py-2.5">Phần giữ chỗ</th>
              <th className="text-left px-4 py-2.5">Câu trả lời Có sẵn</th>
              <th className="text-left px-4 py-2.5">Default question</th>
              <th className="text-right px-4 py-2.5 text-slate-400">
                <SlidersHorizontal className="w-3.5 h-3.5 inline" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredQuestions.map((item) => (
              <tr
                key={item.id}
                onClick={() => {
                  setEditingQuestion(item);
                  setQTitle(item.title);
                  setQPlaceholder(item.placeholder);
                  setQType(item.questionType);
                  setQPredefined(item.predefinedAnswers);
                  setQDefault(item.isDefault);
                  setShowQuestionModal(true);
                }}
                className="hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" className="rounded border-slate-300" />
                </td>
                <td className="px-1 py-3 text-slate-300">
                  <GripVertical className="w-3.5 h-3.5" />
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{item.title}</td>
                <td className="px-4 py-3 text-slate-600">{item.placeholder}</td>
                <td className="px-4 py-3 text-slate-600">{item.predefinedAnswers}</td>
                <td className="px-4 py-3">
                  <span
                    className={`w-4 h-4 inline-flex items-center justify-center rounded ${
                      item.isDefault ? 'bg-teal-600 text-white' : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {item.isDefault && <Check className="w-3 h-3" />}
                  </span>
                </td>
                <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-2">
                    <BarChart3 className="w-3.5 h-3.5 text-teal-600" />
                    {(isAdmin || item.ownerId === uid) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteDoc(doc(db, 'appointmentQuestions', item.id));
                          } catch (err) {
                            handleFirestoreError(err, OperationType.DELETE, `appointmentQuestions/${item.id}`);
                          }
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderConfigReminders = () => {
    const filteredReminders = reminders.filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      return !q || r.name.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q);
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowReminderModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Nhắc nhở</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span>
              1-{filteredReminders.length} / {filteredReminders.length}
            </span>
            <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setReminderView('kanban')}
                className={`px-2 py-1.5 cursor-pointer ${
                  reminderView === 'kanban' ? 'bg-slate-200 text-slate-900' : 'text-slate-600'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setReminderView('list')}
                className={`px-2 py-1.5 cursor-pointer ${
                  reminderView === 'list' ? 'bg-slate-200 text-slate-900' : 'text-slate-600'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {reminderView === 'kanban' ? (
          <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredReminders.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-start justify-between gap-2 hover:border-slate-300"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{r.name}</div>
                  {r.subtitle && <div className="text-[11px] text-slate-500 mt-1">{r.subtitle}</div>}
                </div>
                {(isAdmin || r.ownerId === uid) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteDoc(doc(db, 'calendarReminders', r.id));
                      } catch (err) {
                        handleFirestoreError(err, OperationType.DELETE, `calendarReminders/${r.id}`);
                      }
                    }}
                    className="text-slate-300 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="text-left px-4 py-2.5">Tên lời nhắc</th>
                <th className="text-left px-4 py-2.5">Kênh</th>
                <th className="text-left px-4 py-2.5">Mô tả</th>
                <th className="text-right px-4 py-2.5">Trước (phút)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReminders.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 text-slate-600 uppercase">{r.channel}</td>
                  <td className="px-4 py-3 text-slate-500">{r.subtitle || '—'}</td>
                  <td className="px-4 py-3 text-right text-slate-700">{r.minutesBefore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  const renderConfigResources = () => {
    const filteredResources = resources.filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      return !q || r.name.toLowerCase().includes(q) || r.availableOn.toLowerCase().includes(q);
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingResource(null);
                setResName('');
                setResAvailableOn('Thứ 2 - Thứ 6 (08:00 - 17:00)');
                setResLinked('');
                setResShareable(true);
                setResCapacity('1');
                setShowResourceModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Tài nguyên</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="w-16" />
        </div>

        <table className="w-full text-xs border-b border-slate-200">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
              <th className="w-10 px-4 py-2.5 text-left">
                <input type="checkbox" readOnly className="rounded border-slate-300" />
              </th>
              <th className="text-left px-4 py-2.5">Tên</th>
              <th className="text-left px-4 py-2.5">Khả dụng vào</th>
              <th className="text-left px-4 py-2.5">Tài nguyên liên kết</th>
              <th className="text-left px-4 py-2.5">Có thể chia sẻ</th>
              <th className="text-right px-4 py-2.5">Lượt hẹn</th>
              <th className="text-right px-4 py-2.5 text-slate-400">
                <SlidersHorizontal className="w-3.5 h-3.5 inline" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredResources.map((res) => (
              <tr
                key={res.id}
                onClick={() => {
                  setEditingResource(res);
                  setResName(res.name);
                  setResAvailableOn(res.availableOn);
                  setResLinked(res.linkedResources);
                  setResShareable(res.shareable);
                  setResCapacity(String(res.capacity));
                  setShowResourceModal(true);
                }}
                className="hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" className="rounded border-slate-300" />
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900">{res.name}</td>
                <td className="px-4 py-3 text-slate-600">{res.availableOn}</td>
                <td className="px-4 py-3 text-slate-600">{res.linkedResources || '—'}</td>
                <td className="px-4 py-3">
                  <span
                    className={`w-4 h-4 inline-flex items-center justify-center rounded ${
                      res.shareable ? 'bg-teal-600 text-white' : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {res.shareable && <Check className="w-3 h-3" />}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-semibold text-slate-800">{res.bookingsCount}</td>
                <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  {(isAdmin || res.ownerId === uid) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDoc(doc(db, 'appointmentResources', res.id));
                        } catch (err) {
                          handleFirestoreError(err, OperationType.DELETE, `appointmentResources/${res.id}`);
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredResources.length === 0 && (
          <div className="relative min-h-[380px] flex items-center justify-center p-8 overflow-hidden">
            <div className="absolute inset-0 opacity-10 pointer-events-none px-6 py-4 space-y-4 text-xs text-slate-400">
              {['REF0001', 'REF0002', 'REF0003', 'REF0004', 'REF0005', 'REF0006'].map((code) => (
                <div key={code} className="grid grid-cols-5 border-b border-slate-200 pb-3">
                  <span>{code}</span>
                  <span>Thứ 2 - Thứ 6</span>
                  <span>Liên kết</span>
                  <span>Có</span>
                  <span>12</span>
                </div>
              ))}
            </div>
            <div className="relative z-10 text-center max-w-md space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#714B67]/10 flex items-center justify-center text-[#714B67]">
                <Smile className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Tạo một tài nguyên của lịch hẹn</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tài nguyên của lịch hẹn là địa điểm hoặc thiết bị mà người dùng có thể đặt trước (VD: Bàn, Sân quần vợt, Phòng họp,...)
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderConfigClosingDays = () => {
    const filteredClosings = closingDays.filter((c) => {
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        c.reason.toLowerCase().includes(q) ||
        c.appointmentTitle.toLowerCase().includes(q) ||
        c.resourceName.toLowerCase().includes(q) ||
        c.staffName.toLowerCase().includes(q)
      );
    });

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCdStartDate(todayISO());
                setCdEndDate(todayISO());
                setCdReason('');
                setCdApptTitle('');
                setCdResourceName('');
                setCdStaffName('');
                setShowClosingModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Closing Days</span>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>

          <div className="flex-1 max-w-md">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="w-16" />
        </div>

        <table className="w-full text-xs border-b border-slate-200">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
              <th className="w-10 px-4 py-2.5 text-left">
                <input type="checkbox" readOnly className="rounded border-slate-300" />
              </th>
              <th className="text-left px-4 py-2.5">Ngày bắt đầu</th>
              <th className="text-left px-4 py-2.5">Ngày kết thúc</th>
              <th className="text-left px-4 py-2.5">Lý do</th>
              <th className="text-left px-4 py-2.5">Lịch hẹn</th>
              <th className="text-left px-4 py-2.5">Tài nguyên</th>
              <th className="text-left px-4 py-2.5">Người dùng</th>
              <th className="text-right px-4 py-2.5 text-slate-400">
                <SlidersHorizontal className="w-3.5 h-3.5 inline" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredClosings.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <input type="checkbox" className="rounded border-slate-300" />
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{c.startDate}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{c.endDate}</td>
                <td className="px-4 py-3 text-slate-600">{c.reason || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{c.appointmentTitle || 'Tất cả'}</td>
                <td className="px-4 py-3 text-slate-600">{c.resourceName || 'Tất cả'}</td>
                <td className="px-4 py-3 text-slate-600">{c.staffName || 'Tất cả'}</td>
                <td className="px-4 py-3 text-right">
                  {(isAdmin || c.ownerId === uid) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDoc(doc(db, 'appointmentClosingDays', c.id));
                        } catch (err) {
                          handleFirestoreError(err, OperationType.DELETE, `appointmentClosingDays/${c.id}`);
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredClosings.length === 0 && (
          <div className="relative min-h-[380px] flex items-center justify-center p-8 overflow-hidden">
            <div className="absolute inset-0 opacity-10 pointer-events-none px-6 py-4 space-y-4 text-xs text-slate-400">
              {['0:14 26 thg 11', '13:14 20 thg 1', '2:14 2 thg 1', '1:14 25 thg 12'].map((d) => (
                <div key={d} className="grid grid-cols-6 border-b border-slate-200 pb-3">
                  <span>{d}</span>
                  <span>21:14 26 thg 12</span>
                  <span>Nghỉ lễ</span>
                  <span>Cuộc họp</span>
                  <span>Phòng A</span>
                  <span>John Miller</span>
                </div>
              ))}
            </div>
            <div className="relative z-10 text-center max-w-md space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#714B67]/10 flex items-center justify-center text-[#714B67]">
                <Smile className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Create a closing day</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Closing days are days during which resources, users, or entire appointments are made unavailable to book by customers.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const shareUrl = `${window.location.origin}/?appointment=${encodeURIComponent(
    shareTarget?.id || appointmentTypes[0]?.id || 'schedule'
  )}`;

  return (
    <div className="relative">
      {feedback && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {feedback}
        </div>
      )}

      {activeTab === 'schedule_resources' && renderSchedule('resources')}
      {activeTab === 'schedule_staff' && renderSchedule('staff')}
      {activeTab === 'report_bookings' && renderReportBookings()}
      {activeTab === 'report_answers' && renderReportAnswers()}
      {activeTab === 'report_ratings' && renderReportRatings()}
      {activeTab === 'config_questions' && renderConfigQuestions()}
      {activeTab === 'config_reminders' && renderConfigReminders()}
      {activeTab === 'config_resources' && renderConfigResources()}
      {activeTab === 'config_closing_days' && renderConfigClosingDays()}
      {(activeTab === 'appointments' ||
        activeTab === 'workspace' ||
        ![
          'schedule_resources',
          'schedule_staff',
          'report_bookings',
          'report_answers',
          'report_ratings',
          'config_questions',
          'config_reminders',
          'config_resources',
          'config_closing_days',
        ].includes(activeTab)) &&
        renderMainAppointments()}

      {/* Create / Edit Appointment Type Modal */}
      {showTypeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveType}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingType ? 'Cấu hình Lịch hẹn' : 'Tạo loại Lịch hẹn mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTypeModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tiêu đề lịch hẹn</label>
                <input
                  type="text"
                  required
                  value={apptTitle}
                  onChange={(e) => setApptTitle(e.target.value)}
                  placeholder="VD: Cuộc họp tư vấn 30 phút"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none focus:border-[#714B67]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mẫu</label>
                  <select
                    value={apptTpl}
                    onChange={(e) => setApptTpl(e.target.value as AppointmentTemplateKey)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none bg-white"
                  >
                    {APPOINTMENT_TEMPLATES.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Thời lượng (phút)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={apptDuration}
                    onChange={(e) => setApptDuration(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Địa điểm</label>
                  <input
                    type="text"
                    value={apptLocation}
                    onChange={(e) => setApptLocation(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phí đặt lịch (VND)</label>
                  <input
                    type="number"
                    min={0}
                    value={apptPrice}
                    onChange={(e) => setApptPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={apptDesc}
                  onChange={(e) => setApptDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={apptPublished}
                  onChange={(e) => setApptPublished(e.target.checked)}
                />
                <span className="font-medium text-slate-700">Xuất bản trang đặt lịch công khai</span>
              </label>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTypeModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Đang lưu...' : 'Lưu lịch hẹn'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Link Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Chia sẻ liên kết đặt lịch</h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                Gửi đường dẫn dưới đây cho khách hàng hoặc đối tác để tự chọn khung giờ phù hợp:
              </p>
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate text-slate-800 flex-1">{shareUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#714B67] rounded inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedLink ? 'Đã sao chép' : 'Sao chép'}</span>
                </button>
              </div>
              {appointmentTypes.length > 1 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chọn lịch hẹn chia sẻ</label>
                  <select
                    value={shareTarget?.id || appointmentTypes[0]?.id || ''}
                    onChange={(e) => {
                      const found = appointmentTypes.find((a) => a.id === e.target.value) || null;
                      setShareTarget(found);
                      setCopiedLink(false);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                  >
                    {appointmentTypes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Booking Modal */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBooking}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Đặt lịch hẹn mới</h3>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
              {appointmentTypes.length === 0 ? (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  Vui lòng tạo ít nhất 1 loại Lịch hẹn trước khi đặt lịch.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Loại lịch hẹn</label>
                    <select
                      value={bkTypeId}
                      onChange={(e) => setBkTypeId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                    >
                      {appointmentTypes.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.durationMinutes} phút)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tên khách hàng</label>
                      <input
                        type="text"
                        required
                        value={bkGuestName}
                        onChange={(e) => setBkGuestName(e.target.value)}
                        placeholder="Nguyễn Văn A"
                        className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Email khách hàng</label>
                      <input
                        type="email"
                        value={bkGuestEmail}
                        onChange={(e) => setBkGuestEmail(e.target.value)}
                        placeholder="khachhang@congty.vn"
                        className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ngày hẹn</label>
                      <input
                        type="date"
                        required
                        value={bkDate}
                        onChange={(e) => setBkDate(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Giờ bắt đầu</label>
                      <select
                        value={bkHour}
                        onChange={(e) => setBkHour(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                      >
                        {HOURS.map((h) => (
                          <option key={h} value={h}>
                            {String(h).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tài nguyên (tùy chọn)</label>
                      <select
                        value={bkResourceName}
                        onChange={(e) => setBkResourceName(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                      >
                        <option value="">Unassigned</option>
                        {resources.map((r) => (
                          <option key={r.id} value={r.name}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nhân viên phụ trách</label>
                      <select
                        value={bkStaffName}
                        onChange={(e) => setBkStaffName(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                      >
                        <option value="">Unassigned</option>
                        {userDisplayName && <option value={userDisplayName}>{userDisplayName}</option>}
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.fullName}>
                            {emp.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {questions.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-2.5">
                      <div className="font-bold text-slate-800">Câu hỏi đặt lịch</div>
                      {questions.map((q) => (
                        <div key={q.id}>
                          <label className="block font-semibold text-slate-700 mb-1">{q.title}</label>
                          {q.questionType === 'select' && q.predefinedAnswers ? (
                            <select
                              value={bkQuestionAnswers[q.id] || ''}
                              onChange={(e) =>
                                setBkQuestionAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                            >
                              <option value="">-- Chọn --</option>
                              {q.predefinedAnswers
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean)
                                .map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={bkQuestionAnswers[q.id] || ''}
                              onChange={(e) =>
                                setBkQuestionAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              placeholder={q.placeholder}
                              className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || appointmentTypes.length === 0}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Đang lưu...' : 'Xác nhận đặt lịch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Question Modal */}
      {showQuestionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveQuestion}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingQuestion ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Câu hỏi</label>
                <input
                  type="text"
                  required
                  value={qTitle}
                  onChange={(e) => setQTitle(e.target.value)}
                  placeholder="VD: Ghi chú nhu cầu tư vấn"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Loại câu hỏi</label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as 'phone' | 'text' | 'select' | 'checkbox')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                  >
                    <option value="text">Văn bản</option>
                    <option value="phone">Số điện thoại</option>
                    <option value="select">Lựa chọn có sẵn</option>
                    <option value="checkbox">Hộp kiểm</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phần giữ chỗ</label>
                  <input
                    type="text"
                    value={qPlaceholder}
                    onChange={(e) => setQPlaceholder(e.target.value)}
                    placeholder="e.g. +84 90..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Câu trả lời Có sẵn (phân cách bằng dấu phẩy)
                </label>
                <input
                  type="text"
                  value={qPredefined}
                  onChange={(e) => setQPredefined(e.target.value)}
                  placeholder="Tư vấn ERP, Demo sản phẩm, Báo giá"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={qDefault}
                  onChange={(e) => setQDefault(e.target.checked)}
                />
                <span className="font-medium text-slate-700">Default question (Mặc định)</span>
              </label>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reminder Modal */}
      {showReminderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveReminder}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tạo Nhắc nhở mới</h3>
              <button
                type="button"
                onClick={() => setShowReminderModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên nhắc nhở</label>
                <input
                  type="text"
                  required
                  value={remName}
                  onChange={(e) => setRemName(e.target.value)}
                  placeholder="VD: Cảnh báo - 10 Phút"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kênh gửi</label>
                  <select
                    value={remChannel}
                    onChange={(e) => setRemChannel(e.target.value as 'notification' | 'email' | 'sms')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                  >
                    <option value="notification">Cảnh báo</option>
                    <option value="email">Email</option>
                    <option value="sms">SMS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trước (phút)</label>
                  <input
                    type="number"
                    min={1}
                    value={remMinutes}
                    onChange={(e) => setRemMinutes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phụ đề mẫu</label>
                <input
                  type="text"
                  value={remSubtitle}
                  onChange={(e) => setRemSubtitle(e.target.value)}
                  placeholder="Lịch: Lời nhắc"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReminderModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Resource Modal */}
      {showResourceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveResource}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingResource ? 'Cập nhật Tài nguyên' : 'Tạo Tài nguyên Lịch hẹn'}
              </h3>
              <button
                type="button"
                onClick={() => setShowResourceModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên tài nguyên</label>
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="VD: Bàn VIP 01 / Sân Tennis 2 / Phòng họp A"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Khả dụng vào</label>
                  <input
                    type="text"
                    value={resAvailableOn}
                    onChange={(e) => setResAvailableOn(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sức chứa</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={resCapacity}
                    onChange={(e) => setResCapacity(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tài nguyên liên kết</label>
                <input
                  type="text"
                  value={resLinked}
                  onChange={(e) => setResLinked(e.target.value)}
                  placeholder="VD: Bàn VIP 02"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resShareable}
                  onChange={(e) => setResShareable(e.target.checked)}
                />
                <span className="font-medium text-slate-700">Có thể chia sẻ</span>
              </label>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResourceModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Closing Day Modal */}
      {showClosingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClosingDay}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Create a Closing Day</h3>
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ngày bắt đầu</label>
                  <input
                    type="date"
                    required
                    value={cdStartDate}
                    onChange={(e) => setCdStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ngày kết thúc</label>
                  <input
                    type="date"
                    required
                    value={cdEndDate}
                    onChange={(e) => setCdEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lý do</label>
                <input
                  type="text"
                  value={cdReason}
                  onChange={(e) => setCdReason(e.target.value)}
                  placeholder="VD: Bảo trì / Nghỉ lễ"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lịch hẹn</label>
                  <input
                    type="text"
                    value={cdApptTitle}
                    onChange={(e) => setCdApptTitle(e.target.value)}
                    placeholder="Tất cả"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tài nguyên</label>
                  <input
                    type="text"
                    value={cdResourceName}
                    onChange={(e) => setCdResourceName(e.target.value)}
                    placeholder="Tất cả"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Người dùng</label>
                  <input
                    type="text"
                    value={cdStaffName}
                    onChange={(e) => setCdStaffName(e.target.value)}
                    placeholder="Tất cả"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClosingModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rating Modal */}
      {showRatingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRating}
            className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ghi nhận Đánh giá Lịch hẹn</h3>
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lượt đặt lịch</label>
                <select
                  value={ratingBookingId}
                  onChange={(e) => setRatingBookingId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                >
                  {appointmentBookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.appointmentTitle} - {b.guestName} ({b.date})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Điểm (1-5)</label>
                  <select
                    value={ratingScore}
                    onChange={(e) => setRatingScore(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                  >
                    {[5, 4, 3, 2, 1].map((s) => (
                      <option key={s} value={s}>
                        {s} sao
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mức độ hài lòng</label>
                  <select
                    value={ratingSentiment}
                    onChange={(e) =>
                      setRatingSentiment(e.target.value as 'satisfied' | 'neutral' | 'dissatisfied')
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white outline-none"
                  >
                    <option value="satisfied">Hài lòng</option>
                    <option value="neutral">Bình thường</option>
                    <option value="dissatisfied">Chưa hài lòng</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nhận xét</label>
                <textarea
                  rows={2}
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md outline-none"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRatingModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-md cursor-pointer"
              >
                Lưu đánh giá
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
