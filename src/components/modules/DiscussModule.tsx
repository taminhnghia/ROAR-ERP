import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Bot,
  ChevronDown,
  FileText,
  Hash,
  LayoutGrid,
  List,
  LogOut,
  MessageSquare,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PhoneOff,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureDiscussDefaultsSeeded } from '../../services/erpSeed';
import {
  CannedResponse,
  DiscussCallRecord,
  DiscussCategory,
  DiscussChannel,
  DiscussChannelType,
  DiscussMessage,
  DiscussRole,
} from '../../types/erp';
import { sanitizeId } from '../../utils/format';

interface DiscussModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  channels: DiscussChannel[];
  categories: DiscussCategory[];
  cannedResponses: CannedResponse[];
  callHistory: DiscussCallRecord[];
  discussRoles: DiscussRole[];
  modalPref: 'notifications' | 'voice_video' | null;
  onCloseModalPref: () => void;
}

const AiRailIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 17.5L8.2 6.5H10.3L14 17.5H11.9L11.1 14.9H7.3L6.5 17.5H4.5ZM7.9 13.1H10.5L9.2 8.9L7.9 13.1ZM16.2 17.5V6.5H18.3V17.5H16.2Z"
      fill="currentColor"
    />
    <path d="M19.5 5.5L20.5 3.5L21.5 5.5L23.5 6.5L21.5 7.5L20.5 9.5L19.5 7.5L17.5 6.5L19.5 5.5Z" fill="currentColor" />
  </svg>
);

const WhatsAppRailIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.5Z"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9.6 8.8c.2-.4.5-.4.8-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.2.1.4-.1.6l-.4.5c.4.8 1.1 1.5 1.9 1.9l.5-.4c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.5c0 .3 0 .6-.4.8-.6.3-1.8.4-3.3-.5-1.4-.8-2.6-2-3.4-3.4-.9-1.5-.8-2.7-.5-3.3Z"
    />
  </svg>
);

const RAIL_ITEMS: {
  id: DiscussChannelType;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'chat', label: 'Chat', icon: Users },
  { id: 'channel', label: 'Kênh', icon: Hash },
  { id: 'meeting', label: 'Meetings', icon: Video },
  { id: 'ai', label: 'AI', icon: AiRailIcon },
  { id: 'livechat', label: 'Live Chats', icon: MessageSquare },
  { id: 'whatsapp', label: 'WhatsApp', icon: WhatsAppRailIcon },
];

