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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Expand,
  LayoutGrid,
  List,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Share2,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureCalendarDefaultsSeeded } from '../../services/erpSeed';
import {
  AppointmentBooking,
  AppointmentTemplateKey,
  AppointmentType,
  CalendarEvent,
  CalendarReminder,
  CalendarSource,
  CalendarTag,
  WorkLocation,
} from '../../types/erp';
import { formatVND, sanitizeId, todayISO } from '../../utils/format';

interface CalendarModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  events: CalendarEvent[];
  calendars: CalendarSource[];
  appointmentTypes: AppointmentType[];
  appointmentBookings: AppointmentBooking[];
  workLocations: WorkLocation[];
  reminders: CalendarReminder[];
  tags: CalendarTag[];
}

type CalendarScale = 'day' | 'week' | 'month';
type CalendarMainView = 'calendar' | 'list' | 'activities';
type ReportingView = 'pivot' | 'bar' | 'calendar' | 'list';

const COLOR_MAP: Record<string, { dot: string; card: string; label: string }> = {
  coral: { dot: 'bg-rose-500', card: 'bg-rose-50 border-rose-200 text-rose-900', label: 'Đỏ san hô' },
  teal: { dot: 'bg-teal-600', card: 'bg-teal-50 border-teal-200 text-teal-900', label: 'Xanh ngọc' },
  plum: { dot: 'bg-[#714B67]', card: 'bg-[#714B67]/10 border-[#714B67]/30 text-[#4c2e44]', label: 'Tím Odoo' },
  indigo: { dot: 'bg-indigo-600', card: 'bg-indigo-50 border-indigo-200 text-indigo-900', label: 'Chàm' },
  amber: { dot: 'bg-amber-500', card: 'bg-amber-50 border-amber-200 text-amber-900', label: 'Hổ phách' },
  emerald: { dot: 'bg-emerald-600', card: 'bg-emerald-50 border-emerald-200 text-emerald-900', label: 'Ngọc lục bảo' },
};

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
    location: 'Trực tuyến / Văn phòng',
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

