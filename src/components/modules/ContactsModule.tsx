import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowUpDown,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderTree,
  Globe,
  LayoutGrid,
  List as ListIcon,
  Mail,
  MapPin,
  MoreVertical,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Smile,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  DEFAULT_COUNTRIES,
  DEFAULT_COUNTRY_GROUPS,
  DEFAULT_INDUSTRIES,
  DEFAULT_STATES,
} from '../../data/contactsRefData';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { ensureContactsDefaultsSeeded } from '../../services/erpSeed';
import {
  Contact,
  ContactCity,
  ContactCountryGroup,
  ContactIndustry,
  ContactState,
  ContactTag,
} from '../../types/erp';
import { sanitizeId } from '../../utils/format';

interface ContactsModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  contacts: Contact[];
  tags: ContactTag[];
  cities: ContactCity[];
  deepLink?: { query: string; nonce: number } | null;
}

type ContactsViewMode = 'list' | 'kanban' | 'map' | 'hierarchy' | 'activity';

const AVATAR_COLORS = ['#714B67', '#3B82F6', '#0284C7', '#0D9488', '#D97706', '#DC2626', '#4F46E5'];

export const ContactsModule: React.FC<ContactsModuleProps> = ({
  activeTab,
  uid,
  userDisplayName,
  isAdmin,
  contacts,
  tags,
  cities,
  deepLink,
}) => {
  const [viewMode, setViewMode] = useState<ContactsViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (deepLink?.query) {
      setSearchQuery(deepLink.query);
    }
  }, [deepLink?.nonce]);
  const [typeFilter, setTypeFilter] = useState<'all' | 'company' | 'person'>('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [showDotsMenu, setShowDotsMenu] = useState(false);
  const [showColMenu, setShowColMenu] = useState(false);
  const [selectedRows, setSelectedRows] = useState<Record<string, boolean>>({});
  const [countrySortAsc, setCountrySortAsc] = useState(true);

  // Column visibility toggles on Contacts list
  const [showEmailCol, setShowEmailCol] = useState(true);
  const [showPhoneCol, setShowPhoneCol] = useState(true);
  const [showActivityCol, setShowActivityCol] = useState(true);
  const [showCountryCol, setShowCountryCol] = useState(true);

  // Custom local additions for static reference tables
  const [industries, setIndustries] = useState<ContactIndustry[]>(DEFAULT_INDUSTRIES);
  const [states, setStates] = useState<ContactState[]>(DEFAULT_STATES);
  const [countryGroups, setCountryGroups] = useState<ContactCountryGroup[]>(DEFAULT_COUNTRY_GROUPS);

  // Contact Create/Edit Modal
  const [showContactModal, setShowContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [cName, setCName] = useState('');
  const [cIsCompany, setCIsCompany] = useState(false);
  const [cParentCompany, setCParentCompany] = useState('');
  const [cJobTitle, setCJobTitle] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cWebsite, setCWebsite] = useState('');
  const [cVat, setCVat] = useState('');
  const [cStreet, setCStreet] = useState('');
  const [cCity, setCCity] = useState('');
  const [cStateName, setCStateName] = useState('');
  const [cZip, setCZip] = useState('');
  const [cCountryName, setCCountryName] = useState('Việt Nam');
  const [cIndustryName, setCIndustryName] = useState('');
  const [cTagNames, setCTagNames] = useState('');
  const [cActivitySummary, setCActivitySummary] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [cAvatarColor, setCAvatarColor] = useState('#714B67');
  const [saving, setSaving] = useState(false);

  // Quick Activity Modal
  const [activityTarget, setActivityTarget] = useState<Contact | null>(null);
  const [activityInput, setActivityInput] = useState('');

  // Tag Modal
  const [showTagModal, setShowTagModal] = useState(false);
  const [editingTag, setEditingTag] = useState<ContactTag | null>(null);
  const [tName, setTName] = useState('');
  const [tCategory, setTCategory] = useState('');
  const [tColor, setTColor] = useState('#714B67');

  // City Modal
  const [showCityModal, setShowCityModal] = useState(false);
  const [editingCity, setEditingCity] = useState<ContactCity | null>(null);
  const [cityName, setCityName] = useState('');
  const [cityZip, setCityZip] = useState('');
  const [cityCountry, setCityCountry] = useState('Việt Nam');
  const [cityState, setCityState] = useState('');

  // Reference Item Modal (Industry / State / Country Group)
  const [refModalKind, setRefModalKind] = useState<'industry' | 'state' | 'group' | null>(null);
  const [refField1, setRefField1] = useState('');
  const [refField2, setRefField2] = useState('');
  const [refField3, setRefField3] = useState('Việt Nam');

  const [notice, setNotice] = useState<string | null>(null);
  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  useEffect(() => {
    if (uid) {
      ensureContactsDefaultsSeeded(uid, userDisplayName);
    }
  }, [uid, userDisplayName]);

  useEffect(() => {
    setSearchQuery('');
    setPageIndex(0);
    setSelectedRows({});
    setShowDotsMenu(false);
    setShowColMenu(false);
  }, [activeTab]);

  const companyNames = useMemo(
    () => contacts.filter((c) => c.isCompany).map((c) => c.name),
    [contacts]
  );

  const openContactModal = (contact?: Contact, presetCompany = false) => {
    if (contact) {
      setEditingContact(contact);
      setCName(contact.name);
      setCIsCompany(contact.isCompany);
      setCParentCompany(contact.parentCompany);
      setCJobTitle(contact.jobTitle);
      setCEmail(contact.email);
      setCPhone(contact.phone);
      setCMobile(contact.mobile);
      setCWebsite(contact.website);
      setCVat(contact.vat);
      setCStreet(contact.street);
      setCCity(contact.city);
      setCStateName(contact.stateName);
      setCZip(contact.zip);
      setCCountryName(contact.countryName);
      setCIndustryName(contact.industryName);
      setCTagNames(contact.tagNames);
      setCActivitySummary(contact.activitySummary);
      setCNotes(contact.notes);
      setCAvatarColor(contact.avatarColor || '#714B67');
    } else {
      setEditingContact(null);
      setCName('');
      setCIsCompany(presetCompany);
      setCParentCompany('');
      setCJobTitle('');
      setCEmail('');
      setCPhone('');
      setCMobile('');
      setCWebsite('');
      setCVat('');
      setCStreet('');
      setCCity('');
      setCStateName('');
      setCZip('');
      setCCountryName('Việt Nam');
      setCIndustryName('');
      setCTagNames('');
      setCActivitySummary('');
      setCNotes('');
      setCAvatarColor(AVATAR_COLORS[contacts.length % AVATAR_COLORS.length]);
    }
    setShowContactModal(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    setSaving(true);
    const payload = {
      name: cName.trim().slice(0, 120),
      isCompany: cIsCompany,
      parentCompany: cIsCompany ? '' : cParentCompany.trim().slice(0, 120),
      jobTitle: cIsCompany ? '' : cJobTitle.trim().slice(0, 100),
      email: cEmail.trim().slice(0, 160),
      phone: cPhone.trim().slice(0, 30),
      mobile: cMobile.trim().slice(0, 30),
      website: cWebsite.trim().slice(0, 160),
      vat: cVat.trim().slice(0, 40),
      street: cStreet.trim().slice(0, 160),
      city: cCity.trim().slice(0, 80),
      stateName: cStateName.trim().slice(0, 80),
      zip: cZip.trim().slice(0, 20),
      countryName: cCountryName.trim().slice(0, 80),
      industryName: cIndustryName.trim().slice(0, 120),
      tagNames: cTagNames.trim().slice(0, 240),
      activitySummary: cActivitySummary.trim().slice(0, 160),
      notes: cNotes.trim().slice(0, 500),
      avatarColor: cAvatarColor.slice(0, 20) || '#714B67',
    };

    try {
      if (editingContact) {
        await updateDoc(doc(db, 'contacts', editingContact.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify(`Đã cập nhật liên hệ "${payload.name}".`);
      } else {
        const id = sanitizeId(`contact_${Date.now()}`);
        await setDoc(doc(db, 'contacts', id), {
          ...payload,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Đã thêm liên hệ "${payload.name}".`);
      }
      setShowContactModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingContact ? OperationType.UPDATE : OperationType.CREATE,
        editingContact ? `contacts/${editingContact.id}` : 'contacts'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContact = async (contact: Contact) => {
    try {
      await deleteDoc(doc(db, 'contacts', contact.id));
      setShowContactModal(false);
      notify(`Đã xóa liên hệ "${contact.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `contacts/${contact.id}`);
    }
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityTarget) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'contacts', activityTarget.id), {
        activitySummary: activityInput.trim().slice(0, 160) || 'Chưa có hoạt động nào',
        updatedAt: serverTimestamp(),
      });
      notify(`Đã cập nhật hoạt động cho ${activityTarget.name}.`);
      setActivityTarget(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `contacts/${activityTarget.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) return;
    setSaving(true);
    const payload = {
      name: tName.trim().slice(0, 80),
      categoryName: tCategory.trim().slice(0, 80),
      color: tColor.slice(0, 20) || '#714B67',
    };
    try {
      if (editingTag) {
        await updateDoc(doc(db, 'contactTags', editingTag.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Đã cập nhật thẻ liên hệ.');
      } else {
        const id = sanitizeId(`ctag_${Date.now()}`);
        await setDoc(doc(db, 'contactTags', id), {
          ...payload,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Đã tạo thẻ liên hệ mới.');
      }
      setShowTagModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingTag ? OperationType.UPDATE : OperationType.CREATE,
        editingTag ? `contactTags/${editingTag.id}` : 'contactTags'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTag = async (tag: ContactTag) => {
    try {
      await deleteDoc(doc(db, 'contactTags', tag.id));
      notify(`Đã xóa thẻ "${tag.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `contactTags/${tag.id}`);
    }
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityName.trim() || !cityCountry.trim()) return;
    setSaving(true);
    const payload = {
      name: cityName.trim().slice(0, 80),
      zipCode: cityZip.trim().slice(0, 20),
      countryName: cityCountry.trim().slice(0, 80),
      stateName: cityState.trim().slice(0, 80),
    };
    try {
      if (editingCity) {
        await updateDoc(doc(db, 'contactCities', editingCity.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Đã cập nhật thành phố.');
      } else {
        const id = sanitizeId(`city_${Date.now()}`);
        await setDoc(doc(db, 'contactCities', id), {
          ...payload,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Đã thêm thành phố mới.');
      }
      setShowCityModal(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingCity ? OperationType.UPDATE : OperationType.CREATE,
        editingCity ? `contactCities/${editingCity.id}` : 'contactCities'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCity = async (city: ContactCity) => {
    try {
      await deleteDoc(doc(db, 'contactCities', city.id));
      notify(`Đã xóa thành phố "${city.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `contactCities/${city.id}`);
    }
  };

  const handleSaveRefItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refField1.trim() || !refModalKind) return;
    if (refModalKind === 'industry') {
      setIndustries((prev) => [
        ...prev,
        {
          id: `ind_${Date.now()}`,
          name: refField1.trim(),
          fullName: refField2.trim() || refField1.trim().toUpperCase(),
        },
      ]);
      notify('Đã thêm ngành nghề mới.');
    } else if (refModalKind === 'state') {
      setStates((prev) => [
        {
          id: `st_${Date.now()}`,
          name: refField1.trim(),
          code: refField2.trim() || '00',
          countryName: refField3.trim() || 'Việt Nam',
        },
        ...prev,
      ]);
      notify('Đã thêm Tỉnh/TP/Bang mới.');
    } else if (refModalKind === 'group') {
      setCountryGroups((prev) => [
        ...prev,
        {
          id: `grp_${Date.now()}`,
          name: refField1.trim(),
          code: (refField2.trim() || refField1.trim().slice(0, 6)).toUpperCase(),
        },
      ]);
      notify('Đã thêm Nhóm Quốc gia mới.');
    }
    setRefModalKind(null);
  };

  const exportContactsCsv = () => {
    const header = ['Tên', 'Loại', 'Email', 'Điện thoại', 'Thành phố', 'Quốc gia', 'Ngành nghề'];
    const rows = filteredContacts.map((c) => [
      c.name,
      c.isCompany ? 'Công ty' : 'Cá nhân',
      c.email,
      c.phone || c.mobile,
      c.city,
      c.countryName,
      c.industryName,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'danh_ba_lien_he_roar.csv';
    a.click();
    URL.revokeObjectURL(url);
    notify('Đã xuất danh sách liên hệ ra tệp CSV.');
  };

  // Filtered Contacts
  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts
      .filter((c) => {
        if (typeFilter === 'company' && !c.isCompany) return false;
        if (typeFilter === 'person' && c.isCompany) return false;
        if (q) {
          return (
            c.name.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.countryName.toLowerCase().includes(q) ||
            c.parentCompany.toLowerCase().includes(q) ||
            c.tagNames.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [contacts, typeFilter, searchQuery]);

  // 1. MAIN CONTACTS DIRECTORY
  const renderContactsMain = () => {
    const PAGE_SIZE = 40;
    const paged = filteredContacts.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE);
    const startNum = filteredContacts.length === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
    const endNum = Math.min((pageIndex + 1) * PAGE_SIZE, filteredContacts.length);

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        {/* Control Panel matching screenshot 1 */}
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => openContactModal()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Liên hệ</span>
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
                <div className="absolute left-20 top-9 w-52 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      setTypeFilter('all');
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      typeFilter === 'all' ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Tất cả liên hệ ({contacts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      setTypeFilter('company');
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      typeFilter === 'company' ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Chỉ Công ty
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      setTypeFilter('person');
                    }}
                    className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer ${
                      typeFilter === 'person' ? 'font-semibold text-[#714B67]' : 'text-slate-700'
                    }`}
                  >
                    Chỉ Cá nhân
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowDotsMenu(false);
                      exportContactsCsv();
                    }}
                    className="w-full text-left px-3.5 py-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Xuất danh sách (CSV)
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full focus-within:border-teal-600">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {typeFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100/70 text-[#714B67] rounded-full text-[11px] font-semibold shrink-0">
                  <span>{typeFilter === 'company' ? 'Công ty' : 'Cá nhân'}</span>
                  <button
                    type="button"
                    onClick={() => setTypeFilter('all')}
                    className="hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPageIndex(0);
                }}
                placeholder="Tìm kiếm..."
                className="w-full text-xs bg-transparent outline-none text-slate-800"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-600 tabular-nums">
              <span>
                {startNum}-{endNum} / {filteredContacts.length}
              </span>
              <button
                type="button"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="p-1.5 border border-slate-200 rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={endNum >= filteredContacts.length}
                onClick={() => setPageIndex((p) => p + 1)}
                className="p-1.5 border border-slate-200 rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 5 View Mode Switchers matching screenshot 1 */}
            <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
              {(
                [
                  { id: 'list', icon: ListIcon, title: 'Danh sách' },
                  { id: 'kanban', icon: LayoutGrid, title: 'Kanban' },
                  { id: 'map', icon: MapPin, title: 'Bản đồ khu vực' },
                  { id: 'hierarchy', icon: FolderTree, title: 'Cây công ty & liên hệ' },
                  { id: 'activity', icon: Clock, title: 'Hoạt động' },
                ] as const
              ).map((vm, idx) => {
                const Icon = vm.icon;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    title={vm.title}
                    onClick={() => setViewMode(vm.id)}
                    className={`p-1.5 cursor-pointer ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      viewMode === vm.id
                        ? 'bg-slate-200 text-slate-900'
                        : 'bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* View Content */}
        {viewMode === 'list' && (
          <div className="overflow-x-auto relative">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={paged.length > 0 && paged.every((c) => selectedRows[c.id])}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const next: Record<string, boolean> = {};
                        if (checked) paged.forEach((c) => (next[c.id] = true));
                        setSelectedRows(next);
                      }}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="px-3 py-2.5">Tên</th>
                  {showEmailCol && <th className="px-3 py-2.5">Email</th>}
                  {showPhoneCol && <th className="px-3 py-2.5">Điện thoại</th>}
                  {showActivityCol && <th className="px-3 py-2.5">Hoạt động</th>}
                  {showCountryCol && <th className="px-3 py-2.5">Quốc gia</th>}
                  <th className="w-10 px-3 py-2.5 text-right relative">
                    <button
                      type="button"
                      onClick={() => setShowColMenu((v) => !v)}
                      title="Tùy chỉnh cột"
                      className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {showColMenu && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setShowColMenu(false)} />
                        <div className="absolute right-3 top-9 w-40 bg-white border border-slate-200 rounded-lg shadow-lg z-30 p-2 text-left space-y-1.5 font-normal">
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showEmailCol}
                              onChange={(e) => setShowEmailCol(e.target.checked)}
                            />
                            <span>Email</span>
                          </label>
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showPhoneCol}
                              onChange={(e) => setShowPhoneCol(e.target.checked)}
                            />
                            <span>Điện thoại</span>
                          </label>
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showActivityCol}
                              onChange={(e) => setShowActivityCol(e.target.checked)}
                            />
                            <span>Hoạt động</span>
                          </label>
                          <label className="flex items-center gap-2 px-1.5 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showCountryCol}
                              onChange={(e) => setShowCountryCol(e.target.checked)}
                            />
                            <span>Quốc gia</span>
                          </label>
                        </div>
                      </>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                      Chưa có liên hệ nào phù hợp. Nhấn "Mới" để tạo liên hệ mới.
                    </td>
                  </tr>
                ) : (
                  paged.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => openContactModal(c)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td
                        className="px-4 py-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selectedRows[c.id])}
                          onChange={(e) =>
                            setSelectedRows((prev) => ({ ...prev, [c.id]: e.target.checked }))
                          }
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-6 h-6 rounded text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: c.avatarColor || '#714B67' }}
                          >
                            {c.isCompany ? (
                              <Building2 className="w-3.5 h-3.5" />
                            ) : (
                              c.name.charAt(0).toUpperCase()
                            )}
                          </span>
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900">
                              {c.parentCompany ? `${c.parentCompany}, ${c.name}` : c.name}
                            </span>
                          </div>
                        </div>
                      </td>
                      {showEmailCol && <td className="px-3 py-2.5 text-slate-700">{c.email}</td>}
                      {showPhoneCol && (
                        <td className="px-3 py-2.5 text-slate-700 tabular-nums">
                          {c.phone || c.mobile}
                        </td>
                      )}
                      {showActivityCol && (
                        <td
                          className="px-3 py-2.5"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivityTarget(c);
                            setActivityInput(
                              c.activitySummary === 'Chưa có hoạt động nào'
                                ? ''
                                : c.activitySummary
                            );
                          }}
                        >
                          <button
                            type="button"
                            title={c.activitySummary || 'Lên lịch hoạt động'}
                            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#714B67] cursor-pointer"
                          >
                            <Clock className="w-4 h-4" />
                            {c.activitySummary &&
                              c.activitySummary !== 'Chưa có hoạt động nào' && (
                                <span className="text-[11px] text-slate-600 truncate max-w-[140px]">
                                  {c.activitySummary}
                                </span>
                              )}
                          </button>
                        </td>
                      )}
                      {showCountryCol && (
                        <td className="px-3 py-2.5 text-slate-700">{c.countryName}</td>
                      )}
                      <td className="px-3 py-2.5" />
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'kanban' && (
          <div className="p-6 bg-[#F9FAFB] min-h-[calc(100vh-7.5rem)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 content-start">
            {paged.map((c) => (
              <div
                key={c.id}
                onClick={() => openContactModal(c)}
                className="bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600/50 cursor-pointer transition-colors flex items-start gap-3"
              >
                <div
                  className="w-12 h-12 rounded-lg text-white font-bold text-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: c.avatarColor || '#714B67' }}
                >
                  {c.isCompany ? (
                    <Building2 className="w-6 h-6" />
                  ) : (
                    c.name.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{c.name}</h3>
                  {(c.jobTitle || c.parentCompany) && (
                    <p className="text-xs text-slate-500 truncate">
                      {[c.jobTitle, c.parentCompany].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {c.email && (
                    <p className="text-xs text-slate-600 truncate flex items-center gap-1.5">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </p>
                  )}
                  {(c.phone || c.mobile) && (
                    <p className="text-xs text-slate-600 truncate flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{c.phone || c.mobile}</span>
                    </p>
                  )}
                  {(c.city || c.countryName) && (
                    <p className="text-[11px] text-slate-400 truncate">
                      {[c.city, c.countryName].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {viewMode === 'map' && (
          <div className="p-6 max-w-5xl mx-auto space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#714B67]" />
                <span>Phân bố liên hệ theo Quốc gia & Khu vực</span>
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredContacts.length} liên hệ
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(
                filteredContacts.reduce<Record<string, Contact[]>>((acc, c) => {
                  const key = c.countryName || 'Chưa cập nhật quốc gia';
                  if (!acc[key]) acc[key] = [];
                  acc[key].push(c);
                  return acc;
                }, {})
              ).map(([country, list]) => (
                <div
                  key={country}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-600" />
                      <span>{country}</span>
                    </span>
                    <span className="text-xs font-semibold text-[#714B67] tabular-nums">
                      {list.length}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {list.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openContactModal(c)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="font-medium text-slate-800 truncate">{c.name}</span>
                        <span className="text-slate-400 truncate ml-2">{c.city || '—'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {viewMode === 'hierarchy' && (
          <div className="p-6 max-w-4xl mx-auto space-y-3">
            {filteredContacts
              .filter((c) => c.isCompany || !c.parentCompany)
              .map((root) => {
                const subContacts = filteredContacts.filter(
                  (sub) => !sub.isCompany && sub.parentCompany === root.name
                );
                return (
                  <div
                    key={root.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div
                      onClick={() => openContactModal(root)}
                      className="px-4 py-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-7 h-7 rounded-md text-white text-xs font-bold flex items-center justify-center"
                          style={{ backgroundColor: root.avatarColor || '#714B67' }}
                        >
                          {root.isCompany ? (
                            <Building2 className="w-4 h-4" />
                          ) : (
                            <UserIcon className="w-4 h-4" />
                          )}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-slate-900">{root.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {root.isCompany ? 'Công ty' : 'Cá nhân'} · {root.email || 'Chưa có email'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400">{root.countryName}</span>
                    </div>
                    {subContacts.length > 0 && (
                      <div className="border-t border-slate-100 bg-slate-50/50 divide-y divide-slate-100">
                        {subContacts.map((child) => (
                          <div
                            key={child.id}
                            onClick={() => openContactModal(child)}
                            className="pl-12 pr-4 py-2.5 flex items-center justify-between hover:bg-slate-100/70 cursor-pointer text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-5 h-5 rounded text-white text-[10px] font-bold flex items-center justify-center"
                                style={{ backgroundColor: child.avatarColor || '#714B67' }}
                              >
                                {child.name.charAt(0).toUpperCase()}
                              </span>
                              <span className="font-medium text-slate-800">{child.name}</span>
                              {child.jobTitle && (
                                <span className="text-slate-400">· {child.jobTitle}</span>
                              )}
                            </div>
                            <span className="text-slate-500">{child.email}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}

        {viewMode === 'activity' && (
          <div className="p-6 max-w-4xl mx-auto">
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {paged.map((c) => (
                <div
                  key={c.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div
                    onClick={() => openContactModal(c)}
                    className="flex items-center gap-3 cursor-pointer min-w-0"
                  >
                    <span
                      className="w-7 h-7 rounded-md text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: c.avatarColor || '#714B67' }}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{c.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {c.activitySummary || 'Chưa có hoạt động nào'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivityTarget(c);
                      setActivityInput(
                        c.activitySummary === 'Chưa có hoạt động nào' ? '' : c.activitySummary
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#714B67] bg-purple-50 hover:bg-purple-100 rounded-lg cursor-pointer shrink-0"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Lên lịch</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // 2. CONFIG: TAGS (Thẻ liên hệ)
  const renderTagsConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tags.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.categoryName.toLowerCase().includes(q)
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingTag(null);
                setTName('');
                setTCategory('');
                setTColor('#714B67');
                setShowTagModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Thẻ liên hệ</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/40 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-500 tabular-nums">{filtered.length} thẻ</div>
        </div>

        {filtered.length === 0 ? (
          <div className="relative overflow-hidden">
            {/* Ghosted background table matching screenshot 3 */}
            <table className="w-full text-left border-collapse text-xs opacity-20 pointer-events-none select-none">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                  <th className="px-4 py-2.5">Tên</th>
                  <th className="px-4 py-2.5">Danh mục</th>
                  <th className="px-4 py-2.5 text-right">Màu sắc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 text-slate-400">REF000{i + 1}</td>
                    <td className="px-4 py-3 text-slate-400">Khách hàng / Đối tác</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-block w-3 h-3 rounded-full bg-slate-300" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Centered Empty Illustration */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-white/60">
              <div className="w-20 h-20 rounded-full bg-[#714B67]/15 flex items-center justify-center mb-3">
                <Smile className="w-10 h-10 text-[#714B67]" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Tạo một Thẻ Liên hệ</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-md">
                Gán thẻ cho các liên hệ của bạn để sắp xếp, lọc và theo dõi chúng.
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                  <th className="px-4 py-2.5">Tên</th>
                  <th className="px-4 py-2.5">Danh mục</th>
                  <th className="px-4 py-2.5">Màu sắc</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tag) => (
                  <tr
                    key={tag.id}
                    onClick={() => {
                      setEditingTag(tag);
                      setTName(tag.name);
                      setTCategory(tag.categoryName);
                      setTColor(tag.color);
                      setShowTagModal(true);
                    }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{tag.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{tag.categoryName || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-block w-3.5 h-3.5 rounded-full border border-slate-200"
                        style={{ backgroundColor: tag.color }}
                      />
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(isAdmin || tag.ownerId === uid) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTag(tag)}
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
        )}
      </div>
    );
  };

  // 3. CONFIG: INDUSTRIES (Ngành nghề)
  const renderIndustriesConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = industries.filter(
      (i) => !q || i.name.toLowerCase().includes(q) || i.fullName.toLowerCase().includes(q)
    );
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRefField1('');
                setRefField2('');
                setRefModalKind('industry');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Ngành nghề</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-600 tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="px-3 py-2.5 w-56">Tên</th>
                <th className="px-3 py-2.5">Tên Đầy đủ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ind) => (
                <tr key={ind.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="px-3 py-2.5 text-slate-900 font-medium">{ind.name}</td>
                  <td className="px-3 py-2.5 text-slate-700">{ind.fullName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // 4. CONFIG: COUNTRIES (Quốc gia)
  const renderCountriesConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = DEFAULT_COUNTRIES.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    ).sort((a, b) =>
      countrySortAsc ? a.name.localeCompare(b.name, 'vi') : b.name.localeCompare(a.name, 'vi')
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">Quốc gia</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-600 tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setCountrySortAsc((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Tên Quốc gia</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </th>
                <th className="px-3 py-2.5 w-48">Mã Quốc gia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.code} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="px-3 py-2.5 text-slate-900">{c.name}</td>
                  <td className="px-3 py-2.5 text-slate-700 font-mono">{c.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // 5. CONFIG: STATES (Tỉnh/TP/Bang)
  const renderStatesConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = states.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.countryName.toLowerCase().includes(q)
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRefField1('');
                setRefField2('');
                setRefField3('Việt Nam');
                setRefModalKind('state');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Tỉnh/TP/Bang</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-600 tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="px-3 py-2.5">Tên Tỉnh/TP</th>
                <th className="px-3 py-2.5">Mã Tỉnh/TP</th>
                <th className="px-3 py-2.5">Quốc gia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="px-3 py-2.5 text-slate-900">{s.name}</td>
                  <td className="px-3 py-2.5 text-slate-700 font-mono">{s.code}</td>
                  <td className="px-3 py-2.5 text-slate-700">{s.countryName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // 6. CONFIG: CITIES (Thành phố)
  const renderCitiesConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = cities.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.countryName.toLowerCase().includes(q) ||
        c.stateName.toLowerCase().includes(q)
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white flex flex-col">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingCity(null);
                setCityName('');
                setCityZip('');
                setCityCountry('Việt Nam');
                setCityState('');
                setShowCityModal(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Thành phố</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-500 tabular-nums">{filtered.length} thành phố</div>
        </div>

        <div className="overflow-x-auto flex-1 flex flex-col">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="px-3 py-2.5">Tên</th>
                <th className="px-3 py-2.5">Mã bưu chính</th>
                <th className="px-3 py-2.5">Quốc gia</th>
                <th className="px-3 py-2.5">Tỉnh thành</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            {filtered.length > 0 && (
              <tbody className="divide-y divide-slate-100">
                {filtered.map((city) => (
                  <tr
                    key={city.id}
                    onClick={() => {
                      setEditingCity(city);
                      setCityName(city.name);
                      setCityZip(city.zipCode);
                      setCityCountry(city.countryName);
                      setCityState(city.stateName);
                      setShowCityModal(true);
                    }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="rounded border-slate-300" />
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{city.name}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">{city.zipCode || '—'}</td>
                    <td className="px-3 py-2.5 text-slate-700">{city.countryName}</td>
                    <td className="px-3 py-2.5 text-slate-700">{city.stateName || '—'}</td>
                    <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                      {(isAdmin || city.ownerId === uid) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCity(city)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>

          {filtered.length === 0 && (
            <div className="flex-1 flex items-center justify-center p-10 text-center">
              <p className="text-sm font-bold text-slate-800 max-w-xl leading-relaxed">
                Hiển thị và quản lý danh sách tất cả thành phố có thể được chỉ định cho bản ghi đối
                tác. Lưu ý có thể thiết lập hành động cho từng quốc gia riêng biệt để đảm bảo mọi địa
                chỉ thuộc quốc gia đó phải có thành phố nằm trong danh sách này.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  // 7. CONFIG: COUNTRY GROUPS (Nhóm Quốc gia)
  const renderCountryGroupsConfig = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = countryGroups.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q)
    );

    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-white">
        <div className="border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRefField1('');
                setRefField2('');
                setRefModalKind('group');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
            >
              Mới
            </button>
            <span className="text-sm font-semibold text-slate-800 ml-1">Nhóm Quốc gia</span>
          </div>
          <div className="flex-1 max-w-lg">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full focus-within:border-teal-600">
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
          <div className="text-xs text-slate-600 tabular-nums">
            1-{filtered.length} / {filtered.length}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-semibold">
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" className="rounded border-slate-300" readOnly />
                </th>
                <th className="px-3 py-2.5">Tên</th>
                <th className="px-3 py-2.5 w-48">Mã</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <input type="checkbox" className="rounded border-slate-300" />
                  </td>
                  <td className="px-3 py-2.5 text-slate-900">{g.name}</td>
                  <td className="px-3 py-2.5 text-slate-700 font-mono">{g.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="relative">
      {notice && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {activeTab === 'config_tags'
        ? renderTagsConfig()
        : activeTab === 'config_industries'
        ? renderIndustriesConfig()
        : activeTab === 'config_countries'
        ? renderCountriesConfig()
        : activeTab === 'config_states'
        ? renderStatesConfig()
        : activeTab === 'config_cities'
        ? renderCitiesConfig()
        : activeTab === 'config_country_groups'
        ? renderCountryGroupsConfig()
        : renderContactsMain()}

      {/* Contact Create / Edit Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingContact ? `Chi tiết liên hệ: ${editingContact.name}` : 'Tạo liên hệ mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-4">
                <div className="inline-flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCIsCompany(false)}
                    className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                      !cIsCompany ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Cá nhân
                  </button>
                  <button
                    type="button"
                    onClick={() => setCIsCompany(true)}
                    className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                      cIsCompany ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Công ty
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {AVATAR_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setCAvatarColor(col)}
                      className={`w-5 h-5 rounded-full cursor-pointer ${
                        cAvatarColor === col ? 'ring-2 ring-offset-1 ring-slate-800' : ''
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {cIsCompany ? 'Tên công ty *' : 'Họ và tên *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder={cIsCompany ? 'VD: Công ty TNHH ROAR' : 'VD: Nguyễn Văn A'}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>

                {!cIsCompany && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Công ty trực thuộc</label>
                    <input
                      type="text"
                      list="roar-company-list"
                      value={cParentCompany}
                      onChange={(e) => setCParentCompany(e.target.value)}
                      placeholder="Chọn hoặc nhập tên công ty..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                    <datalist id="roar-company-list">
                      {companyNames.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </div>
                )}

                {!cIsCompany && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Chức danh</label>
                    <input
                      type="text"
                      value={cJobTitle}
                      onChange={(e) => setCJobTitle(e.target.value)}
                      placeholder="VD: Giám đốc kinh doanh"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Điện thoại</label>
                  <input
                    type="text"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    placeholder="028 3822 xxxx"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Di động</label>
                  <input
                    type="text"
                    value={cMobile}
                    onChange={(e) => setCMobile(e.target.value)}
                    placeholder="090x xxx xxx"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={cWebsite}
                    onChange={(e) => setCWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mã số thuế (MST)</label>
                  <input
                    type="text"
                    value={cVat}
                    onChange={(e) => setCVat(e.target.value)}
                    placeholder="031xxxxxxx"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="font-semibold text-slate-500">Địa chỉ & Phân loại</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Đường / Số nhà</label>
                    <input
                      type="text"
                      value={cStreet}
                      onChange={(e) => setCStreet(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thành phố</label>
                    <input
                      type="text"
                      list="roar-city-list"
                      value={cCity}
                      onChange={(e) => setCCity(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                    <datalist id="roar-city-list">
                      {cities.map((ct) => (
                        <option key={ct.id} value={ct.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tỉnh / Bang</label>
                    <input
                      type="text"
                      list="roar-state-list"
                      value={cStateName}
                      onChange={(e) => setCStateName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                    <datalist id="roar-state-list">
                      {states.map((st) => (
                        <option key={st.id} value={st.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã bưu chính</label>
                    <input
                      type="text"
                      value={cZip}
                      onChange={(e) => setCZip(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Quốc gia</label>
                    <select
                      value={cCountryName}
                      onChange={(e) => setCCountryName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white outline-none focus:border-teal-600"
                    >
                      <option value="">— Chọn quốc gia —</option>
                      {DEFAULT_COUNTRIES.map((co) => (
                        <option key={co.code} value={co.name}>
                          {co.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Ngành nghề</label>
                    <select
                      value={cIndustryName}
                      onChange={(e) => setCIndustryName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white outline-none focus:border-teal-600"
                    >
                      <option value="">— Chọn ngành nghề —</option>
                      {industries.map((ind) => (
                        <option key={ind.id} value={ind.name}>
                          {ind.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thẻ liên hệ</label>
                    <input
                      type="text"
                      value={cTagNames}
                      onChange={(e) => setCTagNames(e.target.value)}
                      placeholder="VD: VIP, Nhà cung cấp"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hoạt động tiếp theo</label>
                    <input
                      type="text"
                      value={cActivitySummary}
                      onChange={(e) => setCActivitySummary(e.target.value)}
                      placeholder="VD: Gọi báo giá Q4"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ghi chú nội bộ</label>
                  <textarea
                    rows={2}
                    value={cNotes}
                    onChange={(e) => setCNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div>
                  {editingContact && (isAdmin || editingContact.ownerId === uid) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(editingContact)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa liên hệ</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowContactModal(false)}
                    className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Activity Modal */}
      {activityTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveActivity}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Lên lịch hoạt động · {activityTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setActivityTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nội dung hoạt động</label>
              <input
                type="text"
                autoFocus
                value={activityInput}
                onChange={(e) => setActivityInput(e.target.value)}
                placeholder="VD: Gọi điện xác nhận đơn hàng"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActivityTarget(null)}
                className="px-3.5 py-1.5 font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Lưu hoạt động
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tag Modal */}
      {showTagModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTag}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingTag ? 'Chỉnh sửa Thẻ liên hệ' : 'Tạo Thẻ liên hệ mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTagModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên thẻ *</label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="VD: Khách hàng VIP"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Danh mục cha</label>
                <input
                  type="text"
                  value={tCategory}
                  onChange={(e) => setTCategory(e.target.value)}
                  placeholder="VD: Phân khúc khách hàng"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Màu sắc</label>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setTColor(col)}
                      className={`w-6 h-6 rounded-full cursor-pointer ${
                        tColor === col ? 'ring-2 ring-offset-1 ring-slate-800' : ''
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTagModal(false)}
                className="px-3.5 py-1.5 font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Lưu thẻ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* City Modal */}
      {showCityModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCity}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingCity ? 'Chỉnh sửa Thành phố' : 'Thêm Thành phố mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCityModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên thành phố *</label>
                <input
                  type="text"
                  required
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder="VD: TP. Hồ Chí Minh"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mã bưu chính</label>
                <input
                  type="text"
                  value={cityZip}
                  onChange={(e) => setCityZip(e.target.value)}
                  placeholder="700000"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Quốc gia *</label>
                <select
                  value={cityCountry}
                  onChange={(e) => setCityCountry(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white outline-none focus:border-teal-600"
                >
                  {DEFAULT_COUNTRIES.map((co) => (
                    <option key={co.code} value={co.name}>
                      {co.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tỉnh thành</label>
                <input
                  type="text"
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  placeholder="VD: TP. Hồ Chí Minh"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCityModal(false)}
                className="px-3.5 py-1.5 font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Lưu thành phố
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reference Item Add Modal */}
      {refModalKind && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRefItem}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {refModalKind === 'industry'
                  ? 'Thêm Ngành nghề'
                  : refModalKind === 'state'
                  ? 'Thêm Tỉnh/TP/Bang'
                  : 'Thêm Nhóm Quốc gia'}
              </h3>
              <button
                type="button"
                onClick={() => setRefModalKind(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên *</label>
                <input
                  type="text"
                  required
                  value={refField1}
                  onChange={(e) => setRefField1(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {refModalKind === 'industry' ? 'Tên đầy đủ' : 'Mã'}
                </label>
                <input
                  type="text"
                  value={refField2}
                  onChange={(e) => setRefField2(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-teal-600"
                />
              </div>
              {refModalKind === 'state' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quốc gia</label>
                  <select
                    value={refField3}
                    onChange={(e) => setRefField3(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white outline-none focus:border-teal-600"
                  >
                    {DEFAULT_COUNTRIES.map((co) => (
                      <option key={co.code} value={co.name}>
                        {co.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefModalKind(null)}
                className="px-3.5 py-1.5 font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