export const DiscussModule: React.FC<DiscussModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  channels,
  categories,
  cannedResponses,
  callHistory,
  discussRoles,
  modalPref,
  onCloseModalPref,
}) => {
  // Left rail & conversation state
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railType, setRailType] = useState<'all' | DiscussChannelType>('all');
  const [convFilter, setConvFilter] = useState<
    'all' | 'unread' | 'group' | 'topic' | 'today' | 'help_needed'
  >('all');
  const [convSearch, setConvSearch] = useState('');
  const [showMeetingMenu, setShowMeetingMenu] = useState(false);
  const [showPushPrompt, setShowPushPrompt] = useState(() => {
    try {
      return localStorage.getItem('roar_discuss_push_dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const [pushEnabled, setPushEnabled] = useState(false);

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DiscussMessage[]>([]);
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);

  // Active call simulation
  const [activeCall, setActiveCall] = useState<{
    channelName: string;
    startedAtMs: number;
    startedLabel: string;
    hasVideo: boolean;
  } | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);

  // View modes & search for Channels / Categories / Canned / Roles / Call History
  const [globalSearch, setGlobalSearch] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  // Create modals
  const [showNewChannelModal, setShowNewChannelModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<DiscussChannelType>('chat');
  const [newDesc, setNewDesc] = useState('');
  const [newCatName, setNewCatName] = useState('None');

  const [showNewCategoryModal, setShowNewCategoryModal] = useState(false);
  const [catNameInput, setCatNameInput] = useState('');
  const [catChannelsInput, setCatChannelsInput] = useState('');

  const [showNewCannedModal, setShowNewCannedModal] = useState(false);
  const [cannedShortcut, setCannedShortcut] = useState('::');
  const [cannedSub, setCannedSub] = useState('');

  const [showNewRoleModal, setShowNewRoleModal] = useState(false);
  const [roleNameInput, setRoleNameInput] = useState('');
  const [roleMembersInput, setRoleMembersInput] = useState('');

  // Notification & Voice/Video Modal Settings
  const [notifMode, setNotifMode] = useState<'all' | 'mentions' | 'none'>(() => {
    try {
      return (localStorage.getItem('roar_discuss_notif_mode') as 'all' | 'mentions' | 'none') || 'mentions';
    } catch {
      return 'mentions';
    }
  });
  const [messageSounds, setMessageSounds] = useState<boolean>(() => {
    try {
      return localStorage.getItem('roar_discuss_msg_sounds') !== '0';
    } catch {
      return true;
    }
  });
  const [voiceVideoTab, setVoiceVideoTab] = useState<'audio' | 'video'>('audio');
  const [micActive, setMicActive] = useState(false);
  const [speakerActive, setSpeakerActive] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [micSensitivity, setMicSensitivity] = useState(5);
  const [testingMic, setTestingMic] = useState(false);

  // Auto-seed Discuss defaults once on first open
  useEffect(() => {
    if (uid) {
      ensureDiscussDefaultsSeeded(uid);
    }
  }, [uid]);

  // Call duration timer
  useEffect(() => {
    if (!activeCall) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setCallSeconds(Math.floor((Date.now() - activeCall.startedAtMs) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  // Subscribe to messages of selected channel
  useEffect(() => {
    if (!selectedChannelId) {
      setMessages([]);
      return;
    }
    const path = `discussChannels/${selectedChannelId}/messages`;
    const q = query(
      collection(db, path),
      where('channelId', '==', selectedChannelId),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DiscussMessage, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
          const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
          return ta - tb;
        });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [selectedChannelId]);

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );

  const unreadByType = useMemo(() => {
    const counts: Record<string, number> = {
      chat: 0,
      channel: 0,
      meeting: 0,
      ai: 0,
      livechat: 0,
      whatsapp: 0,
    };
    for (const c of channels) {
      counts[c.channelType] = (counts[c.channelType] || 0) + (c.unreadCount || 0);
    }
    return counts;
  }, [channels]);

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return channels.filter((c) => {
      if (railType !== 'all' && c.channelType !== railType) return false;
      if (convFilter === 'unread' && (c.unreadCount || 0) === 0) return false;
      if (convFilter === 'group' && c.channelType !== 'channel') return false;
      if (convFilter === 'topic' && !c.description && !c.lastMessage) return false;
      if (
        convFilter === 'today' &&
        !c.lastMessageDate.toLowerCase().includes('hôm nay')
      ) {
        return false;
      }
      if (
        convFilter === 'help_needed' &&
        (c.unreadCount || 0) === 0 &&
        !c.description.toLowerCase().includes('help')
      ) {
        return false;
      }
      if (q && !c.name.toLowerCase().includes(q) && !c.lastMessage.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [channels, railType, convFilter, convSearch]);

  // Canned responses matching current composer input
  const matchingCanned = useMemo(() => {
    const idx = composer.lastIndexOf('::');
    if (idx === -1) return [];
    const token = composer.slice(idx).toLowerCase();
    return cannedResponses.filter((c) =>
      c.shortcut.toLowerCase().startsWith(token)
    );
  }, [composer, cannedResponses]);

  const handleSelectChannel = async (ch: DiscussChannel) => {
    setSelectedChannelId(ch.id);
    if (ch.unreadCount > 0) {
      try {
        await updateDoc(doc(db, 'discussChannels', ch.id), {
          unreadCount: 0,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore minor read marker failure
      }
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChannel || !composer.trim() || sending) return;

    let finalBody = composer.trim();
    for (const cr of cannedResponses) {
      if (finalBody === cr.shortcut) {
        finalBody = cr.substitution;
        break;
      }
    }

    const msgId = sanitizeId('msg');
    setSending(true);
    try {
      await setDoc(
        doc(db, 'discussChannels', selectedChannel.id, 'messages', msgId),
        {
          channelId: selectedChannel.id,
          authorName: (userDisplayName || 'Thành viên').slice(0, 100),
          authorUid: uid,
          body: finalBody.slice(0, 2000),
          createdAt: serverTimestamp(),
        }
      );
      await updateDoc(doc(db, 'discussChannels', selectedChannel.id), {
        lastMessage: finalBody.slice(0, 300),
        lastMessageDate: new Date().toLocaleDateString('vi-VN', {
          day: 'numeric',
          month: 'short',
        }),
        updatedAt: serverTimestamp(),
      });
      setComposer('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `discussChannels/${selectedChannel.id}/messages/${msgId}`
      );
    } finally {
      setSending(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = sanitizeId('ch');
    const displayName =
      newType === 'channel' && !newName.startsWith('#')
        ? `#${newName.trim()}`
        : newName.trim();
    try {
      await setDoc(doc(db, 'discussChannels', id), {
        name: displayName.slice(0, 100),
        channelType: newType,
        description: newDesc.trim().slice(0, 300),
        categoryName: (newCatName.trim() || 'None').slice(0, 80),
        isJoined: true,
        unreadCount: 0,
        lastMessage: 'Cuộc trò chuyện vừa được tạo.',
        lastMessageDate: 'Hôm nay',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewChannelModal(false);
      setNewName('');
      setNewDesc('');
      setSelectedChannelId(id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `discussChannels/${id}`);
    }
  };

  const handleToggleJoinChannel = async (ch: DiscussChannel) => {
    try {
      await updateDoc(doc(db, 'discussChannels', ch.id), {
        isJoined: !ch.isJoined,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `discussChannels/${ch.id}`);
    }
  };

  const handleStartCall = (hasVideo: boolean) => {
    if (!selectedChannel) return;
    const now = new Date();
    setActiveCall({
      channelName: selectedChannel.name,
      startedAtMs: Date.now(),
      startedLabel: now.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      hasVideo,
    });
  };

  const handleEndCall = async () => {
    if (!activeCall) return;
    const secs = Math.max(1, Math.floor((Date.now() - activeCall.startedAtMs) / 1000));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const durationLabel = `${mins}phút ${rem}giây`;
    const endLabel = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const callId = sanitizeId('call');
    const payload = {
      conversationName: activeCall.channelName.slice(0, 120),
      startedAt: `${activeCall.startedLabel} hôm nay`,
      endedAt: `${endLabel} hôm nay`,
      durationLabel,
      hasAudio: true,
      hasVideo: activeCall.hasVideo,
      ownerId: uid,
      createdAt: serverTimestamp(),
    };
    setActiveCall(null);
    try {
      await setDoc(doc(db, 'discussCallHistory', callId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `discussCallHistory/${callId}`);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameInput.trim()) return;
    const id = sanitizeId('cat');
    try {
      await setDoc(doc(db, 'discussCategories', id), {
        name: catNameInput.trim().slice(0, 80),
        channelsSummary: catChannelsInput.trim().slice(0, 200),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewCategoryModal(false);
      setCatNameInput('');
      setCatChannelsInput('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `discussCategories/${id}`);
    }
  };

  const handleCreateCanned = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cannedShortcut.trim() || !cannedSub.trim()) return;
    const id = sanitizeId('canned');
    const shortcut = cannedShortcut.startsWith('::')
      ? cannedShortcut.trim()
      : `::${cannedShortcut.trim()}`;
    try {
      await setDoc(doc(db, 'cannedResponses', id), {
        shortcut: shortcut.slice(0, 40),
        substitution: cannedSub.trim().slice(0, 500),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewCannedModal(false);
      setCannedShortcut('::');
      setCannedSub('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `cannedResponses/${id}`);
    }
  };

  const handleCreateDiscussRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleNameInput.trim()) return;
    const id = sanitizeId('drole');
    try {
      await setDoc(doc(db, 'discussRoles', id), {
        name: roleNameInput.trim().slice(0, 80),
        membersSummary: roleMembersInput.trim().slice(0, 240),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowNewRoleModal(false);
      setRoleNameInput('');
      setRoleMembersInput('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `discussRoles/${id}`);
    }
  };

  // --- SUB-VIEWS ---

  const renderChannelsDirectory = () => {
    const list = channels.filter(
      (c) =>
        c.channelType === 'channel' &&
        (!globalSearch.trim() ||
          c.name.toLowerCase().includes(globalSearch.toLowerCase()) ||
          c.description.toLowerCase().includes(globalSearch.toLowerCase()))
    );

    const grouped = new Map<string, DiscussChannel[]>();
    for (const ch of list) {
      const key = ch.categoryName || 'None';
      grouped.set(key, [...(grouped.get(key) || []), ch]);
    }

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setNewType('channel');
                setShowNewChannelModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Kênh</h1>
          </div>

          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-500/70 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`p-2 cursor-pointer ${
                viewMode === 'kanban' ? 'bg-slate-200 text-slate-900' : 'text-slate-500'
              }`}
              title="Dạng thẻ"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-2 cursor-pointer ${
                viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'text-slate-500'
              }`}
              title="Dạng danh sách"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {Array.from(grouped.entries()).map(([cat, items]) => (
          <div key={cat} className="space-y-3">
            <h2 className="text-xs font-bold text-slate-800">
              {cat} ({items.length})
            </h2>
            {viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {items.map((ch, idx) => {
                  const initial = ch.name.replace(/^#/, '').charAt(0).toUpperCase() || 'C';
                  const badgeColor =
                    idx % 2 === 0 ? 'bg-rose-800' : 'bg-indigo-400';
                  return (
                    <div
                      key={ch.id}
                      onClick={() => {
                        setSelectedChannelId(ch.id);
                        onSelectTab('discuss');
                      }}
                      className="border border-slate-200 rounded-lg p-3.5 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between gap-3 bg-white"
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`w-7 h-7 rounded-md text-white text-xs font-bold flex items-center justify-center shrink-0 ${badgeColor}`}
                        >
                          {initial}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {ch.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                            {ch.description || 'Kênh trao đổi nội bộ.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleJoinChannel(ch);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{ch.isJoined ? 'Leave' : 'Join'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Kênh</th>
                      <th className="py-2.5 px-4 font-medium">Mô tả</th>
                      <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((ch) => (
                      <tr key={ch.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {ch.name}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{ch.description}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleJoinChannel(ch)}
                            className="px-2.5 py-1 text-xs border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            {ch.isJoined ? 'Leave' : 'Join'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderCallHistory = () => {
    const filtered = callHistory.filter(
      (c) =>
        !globalSearch.trim() ||
        c.conversationName.toLowerCase().includes(globalSearch.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-base font-semibold text-slate-900">
            Lịch sử cuộc gọi
          </h1>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-500/70 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="w-8" />
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Conversation</th>
                <th className="py-2.5 px-4 font-medium">Ngày</th>
                <th className="py-2.5 px-4 font-medium text-right">
                  <span className="inline-flex items-center gap-2">
                    Duration <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-xs text-slate-400">
                    Chưa có lịch sử cuộc gọi nào. Hãy bắt đầu cuộc gọi trong Thảo luận.
                  </td>
                </tr>
              ) : (
                filtered.map((call) => (
                  <tr key={call.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-800">
                      {call.conversationName}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 font-mono tabular-nums">
                      {call.startedAt} → {call.endedAt}
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs text-slate-600 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-2 justify-end">
                        <span>{call.durationLabel}</span>
                        {call.hasAudio && <Volume2 className="w-3.5 h-3.5 text-slate-400" />}
                        {call.hasVideo && <Video className="w-3.5 h-3.5 text-slate-400" />}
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

  const renderCategories = () => {
    const filtered = categories.filter(
      (c) =>
        !globalSearch.trim() ||
        c.name.toLowerCase().includes(globalSearch.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowNewCategoryModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Danh mục</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-500/70 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="w-8" />
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Tên</th>
                <th className="py-2.5 px-4 font-medium">Kênh</th>
                <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{cat.name}</td>
                  <td className="py-2.5 px-4 text-slate-600">{cat.channelsSummary || '—'}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDoc(doc(db, 'discussCategories', cat.id));
                        } catch (error) {
                          handleFirestoreError(error, OperationType.DELETE, `discussCategories/${cat.id}`);
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="py-16 text-center space-y-2">
              <div className="w-14 h-14 rounded-full bg-slate-100 text-[#714B67] flex items-center justify-center mx-auto">
                <FileText className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-900">
                No categories found. Let&apos;s create one!
              </p>
              <p className="text-xs text-slate-500">
                Nhóm các kênh có liên quan lại với nhau để dễ tìm kiếm hơn.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderCannedResponses = () => {
    const filtered = cannedResponses.filter(
      (c) =>
        !globalSearch.trim() ||
        c.shortcut.toLowerCase().includes(globalSearch.toLowerCase()) ||
        c.substitution.toLowerCase().includes(globalSearch.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowNewCannedModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">
              Câu trả lời soạn sẵn
            </h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-500/70 rounded-full focus:outline-none focus:border-[#714B67]"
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
                <th className="py-2.5 px-4 font-medium">Phím tắt</th>
                <th className="py-2.5 px-4 font-medium">Thay thế</th>
                <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-xs text-slate-400">
                    Chưa có câu trả lời soạn sẵn nào.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-900 font-medium">
                      {item.shortcut}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{item.substitution}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteDoc(doc(db, 'cannedResponses', item.id));
                          } catch (error) {
                            handleFirestoreError(error, OperationType.DELETE, `cannedResponses/${item.id}`);
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
  };

  const renderDiscussRoles = () => {
    const filtered = discussRoles.filter(
      (r) =>
        !globalSearch.trim() ||
        r.name.toLowerCase().includes(globalSearch.toLowerCase())
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowNewRoleModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-base font-semibold text-slate-900">Vai trò</h1>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-teal-500/70 rounded-full focus:outline-none focus:border-[#714B67]"
            />
          </div>
          <div className="w-8" />
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">Vai trò</th>
                <th className="py-2.5 px-4 font-medium">Thành viên</th>
                <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-xs text-slate-400">
                    Chưa có vai trò thảo luận nào. Nhấn &quot;Mới&quot; để thêm.
                  </td>
                </tr>
              ) : (
                filtered.map((dr) => (
                  <tr key={dr.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{dr.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{dr.membersSummary || '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteDoc(doc(db, 'discussRoles', dr.id));
                          } catch (error) {
                            handleFirestoreError(error, OperationType.DELETE, `discussRoles/${dr.id}`);
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
  };

  const renderConfigSettings = () => (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cài đặt Thảo luận</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Thiết lập mặc định cho kênh trò chuyện, phím tắt soạn sẵn và âm thanh cuộc gọi
        </p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="font-semibold text-slate-900">Thông báo kênh mặc định</p>
            <p className="text-xs text-slate-500">
              Hiện tại:{' '}
              {notifMode === 'all'
                ? 'Tất cả tin nhắn'
                : notifMode === 'mentions'
                ? 'Chỉ đề cập'
                : 'Không có gì'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('config_notifications')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Tùy chỉnh
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold text-slate-900">Thiết bị Giọng nói & Video</p>
            <p className="text-xs text-slate-500">
              Push-to-talk: {pushToTalk ? 'Đang bật' : 'Tắt'} · Độ nhạy {micSensitivity}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('config_voice_video')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Kiểm tra thiết bị
          </button>
        </div>
      </div>
    </div>
  );

  // Main Discuss 3-column layout matching image_23cee0fd.png
  const renderMainDiscuss = () => (
    <div className="h-[calc(100vh-3.5rem)] flex bg-white overflow-hidden">
      {/* Narrow Left Rail */}
      <aside
        className={`border-r border-slate-200 bg-slate-50/70 flex flex-col items-center py-3 gap-2 shrink-0 transition-all ${
          railCollapsed ? 'w-12' : 'w-16 sm:w-[70px]'
        }`}
      >
        <button
          type="button"
          onClick={() => setRailCollapsed((prev) => !prev)}
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer mb-1"
          title="Thu gọn thanh bên"
        >
          {railCollapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>

        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = railType === item.id;
          const count = unreadByType[item.id] || 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                const nextType = railType === item.id ? 'all' : item.id;
                setRailType(nextType);
                setShowMeetingMenu(false);
                if (nextType === 'meeting') {
                  setConvFilter('today');
                } else {
                  setConvFilter('all');
                }
              }}
              className={`relative w-14 py-1.5 rounded-xl flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E6F4F4] text-[#0E7490]'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              <Icon className="w-4 h-4" />
              {!railCollapsed && (
                <span className="text-[10px] font-medium leading-none truncate max-w-[54px]">
                  {item.label}
                </span>
              )}
              {count > 0 && (
                <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </aside>

      {/* Conversation List Panel */}
      <div className="w-72 sm:w-80 border-r border-slate-200 flex flex-col bg-white shrink-0">
        <div className="p-3 space-y-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            {railType === 'channel' ? (
              <button
                type="button"
                onClick={() => {
                  setNewType('channel');
                  setShowNewChannelModal(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-full cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Kênh</span>
              </button>
            ) : railType === 'meeting' ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMeetingMenu((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-full cursor-pointer whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Cuộc họp</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {showMeetingMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setShowMeetingMenu(false)}
                    />
                    <div className="absolute left-0 mt-1 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          setShowMeetingMenu(false);
                          const id = sanitizeId('meet');
                          const title = `Cuộc họp nhanh (${new Date().toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })})`;
                          try {
                            await setDoc(doc(db, 'discussChannels', id), {
                              name: title,
                              channelType: 'meeting',
                              description: 'Cuộc họp video nội bộ',
                              categoryName: 'None',
                              isJoined: true,
                              unreadCount: 0,
                              lastMessage: 'Phòng họp video đang mở.',
                              lastMessageDate: 'Hôm nay',
                              ownerId: uid,
                              createdAt: serverTimestamp(),
                              updatedAt: serverTimestamp(),
                            });
                            setSelectedChannelId(id);
                            setActiveCall({
                              channelName: title,
                              startedAtMs: Date.now(),
                              startedLabel: new Date().toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              }),
                              hasVideo: true,
                            });
                          } catch (error) {
                            handleFirestoreError(error, OperationType.CREATE, `discussChannels/${id}`);
                          }
                        }}
                        className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer font-medium"
                      >
                        Bắt đầu cuộc họp ngay
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMeetingMenu(false);
                          setNewType('meeting');
                          setShowNewChannelModal(true);
                        }}
                        className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Tạo phòng họp mới...
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : railType === 'livechat' || railType === 'whatsapp' ? null : (
              <button
                type="button"
                onClick={() => {
                  setNewType(railType === 'ai' ? 'ai' : 'chat');
                  setShowNewChannelModal(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-full cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nhắn tin</span>
              </button>
            )}

            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search Conversation"
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-full focus:outline-none focus:border-[#714B67]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(railType === 'channel'
              ? [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'topic', label: 'Chủ đề' },
                ]
              : railType === 'meeting'
              ? [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'today', label: 'Hôm nay' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'topic', label: 'Chủ đề' },
                ]
              : railType === 'ai' || railType === 'whatsapp'
              ? [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'unread', label: 'Unread' },
                ]
              : railType === 'livechat'
              ? [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'help_needed', label: 'Help needed' },
                ]
              : [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'group', label: 'Nhóm' },
                ]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setConvFilter(f.id as typeof convFilter)}
                className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                  convFilter === f.id
                    ? 'bg-teal-50 border-teal-500/60 text-teal-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {showPushPrompt && (railType === 'all' || railType === 'chat') && (
            <div className="bg-sky-50 border border-sky-200/80 rounded-xl p-2.5 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-500 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900">
                    Bật thông báo
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPushEnabled(true);
                        setShowPushPrompt(false);
                        try {
                          localStorage.setItem('roar_discuss_push_dismissed', '1');
                        } catch {
                          // ignore
                        }
                      }}
                      className="px-2 py-0.5 text-[11px] font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-full cursor-pointer"
                    >
                      {pushEnabled ? 'Đã bật' : 'Bật'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPushPrompt(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  Luôn cập nhật thông tin! Bật thông báo đẩy để không bao giờ bỏ lỡ tin nhắn.
                </p>
              </div>
            </div>
          )}

          {filteredConversations.length === 0 ? (
            railType === 'meeting' ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-bold text-slate-900">
                  No video conference planned!
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Collaborate with coworkers and customers in video calls. No install needed.
                </p>
              </div>
            ) : railType === 'ai' ? (
              <div className="py-10 px-4 text-center">
                <p className="text-sm font-bold text-slate-900">No AI Chats yet.</p>
              </div>
            ) : railType === 'livechat' ? (
              <div className="py-10 px-4 text-center space-y-3">
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-slate-900">
                    No Livechat Session!
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Engage with visitors to convert leads or offer services.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewType('livechat');
                    setShowNewChannelModal(true);
                  }}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                >
                  Connect
                </button>
              </div>
            ) : railType === 'whatsapp' ? (
              <div className="py-10 px-4 text-center">
                <p className="text-sm font-bold text-slate-900">
                  No WhatsApp conversations yet.
                </p>
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">
                Không có cuộc trò chuyện nào.
              </p>
            )
          ) : (
            filteredConversations.map((ch) => {
              const selected = selectedChannelId === ch.id;
              const cleanName =
                ch.channelType === 'channel' ? ch.name.replace(/^#/, '') : ch.name;
              const isAdminChannel = cleanName.toLowerCase().includes('admin');
              const avatarBg =
                ch.channelType === 'channel'
                  ? isAdminChannel
                    ? 'bg-[#7E82D6]'
                    : 'bg-[#8F1D2C]'
                  : ch.channelType === 'meeting'
                  ? 'bg-[#714B67]'
                  : ch.channelType === 'ai'
                  ? 'bg-slate-800'
                  : 'bg-teal-500/90';

              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChannel(ch)}
                  className={`w-full text-left p-2.5 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                    selected ? 'bg-[#714B67]/10' : 'hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 font-bold text-sm ${avatarBg}`}
                  >
                    {ch.name === 'OdooBot' ? (
                      <Bot className="w-5 h-5" />
                    ) : ch.channelType === 'meeting' ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      cleanName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          ch.unreadCount > 0
                            ? 'font-bold text-slate-900'
                            : 'font-semibold text-slate-800'
                        }`}
                      >
                        {cleanName}
                      </span>
                      <span
                        className={`text-[10px] shrink-0 ${
                          ch.unreadCount > 0 ? 'font-bold text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {ch.lastMessageDate}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 mt-0.5">
                      <p className="text-xs text-slate-500 truncate">
                        {ch.lastMessage}
                      </p>
                      {ch.unreadCount > 0 &&
                        (ch.channelType === 'channel' ? (
                          <span
                            title={`${ch.unreadCount} tin nhắn chưa đọc`}
                            aria-label={`${ch.unreadCount} tin nhắn chưa đọc`}
                            className="w-2.5 h-2.5 rounded-full bg-slate-500 shrink-0"
                          />
                        ) : (
                          <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {ch.unreadCount}
                          </span>
                        ))}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col bg-white min-w-0">
        {!selectedChannel ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <p className="text-sm font-semibold italic text-slate-500">
              Không có trò chuyện được chọn.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {selectedChannel.name}
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  {selectedChannel.description || 'Cuộc trò chuyện nội bộ'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartCall(false)}
                  className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Bắt đầu cuộc gọi thoại"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCall(true)}
                  className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Bắt đầu cuộc gọi video"
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Active Call Banner */}
            {activeCall && (
              <div className="px-5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-semibold">
                    Đang gọi {activeCall.hasVideo ? 'Video' : 'Thoại'}:{' '}
                    {activeCall.channelName}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-300">
                    {Math.floor(callSeconds / 60)}:
                    {String(callSeconds % 60).padStart(2, '0')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleEndCall}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-600 hover:bg-rose-700 rounded-md font-semibold cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Kết thúc & Lưu lịch sử</span>
                </button>
              </div>
            )}

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Chưa có tin nhắn nào trong {selectedChannel.name}. Hãy gửi tin nhắn đầu tiên!
                </div>
              ) : (
                messages.map((msg) => (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#714B67] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {msg.authorName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">
                        {msg.authorName}
                      </p>
                      <p className="text-sm text-slate-700 mt-0.5 whitespace-pre-wrap break-words">
                        {msg.body}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Composer + Canned response popup */}
            <div className="p-4 border-t border-slate-200 relative">
              {matchingCanned.length > 0 && (
                <div className="absolute bottom-full left-4 mb-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 space-y-1">
                  <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                    Câu trả lời soạn sẵn
                  </p>
                  {matchingCanned.map((cr) => (
                    <button
                      key={cr.id}
                      type="button"
                      onClick={() => setComposer(cr.substitution)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-xs cursor-pointer"
                    >
                      <span className="font-mono font-semibold text-[#714B67]">
                        {cr.shortcut}
                      </span>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <span className="text-slate-700">{cr.substitution}</span>
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <input
                  value={composer}
                  onChange={(e) => setComposer(e.target.value)}
                  placeholder={`Nhắn tin tới ${selectedChannel.name} (gõ ::hello để chèn mẫu)...`}
                  className="flex-1 px-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#714B67]"
                />
                <button
                  type="submit"
                  disabled={sending || !composer.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Gửi</span>
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {activeTab === 'channels' && renderChannelsDirectory()}
      {activeTab === 'call_history' && renderCallHistory()}
      {activeTab === 'config_categories' && renderCategories()}
      {activeTab === 'config_canned' && renderCannedResponses()}
      {activeTab === 'config_roles' && renderDiscussRoles()}
      {activeTab === 'config_settings' && renderConfigSettings()}
      {(activeTab === 'discuss' ||
        activeTab === 'config_notifications' ||
        activeTab === 'config_voice_video') &&
        renderMainDiscuss()}

      {/* MODAL: New Conversation / Channel */}
      {showNewChannelModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Tạo cuộc trò chuyện / Kênh mới
              </h2>
              <button
                type="button"
                onClick={() => setShowNewChannelModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateChannel} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Loại hội thoại
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as DiscussChannelType)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="chat">Nhắn tin trực tiếp (Chat)</option>
                  <option value="channel">Kênh nhóm (#Channel)</option>
                  <option value="meeting">Phòng họp (Meeting)</option>
                  <option value="ai">Trợ lý AI</option>
                  <option value="livechat">Live Chat</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên hiển thị *
                </label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="VD: #KinhDoanh hoặc Nguyễn Thảo Vy"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              {newType === 'channel' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Danh mục kênh
                  </label>
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="None"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mô tả ngắn
                </label>
                <input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewChannelModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Tạo mới
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Category */}
      {showNewCategoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo danh mục kênh</h2>
              <button
                type="button"
                onClick={() => setShowNewCategoryModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên danh mục *
                </label>
                <input
                  required
                  value={catNameInput}
                  onChange={(e) => setCatNameInput(e.target.value)}
                  placeholder="VD: Phòng ban, Dự án..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Các kênh liên kết
                </label>
                <input
                  value={catChannelsInput}
                  onChange={(e) => setCatChannelsInput(e.target.value)}
                  placeholder="VD: #General, #Administrators"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCategoryModal(false)}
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

      {/* MODAL: New Canned Response */}
      {showNewCannedModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Thêm câu trả lời soạn sẵn
              </h2>
              <button
                type="button"
                onClick={() => setShowNewCannedModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCanned} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phím tắt *
                </label>
                <input
                  required
                  value={cannedShortcut}
                  onChange={(e) => setCannedShortcut(e.target.value)}
                  placeholder="::thanks"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nội dung thay thế *
                </label>
                <textarea
                  required
                  rows={3}
                  value={cannedSub}
                  onChange={(e) => setCannedSub(e.target.value)}
                  placeholder="Cảm ơn bạn đã liên hệ, chúng tôi sẽ phản hồi ngay!"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCannedModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu mẫu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Discuss Role */}
      {showNewRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Thêm vai trò thảo luận
              </h2>
              <button
                type="button"
                onClick={() => setShowNewRoleModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateDiscussRole} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vai trò *
                </label>
                <input
                  required
                  value={roleNameInput}
                  onChange={(e) => setRoleNameInput(e.target.value)}
                  placeholder="VD: Quản trị kênh"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Thành viên
                </label>
                <input
                  value={roleMembersInput}
                  onChange={(e) => setRoleMembersInput(e.target.value)}
                  placeholder="VD: Trần Minh Nghĩa, Nguyễn Thảo Vy"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewRoleModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu vai trò
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Thông báo (image_9f5dea40.png) */}
      {modalPref === 'notifications' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#714B67]" />
                <span>Thông báo</span>
              </h2>
              <button
                type="button"
                onClick={onCloseModalPref}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Thông báo kênh
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cài đặt này sẽ được áp dụng cho tất cả các kênh sử dụng cài đặt thông báo mặc định.
                </p>
              </div>

              <div className="space-y-1.5">
                {[
                  { id: 'all', label: 'Tất cả tin nhắn' },
                  { id: 'mentions', label: 'Chỉ đề cập' },
                  { id: 'none', label: 'Không có gì' },
                ].map((opt) => {
                  const selected = notifMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const mode = opt.id as typeof notifMode;
                        setNotifMode(mode);
                        try {
                          localStorage.setItem('roar_discuss_notif_mode', mode);
                        } catch {
                          // ignore
                        }
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
                        selected ? 'bg-slate-100 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          selected ? 'border-teal-600 bg-teal-600' : 'border-slate-300'
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                Message sounds
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !messageSounds;
                  setMessageSounds(next);
                  try {
                    localStorage.setItem('roar_discuss_msg_sounds', next ? '1' : '0');
                  } catch {
                    // ignore
                  }
                }}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                  messageSounds ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    messageSounds ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Cài đặt giọng nói & video (image_2d5064d3.png) */}
      {modalPref === 'voice_video' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Cài đặt giọng nói & video
              </h2>
              <button
                type="button"
                onClick={onCloseModalPref}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVoiceVideoTab('audio')}
                className={`py-2 px-4 rounded-full text-xs font-semibold flex items-center justify-center gap-2 border cursor-pointer ${
                  voiceVideoTab === 'audio'
                    ? 'border-teal-600/60 bg-teal-50/70 text-teal-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Voice & Audio</span>
              </button>
              <button
                type="button"
                onClick={() => setVoiceVideoTab('video')}
                className={`py-2 px-4 rounded-full text-xs font-semibold flex items-center justify-center gap-2 border cursor-pointer ${
                  voiceVideoTab === 'video'
                    ? 'border-teal-600/60 bg-teal-50/70 text-teal-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Video</span>
              </button>
            </div>

            {voiceVideoTab === 'audio' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5 mb-1.5">
                      <Mic className="w-3.5 h-3.5" /> MICROPHONE
                    </p>
                    <button
                      type="button"
                      onClick={() => setMicActive((prev) => !prev)}
                      className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        micActive
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/70'
                      }`}
                    >
                      {micActive ? 'Microphone Ready' : 'Click to Activate'}
                    </button>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5 mb-1.5">
                      <Volume2 className="w-3.5 h-3.5" /> SPEAKERS
                    </p>
                    <button
                      type="button"
                      onClick={() => setSpeakerActive((prev) => !prev)}
                      className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        speakerActive
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/70'
                      }`}
                    >
                      {speakerActive ? 'Speakers Ready' : 'Click to Activate'}
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Enable Push-to-talk
                    </span>
                    <button
                      type="button"
                      onClick={() => setPushToTalk((prev) => !prev)}
                      className={`w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                        pushToTalk ? 'bg-[#714B67]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          pushToTalk ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Adjust the slider to set the voice detection sensitivity.
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTestingMic((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                        testingMic
                          ? 'bg-teal-50 border-teal-500 text-teal-800'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{testingMic ? 'Đang thử...' : 'Kiểm thử'}</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={micSensitivity}
                      onChange={(e) => setMicSensitivity(Number(e.target.value))}
                      className="flex-1 accent-[#714B67]"
                    />
                    <span className="text-xs font-mono tabular-nums text-slate-700 w-9 text-right">
                      {micSensitivity}%
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl p-8 text-center space-y-2">
                <Video className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  Camera mặc định của thiết bị
                </p>
                <p className="text-xs text-slate-500">
                  Sẵn sàng phát video HD 720p khi bạn bắt đầu cuộc gọi video trong Thảo luận.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