const HOURS_0_23 = Array.from({ length: 24 }, (_, i) => i);

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISO(dt: Date): string {
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function addDays(iso: string, days: number): string {
  const dt = parseISO(iso);
  dt.setDate(dt.getDate() + days);
  return toISO(dt);
}

function getMondayOfWeek(iso: string): string {
  const dt = parseISO(iso);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return toISO(dt);
}

function getISOWeekNumber(iso: string): number {
  const d = parseISO(iso);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  return (
    1 +
    Math.round(
      ((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7
    )
  );
}

function getMiniMonthCells(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(startDate);
    dt.setDate(startDate.getDate() + i);
    cells.push({
      iso: toISO(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

const SmilingDocIllustration: React.FC = () => (
  <svg
    width="86"
    height="86"
    viewBox="0 0 86 86"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="mx-auto"
    aria-hidden="true"
  >
    <circle cx="43" cy="46" r="32" fill="#714B67" fillOpacity="0.88" />
    <path
      d="M27 16H52L62 26V65C62 67.2091 60.2091 69 58 69H27C24.7909 69 23 67.2091 23 65V20C23 17.7909 24.7909 16 27 16Z"
      fill="#F8FAFC"
      stroke="#94A3B8"
      strokeWidth="1.5"
    />
    <path d="M52 16V26H62" fill="#E2E8F0" />
    <path d="M52 16V26H62" stroke="#94A3B8" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="36" cy="34" r="1.8" fill="#64748B" />
    <circle cx="49" cy="34" r="1.8" fill="#64748B" />
    <path d="M35.5 40C37.5 43.2 47.5 43.2 49.5 40" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
    <rect x="29" y="50" width="27" height="3.5" rx="1.75" fill="#E2E8F0" />
    <rect x="29" y="57" width="22" height="3.5" rx="1.75" fill="#E2E8F0" />
    <path d="M18 11L21 17M13 18L19 20M25 9L25 14" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const TemplateIllustration: React.FC<{ kind: AppointmentTemplateKey }> = ({ kind }) => {
  if (kind === 'meeting') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="17" r="7" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
        <path d="M11 40C11 32.8203 16.8203 27 24 27C31.1797 27 37 32.8203 37 40" fill="#E2E8F0" stroke="#475569" strokeWidth="1.5" />
        <path d="M24 27L26.5 34L24 38L21.5 34L24 27Z" fill="#0284C7" />
      </svg>
    );
  }
  if (kind === 'video') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M12 24C12 16.268 18.268 10 26 10C33.732 10 40 16.268 40 24" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="8" y="21" width="7" height="12" rx="3.5" fill="#7DD3FC" stroke="#475569" strokeWidth="1.5" />
        <rect x="35" y="21" width="7" height="12" rx="3.5" fill="#7DD3FC" stroke="#475569" strokeWidth="1.5" />
        <path d="M38 33C38 37.5 34 39 28 39" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'table') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="10" y="22" width="18" height="12" rx="4" fill="#FDE68A" stroke="#475569" strokeWidth="1.5" />
        <path d="M10 21C10 15.5 14 13 19 13C24 13 28 15.5 28 21H10Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
        <path d="M30 16L33 34H40L43 16H30Z" fill="#BAE6FD" stroke="#475569" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'resource') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="#FBCFE8" stroke="#475569" strokeWidth="1.5" />
        <circle cx="24" cy="24" r="10.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.2" />
        <path d="M24 17V24L29 27" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'paid_consulting') {
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="12" y="10" width="22" height="28" rx="3" fill="#E0E7FF" stroke="#475569" strokeWidth="1.5" />
        <text x="19" y="29" fill="#475569" fontSize="14" fontWeight="700">$</text>
        <path d="M29 22L38 13L41 16L32 25L28 26L29 22Z" fill="#FDE68A" stroke="#475569" strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M16 10H32V25H16V10Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
      <path d="M14 25H34L36 31H12L14 25Z" fill="#93C5FD" stroke="#475569" strokeWidth="1.5" />
      <path d="M16 31V40M32 31V40" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};

export const CalendarModule: React.FC<CalendarModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  events,
  calendars,
  appointmentTypes,
  appointmentBookings,
  workLocations,
  reminders,
  tags,
}) => {
  const todayStr = todayISO();
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [scale, setScale] = useState<CalendarScale>('week');
  const [scaleOpen, setScaleOpen] = useState(false);
  const [mainView, setMainView] = useState<CalendarMainView>('calendar');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [guestFilter, setGuestFilter] = useState('');
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Visible calendar checkboxes
  const [hiddenCalendarIds, setHiddenCalendarIds] = useState<Record<string, boolean>>({});
  const [showActivitiesOverlay, setShowActivitiesOverlay] = useState(true);
  const [miniMonthDate, setMiniMonthDate] = useState(() => parseISO(todayStr));

  // Sub-view modes
  const [apptViewMode, setApptViewMode] = useState<'kanban' | 'list'>('kanban');
  const [showTemplatesPicker, setShowTemplatesPicker] = useState(false);
  const [reportView, setReportView] = useState<ReportingView>('pivot');
  const [reportMetric, setReportMetric] = useState<'count' | 'duration'>('count');
  const [reportMetricOpen, setReportMetricOpen] = useState(false);
  const [reminderViewMode, setReminderViewMode] = useState<'kanban' | 'list'>('kanban');

  // Event modal
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evCalId, setEvCalId] = useState('');
  const [evDate, setEvDate] = useState(todayStr);
  const [evStartHour, setEvStartHour] = useState(9);
  const [evEndHour, setEvEndHour] = useState(10);
  const [evAllDay, setEvAllDay] = useState(false);
  const [evLocation, setEvLocation] = useState('Office');
  const [evGuests, setEvGuests] = useState('');
  const [evReminder, setEvReminder] = useState('Cảnh báo - 15 Phút');
  const [evTag, setEvTag] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evSaving, setEvSaving] = useState(false);

  // Calendar source modal
  const [showNewCalModal, setShowNewCalModal] = useState(false);
  const [calName, setCalName] = useState('');
  const [calSharedWith, setCalSharedWith] = useState('');
  const [calVisibility, setCalVisibility] = useState<CalendarSource['visibility']>('Public by default');
  const [calColor, setCalColor] = useState('teal');

  // Appointment type modal & booking modal
  const [showApptModal, setShowApptModal] = useState(false);
  const [apptTitle, setApptTitle] = useState('');
  const [apptTplKey, setApptTplKey] = useState<AppointmentTemplateKey>('meeting');
  const [apptDesc, setApptDesc] = useState('');
  const [apptDuration, setApptDuration] = useState(30);
  const [apptLocation, setApptLocation] = useState('Office');
  const [apptPrice, setApptPrice] = useState(0);

  const [bookingApptTarget, setBookingApptTarget] = useState<AppointmentType | null>(null);
  const [abGuestName, setAbGuestName] = useState('');
  const [abGuestEmail, setAbGuestEmail] = useState('');
  const [abDate, setAbDate] = useState(todayStr);
  const [abHour, setAbHour] = useState(10);
  const [abStatus, setAbStatus] = useState<AppointmentBooking['status']>('booked');

  // Work location, Reminder, Tag modals
  const [showLocModal, setShowLocModal] = useState(false);
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('ROAR');

  const [showRemModal, setShowRemModal] = useState(false);
  const [remName, setRemName] = useState('');
  const [remChannel, setRemChannel] = useState<CalendarReminder['channel']>('notification');
  const [remMinutes, setRemMinutes] = useState(15);

  const [showTagModal, setShowTagModal] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('plum');

  // Google Sync Modal
  const [showGoogleModal, setShowGoogleModal] = useState(false);

  useEffect(() => {
    if (uid) {
      ensureCalendarDefaultsSeeded(uid, userDisplayName);
    }
  }, [uid, userDisplayName]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // --- Computed Week / Month ---
  const weekMonday = useMemo(() => getMondayOfWeek(anchorDate), [anchorDate]);
  const weekDays = useMemo(() => {
    const names = ['THỨ 2', 'THỨ 3', 'THỨ 4', 'THỨ 5', 'THỨ 6', 'THỨ 7', 'CN'];
    return names.map((label, idx) => {
      const iso = addDays(weekMonday, idx);
      const dt = parseISO(iso);
      return { iso, label, dayNum: dt.getDate() };
    });
  }, [weekMonday]);

  const miniCells = useMemo(
    () => getMiniMonthCells(miniMonthDate.getFullYear(), miniMonthDate.getMonth()),
    [miniMonthDate]
  );

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const gf = guestFilter.trim().toLowerCase();
    return events.filter((ev) => {
      if (hiddenCalendarIds[ev.calendarId]) return false;
      if (q) {
        const hit =
          ev.title.toLowerCase().includes(q) ||
          ev.location.toLowerCase().includes(q) ||
          ev.guests.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (gf && !ev.guests.toLowerCase().includes(gf) && !ev.title.toLowerCase().includes(gf)) {
        return false;
      }
      return true;
    });
  }, [events, hiddenCalendarIds, searchQuery, guestFilter]);

  // --- Handlers ---
  const openNewEventModal = (preset?: { date?: string; hour?: number; event?: CalendarEvent }) => {
    if (preset?.event) {
      const ev = preset.event;
      setEditingEvent(ev);
      setEvTitle(ev.title);
      setEvCalId(ev.calendarId);
      setEvDate(ev.date);
      setEvStartHour(ev.startHour);
      setEvEndHour(ev.endHour);
      setEvAllDay(ev.allDay);
      setEvLocation(ev.location || 'Office');
      setEvGuests(ev.guests);
      setEvReminder(ev.reminderLabel || '');
      setEvTag(ev.tagLabel || '');
      setEvDesc(ev.description || '');
    } else {
      setEditingEvent(null);
      setEvTitle('');
      setEvCalId(calendars[0]?.id || 'cal_primary');
      setEvDate(preset?.date || anchorDate);
      const st = preset?.hour ?? 9;
      setEvStartHour(st);
      setEvEndHour(Math.min(24, st + 1));
      setEvAllDay(false);
      setEvLocation(workLocations[0]?.name || 'Office');
      setEvGuests('');
      setEvReminder(reminders[0]?.name || 'Cảnh báo - 15 Phút');
      setEvTag(tags[0]?.name || '');
      setEvDesc('');
    }
    setShowEventModal(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || evSaving) return;
    const cal = calendars.find((c) => c.id === evCalId) || calendars[0];
    const startH = evAllDay ? 0 : Math.max(0, Math.min(23, Number(evStartHour)));
    const endH = evAllDay ? 24 : Math.max(startH + 1, Math.min(24, Number(evEndHour)));
    setEvSaving(true);
    try {
      if (editingEvent) {
        await updateDoc(doc(db, 'calendarEvents', editingEvent.id), {
          title: evTitle.trim().slice(0, 120),
          calendarId: cal?.id || 'cal_primary',
          calendarName: (cal?.name || userDisplayName || 'Tim').slice(0, 80),
          date: evDate,
          startHour: startH,
          endHour: endH,
          allDay: evAllDay,
          location: evLocation.trim().slice(0, 120),
          guests: evGuests.trim().slice(0, 240),
          reminderLabel: evReminder.trim().slice(0, 80),
          tagLabel: evTag.trim().slice(0, 60),
          color: cal?.color || 'coral',
          description: evDesc.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = sanitizeId('ev');
        await setDoc(doc(db, 'calendarEvents', id), {
          title: evTitle.trim().slice(0, 120),
          calendarId: cal?.id || 'cal_primary',
          calendarName: (cal?.name || userDisplayName || 'Tim').slice(0, 80),
          date: evDate,
          startHour: startH,
          endHour: endH,
          allDay: evAllDay,
          location: evLocation.trim().slice(0, 120),
          guests: evGuests.trim().slice(0, 240),
          reminderLabel: evReminder.trim().slice(0, 80),
          tagLabel: evTag.trim().slice(0, 60),
          color: cal?.color || 'coral',
          description: evDesc.trim().slice(0, 300),
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowEventModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingEvent ? OperationType.UPDATE : OperationType.CREATE,
        editingEvent ? `calendarEvents/${editingEvent.id}` : 'calendarEvents'
      );
    } finally {
      setEvSaving(false);
    }
  };

  const handleDeleteEvent = async (ev: CalendarEvent) => {
    try {
      await deleteDoc(doc(db, 'calendarEvents', ev.id));
      setShowEventModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `calendarEvents/${ev.id}`);
    }
  };

  const handleCreateCalendarSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calName.trim()) return;
    const id = sanitizeId('cal');
    try {
      await setDoc(doc(db, 'calendarSources', id), {
        name: calName.trim().slice(0, 80),
        ownerName: (userDisplayName || 'Thành viên').slice(0, 80),
        sharedWith: calSharedWith.trim().slice(0, 160),
        visibility: calVisibility,
        googleSync: true,
        color: calColor,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewCalModal(false);
      setCalName('');
      setCalSharedWith('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `calendarSources/${id}`);
    }
  };

  const handleToggleGoogleSync = async (cal: CalendarSource) => {
    try {
      await updateDoc(doc(db, 'calendarSources', cal.id), {
        googleSync: !cal.googleSync,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `calendarSources/${cal.id}`);
    }
  };

  const openApptTemplateModal = (tpl?: (typeof APPOINTMENT_TEMPLATES)[number]) => {
    setApptTplKey(tpl?.key || 'meeting');
    setApptTitle(tpl?.title || 'Lịch hẹn mới');
    setApptDesc(tpl?.subtitle || '');
    setApptDuration(tpl?.duration || 30);
    setApptLocation(tpl?.location || 'Office');
    setApptPrice(tpl?.price || 0);
    setShowApptModal(true);
  };

  const handleCreateAppointmentType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim()) return;
    const id = sanitizeId('appt');
    try {
      await setDoc(doc(db, 'appointmentTypes', id), {
        title: apptTitle.trim().slice(0, 100),
        templateKey: apptTplKey,
        description: apptDesc.trim().slice(0, 240),
        durationMinutes: Math.max(5, Math.min(480, Number(apptDuration) || 30)),
        location: apptLocation.trim().slice(0, 120),
        price: Math.max(0, Number(apptPrice) || 0),
        bookingsCount: 0,
        published: true,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowApptModal(false);
      setShowTemplatesPicker(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `appointmentTypes/${id}`);
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingApptTarget || !abGuestName.trim()) return;
    const id = sanitizeId('ab');
    try {
      await setDoc(doc(db, 'appointmentBookings', id), {
        appointmentTypeId: bookingApptTarget.id,
        appointmentTitle: bookingApptTarget.title.slice(0, 100),
        guestName: abGuestName.trim().slice(0, 100),
        guestEmail: abGuestEmail.trim().slice(0, 160),
        date: abDate,
        startHour: Number(abHour),
        durationMinutes: bookingApptTarget.durationMinutes,
        status: abStatus,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'appointmentTypes', bookingApptTarget.id), {
        bookingsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setBookingApptTarget(null);
      setAbGuestName('');
      setAbGuestEmail('');
      showToast('Đã ghi nhận lượt đặt lịch hẹn mới!');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `appointmentBookings/${id}`);
    }
  };

  const handleExportIcs = () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ROAR ERP//Calendar//VI'];
    for (const ev of visibleEvents) {
      const compact = ev.date.replace(/-/g, '');
      const sh = String(ev.startHour).padStart(2, '0');
      const eh = String(ev.endHour).padStart(2, '0');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${ev.id}@roar-erp`,
        `SUMMARY:${ev.title}`,
        `DTSTART:${compact}T${sh}0000`,
        `DTEND:${compact}T${eh}0000`,
        `LOCATION:${ev.location}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'roar-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp lịch (.ics) để đồng bộ với Google / Outlook.');
  };

  // --- VIEW 1: MAIN CALENDAR (image_a722b196.png) ---
  const renderMainCalendar = () => {
    const anchorDt = parseISO(anchorDate);
    const periodLabel = `tháng ${anchorDt.getMonth() + 1} ${anchorDt.getFullYear()} Tuần ${getISOWeekNumber(anchorDate)}`;

    const shiftDate = (dir: -1 | 1) => {
      const delta = scale === 'day' ? 1 : scale === 'week' ? 7 : 30;
      setAnchorDate((p) => addDays(p, dir * delta));
    };

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {/* Top action toolbar matching image_a722b196.png */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openNewEventModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Cuộc họp</h1>
            <button
              type="button"
              onClick={handleExportIcs}
              title="Xuất lịch .ics"
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          <div className="relative flex-1 max-w-xl w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end lg:self-auto shrink-0">
            {[
              { id: 'calendar', icon: CalendarIcon, label: 'Lịch' },
              { id: 'list', icon: List, label: 'Danh sách' },
              { id: 'activities', icon: Clock, label: 'Hoạt động' },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setMainView(v.id as CalendarMainView)}
                  title={v.label}
                  className={`p-2 cursor-pointer ${
                    mainView === v.id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-toolbar: Navigation + Sync with Google + Sidebar toggle + Chia sẻ */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setScaleOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <span>{scale === 'day' ? 'Ngày' : scale === 'week' ? 'Tuần' : 'Tháng'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>
              {scaleOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setScaleOpen(false)} />
                  <div className="absolute left-0 mt-1 w-28 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1 text-xs">
                    {[
                      { id: 'day', label: 'Ngày' },
                      { id: 'week', label: 'Tuần' },
                      { id: 'month', label: 'Tháng' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setScale(s.id as CalendarScale);
                          setScaleOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer ${
                          scale === s.id ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setAnchorDate(todayStr);
                setMiniMonthDate(parseISO(todayStr));
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Hôm nay
            </button>

            <span className="text-xs sm:text-sm font-bold text-slate-900 ml-1 font-mono tabular-nums">
              {periodLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGoogleModal(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-800 border border-teal-600/50 bg-white hover:bg-teal-50/40 rounded-md cursor-pointer whitespace-nowrap"
            >
              <span>Sync with</span>
              <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                <span className="w-4 h-4 rounded-sm bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center">
                  31
                </span>
                <span>Google</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSidebarOpen((p) => !p)}
              title="Ẩn/hiện lịch nhỏ bên phải"
              className="p-1.5 border border-teal-600/50 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {sidebarOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowShareMenu((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer whitespace-nowrap"
              >
                <span>Chia sẻ</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showShareMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowShareMenu(false)} />
                  <div className="absolute right-0 mt-1 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        navigator.clipboard?.writeText(window.location.href);
                        showToast('Đã sao chép liên kết chia sẻ lịch làm việc.');
                      }}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Sao chép liên kết đặt lịch
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        onSelectTab('appointments');
                      }}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Quản lý trang Lịch hẹn
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Main Workspace + Right Sidebar */}
        <div className="flex-1 flex overflow-hidden">
          {/* Calendar Grid / List / Activities */}
          <div className="flex-1 overflow-auto">
            {mainView === 'calendar' && scale === 'week' && (
              <div className="min-w-[780px]">
                {/* Day columns header */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 sticky top-0 bg-white z-10">
                  <div className="border-r border-slate-200 py-3" />
                  {weekDays.map((d) => {
                    const isToday = d.iso === todayStr;
                    return (
                      <div
                        key={d.iso}
                        className="py-2.5 text-center border-r border-slate-200 last:border-r-0"
                      >
                        <p className="text-[11px] font-medium text-slate-500">{d.label}</p>
                        <div className="mt-1 flex justify-center">
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-base font-medium font-mono tabular-nums ${
                              isToday ? 'bg-[#F05A4F] text-white font-bold' : 'text-slate-900'
                            }`}
                          >
                            {d.dayNum}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hourly rows 0:00..23:00 */}
                <div className="relative">
                  {HOURS_0_23.map((h) => (
                    <div
                      key={h}
                      className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-100 h-11"
                    >
                      <div className="border-r border-slate-200 pr-2 text-right text-[11px] text-slate-500 font-mono tabular-nums pt-0.5">
                        {h}:00
                      </div>
                      {weekDays.map((d) => {
                        const slotEvents = visibleEvents.filter(
                          (ev) => ev.date === d.iso && ev.startHour === h
                        );
                        return (
                          <div
                            key={`${d.iso}_${h}`}
                            onClick={() => openNewEventModal({ date: d.iso, hour: h })}
                            className="border-r border-slate-100 last:border-r-0 relative hover:bg-slate-50/80 cursor-pointer"
                          >
                            {slotEvents.map((ev) => {
                              const cStyle = COLOR_MAP[ev.color] || COLOR_MAP.coral;
                              const spanH = Math.max(1, ev.endHour - ev.startHour);
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openNewEventModal({ event: ev });
                                  }}
                                  style={{ height: `${spanH * 44 - 4}px` }}
                                  className={`absolute left-0.5 right-0.5 top-0.5 z-10 rounded-md border px-2 py-1 text-left overflow-hidden shadow-xs cursor-pointer ${cStyle.card}`}
                                >
                                  <p className="text-[11px] font-bold truncate">{ev.title}</p>
                                  <p className="text-[10px] font-mono tabular-nums opacity-80 truncate">
                                    {ev.startHour}:00–{ev.endHour}:00
                                    {ev.location ? ` · ${ev.location}` : ''}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {mainView === 'calendar' && scale === 'day' && (
              <div className="min-w-[500px]">
                <div className="px-6 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
                  Ngày {anchorDate}
                </div>
                {HOURS_0_23.map((h) => {
                  const slotEvents = visibleEvents.filter(
                    (ev) => ev.date === anchorDate && ev.startHour === h
                  );
                  return (
                    <div
                      key={h}
                      onClick={() => openNewEventModal({ date: anchorDate, hour: h })}
                      className="grid grid-cols-[72px_1fr] border-b border-slate-100 min-h-[44px] hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="border-r border-slate-200 pr-3 py-2 text-right text-xs text-slate-500 font-mono tabular-nums">
                        {h}:00
                      </div>
                      <div className="p-1.5 flex flex-wrap gap-2">
                        {slotEvents.map((ev) => {
                          const cStyle = COLOR_MAP[ev.color] || COLOR_MAP.coral;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openNewEventModal({ event: ev });
                              }}
                              className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer ${cStyle.card}`}
                            >
                              {ev.title} ({ev.startHour}:00–{ev.endHour}:00)
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {mainView === 'calendar' && scale === 'month' && (
              <div className="p-4">
                <div className="grid grid-cols-7 border-t border-l border-slate-200">
                  {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => (
                    <div
                      key={w}
                      className="py-2 text-center text-xs font-semibold text-slate-600 bg-slate-50 border-r border-b border-slate-200"
                    >
                      {w}
                    </div>
                  ))}
                  {getMiniMonthCells(anchorDt.getFullYear(), anchorDt.getMonth()).map((cell) => {
                    const dayEvs = visibleEvents.filter((e) => e.date === cell.iso);
                    return (
                      <div
                        key={cell.iso}
                        onClick={() => openNewEventModal({ date: cell.iso, hour: 9 })}
                        className={`min-h-[92px] p-1.5 border-r border-b border-slate-200 cursor-pointer hover:bg-slate-50 ${
                          cell.inMonth ? 'bg-white' : 'bg-slate-50/50 text-slate-400'
                        }`}
                      >
                        <span
                          className={`inline-flex w-6 h-6 items-center justify-center rounded-full text-xs font-mono ${
                            cell.iso === todayStr ? 'bg-[#F05A4F] text-white font-bold' : ''
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        <div className="mt-1 space-y-1">
                          {dayEvs.slice(0, 3).map((ev) => {
                            const cStyle = COLOR_MAP[ev.color] || COLOR_MAP.coral;
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openNewEventModal({ event: ev });
                                }}
                                className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] font-medium truncate border cursor-pointer ${cStyle.card}`}
                              >
                                {ev.startHour}:00 {ev.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(mainView === 'list' || mainView === 'activities') && (
              <div className="p-5 sm:p-6">
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Chủ đề</th>
                        <th className="py-2.5 px-4 font-medium">Ngày</th>
                        <th className="py-2.5 px-4 font-medium">Thời gian</th>
                        <th className="py-2.5 px-4 font-medium">Vị trí</th>
                        <th className="py-2.5 px-4 font-medium">Khách mời</th>
                        <th className="py-2.5 px-4 font-medium">Lịch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleEvents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                            Chưa có cuộc họp nào. Nhấn &quot;Mới&quot; hoặc click vào ô giờ trên lịch để tạo.
                          </td>
                        </tr>
                      ) : (
                        visibleEvents.map((ev) => (
                          <tr
                            key={ev.id}
                            onClick={() => openNewEventModal({ event: ev })}
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="py-2.5 px-4 font-semibold text-slate-900">{ev.title}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                              {ev.date}
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                              {ev.allDay ? 'Cả ngày' : `${ev.startHour}:00 – ${ev.endHour}:00`}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{ev.location || '—'}</td>
                            <td className="py-2.5 px-4 text-slate-600">{ev.guests || '—'}</td>
                            <td className="py-2.5 px-4 text-slate-700">{ev.calendarName}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right Mini Calendar + Meet with + My Calendars Sidebar */}
          {sidebarOpen && (
            <aside className="w-64 border-l border-slate-200 p-4 space-y-5 bg-white shrink-0 hidden md:block">
              {/* Mini Month Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setMiniMonthDate(
                          (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                        )
                      }
                      className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMiniMonthDate(
                          (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                        )
                      }
                      className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-xs font-bold text-slate-800">
                    Tháng {miniMonthDate.getMonth() + 1} {miniMonthDate.getFullYear()}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-y-1 text-center">
                  {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => (
                    <span key={w} className="text-[10px] font-bold text-slate-600 py-0.5">
                      {w}
                    </span>
                  ))}
                  {miniCells.map((c) => {
                    const isSelected = c.iso === anchorDate;
                    const isToday = c.iso === todayStr;
                    return (
                      <button
                        key={c.iso}
                        type="button"
                        onClick={() => setAnchorDate(c.iso)}
                        className={`w-7 h-7 mx-auto rounded-full text-[11px] font-mono tabular-nums flex items-center justify-center cursor-pointer ${
                          isToday
                            ? 'bg-[#F05A4F] text-white font-bold'
                            : isSelected
                            ? 'bg-[#714B67]/15 text-[#714B67] font-bold'
                            : c.inMonth
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-300'
                        }`}
                      >
                        {c.dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Meet with */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-900">Meet with</p>
                <input
                  value={guestFilter}
                  onChange={(e) => setGuestFilter(e.target.value)}
                  placeholder="+ Add guests"
                  className="w-full text-xs text-slate-700 placeholder:text-slate-400 py-1 px-2 rounded border border-transparent focus:border-slate-200 focus:outline-none"
                />
              </div>

              {/* My Calendars */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-900">My Calendars</p>
                <div className="space-y-1.5">
                  {calendars.map((cal) => {
                    const checked = !hiddenCalendarIds[cal.id];
                    const dotColor = COLOR_MAP[cal.color]?.dot || 'bg-rose-500';
                    return (
                      <label
                        key={cal.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setHiddenCalendarIds((p) => ({ ...p, [cal.id]: !p[cal.id] }))
                          }
                          className={`w-4 h-4 rounded flex items-center justify-center border cursor-pointer ${
                            checked
                              ? `${dotColor} border-transparent text-white`
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </button>
                        <span className="truncate">{cal.name}</span>
                      </label>
                    );
                  })}

                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <button
                      type="button"
                      onClick={() => setShowActivitiesOverlay((p) => !p)}
                      className={`w-4 h-4 rounded flex items-center justify-center border cursor-pointer ${
                        showActivitiesOverlay
                          ? 'bg-teal-600 border-transparent text-white'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {showActivitiesOverlay && <Check className="w-3 h-3" />}
                    </button>
                    <span>Hoạt động của tôi</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setShowNewCalModal(true)}
                  className="text-xs text-slate-400 hover:text-[#714B67] font-medium pt-1 cursor-pointer"
                >
                  + Add a calendar
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>
    );
  };

  // --- VIEW 2: LỊCH HẸN (APPOINTMENTS - image_95d87fbf.png) ---
  const renderAppointments = () => {
    const showTemplateCards = appointmentTypes.length === 0 || showTemplatesPicker;
    const filtered = appointmentTypes.filter(
      (a) =>
        !searchQuery.trim() ||
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.location.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {/* Toolbar matching image_95d87fbf.png */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openApptTemplateModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                showToast('Đã sao chép liên kết trang Lịch hẹn.');
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Chia sẻ
            </button>
            <h1 className="text-base font-semibold text-slate-900 ml-1">Lịch hẹn</h1>
            <button
              type="button"
              onClick={() => setShowTemplatesPicker((p) => !p)}
              title="Hiện/ẩn các mẫu lịch hẹn"
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          <div className="relative flex-1 max-w-xl w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setApptViewMode('kanban')}
              className={`p-2 cursor-pointer ${
                apptViewMode === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setApptViewMode('list')}
              className={`p-2 cursor-pointer ${
                apptViewMode === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-6 sm:p-10 max-w-6xl mx-auto w-full space-y-8">
          {showTemplateCards && (
            <div className="space-y-6">
              <div className="text-center space-y-1.5">
                <h2 className="text-2xl font-bold text-slate-900">
                  Bạn đã sẵn sàng khiến việc lên lịch trở nên thật dễ dàng chưa?
                </h2>
                <p className="text-sm text-slate-500">
                  Create a Schedule from scratch or use one of our templates
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {APPOINTMENT_TEMPLATES.slice(0, 4).map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => openApptTemplateModal(tpl)}
                    className="border border-slate-200 rounded-lg p-6 text-center hover:border-[#714B67]/50 hover:bg-slate-50/50 transition-colors cursor-pointer flex flex-col items-center gap-3 bg-white"
                  >
                    <TemplateIllustration kind={tpl.key} />
                    <h3 className="text-sm font-bold text-slate-900">{tpl.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{tpl.subtitle}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl mx-auto">
                {APPOINTMENT_TEMPLATES.slice(4).map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => openApptTemplateModal(tpl)}
                    className="border border-slate-200 rounded-lg p-6 text-center hover:border-[#714B67]/50 hover:bg-slate-50/50 transition-colors cursor-pointer flex flex-col items-center gap-3 bg-white"
                  >
                    <TemplateIllustration kind={tpl.key} />
                    <h3 className="text-sm font-bold text-slate-900">{tpl.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{tpl.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filtered.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Các lịch hẹn đang hoạt động ({filtered.length})
                </h3>
                {!showTemplatesPicker && (
                  <button
                    type="button"
                    onClick={() => setShowTemplatesPicker(true)}
                    className="text-xs font-medium text-[#714B67] hover:underline cursor-pointer"
                  >
                    + Xem 6 mẫu lịch hẹn
                  </button>
                )}
              </div>

              {apptViewMode === 'kanban' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filtered.map((ap) => (
                    <div
                      key={ap.id}
                      className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{ap.title}</h4>
                          {(isAdmin || ap.ownerId === uid) && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await deleteDoc(doc(db, 'appointmentTypes', ap.id));
                                } catch (error) {
                                  handleFirestoreError(
                                    error,
                                    OperationType.DELETE,
                                    `appointmentTypes/${ap.id}`
                                  );
                                }
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{ap.description || ap.location}</p>
                        <p className="text-xs text-slate-700 font-mono tabular-nums pt-1">
                          Thời lượng: {ap.durationMinutes} phút
                          {ap.price > 0 ? ` · ${formatVND(ap.price)}` : ' · Miễn phí'}
                          {' · '}
                          {ap.bookingsCount} lượt đặt
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setBookingApptTarget(ap);
                            setAbDate(todayStr);
                            setAbHour(10);
                            setAbStatus('booked');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                        >
                          Đặt lịch hẹn
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(`${window.location.href}?appt=${ap.id}`);
                            showToast(`Đã sao chép link "${ap.title}"`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Chia sẻ</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Tên lịch hẹn</th>
                        <th className="py-2.5 px-4 font-medium">Địa điểm</th>
                        <th className="py-2.5 px-4 font-medium text-right">Thời lượng</th>
                        <th className="py-2.5 px-4 font-medium text-right">Lượt đặt</th>
                        <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((ap) => (
                        <tr key={ap.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{ap.title}</td>
                          <td className="py-2.5 px-4 text-slate-600">{ap.location}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {ap.durationMinutes} phút
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {ap.bookingsCount}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setBookingApptTarget(ap)}
                              className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
                            >
                              Đặt lịch
                            </button>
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
      </div>
    );
  };

  // --- VIEW 3: BÁO CÁO (REPORTING - image_8990f3dc.png) ---
  const renderReporting = () => {
    const filteredBookings = appointmentBookings.filter(
      (b) =>
        !searchQuery.trim() ||
        b.appointmentTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.guestName.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const statusCols: { id: AppointmentBooking['status']; label: string }[] = [
      { id: 'checked_in', label: 'Đã check-in' },
      { id: 'booked', label: 'Đã đặt' },
      { id: 'cancelled', label: 'Đã hủy' },
      { id: 'no_show', label: 'Vắng mặt' },
      { id: 'requested', label: 'Yêu cầu' },
    ];

    const groupMap = new Map<string, AppointmentBooking[]>();
    for (const b of filteredBookings) {
      const key = b.appointmentTitle;
      groupMap.set(key, [...(groupMap.get(key) || []), b]);
    }
    const groups = Array.from(groupMap.entries());

    const handleDownloadCsv = () => {
      const header = 'Lịch hẹn,Khách,Ngày,Giờ,Thời lượng (phút),Trạng thái\n';
      const rows = filteredBookings
        .map(
          (b) =>
            `"${b.appointmentTitle}","${b.guestName}",${b.date},${b.startHour}:00,${b.durationMinutes},${b.status}`
        )
        .join('\n');
      const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bao-cao-lich-hen.csv';
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <h1 className="text-base font-semibold text-slate-900">Tất cả lịch hẹn</h1>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
              title="Tải CSV"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          <div className="relative flex-1 max-w-xl w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end sm:self-auto shrink-0">
            {[
              { id: 'pivot', icon: Table2, label: 'Bảng tổng hợp' },
              { id: 'bar', icon: BarChart3, label: 'Biểu đồ' },
              { id: 'calendar', icon: CalendarIcon, label: 'Lịch' },
              { id: 'list', icon: List, label: 'Danh sách' },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setReportView(v.id as ReportingView)}
                  title={v.label}
                  className={`p-2 cursor-pointer ${
                    reportView === v.id ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Pivot Action Bar matching image_8990f3dc.png */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setReportMetricOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              <span>Chỉ số</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {reportMetricOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setReportMetricOpen(false)} />
                <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setReportMetric('count');
                      setReportMetricOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer ${
                      reportMetric === 'count' ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Số tập dữ liệu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportMetric('duration');
                      setReportMetricOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer ${
                      reportMetric === 'duration' ? 'font-bold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Tổng thời lượng (phút)
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            Bảng tính
          </button>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setReportMetric((m) => (m === 'count' ? 'duration' : 'count'))}
              title="Đổi chỉ số"
              className="p-1.5 text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReportView((v) => (v === 'pivot' ? 'bar' : 'pivot'))}
              title="Mở rộng biểu đồ"
              className="p-1.5 text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
            >
              <Expand className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              title="Tải xuống CSV"
              className="p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Empty State or Live Pivot/Chart/List */}
        {filteredBookings.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5">
            <SmilingDocIllustration />
            <h2 className="text-base font-bold text-slate-900">Chưa có dữ liệu nào!</h2>
            <p className="text-xs text-slate-600 max-w-md">
              Sử dụng menu này để xem tổng quan về Lịch hẹn của bạn sau khi bạn nhận được một số lượt đặt lịch.
            </p>
            <button
              type="button"
              onClick={() => onSelectTab('appointments')}
              className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mở trang Lịch hẹn để tạo lịch
            </button>
          </div>
        ) : reportView === 'pivot' ? (
          <div className="p-5 sm:p-6 overflow-x-auto">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Lịch hẹn</th>
                    {statusCols.map((sc) => (
                      <th key={sc.id} className="py-2.5 px-4 font-medium text-right">
                        {sc.label}
                      </th>
                    ))}
                    <th className="py-2.5 px-4 font-bold text-right">Tổng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groups.map(([title, list]) => (
                    <tr key={title} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{title}</td>
                      {statusCols.map((sc) => {
                        const matched = list.filter((x) => x.status === sc.id);
                        const val =
                          reportMetric === 'count'
                            ? matched.length
                            : matched.reduce((s, x) => s + x.durationMinutes, 0);
                        return (
                          <td
                            key={sc.id}
                            className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700"
                          >
                            {val || '—'}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {reportMetric === 'count'
                          ? list.length
                          : list.reduce((s, x) => s + x.durationMinutes, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : reportView === 'bar' ? (
          <div className="p-6 max-w-4xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Thống kê theo trạng thái đặt lịch
            </h3>
            {statusCols.map((sc) => {
              const count = filteredBookings.filter((b) => b.status === sc.id).length;
              const pct = Math.round((count / Math.max(1, filteredBookings.length)) * 100);
              return (
                <div key={sc.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{sc.label}</span>
                    <span className="font-mono tabular-nums text-slate-900">{count}</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#714B67] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Lịch hẹn</th>
                    <th className="py-2.5 px-4 font-medium">Khách đặt</th>
                    <th className="py-2.5 px-4 font-medium">Ngày & Giờ</th>
                    <th className="py-2.5 px-4 font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {b.appointmentTitle}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{b.guestName}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {b.date} · {b.startHour}:00 ({b.durationMinutes}p)
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="text-xs font-medium text-slate-700">{b.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  // --- VIEW 4: CẤU HÌNH -> CALENDARS (image_5b0f1767.png) ---
  const renderConfigCalendars = () => {
    const filtered = calendars.filter(
      (c) =>
        !searchQuery.trim() ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.ownerName.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowNewCalModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Calendars</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Tên</th>
                <th className="py-2.5 px-4 font-medium">Owner</th>
                <th className="py-2.5 px-4 font-medium">Shared with</th>
                <th className="py-2.5 px-4 font-medium">Visibility</th>
                <th className="py-2.5 px-4 font-medium">Google Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cal) => (
                <tr key={cal.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{cal.name}</td>
                  <td className="py-2.5 px-4">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-[#714B67] text-white text-[10px] font-bold flex items-center justify-center">
                        {cal.ownerName.charAt(0).toUpperCase()}
                      </span>
                      <span className="text-slate-800">{cal.ownerName}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{cal.sharedWith || '—'}</td>
                  <td className="py-2.5 px-4 text-slate-700">{cal.visibility}</td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => handleToggleGoogleSync(cal)}
                      className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                        cal.googleSync ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          cal.googleSync ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // --- VIEW 5: CẤU HÌNH -> WORK LOCATIONS (image_c7c67763.png) ---
  const renderWorkLocations = () => {
    const filtered = workLocations.filter(
      (w) =>
        !searchQuery.trim() ||
        w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        w.address.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowLocModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Vị trí làm việc</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Vị trí làm việc</th>
                <th className="py-2.5 px-4 font-medium">Địa chỉ làm việc</th>
                <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((loc) => (
                <tr key={loc.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{loc.name}</td>
                  <td className="py-2.5 px-4 text-slate-700">{loc.address || 'ROAR'}</td>
                  <td className="py-2.5 px-4 text-right">
                    {(isAdmin || loc.ownerId === uid) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteDoc(doc(db, 'workLocations', loc.id));
                          } catch (error) {
                            handleFirestoreError(
                              error,
                              OperationType.DELETE,
                              `workLocations/${loc.id}`
                            );
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // --- VIEW 6: CẤU HÌNH -> NHẮC NHỞ (image_a3edf38f.png) ---
  const renderReminders = () => {
    const filtered = reminders.filter(
      (r) =>
        !searchQuery.trim() ||
        r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.subtitle.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowRemModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Nhắc nhở</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              1-{filtered.length} / {filtered.length}
            </span>
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setReminderViewMode('kanban')}
                className={`p-2 cursor-pointer ${
                  reminderViewMode === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setReminderViewMode('list')}
                className={`p-2 cursor-pointer ${
                  reminderViewMode === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {reminderViewMode === 'kanban' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filtered.map((rem) => (
              <div
                key={rem.id}
                className="border border-slate-200 rounded-lg p-3.5 bg-white flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{rem.name}</p>
                  {rem.subtitle && (
                    <p className="text-xs text-slate-500 mt-1">{rem.subtitle}</p>
                  )}
                </div>
                {(isAdmin || rem.ownerId === uid) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteDoc(doc(db, 'calendarReminders', rem.id));
                      } catch (error) {
                        handleFirestoreError(
                          error,
                          OperationType.DELETE,
                          `calendarReminders/${rem.id}`
                        );
                      }
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Nhắc nhở</th>
                  <th className="py-2.5 px-4 font-medium">Loại</th>
                  <th className="py-2.5 px-4 font-medium">Mô tả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rem) => (
                  <tr key={rem.id}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{rem.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{rem.channel}</td>
                    <td className="py-2.5 px-4 text-slate-500">{rem.subtitle || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  // --- VIEW 7: CẤU HÌNH -> THẺ (image_d54c7f4e.png) ---
  const renderTags = () => {
    const filtered = tags.filter(
      (t) => !searchQuery.trim() || t.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowTagModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Thẻ</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-600/60 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="w-8" />
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Event Tag</th>
                <th className="py-2.5 px-4 font-medium text-right">Màu sắc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={2} className="py-10 text-center text-xs text-slate-400">
                    Chưa có thẻ sự kiện nào. Nhấn &quot;Mới&quot; để thêm thẻ phân loại.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t.name}</td>
                    <td className="py-2.5 px-4 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`w-4 h-4 rounded-full inline-block ${
                            COLOR_MAP[t.color]?.dot || 'bg-[#714B67]'
                          }`}
                        />
                        {(isAdmin || t.ownerId === uid) && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteDoc(doc(db, 'calendarTags', t.id));
                              } catch (error) {
                                handleFirestoreError(
                                  error,
                                  OperationType.DELETE,
                                  `calendarTags/${t.id}`
                                );
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </span>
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

  // --- VIEW 8: CẤU HÌNH -> CÀI ĐẶT ---
  const renderSettings = () => (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cài đặt Lịch</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Quản lý đồng bộ lịch Google, vị trí làm việc, nhắc nhở và thẻ sự kiện
        </p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="font-semibold text-slate-900">Đồng bộ Google Calendar</p>
            <p className="text-xs text-slate-500">
              {calendars.filter((c) => c.googleSync).length} / {calendars.length} lịch đang bật đồng bộ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('config_calendars')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Quản lý Calendars
          </button>
        </div>
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="font-semibold text-slate-900">Vị trí làm việc (Work Locations)</p>
            <p className="text-xs text-slate-500">{workLocations.length} địa điểm đang cấu hình</p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('config_work_locations')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cấu hình
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold text-slate-900">Nhắc nhở & Thẻ sự kiện</p>
            <p className="text-xs text-slate-500">
              {reminders.length} quy tắc nhắc nhở · {tags.length} thẻ màu
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('config_reminders')}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Nhắc nhở
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('config_tags')}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Thẻ
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {activeTab === 'appointments' && renderAppointments()}
      {activeTab === 'reporting' && renderReporting()}
      {activeTab === 'config_calendars' && renderConfigCalendars()}
      {activeTab === 'config_work_locations' && renderWorkLocations()}
      {activeTab === 'config_reminders' && renderReminders()}
      {activeTab === 'config_tags' && renderTags()}
      {activeTab === 'config_settings' && renderSettings()}
      {(activeTab === 'calendar' || !activeTab) && renderMainCalendar()}

      {/* MODAL: Create / Edit Calendar Event */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingEvent ? 'Chi tiết cuộc họp' : 'Tạo cuộc họp mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Chủ đề cuộc họp *
                </label>
                <input
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="VD: Họp kế hoạch tuần"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ngày *</label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lịch</label>
                  <select
                    value={evCalId}
                    onChange={(e) => setEvCalId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="evAllDay"
                  type="checkbox"
                  checked={evAllDay}
                  onChange={(e) => setEvAllDay(e.target.checked)}
                />
                <label htmlFor="evAllDay" className="text-xs font-medium text-slate-700">
                  Cả ngày
                </label>
              </div>

              {!evAllDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Từ</label>
                    <select
                      value={evStartHour}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setEvStartHour(v);
                        if (evEndHour <= v) setEvEndHour(Math.min(24, v + 1));
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                    >
                      {HOURS_0_23.map((h) => (
                        <option key={h} value={h}>
                          {h}:00
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Đến</label>
                    <select
                      value={evEndHour}
                      onChange={(e) => setEvEndHour(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                    >
                      {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {h}:00
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vị trí làm việc
                  </label>
                  <select
                    value={evLocation}
                    onChange={(e) => setEvLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {workLocations.map((w) => (
                      <option key={w.id} value={w.name}>
                        {w.name}
                      </option>
                    ))}
                    <option value="Online">Online</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nhắc nhở
                  </label>
                  <select
                    value={evReminder}
                    onChange={(e) => setEvReminder(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Không nhắc</option>
                    {reminders.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Người tham gia
                </label>
                <input
                  value={evGuests}
                  onChange={(e) => setEvGuests(e.target.value)}
                  placeholder="VD: Nguyễn Thảo Vy, Lê Hoàng Nam"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingEvent && (isAdmin || editingEvent.ownerId === uid) ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(editingEvent)}
                    className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    Xóa cuộc họp
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEventModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={evSaving}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    {evSaving ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Calendar Source */}
      {showNewCalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo Calendar mới</h2>
              <button
                type="button"
                onClick={() => setShowNewCalModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCalendarSource} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tên lịch *</label>
                <input
                  required
                  value={calName}
                  onChange={(e) => setCalName(e.target.value)}
                  placeholder="VD: Lịch Kinh doanh"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quyền hiển thị</label>
                <select
                  value={calVisibility}
                  onChange={(e) => setCalVisibility(e.target.value as CalendarSource['visibility'])}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Public by default">Public by default</option>
                  <option value="Internal Users">Internal Users</option>
                  <option value="Private">Private</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Chia sẻ với</label>
                <input
                  value={calSharedWith}
                  onChange={(e) => setCalSharedWith(e.target.value)}
                  placeholder="Tùy chọn..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Màu</label>
                <div className="flex gap-2">
                  {Object.entries(COLOR_MAP).map(([key, val]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCalColor(key)}
                      className={`w-6 h-6 rounded-full ${val.dot} cursor-pointer ${
                        calColor === key ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCalModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create Appointment Type */}
      {showApptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo loại Lịch hẹn</h2>
              <button
                type="button"
                onClick={() => setShowApptModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAppointmentType} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên lịch hẹn *
                </label>
                <input
                  required
                  value={apptTitle}
                  onChange={(e) => setApptTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Thời lượng (phút)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={apptDuration}
                    onChange={(e) => setApptDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phí (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={apptPrice}
                    onChange={(e) => setApptPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Địa điểm</label>
                <input
                  value={apptLocation}
                  onChange={(e) => setApptLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={apptDesc}
                  onChange={(e) => setApptDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApptModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Tạo lịch hẹn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Book an Appointment */}
      {bookingApptTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Đặt lịch: {bookingApptTarget.title}
              </h2>
              <button
                type="button"
                onClick={() => setBookingApptTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBookAppointment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên khách / Người hẹn *
                </label>
                <input
                  required
                  value={abGuestName}
                  onChange={(e) => setAbGuestName(e.target.value)}
                  placeholder="VD: Trần Minh Khang"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={abGuestEmail}
                  onChange={(e) => setAbGuestEmail(e.target.value)}
                  placeholder="khach@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ngày</label>
                  <input
                    type="date"
                    required
                    value={abDate}
                    onChange={(e) => setAbDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Giờ</label>
                  <select
                    value={abHour}
                    onChange={(e) => setAbHour(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                  >
                    {HOURS_0_23.map((h) => (
                      <option key={h} value={h}>
                        {h}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={abStatus}
                    onChange={(e) => setAbStatus(e.target.value as AppointmentBooking['status'])}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="booked">Đã đặt</option>
                    <option value="checked_in">Đã check-in</option>
                    <option value="requested">Yêu cầu</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingApptTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Xác nhận
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Work Location */}
      {showLocModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Thêm Vị trí làm việc</h2>
              <button
                type="button"
                onClick={() => setShowLocModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!locName.trim()) return;
                const id = sanitizeId('loc');
                try {
                  await setDoc(doc(db, 'workLocations', id), {
                    name: locName.trim().slice(0, 80),
                    address: locAddress.trim().slice(0, 160),
                    scope: 'company',
                    ownerId: uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  setShowLocModal(false);
                  setLocName('');
                } catch (error) {
                  handleFirestoreError(error, OperationType.CREATE, `workLocations/${id}`);
                }
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên vị trí *
                </label>
                <input
                  required
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder="VD: Chi nhánh Hà Nội"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Địa chỉ làm việc
                </label>
                <input
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLocModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Reminder */}
      {showRemModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Thêm Nhắc nhở mới</h2>
              <button
                type="button"
                onClick={() => setShowRemModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!remName.trim()) return;
                const id = sanitizeId('rem');
                const subtitle =
                  remChannel === 'email'
                    ? 'Lịch: Lời nhắc'
                    : remChannel === 'sms'
                    ? 'Sự kiện trên lịch: Nhắc nhở'
                    : '';
                try {
                  await setDoc(doc(db, 'calendarReminders', id), {
                    name: remName.trim().slice(0, 80),
                    channel: remChannel,
                    subtitle,
                    minutesBefore: Math.max(1, Number(remMinutes) || 15),
                    scope: 'company',
                    ownerId: uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  setShowRemModal(false);
                  setRemName('');
                } catch (error) {
                  handleFirestoreError(error, OperationType.CREATE, `calendarReminders/${id}`);
                }
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên nhắc nhở *
                </label>
                <input
                  required
                  value={remName}
                  onChange={(e) => setRemName(e.target.value)}
                  placeholder="VD: Email - 6 giờ"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kênh</label>
                  <select
                    value={remChannel}
                    onChange={(e) => setRemChannel(e.target.value as CalendarReminder['channel'])}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="notification">Cảnh báo</option>
                    <option value="email">Email</option>
                    <option value="sms">Tin nhắn SMS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trước (phút)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={43200}
                    value={remMinutes}
                    onChange={(e) => setRemMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRemModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Tag */}
      {showTagModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Thêm Thẻ sự kiện</h2>
              <button
                type="button"
                onClick={() => setShowTagModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!tagName.trim()) return;
                const id = sanitizeId('tag');
                try {
                  await setDoc(doc(db, 'calendarTags', id), {
                    name: tagName.trim().slice(0, 60),
                    color: tagColor,
                    scope: 'company',
                    ownerId: uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  setShowTagModal(false);
                  setTagName('');
                } catch (error) {
                  handleFirestoreError(error, OperationType.CREATE, `calendarTags/${id}`);
                }
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Event Tag *
                </label>
                <input
                  required
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  placeholder="VD: Khách hàng VIP"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Màu sắc
                </label>
                <div className="flex gap-2">
                  {Object.entries(COLOR_MAP).map(([key, val]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTagColor(key)}
                      className={`w-6 h-6 rounded-full ${val.dot} cursor-pointer ${
                        tagColor === key ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTagModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Google Sync Overview */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Đồng bộ với Google Calendar
              </h2>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Quản lý trạng thái đồng bộ Google cho từng lịch bên dưới hoặc tải tệp chuẩn iCalendar (.ics) để nhập trực tiếp vào Google Calendar.
            </p>
            <div className="space-y-2">
              {calendars.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between px-3 py-2 border border-slate-200 rounded-lg text-xs"
                >
                  <span className="font-semibold text-slate-900">{c.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleGoogleSync(c)}
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                      c.googleSync ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                        c.googleSync ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleExportIcs}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Xuất file .ics
              </button>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
