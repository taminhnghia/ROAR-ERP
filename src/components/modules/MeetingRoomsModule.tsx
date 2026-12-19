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
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  ChevronDown,
  Clock,
  GanttChart,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  Maximize2,
  Minimize2,
  MoreVertical,
  Plus,
  Search,
  Tablet,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { MeetingRoom, RoomBooking } from '../../types/erp';
import { sanitizeId, todayISO } from '../../utils/format';

interface MeetingRoomsModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  rooms: MeetingRoom[];
  bookings: RoomBooking[];
}

type BookingViewMode = 'gantt' | 'calendar' | 'list' | 'kanban';
type RoomViewMode = 'kanban' | 'list';
type Granularity = 'day' | 'week' | 'month';

const ROOM_COLOR_OPTIONS = [
  { id: 'plum', label: 'Tím Odoo', bg: 'bg-[#714B67]', soft: 'bg-[#714B67]/12 text-[#714B67] border-[#714B67]/30' },
  { id: 'teal', label: 'Xanh ngọc', bg: 'bg-teal-600', soft: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'indigo', label: 'Chàm', bg: 'bg-indigo-600', soft: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'amber', label: 'Hổ phách', bg: 'bg-amber-600', soft: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'emerald', label: 'Ngọc lục bảo', bg: 'bg-emerald-600', soft: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
];

const HOURS_DAY1 = Array.from({ length: 16 }, (_, i) => i + 8); // 8..23
const HOURS_DAY2 = Array.from({ length: 16 }, (_, i) => i); // 0..15

function addDaysISO(baseIso: string, offset: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + offset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatVietnameseDayHeader(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ];
  return `${weekdays[dt.getDay()]}, ${dt.getDate()} tháng ${dt.getMonth() + 1}, ${dt.getFullYear()}`;
}

function formatShortDateVN(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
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
    <path
      d="M35.5 40C37.5 43.2 47.5 43.2 49.5 40"
      stroke="#64748B"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <rect x="29" y="50" width="27" height="3.5" rx="1.75" fill="#E2E8F0" />
    <rect x="29" y="57" width="22" height="3.5" rx="1.75" fill="#E2E8F0" />
    <path d="M18 11L21 17M13 18L19 20M25 9L25 14" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const MeetingRoomsModule: React.FC<MeetingRoomsModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  rooms,
  bookings,
}) => {
  // Booking / Gantt view states
  const [bookingView, setBookingView] = useState<BookingViewMode>('gantt');
  const [roomView, setRoomView] = useState<RoomViewMode>('kanban');
  const [anchorDate, setAnchorDate] = useState<string>(todayISO());
  const [granularity, setGranularity] = useState<Granularity>('day');
  const [granularityOpen, setGranularityOpen] = useState(false);
  const [expandedTimeline, setExpandedTimeline] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [groupByRoomChip, setGroupByRoomChip] = useState(true);
  const [roomStatusFacet, setRoomStatusFacet] = useState<'all' | 'available' | 'busy'>('all');
  const [showDotsMenu, setShowDotsMenu] = useState(false);

  // Room Modal
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<MeetingRoom | null>(null);
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomLocation, setRoomLocation] = useState('');
  const [roomCapacity, setRoomCapacity] = useState(10);
  const [roomAmenities, setRoomAmenities] = useState('TV 65", Camera hội nghị, Bảng trắng');
  const [roomColor, setRoomColor] = useState('plum');
  const [roomSaving, setRoomSaving] = useState(false);

  // Booking Modal
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [editingBooking, setEditingBooking] = useState<RoomBooking | null>(null);
  const [bkTitle, setBkTitle] = useState('');
  const [bkRoomId, setBkRoomId] = useState('');
  const [bkDate, setBkDate] = useState(todayISO());
  const [bkStartHour, setBkStartHour] = useState(9);
  const [bkEndHour, setBkEndHour] = useState(10);
  const [bkAttendees, setBkAttendees] = useState(6);
  const [bkNotes, setBkNotes] = useState('');
  const [bkError, setBkError] = useState<string | null>(null);
  const [bkSaving, setBkSaving] = useState(false);

  // Tablet Kiosk View
  const [kioskRoom, setKioskRoom] = useState<MeetingRoom | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  useEffect(() => {
    if (!kioskRoom) return;
    const id = setInterval(() => setNowClock(new Date()), 15000);
    return () => clearInterval(id);
  }, [kioskRoom]);

  const currentHour = new Date().getHours();
  const todayStr = todayISO();
  const day1Iso = anchorDate;
  const day2Iso = addDaysISO(anchorDate, 1);

  const openCreateRoomModal = (room?: MeetingRoom) => {
    if (room) {
      setEditingRoom(room);
      setRoomName(room.name);
      setRoomCode(room.code);
      setRoomLocation(room.location);
      setRoomCapacity(room.capacity);
      setRoomAmenities(room.amenities);
      setRoomColor(room.color || 'plum');
    } else {
      setEditingRoom(null);
      const nextIdx = rooms.length + 1;
      setRoomName('');
      setRoomCode(`PH-${String(nextIdx).padStart(2, '0')}`);
      setRoomLocation('Tầng 3 - Khu Văn phòng');
      setRoomCapacity(10);
      setRoomAmenities('Màn hình trình chiếu, Micro đa hướng, Bảng kính');
      setRoomColor(ROOM_COLOR_OPTIONS[(nextIdx - 1) % ROOM_COLOR_OPTIONS.length].id);
    }
    setShowRoomModal(true);
  };

  const openBookingModal = (preset?: {
    roomId?: string;
    date?: string;
    startHour?: number;
    booking?: RoomBooking;
  }) => {
    setBkError(null);
    if (preset?.booking) {
      const b = preset.booking;
      setEditingBooking(b);
      setBkTitle(b.title);
      setBkRoomId(b.roomId);
      setBkDate(b.date);
      setBkStartHour(b.startHour);
      setBkEndHour(b.endHour);
      setBkAttendees(b.attendeesCount);
      setBkNotes(b.notes);
    } else {
      setEditingBooking(null);
      setBkTitle('');
      setBkRoomId(preset?.roomId || rooms[0]?.id || '');
      setBkDate(preset?.date || anchorDate);
      const st = preset?.startHour ?? 9;
      setBkStartHour(st);
      setBkEndHour(Math.min(24, st + 1));
      setBkAttendees(6);
      setBkNotes('');
    }
    setShowBookingModal(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || !roomCode.trim() || roomSaving) return;
    setRoomSaving(true);
    try {
      if (editingRoom) {
        await updateDoc(doc(db, 'meetingRooms', editingRoom.id), {
          name: roomName.trim().slice(0, 100),
          code: roomCode.trim().slice(0, 40),
          location: roomLocation.trim().slice(0, 100),
          capacity: Math.max(1, Math.min(1000, Number(roomCapacity) || 1)),
          amenities: roomAmenities.trim().slice(0, 200),
          color: roomColor,
          updatedAt: serverTimestamp(),
        });
      } else {
        const roomId = sanitizeId('room');
        await setDoc(doc(db, 'meetingRooms', roomId), {
          name: roomName.trim().slice(0, 100),
          code: roomCode.trim().slice(0, 40),
          location: roomLocation.trim().slice(0, 100),
          capacity: Math.max(1, Math.min(1000, Number(roomCapacity) || 1)),
          amenities: roomAmenities.trim().slice(0, 200),
          color: roomColor,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowRoomModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingRoom ? OperationType.UPDATE : OperationType.CREATE,
        editingRoom ? `meetingRooms/${editingRoom.id}` : 'meetingRooms'
      );
    } finally {
      setRoomSaving(false);
    }
  };

  const handleDeleteRoom = async (room: MeetingRoom) => {
    try {
      await deleteDoc(doc(db, 'meetingRooms', room.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `meetingRooms/${room.id}`);
    }
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBkError(null);
    const selectedRoom = rooms.find((r) => r.id === bkRoomId);
    if (!selectedRoom) {
      setBkError('Vui lòng chọn một phòng họp hợp lệ.');
      return;
    }
    if (!bkTitle.trim()) {
      setBkError('Vui lòng nhập tiêu đề cuộc họp.');
      return;
    }
    const startH = Number(bkStartHour);
    const endH = Number(bkEndHour);
    if (endH <= startH || startH < 0 || endH > 24) {
      setBkError('Giờ kết thúc phải lớn hơn giờ bắt đầu (trong khoảng 0h - 24h).');
      return;
    }

    // Check overlap with confirmed bookings in the same room & date
    const conflict = bookings.find(
      (b) =>
        b.id !== editingBooking?.id &&
        b.status === 'confirmed' &&
        b.roomId === selectedRoom.id &&
        b.date === bkDate &&
        startH < b.endHour &&
        endH > b.startHour
    );
    if (conflict) {
      setBkError(
        `Trùng lịch với "${conflict.title}" (${conflict.startHour}:00 - ${conflict.endHour}:00).`
      );
      return;
    }

    setBkSaving(true);
    try {
      if (editingBooking) {
        await updateDoc(doc(db, 'roomBookings', editingBooking.id), {
          title: bkTitle.trim().slice(0, 120),
          roomId: selectedRoom.id,
          roomName: selectedRoom.name.slice(0, 100),
          date: bkDate,
          startHour: startH,
          endHour: endH,
          attendeesCount: Math.max(1, Math.min(1000, Number(bkAttendees) || 1)),
          notes: bkNotes.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } else {
        const bookingId = sanitizeId('bk');
        await setDoc(doc(db, 'roomBookings', bookingId), {
          title: bkTitle.trim().slice(0, 120),
          roomId: selectedRoom.id,
          roomName: selectedRoom.name.slice(0, 100),
          organizerName: (userDisplayName || 'Thành viên').slice(0, 100),
          date: bkDate,
          startHour: startH,
          endHour: endH,
          attendeesCount: Math.max(1, Math.min(1000, Number(bkAttendees) || 1)),
          notes: bkNotes.trim().slice(0, 300),
          status: 'confirmed',
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setShowBookingModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingBooking ? OperationType.UPDATE : OperationType.CREATE,
        editingBooking ? `roomBookings/${editingBooking.id}` : 'roomBookings'
      );
    } finally {
      setBkSaving(false);
    }
  };

  const handleCancelBooking = async (booking: RoomBooking) => {
    try {
      await updateDoc(doc(db, 'roomBookings', booking.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setShowBookingModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `roomBookings/${booking.id}`);
    }
  };

  const handleSeedSampleRooms = async () => {
    setShowDotsMenu(false);
    try {
      const batch = writeBatch(db);
      const r1Id = sanitizeId('room_mars');
      const r2Id = sanitizeId('room_jupiter');
      const r3Id = sanitizeId('room_board');

      batch.set(doc(db, 'meetingRooms', r1Id), {
        name: 'Phòng họp Sao Hỏa',
        code: 'PH-01',
        location: 'Tầng 3 - Khu A',
        capacity: 12,
        amenities: 'TV 75", Logitech Rally, Bảng kính',
        color: 'plum',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'meetingRooms', r2Id), {
        name: 'Phòng họp Sao Mộc',
        code: 'PH-02',
        location: 'Tầng 3 - Khu B',
        capacity: 8,
        amenities: 'Màn hình 55", Micro hội nghị',
        color: 'teal',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'meetingRooms', r3Id), {
        name: 'Phòng Hội đồng (Boardroom)',
        code: 'PH-03',
        location: 'Tầng 5 - Executive',
        capacity: 24,
        amenities: 'Máy chiếu 4K, Hệ thống âm thanh Bose',
        color: 'indigo',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const bookingsBatch = writeBatch(db);
      const b1Id = sanitizeId('bk_sync');
      const b2Id = sanitizeId('bk_sales');
      bookingsBatch.set(doc(db, 'roomBookings', b1Id), {
        title: 'Họp giao ban Kinh doanh & Kho',
        roomId: r1Id,
        roomName: 'Phòng họp Sao Hỏa',
        organizerName: (userDisplayName || 'Quản trị viên').slice(0, 100),
        date: todayStr,
        startHour: 9,
        endHour: 11,
        attendeesCount: 8,
        notes: 'Rà soát tồn kho và kế hoạch giao hàng tuần.',
        status: 'confirmed',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      bookingsBatch.set(doc(db, 'roomBookings', b2Id), {
        title: 'Review thiết kế & Sprint Planning',
        roomId: r2Id,
        roomName: 'Phòng họp Sao Mộc',
        organizerName: (userDisplayName || 'Quản trị viên').slice(0, 100),
        date: todayStr,
        startHour: 14,
        endHour: 16,
        attendeesCount: 6,
        notes: 'Chốt tiến độ phát triển phân hệ ERP.',
        status: 'confirmed',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await bookingsBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meetingRooms');
    }
  };

  // Computed room live status ("Bận" vs "Có hàng")
  const getRoomLiveStatus = (roomId: string) => {
    const activeNow = bookings.find(
      (b) =>
        b.status === 'confirmed' &&
        b.roomId === roomId &&
        b.date === todayStr &&
        currentHour >= b.startHour &&
        currentHour < b.endHour
    );
    if (activeNow) {
      return {
        busy: true,
        label: `Bận Cho đến ${activeNow.endHour}:00 · ${formatShortDateVN(activeNow.date)}`,
        booking: activeNow,
      };
    }
    const nextBooking = bookings
      .filter((b) => b.status === 'confirmed' && b.roomId === roomId && b.date >= todayStr)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour)[0];
    if (nextBooking) {
      return {
        busy: false,
        label: `Có hàng Cho đến ${nextBooking.startHour}:00 · ${formatShortDateVN(nextBooking.date)}`,
        booking: nextBooking,
      };
    }
    return {
      busy: false,
      label: `Có hàng · Sẵn sàng đặt lịch`,
      booking: null,
    };
  };

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      if (q) {
        const match =
          r.name.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (roomStatusFacet !== 'all') {
        const st = getRoomLiveStatus(r.id);
        if (roomStatusFacet === 'busy' && !st.busy) return false;
        if (roomStatusFacet === 'available' && st.busy) return false;
      }
      return true;
    });
  }, [rooms, bookings, searchQuery, roomStatusFacet, todayStr, currentHour]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          b.roomName.toLowerCase().includes(q) ||
          b.organizerName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour);
  }, [bookings, searchQuery]);

  const shiftAnchorDate = (dir: -1 | 1) => {
    const delta = granularity === 'day' ? 1 : granularity === 'week' ? 7 : 30;
    setAnchorDate((prev) => addDaysISO(prev, dir * delta));
  };

  const renderRoomBadgeColor = (colorId: string) => {
    return ROOM_COLOR_OPTIONS.find((c) => c.id === colorId) || ROOM_COLOR_OPTIONS[0];
  };

  // --- VIEW 1: ĐẶT TRƯỚC (BOOKINGS) ---
  const renderBookingsTab = () => {
    const activeBookingsCount = filteredBookings.filter((b) => b.status === 'confirmed').length;
    const showEmptyState = rooms.length === 0 || (activeBookingsCount === 0 && bookingView === 'gantt');

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {/* Toolbar matching Image 1 */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (rooms.length === 0) {
                  openCreateRoomModal();
                } else {
                  openBookingModal();
                }
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900 whitespace-nowrap">
              Đặt trước
            </h1>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDotsMenu((p) => !p)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                title="Tác vụ phòng họp"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {showDotsMenu && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowDotsMenu(false)}
                  />
                  <div className="absolute left-0 mt-1 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDotsMenu(false);
                        openCreateRoomModal();
                      }}
                      className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Tạo phòng họp mới
                    </button>
                    {rooms.length === 0 && (
                      <button
                        type="button"
                        onClick={handleSeedSampleRooms}
                        className="w-full text-left px-3.5 py-2 text-[#714B67] font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        Khởi tạo 3 phòng & lịch mẫu
                      </button>
                    )}
                    {rooms.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowDotsMenu(false);
                          setKioskRoom(rooms[0]);
                        }}
                        className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Mở màn hình Máy tính bảng
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Search bar with Phòng × chip */}
          <div className="flex-1 max-w-xl w-full flex items-center gap-2 px-3 py-1 border border-teal-600/60 rounded-full bg-white">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            {groupByRoomChip && (
              <span className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 bg-teal-50 border border-teal-200 rounded-md text-xs font-medium text-slate-800 shrink-0">
                <Layers className="w-3.5 h-3.5 text-teal-700" />
                <span>Phòng</span>
                <button
                  type="button"
                  onClick={() => setGroupByRoomChip(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Bỏ nhóm theo phòng"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm..."
              className="flex-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            {!groupByRoomChip && (
              <button
                type="button"
                onClick={() => setGroupByRoomChip(true)}
                className="text-[11px] font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Nhóm Phòng
              </button>
            )}
          </div>

          {/* 4 View Switchers matching Image 1 */}
          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end lg:self-auto shrink-0">
            {[
              { id: 'gantt', icon: GanttChart, label: 'Dòng thời gian' },
              { id: 'calendar', icon: CalendarIcon, label: 'Lịch' },
              { id: 'list', icon: List, label: 'Danh sách' },
              { id: 'kanban', icon: LayoutGrid, label: 'Thẻ Kanban' },
            ].map((v) => {
              const Icon = v.icon;
              const active = bookingView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setBookingView(v.id as BookingViewMode)}
                  title={v.label}
                  className={`p-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-slate-200/80 text-slate-900'
                      : 'bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Date controls bar for Gantt & Calendar */}
        {(bookingView === 'gantt' || bookingView === 'calendar') && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-white">
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => shiftAnchorDate(-1)}
                className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
                title="Trước"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftAnchorDate(1)}
                className="px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title="Sau"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setGranularityOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {granularity === 'day'
                    ? 'Ngày'
                    : granularity === 'week'
                    ? 'Tuần'
                    : 'Tháng'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>
              {granularityOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setGranularityOpen(false)}
                  />
                  <div className="absolute left-0 mt-1 w-28 bg-white border border-slate-200 rounded-lg shadow-lg z-40 py-1 text-xs">
                    {[
                      { id: 'day', label: 'Ngày' },
                      { id: 'week', label: 'Tuần' },
                      { id: 'month', label: 'Tháng' },
                    ].map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGranularity(g.id as Granularity);
                          setGranularityOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer ${
                          granularity === g.id ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAnchorDate(todayISO())}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Hôm nay
            </button>

            <button
              type="button"
              onClick={() => setExpandedTimeline((p) => !p)}
              className="p-1.5 text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              title="Mở rộng khung thời gian"
            >
              {expandedTimeline ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            <span className="ml-auto text-xs text-slate-500 font-mono tabular-nums hidden sm:inline">
              {formatShortDateVN(day1Iso)} — {formatShortDateVN(day2Iso)}
            </span>
          </div>
        )}

        {/* GANTT TIMELINE VIEW */}
        {bookingView === 'gantt' && (
          <div className="flex-1 flex flex-col overflow-x-auto">
            <div className={expandedTimeline ? 'min-w-[1320px]' : 'min-w-[1100px]'}>
              {/* Two-Day Hourly Header matching Image 1 */}
              <div className="grid grid-cols-[180px_repeat(32,minmax(28px,1fr))] border-b border-slate-200 bg-white">
                <div className="row-span-2 flex items-center justify-center border-r border-slate-200 px-3 py-2 text-xs font-bold text-slate-800">
                  Đặt trước
                </div>
                <div className="col-span-16 border-r border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 border-b">
                  {formatVietnameseDayHeader(day1Iso)}
                </div>
                <div className="col-span-16 px-3 py-1.5 text-xs font-medium text-slate-700 border-b">
                  {formatVietnameseDayHeader(day2Iso)}
                </div>

                {HOURS_DAY1.map((h) => {
                  const isNowSlot = day1Iso === todayStr && h === currentHour;
                  return (
                    <div
                      key={`d1_${h}`}
                      className={`py-1.5 text-center text-[11px] font-mono tabular-nums border-r border-slate-100 ${
                        isNowSlot
                          ? 'bg-amber-50 text-amber-800 font-bold border-t-2 border-t-amber-400'
                          : 'text-slate-600'
                      }`}
                    >
                      {h}
                    </div>
                  );
                })}
                {HOURS_DAY2.map((h) => {
                  const isNowSlot = day2Iso === todayStr && h === currentHour;
                  return (
                    <div
                      key={`d2_${h}`}
                      className={`py-1.5 text-center text-[11px] font-mono tabular-nums border-r border-slate-100 ${
                        isNowSlot
                          ? 'bg-amber-50 text-amber-800 font-bold border-t-2 border-t-amber-400'
                          : 'text-slate-600'
                      }`}
                    >
                      {h}
                    </div>
                  );
                })}
              </div>

              {/* Room Rows when rooms exist */}
              {rooms.length > 0 &&
                (groupByRoomChip ? rooms : rooms.slice(0, 1)).map((room) => {
                  const colorMeta = renderRoomBadgeColor(room.color);
                  const day1Bookings = filteredBookings.filter(
                    (b) =>
                      b.status === 'confirmed' &&
                      (groupByRoomChip ? b.roomId === room.id : true) &&
                      b.date === day1Iso
                  );
                  const day2Bookings = filteredBookings.filter(
                    (b) =>
                      b.status === 'confirmed' &&
                      (groupByRoomChip ? b.roomId === room.id : true) &&
                      b.date === day2Iso
                  );

                  return (
                    <div
                      key={room.id}
                      className="grid grid-cols-[180px_repeat(32,minmax(28px,1fr))] border-b border-slate-200 relative min-h-[54px] group"
                    >
                      {/* Room label */}
                      <div className="border-r border-slate-200 px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/40">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {groupByRoomChip ? room.name : 'Tất cả phòng'}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {groupByRoomChip
                              ? `${room.code} · ${room.capacity} chỗ`
                              : `${rooms.length} phòng họp`}
                          </p>
                        </div>
                        {groupByRoomChip && (
                          <button
                            type="button"
                            onClick={() => setKioskRoom(room)}
                            title="Mở chế độ Máy tính bảng"
                            className="p-1 text-slate-400 hover:text-[#714B67] cursor-pointer shrink-0"
                          >
                            <Tablet className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Day 1 hour slots */}
                      {HOURS_DAY1.map((h) => {
                        const isNowSlot = day1Iso === todayStr && h === currentHour;
                        return (
                          <button
                            key={`cell_d1_${room.id}_${h}`}
                            type="button"
                            onClick={() =>
                              openBookingModal({
                                roomId: room.id,
                                date: day1Iso,
                                startHour: h,
                              })
                            }
                            title={`Đặt ${room.name} lúc ${h}:00 (${formatShortDateVN(day1Iso)})`}
                            className={`border-r border-slate-100 hover:bg-[#714B67]/8 transition-colors cursor-pointer ${
                              isNowSlot ? 'bg-amber-50/50' : ''
                            }`}
                          />
                        );
                      })}

                      {/* Day 2 hour slots */}
                      {HOURS_DAY2.map((h) => {
                        const isNowSlot = day2Iso === todayStr && h === currentHour;
                        return (
                          <button
                            key={`cell_d2_${room.id}_${h}`}
                            type="button"
                            onClick={() =>
                              openBookingModal({
                                roomId: room.id,
                                date: day2Iso,
                                startHour: h,
                              })
                            }
                            title={`Đặt ${room.name} lúc ${h}:00 (${formatShortDateVN(day2Iso)})`}
                            className={`border-r border-slate-100 hover:bg-[#714B67]/8 transition-colors cursor-pointer ${
                              isNowSlot ? 'bg-amber-50/50' : ''
                            }`}
                          />
                        );
                      })}

                      {/* Booking overlay bars for Day 1 (hours 8..23 -> cols 0..15) */}
                      {day1Bookings.map((bk) => {
                        const clampedStart = Math.max(8, bk.startHour);
                        const clampedEnd = Math.min(24, bk.endHour);
                        if (clampedEnd <= 8 || clampedStart >= 24) return null;
                        const startIdx = clampedStart - 8;
                        const span = Math.max(1, clampedEnd - clampedStart);
                        return (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => openBookingModal({ booking: bk })}
                            style={{
                              left: `calc(180px + ((100% - 180px) * ${startIdx} / 32))`,
                              width: `calc((100% - 180px) * ${span} / 32 - 4px)`,
                            }}
                            className={`absolute top-1.5 bottom-1.5 ml-0.5 px-2 rounded-md border text-left overflow-hidden cursor-pointer shadow-xs transition-transform hover:scale-[1.01] ${colorMeta.soft}`}
                          >
                            <p className="text-[11px] font-bold truncate">{bk.title}</p>
                            <p className="text-[10px] opacity-80 truncate font-mono tabular-nums">
                              {bk.startHour}:00–{bk.endHour}:00 · {bk.organizerName}
                            </p>
                          </button>
                        );
                      })}

                      {/* Booking overlay bars for Day 2 (hours 0..15 -> cols 16..31) */}
                      {day2Bookings.map((bk) => {
                        const clampedStart = Math.max(0, bk.startHour);
                        const clampedEnd = Math.min(16, bk.endHour);
                        if (clampedEnd <= 0 || clampedStart >= 16) return null;
                        const startIdx = 16 + clampedStart;
                        const span = Math.max(1, clampedEnd - clampedStart);
                        return (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => openBookingModal({ booking: bk })}
                            style={{
                              left: `calc(180px + ((100% - 180px) * ${startIdx} / 32))`,
                              width: `calc((100% - 180px) * ${span} / 32 - 4px)`,
                            }}
                            className={`absolute top-1.5 bottom-1.5 ml-0.5 px-2 rounded-md border text-left overflow-hidden cursor-pointer shadow-xs transition-transform hover:scale-[1.01] ${colorMeta.soft}`}
                          >
                            <p className="text-[11px] font-bold truncate">{bk.title}</p>
                            <p className="text-[10px] opacity-80 truncate font-mono tabular-nums">
                              {bk.startHour}:00–{bk.endHour}:00 · {bk.organizerName}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
            </div>

            {/* Empty / Call-to-action area matching Image 1 */}
            {showEmptyState && (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center space-y-3">
                <SmilingDocIllustration />
                <h2 className="text-base font-bold text-slate-900">
                  Không tìm thấy đặt lịch nào. Hãy lên lịch!
                </h2>
                <p className="text-xs text-slate-600 max-w-md">
                  Khiến việc chia sẻ phòng họp trở nên dễ dàng bằng cách tập trung tất cả cuộc họp trong Ứng dụng này
                </p>
                <div className="flex items-center gap-2.5 pt-1">
                  {rooms.length === 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openCreateRoomModal()}
                        className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                      >
                        Tạo một phòng
                      </button>
                      <button
                        type="button"
                        onClick={handleSeedSampleRooms}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                      >
                        Tạo dữ liệu mẫu
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openBookingModal({ date: day1Iso })}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                    >
                      Đặt lịch họp đầu tiên
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CALENDAR VIEW */}
        {bookingView === 'calendar' && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[day1Iso, day2Iso].map((dIso) => {
                const dayList = filteredBookings.filter(
                  (b) => b.date === dIso && b.status === 'confirmed'
                );
                return (
                  <div key={dIso} className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        {formatVietnameseDayHeader(dIso)}
                      </span>
                      {rooms.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openBookingModal({ date: dIso })}
                          className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
                        >
                          + Đặt lịch
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {dayList.length === 0 ? (
                        <p className="py-10 text-center text-xs text-slate-400">
                          Không có lịch họp trong ngày này.
                        </p>
                      ) : (
                        dayList.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => openBookingModal({ booking: b })}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {b.title}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {b.roomName} · {b.organizerName} · {b.attendeesCount} người
                              </p>
                            </div>
                            <span className="text-xs font-mono tabular-nums font-semibold text-[#714B67] shrink-0">
                              {b.startHour}:00 - {b.endHour}:00
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LIST VIEW */}
        {bookingView === 'list' && (
          <div className="p-5 sm:p-6">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Cuộc họp</th>
                    <th className="py-2.5 px-4 font-medium">Phòng</th>
                    <th className="py-2.5 px-4 font-medium">Ngày</th>
                    <th className="py-2.5 px-4 font-medium">Khung giờ</th>
                    <th className="py-2.5 px-4 font-medium">Người đặt</th>
                    <th className="py-2.5 px-4 font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBookings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                        Chưa có đặt lịch phòng họp nào.
                      </td>
                    </tr>
                  ) : (
                    filteredBookings.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() => openBookingModal({ booking: b })}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{b.title}</td>
                        <td className="py-2.5 px-4 text-slate-700">{b.roomName}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                          {formatShortDateVN(b.date)}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                          {b.startHour}:00 – {b.endHour}:00
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{b.organizerName}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-xs font-medium ${
                              b.status === 'confirmed' ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {b.status === 'confirmed' ? 'Đã xác nhận' : 'Đã hủy'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* KANBAN VIEW */}
        {bookingView === 'kanban' && (
          <div className="p-5 sm:p-6">
            {filteredBookings.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Chưa có lịch đặt phòng nào.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredBookings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => openBookingModal({ booking: b })}
                    className="text-left border border-slate-200 rounded-xl p-4 hover:border-slate-300 bg-white space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#714B67]">{b.roomName}</span>
                      <span
                        className={`text-[11px] font-medium ${
                          b.status === 'confirmed' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {b.status === 'confirmed' ? 'Đã xác nhận' : 'Đã hủy'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 truncate">{b.title}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatShortDateVN(b.date)} · {b.startHour}:00 – {b.endHour}:00 · {b.attendeesCount} người
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // --- VIEW 2: PHÒNG (ROOMS DIRECTORY - Image 2) ---
  const renderRoomsTab = () => {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        {/* Toolbar matching Image 2 */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openCreateRoomModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer whitespace-nowrap"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900 whitespace-nowrap">
              Phòng
            </h1>
            <button
              type="button"
              onClick={handleSeedSampleRooms}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              title="Tạo phòng mẫu nhanh"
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
              onClick={() => setRoomView('kanban')}
              title="Dạng thẻ Kanban"
              className={`p-2 cursor-pointer ${
                roomView === 'kanban' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRoomView('list')}
              title="Dạng danh sách"
              className={`p-2 cursor-pointer ${
                roomView === 'list' ? 'bg-slate-200/80 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body with left facet rail matching Image 2 */}
        <div className="flex-1 flex">
          <aside className="w-36 sm:w-44 border-r border-slate-200 p-3 space-y-1 bg-slate-50/40 shrink-0 hidden md:block">
            <p className="px-2 py-1 text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Bộ lọc phòng</span>
            </p>
            {[
              { id: 'all', label: 'Tất cả', count: rooms.length },
              {
                id: 'available',
                label: 'Có hàng',
                count: rooms.filter((r) => !getRoomLiveStatus(r.id).busy).length,
              },
              {
                id: 'busy',
                label: 'Đang bận',
                count: rooms.filter((r) => getRoomLiveStatus(r.id).busy).length,
              },
            ].map((facet) => (
              <button
                key={facet.id}
                type="button"
                onClick={() => setRoomStatusFacet(facet.id as typeof roomStatusFacet)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  roomStatusFacet === facet.id
                    ? 'bg-[#714B67]/10 text-[#714B67]'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{facet.label}</span>
                <span className="font-mono tabular-nums text-[11px]">{facet.count}</span>
              </button>
            ))}
          </aside>

          <main className="flex-1 p-5 sm:p-6">
            {rooms.length === 0 ? (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center space-y-3 py-12">
                <SmilingDocIllustration />
                <h2 className="text-base font-bold text-slate-900">Tạo phòng</h2>
                <p className="text-xs text-slate-600 max-w-md">
                  Sau đó, có thể đặt lịch chúng cho các cuộc họp từ Máy tính bảng hoặc back-end.
                </p>
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openCreateRoomModal()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                  >
                    Tạo phòng
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedSampleRooms}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                  >
                    Tạo phòng mẫu
                  </button>
                </div>
              </div>
            ) : roomView === 'kanban' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredRooms.map((room) => {
                  const status = getRoomLiveStatus(room.id);
                  const canManage = isAdmin || room.ownerId === uid;
                  return (
                    <div
                      key={room.id}
                      className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-slate-500">
                              {room.code}
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 truncate mt-0.5">
                              {room.name}
                            </h3>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRoom(room)}
                              title="Xóa phòng"
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div
                          className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                            status.busy
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {status.label}
                        </div>

                        <div className="text-xs text-slate-500 space-y-1 pt-1">
                          <p className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono tabular-nums">
                              Sức chứa: {room.capacity} người
                            </span>
                          </p>
                          {room.location && (
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{room.location}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            openBookingModal({ roomId: room.id, date: todayStr });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Đặt lịch</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setKioskRoom(room)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                        >
                          <Tablet className="w-3.5 h-3.5" />
                          <span>Máy tính bảng</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Mã phòng</th>
                      <th className="py-2.5 px-4 font-medium">Tên phòng</th>
                      <th className="py-2.5 px-4 font-medium">Vị trí</th>
                      <th className="py-2.5 px-4 font-medium text-right">Sức chứa</th>
                      <th className="py-2.5 px-4 font-medium">Trạng thái hiện tại</th>
                      <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRooms.map((room) => {
                      const st = getRoomLiveStatus(room.id);
                      return (
                        <tr key={room.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono text-slate-600">{room.code}</td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{room.name}</td>
                          <td className="py-2.5 px-4 text-slate-600">{room.location || '—'}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                            {room.capacity}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`text-xs font-medium ${
                                st.busy ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => openBookingModal({ roomId: room.id, date: todayStr })}
                              className="text-xs font-semibold text-[#714B67] hover:underline cursor-pointer"
                            >
                              Đặt lịch
                            </button>
                            <button
                              type="button"
                              onClick={() => setKioskRoom(room)}
                              className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                            >
                              Tablet
                            </button>
                            {(isAdmin || room.ownerId === uid) && (
                              <button
                                type="button"
                                onClick={() => openCreateRoomModal(room)}
                                className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                              >
                                Sửa
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </main>
        </div>
      </div>
    );
  };

  return (
    <>
      {activeTab === 'rooms' ? renderRoomsTab() : renderBookingsTab()}

      {/* MODAL: Create / Edit Meeting Room */}
      {showRoomModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingRoom ? 'Cập nhật phòng họp' : 'Tạo phòng họp mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowRoomModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRoom} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã phòng *
                  </label>
                  <input
                    required
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="PH-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên phòng họp *
                  </label>
                  <input
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="VD: Phòng họp Sao Hỏa"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vị trí / Tầng
                  </label>
                  <input
                    value={roomLocation}
                    onChange={(e) => setRoomLocation(e.target.value)}
                    placeholder="Tầng 3 - Khu A"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sức chứa (người) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={roomCapacity}
                    onChange={(e) => setRoomCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Trang thiết bị
                </label>
                <input
                  value={roomAmenities}
                  onChange={(e) => setRoomAmenities(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Màu hiển thị trên lịch
                </label>
                <div className="flex items-center gap-2">
                  {ROOM_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setRoomColor(c.id)}
                      className={`w-7 h-7 rounded-lg ${c.bg} cursor-pointer transition-transform ${
                        roomColor === c.id ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'opacity-75'
                      }`}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRoomModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={roomSaving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {roomSaving ? 'Đang lưu...' : 'Lưu phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create / Edit Room Booking */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingBooking ? 'Chi tiết đặt phòng họp' : 'Đặt lịch phòng họp'}
              </h2>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bkError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {bkError}
              </div>
            )}

            <form onSubmit={handleSaveBooking} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Chủ đề cuộc họp *
                </label>
                <input
                  required
                  value={bkTitle}
                  onChange={(e) => setBkTitle(e.target.value)}
                  placeholder="VD: Họp giao ban đầu tuần"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phòng họp *
                  </label>
                  <select
                    required
                    value={bkRoomId}
                    onChange={(e) => setBkRoomId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.capacity} chỗ)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày họp *
                  </label>
                  <input
                    type="date"
                    required
                    value={bkDate}
                    onChange={(e) => setBkDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Từ giờ
                  </label>
                  <select
                    value={bkStartHour}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBkStartHour(val);
                      if (bkEndHour <= val) setBkEndHour(Math.min(24, val + 1));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Đến giờ
                  </label>
                  <select
                    value={bkEndHour}
                    onChange={(e) => setBkEndHour(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số người
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={bkAttendees}
                    onChange={(e) => setBkAttendees(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú / Yêu cầu chuẩn bị
                </label>
                <textarea
                  rows={2}
                  value={bkNotes}
                  onChange={(e) => setBkNotes(e.target.value)}
                  placeholder="Chuẩn bị máy chiếu, nước uống..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {editingBooking && editingBooking.status === 'confirmed' ? (
                  <button
                    type="button"
                    onClick={() => handleCancelBooking(editingBooking)}
                    className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    Hủy lịch họp
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBookingModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={bkSaving}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    {bkSaving ? 'Đang lưu...' : 'Xác nhận đặt phòng'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TABLET KIOSK DISPLAY OVERLAY ("Máy tính bảng") */}
      {kioskRoom && (() => {
        const status = getRoomLiveStatus(kioskRoom.id);
        const upcomingToday = bookings
          .filter(
            (b) =>
              b.status === 'confirmed' &&
              b.roomId === kioskRoom.id &&
              b.date === todayStr &&
              b.endHour > currentHour
          )
          .sort((a, b) => a.startHour - b.startHour);

        return (
          <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-400">
                  {kioskRoom.code} · {kioskRoom.location || 'Phòng họp nội bộ'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold mt-1">{kioskRoom.name}</h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-2xl font-mono tabular-nums font-bold">
                    {nowClock.toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p className="text-xs text-slate-400">{formatShortDateVN(todayStr)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setKioskRoom(null)}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium cursor-pointer"
                >
                  Thoát Tablet
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center my-auto py-8">
              <div
                className={`rounded-2xl p-8 border ${
                  status.busy
                    ? 'bg-rose-950/60 border-rose-500/40'
                    : 'bg-emerald-950/60 border-emerald-500/40'
                }`}
              >
                <p className="text-sm font-semibold text-slate-300">Trạng thái phòng</p>
                <p
                  className={`text-4xl font-bold mt-2 ${
                    status.busy ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {status.busy ? 'Đang có cuộc họp' : 'Phòng đang trống'}
                </p>
                <p className="text-sm text-slate-300 mt-3">{status.label}</p>
                {!status.busy && (
                  <button
                    type="button"
                    onClick={() => {
                      const rId = kioskRoom.id;
                      setKioskRoom(null);
                      onSelectTab('bookings');
                      openBookingModal({
                        roomId: rId,
                        date: todayStr,
                        startHour: Math.max(8, currentHour),
                      });
                    }}
                    className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Đặt phòng ngay</span>
                  </button>
                )}
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-200">
                  Lịch họp hôm nay ({upcomingToday.length})
                </h3>
                {upcomingToday.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6">
                    Không còn cuộc họp nào được lên lịch trong hôm nay.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {upcomingToday.map((b) => (
                      <div
                        key={b.id}
                        className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700/60 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{b.title}</p>
                          <p className="text-xs text-slate-400 truncate">{b.organizerName}</p>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-bold text-teal-300 shrink-0">
                          {b.startHour}:00 – {b.endHour}:00
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-4">
              <span>Sức chứa: {kioskRoom.capacity} người</span>
              <span>{kioskRoom.amenities}</span>
            </div>
          </div>
        );
      })()}
    </>
  );
};
