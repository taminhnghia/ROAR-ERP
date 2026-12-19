import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { DEFAULT_ROLES } from '../data/defaultRoles';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { plusDaysISO, todayISO } from '../utils/format';

const inFlightSeeds = new Map<string, Promise<void>>();

function runOncePerKey(key: string, fn: () => Promise<void>): Promise<void> {
  const existing = inFlightSeeds.get(key);
  if (existing) return existing;
  const p = fn().finally(() => {
    inFlightSeeds.delete(key);
  });
  inFlightSeeds.set(key, p);
  return p;
}

export async function ensureDefaultRolesSeeded(): Promise<void> {
  return runOncePerKey('roles', async () => {
    try {
      const adminRoleSnap = await getDoc(doc(db, 'roles', 'admin'));
      if (adminRoleSnap.exists()) return;

      const batch = writeBatch(db);
      for (const role of DEFAULT_ROLES) {
        batch.set(doc(db, 'roles', role.id), {
          ...role,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'roles');
    }
  });
}

export async function ensureDiscussDefaultsSeeded(uid: string): Promise<void> {
  return runOncePerKey(`discuss_${uid}`, async () => {
    try {
      const [
        generalSnap,
        adminChanSnap,
        botSnap,
        cannedSnap,
        callSnap,
        msgSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'discussChannels', 'chan_general')),
        getDoc(doc(db, 'discussChannels', 'chan_administrators')),
        getDoc(doc(db, 'discussChannels', 'chat_odoobot')),
        getDoc(doc(db, 'cannedResponses', 'canned_hello')),
        getDoc(doc(db, 'discussCallHistory', 'call_sample_1')),
        getDoc(doc(db, 'discussChannels', 'chat_odoobot', 'messages', 'msg_welcome_1')),
      ]);

      if (
        generalSnap.exists() &&
        adminChanSnap.exists() &&
        botSnap.exists() &&
        cannedSnap.exists() &&
        callSnap.exists() &&
        msgSnap.exists()
      ) {
        return;
      }

      const batch = writeBatch(db);
      let hasParentWrites = false;

      if (!generalSnap.exists()) {
        batch.set(doc(db, 'discussChannels', 'chan_general'), {
          name: '#General',
          channelType: 'channel',
          description: 'A place to connect and exchange news with colleagues across the company.',
          categoryName: 'None',
          isJoined: true,
          unreadCount: 0,
          lastMessage: 'Chào mừng thành viên mới đến với kênh #General.',
          lastMessageDate: '15 thg 12',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasParentWrites = true;
      }

      if (!adminChanSnap.exists()) {
        batch.set(doc(db, 'discussChannels', 'chan_administrators'), {
          name: '#Administrators',
          channelType: 'channel',
          description: 'General channel for administrators.',
          categoryName: 'None',
          isJoined: true,
          unreadCount: 1,
          lastMessage: 'Hệ thống phân quyền RBAC đã sẵn sàng.',
          lastMessageDate: '15 thg 12',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasParentWrites = true;
      }

      if (!botSnap.exists()) {
        batch.set(doc(db, 'discussChannels', 'chat_odoobot'), {
          name: 'OdooBot',
          channelType: 'chat',
          description: 'Trợ lý hướng dẫn sử dụng Thảo luận nội bộ.',
          categoryName: 'None',
          isJoined: true,
          unreadCount: 1,
          lastMessage: "Hello 👋 Odoo's Discuss application helps you collaborate quickly.",
          lastMessageDate: '15 thg 12',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasParentWrites = true;
      }

      if (!cannedSnap.exists()) {
        batch.set(doc(db, 'cannedResponses', 'canned_hello'), {
          shortcut: '::hello',
          substitution: 'Hello, how may I help you?',
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasParentWrites = true;
      }

      if (!callSnap.exists()) {
        batch.set(doc(db, 'discussCallHistory', 'call_sample_1'), {
          conversationName: 'Họp giao ban Kinh doanh & Kho',
          startedAt: '09:15 15 thg 12',
          endedAt: '09:42 15 thg 12',
          durationLabel: '27phút 14giây',
          hasAudio: true,
          hasVideo: true,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
        hasParentWrites = true;
      }

      if (hasParentWrites) {
        await batch.commit();
      }

      if (!msgSnap.exists()) {
        await setDoc(
          doc(db, 'discussChannels', 'chat_odoobot', 'messages', 'msg_welcome_1'),
          {
            channelId: 'chat_odoobot',
            authorName: 'OdooBot',
            authorUid: uid,
            body: "Hello 👋 Chào mừng bạn đến với phân hệ Thảo luận! Bạn có thể gõ ::hello để dùng câu trả lời soạn sẵn.",
            createdAt: serverTimestamp(),
          }
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'discussChannels');
    }
  });
}

export async function ensureCalendarDefaultsSeeded(
  uid: string,
  ownerName: string
): Promise<void> {
  return runOncePerKey(`calendar_${uid}`, async () => {
    try {
      const calSnap = await getDoc(doc(db, 'calendarSources', 'cal_primary'));
      if (calSnap.exists()) return;

      const batch = writeBatch(db);
      const cleanOwner = (ownerName || 'Tim').trim().slice(0, 80) || 'Tim';

      // 1. Primary Calendar (matching image_5b0f1767.png)
      batch.set(doc(db, 'calendarSources', 'cal_primary'), {
        name: cleanOwner,
        ownerName: cleanOwner,
        sharedWith: '',
        visibility: 'Public by default',
        googleSync: true,
        color: 'coral',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Work Locations (matching image_c7c67763.png)
      const locations = [
        { id: 'loc_home', name: 'Home', address: 'ROAR' },
        { id: 'loc_office', name: 'Office', address: 'ROAR' },
        { id: 'loc_other', name: 'Other', address: 'ROAR' },
      ];
      for (const loc of locations) {
        batch.set(doc(db, 'workLocations', loc.id), {
          name: loc.name,
          address: loc.address,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // 3. Calendar Reminders (matching image_a3edf38f.png, 6 core items within 10-doc batch limit)
      const reminders = [
        { id: 'rem_15m', name: 'Cảnh báo - 15 Phút', channel: 'notification', subtitle: '', minutesBefore: 15 },
        { id: 'rem_30m', name: 'Cảnh báo - 30 Phút', channel: 'notification', subtitle: '', minutesBefore: 30 },
        { id: 'rem_1h', name: 'Cảnh báo - 1 Giờ', channel: 'notification', subtitle: '', minutesBefore: 60 },
        { id: 'rem_1d', name: 'Cảnh báo - 1 Ngày', channel: 'notification', subtitle: '', minutesBefore: 1440 },
        { id: 'rem_email_3h', name: 'Email - 3 giờ', channel: 'email', subtitle: 'Lịch: Lời nhắc', minutesBefore: 180 },
        { id: 'rem_sms_1h', name: 'Tin nhắn văn bản SMS - 1 giờ', channel: 'sms', subtitle: 'Sự kiện trên lịch: Nhắc nhở', minutesBefore: 60 },
      ];
      for (const r of reminders) {
        batch.set(doc(db, 'calendarReminders', r.id), {
          name: r.name,
          channel: r.channel,
          subtitle: r.subtitle,
          minutesBefore: r.minutesBefore,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'calendarSources');
    }
  });
}

export async function ensureTodoDefaultsSeeded(
  uid: string,
  ownerName: string
): Promise<void> {
  return runOncePerKey(`todo_${uid}`, async () => {
    try {
      const flagKey = `roar_todo_seeded_${uid}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
      } catch {
        // ignore storage errors
      }

      const docId = `todo_welcome_${uid}`;
      const snap = await getDoc(doc(db, 'todoItems', docId));
      if (snap.exists()) {
        try {
          localStorage.setItem(flagKey, '1');
        } catch {
          // ignore
        }
        return;
      }

      const batch = writeBatch(db);
      const shortName = (ownerName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim';
      batch.set(doc(db, 'todoItems', docId), {
        title: `Chào mừng ${shortName}!`,
        description: 'Nhấp vào thẻ để chỉnh sửa ghi chú, đặt mức độ ưu tiên sao hoặc chuyển sang cột Hôm nay.',
        stage: 'inbox',
        priority: 0,
        status: 'open',
        dueDate: '',
        activitySummary: '',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // ignore
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'todoItems');
    }
  });
}

export async function ensureAppointmentsDefaultsSeeded(uid: string): Promise<void> {
  return runOncePerKey(`appointments_${uid}`, async () => {
    try {
      const flagKey = `roar_appointments_seeded_${uid}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
      } catch {
        // ignore
      }

      const reminders = [
        { id: 'rem_15m', name: 'Cảnh báo - 15 Phút', channel: 'notification', subtitle: '', minutesBefore: 15 },
        { id: 'rem_30m', name: 'Cảnh báo - 30 Phút', channel: 'notification', subtitle: '', minutesBefore: 30 },
        { id: 'rem_1h', name: 'Cảnh báo - 1 Giờ', channel: 'notification', subtitle: '', minutesBefore: 60 },
        { id: 'rem_2h', name: 'Cảnh báo - 2 Giờ', channel: 'notification', subtitle: '', minutesBefore: 120 },
        { id: 'rem_1d', name: 'Cảnh báo - 1 Ngày', channel: 'notification', subtitle: '', minutesBefore: 1440 },
        { id: 'rem_email_3h', name: 'Email - 3 giờ', channel: 'email', subtitle: 'Lịch: Lời nhắc', minutesBefore: 180 },
        { id: 'rem_email_6h', name: 'Email - 6 giờ', channel: 'email', subtitle: 'Lịch: Lời nhắc', minutesBefore: 360 },
        { id: 'rem_email_1d', name: 'Email - 1 day', channel: 'email', subtitle: 'Lịch: Lời nhắc', minutesBefore: 1440 },
        { id: 'rem_sms_1h', name: 'Tin nhắn văn bản SMS - 1 giờ', channel: 'sms', subtitle: 'Sự kiện trên lịch: Nhắc nhở', minutesBefore: 60 },
      ];

      const [qSnap, ...remSnaps] = await Promise.all([
        getDoc(doc(db, 'appointmentQuestions', 'q_phone')),
        ...reminders.map((r) => getDoc(doc(db, 'calendarReminders', r.id))),
      ]);

      const batch = writeBatch(db);
      let hasWrites = false;

      if (!qSnap.exists()) {
        batch.set(doc(db, 'appointmentQuestions', 'q_phone'), {
          title: 'Số điện thoại',
          placeholder: 'e.g. +1 555-555-5555',
          questionType: 'phone',
          predefinedAnswers: '',
          isDefault: true,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }

      reminders.forEach((r, idx) => {
        if (!remSnaps[idx].exists()) {
          batch.set(doc(db, 'calendarReminders', r.id), {
            name: r.name,
            channel: r.channel,
            subtitle: r.subtitle,
            minutesBefore: r.minutesBefore,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }
      });

      if (hasWrites) {
        await batch.commit();
      }
      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // ignore
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointmentQuestions');
    }
  });
}

export async function ensureKnowledgeDefaultsSeeded(
  uid: string,
  ownerName: string
): Promise<void> {
  return runOncePerKey(`knowledge_${uid}`, async () => {
    try {
      const flagKey = `roar_knowledge_seeded_${uid}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
      } catch {
        // ignore storage errors
      }

      const shortName = (ownerName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim';
      const welcomeId = `know_welcome_${uid}`;
      const helpId = 'know_help';
      const sopTplId = 'know_tpl_sop';

      const [welcomeSnap, helpSnap, sopSnap] = await Promise.all([
        getDoc(doc(db, 'knowledgeArticles', welcomeId)),
        getDoc(doc(db, 'knowledgeArticles', helpId)),
        getDoc(doc(db, 'knowledgeArticles', sopTplId)),
      ]);

      const batch = writeBatch(db);
      let hasWrites = false;

      if (!welcomeSnap.exists()) {
        batch.set(doc(db, 'knowledgeArticles', welcomeId), {
          title: `Chào mừng ${shortName}`,
          iconEmoji: '👋',
          titleColor: '#0F172A',
          category: 'private',
          parentId: '',
          parentTitle: '',
          body: [
            `# Xin chào ${shortName},`,
            `Đây là nơi mà bạn và cả bộ phận có thể tập trung **Kiến thức** cũng như các phương pháp tối ưu nhất của mình! 🚀`,
            ``,
            `## Bước đầu tìm hiểu`,
            `---`,
            `Trang riêng tư này là nơi bạn được thoả sức sử dụng.`,
            `Bạn đã sẵn sàng thử chưa?`,
            ``,
            `Thử các tính năng sau 👇`,
            `- [ ] Đánh dấu ô này để cho biết đã hoàn tất`,
            `- [ ] Nhấp vào bất kỳ đâu, rồi chỉ cần bắt đầu nhập`,
            `- [ ] Bấm Ctrl+Z/⌘+Z để hoàn tác mọi thay đổi`,
            `- [ ] Chọn văn bản để **in đậm**, ~~gạch ngang~~ hoặc *tạo kiểu* cho văn bản đó`,
            `- [ ] Dưới danh sách này, hãy thử sử dụng **lệnh** bằng cách nhập "/"`,
            `  - Thêm một danh sách (/danh sách)`,
            `  - Thêm một dấu phân cách (/dấu phân cách)`,
            `  - Sử dụng /thẻ tiêu đề để chuyển văn bản thành tiêu đề`,
            ``,
            `Bạn đã hiểu rồi chứ? Tiếp theo, hãy thử các tính năng nâng cao nhé 🧠`,
          ].join('\n'),
          isFavorite: true,
          isTemplate: false,
          isLocked: false,
          isTrashed: false,
          sharedAccess: 'private',
          authorName: 'OdooBot',
          createdDateLabel: '12:05 15 thg 12',
          scope: 'private',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }

      if (!helpSnap.exists()) {
        batch.set(doc(db, 'knowledgeArticles', helpId), {
          title: 'Help',
          iconEmoji: '🔑',
          titleColor: '#D99B52',
          category: 'workspace',
          parentId: '',
          parentTitle: '',
          body: [
            `Gather here helpful information for your customers.`,
            ``,
            `You can also use this article as a folder of more detailed articles.`,
          ].join('\n'),
          isFavorite: false,
          isTemplate: false,
          isLocked: false,
          isTrashed: false,
          sharedAccess: 'internal',
          authorName: 'OdooBot',
          createdDateLabel: '12:12 15 thg 12',
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }

      if (!sopSnap.exists()) {
        batch.set(doc(db, 'knowledgeArticles', sopTplId), {
          title: 'Quy trình chuẩn SOP',
          iconEmoji: '📋',
          titleColor: '#714B67',
          category: 'workspace',
          parentId: '',
          parentTitle: '',
          body: [
            `## Mục tiêu quy trình`,
            `---`,
            `Mô tả ngắn gọn phạm vi áp dụng và bộ phận phụ trách.`,
            ``,
            `## Các bước thực hiện`,
            `- [ ] Bước 1: Tiếp nhận yêu cầu và kiểm tra điều kiện đầu vào`,
            `- [ ] Bước 2: Xử lý nghiệp vụ trên hệ thống ROAR ERP`,
            `- [ ] Bước 3: Kiểm tra chất lượng và bàn giao kết quả`,
          ].join('\n'),
          isFavorite: false,
          isTemplate: true,
          isLocked: false,
          isTrashed: false,
          sharedAccess: 'internal',
          authorName: ownerName || 'Tim',
          createdDateLabel: '14:00 15 thg 12',
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }

      if (hasWrites) {
        await batch.commit();
      }
      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // ignore
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'knowledgeArticles');
    }
  });
}

export async function ensureContactsDefaultsSeeded(
  uid: string,
  ownerName: string
): Promise<void> {
  return runOncePerKey(`contacts_${uid}`, async () => {
    try {
      const flagKey = `roar_contacts_seeded_${uid}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
      } catch {
        // ignore storage errors
      }

      const shortName = (ownerName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim';
      const samples = [
        {
          id: 'contact_ernest_reed',
          name: 'Ernest Reed',
          isCompany: false,
          parentCompany: '',
          jobTitle: 'Chuyên viên tư vấn',
          email: '',
          phone: '',
          mobile: '',
          website: '',
          vat: '',
          street: '',
          city: '',
          stateName: '',
          zip: '',
          countryName: '',
          industryName: 'IT/Truyền thông',
          tagNames: '',
          activitySummary: 'Chưa có hoạt động nào',
          notes: '',
          avatarColor: '#3B82F6',
        },
        {
          id: 'contact_lunch_supplier',
          name: 'Lunch Supplier',
          isCompany: true,
          parentCompany: '',
          jobTitle: '',
          email: '',
          phone: '',
          mobile: '',
          website: '',
          vat: '',
          street: '',
          city: '',
          stateName: '',
          zip: '',
          countryName: '',
          industryName: 'Ẩm thực/Khách sạn',
          tagNames: '',
          activitySummary: 'Chưa có hoạt động nào',
          notes: '',
          avatarColor: '#0284C7',
        },
        {
          id: 'contact_roar',
          name: 'ROAR',
          isCompany: true,
          parentCompany: '',
          jobTitle: '',
          email: 'roarcoffee.vn@gmail.com',
          phone: '',
          mobile: '',
          website: 'https://roarcoffee.vn',
          vat: '',
          street: 'Quận 1',
          city: 'TP. Hồ Chí Minh',
          stateName: 'TP. Hồ Chí Minh',
          zip: '700000',
          countryName: 'Việt Nam',
          industryName: 'Ẩm thực/Khách sạn',
          tagNames: '',
          activitySummary: 'Chưa có hoạt động nào',
          notes: 'Công ty chủ quản ROAR ERP',
          avatarColor: '#714B67',
        },
        {
          id: 'contact_tim',
          name: shortName,
          isCompany: false,
          parentCompany: 'ROAR',
          jobTitle: 'Quản trị hệ thống',
          email: 'roarcoffee.vn@gmail.com',
          phone: '',
          mobile: '',
          website: '',
          vat: '',
          street: '',
          city: '',
          stateName: '',
          zip: '',
          countryName: '',
          industryName: 'Ẩm thực/Khách sạn',
          tagNames: '',
          activitySummary: 'Chưa có hoạt động nào',
          notes: '',
          avatarColor: '#714B67',
        },
      ];

      const snaps = await Promise.all(
        samples.map((s) => getDoc(doc(db, 'contacts', s.id)))
      );

      const batch = writeBatch(db);
      let hasWrites = false;

      samples.forEach((s, idx) => {
        if (!snaps[idx].exists()) {
          const { id, ...rest } = s;
          batch.set(doc(db, 'contacts', id), {
            ...rest,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }
      });

      if (hasWrites) {
        await batch.commit();
      }
      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // ignore
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'contacts');
    }
  });
}

export async function ensureCrmDefaultsSeeded(
  uid: string,
  ownerName: string
): Promise<void> {
  return runOncePerKey(`crm_${uid}`, async () => {
    try {
      const flagKey = `roar_crm_seeded_${uid}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
      } catch {
        // ignore storage errors
      }

      const shortName = (ownerName || 'Tim').trim().split(/\s+/).slice(-1)[0] || 'Tim';

      const stages = [
        { id: 'crm_stage_new', name: 'Mới', sequence: 1, isWon: false, teamName: '' },
        { id: 'crm_stage_qualified', name: 'Đủ điều kiện', sequence: 2, isWon: false, teamName: '' },
        { id: 'crm_stage_proposal', name: 'Đề xuất', sequence: 3, isWon: false, teamName: '' },
        { id: 'crm_stage_won', name: 'Đạt', sequence: 4, isWon: true, teamName: '' },
      ];

      const teams = [
        {
          id: 'crm_team_sales',
          name: 'Bán hàng',
          emailAlias: 'info@roar1.odoo.com',
          leaderName: shortName,
          inPipeline: true,
          inQuotations: true,
          accentColor: '#D97706',
        },
        {
          id: 'crm_team_website',
          name: 'Trang web',
          emailAlias: '',
          leaderName: '',
          inPipeline: false,
          inQuotations: true,
          accentColor: '#0284C7',
        },
        {
          id: 'crm_team_pos',
          name: 'POS',
          emailAlias: '',
          leaderName: '',
          inPipeline: false,
          inQuotations: true,
          accentColor: '#6366F1',
        },
        {
          id: 'crm_team_counter',
          name: 'Nhóm bán hàng tại quầy',
          emailAlias: '',
          leaderName: '',
          inPipeline: true,
          inQuotations: false,
          accentColor: '#0D9488',
        },
      ];

      const lostReasons = [
        { id: 'crm_lost_price', name: 'Quá đắt' },
        { id: 'crm_lost_skills', name: 'Chúng ta không có nhân lực/kỹ năng' },
        { id: 'crm_lost_stock', name: 'Không đủ tồn kho' },
      ];

      const activityTypes = [
        { id: 'crm_act_todo', name: 'Việc cần làm', defaultSummary: 'Việc cần làm', delayCount: 5, delayUnit: 'days', category: 'Mặc định' },
        { id: 'crm_act_email', name: 'Email', defaultSummary: 'Email', delayCount: 0, delayUnit: 'days', category: 'Email' },
        { id: 'crm_act_call', name: 'Gọi', defaultSummary: 'Gọi', delayCount: 2, delayUnit: 'days', category: 'Gọi' },
        { id: 'crm_act_meeting', name: 'Cuộc họp', defaultSummary: 'Cuộc họp', delayCount: 0, delayUnit: 'days', category: 'Cuộc họp' },
        { id: 'crm_act_doc', name: 'Tài liệu', defaultSummary: 'Tài liệu', delayCount: 5, delayUnit: 'days', category: 'Tài liệu' },
        { id: 'crm_act_sign', name: 'Chữ ký', defaultSummary: 'Chữ ký', delayCount: 0, delayUnit: 'days', category: 'Tài liệu' },
      ];

      const [stageSnaps, teamSnaps, lostSnaps, actSnaps] = await Promise.all([
        Promise.all(stages.map((s) => getDoc(doc(db, 'crmStages', s.id)))),
        Promise.all(teams.map((t) => getDoc(doc(db, 'crmTeams', t.id)))),
        Promise.all(lostReasons.map((r) => getDoc(doc(db, 'crmLostReasons', r.id)))),
        Promise.all(activityTypes.map((a) => getDoc(doc(db, 'crmActivityTypes', a.id)))),
      ]);

      const batch1 = writeBatch(db);
      let hasBatch1 = false;
      stages.forEach(({ id, ...rest }, idx) => {
        if (!stageSnaps[idx].exists()) {
          batch1.set(doc(db, 'crmStages', id), {
            ...rest,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });
      teams.forEach(({ id, ...rest }, idx) => {
        if (!teamSnaps[idx].exists()) {
          batch1.set(doc(db, 'crmTeams', id), {
            ...rest,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });
      if (hasBatch1) {
        await batch1.commit();
      }

      const batch2 = writeBatch(db);
      let hasBatch2 = false;
      lostReasons.forEach(({ id, ...rest }, idx) => {
        if (!lostSnaps[idx].exists()) {
          batch2.set(doc(db, 'crmLostReasons', id), {
            ...rest,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch2 = true;
        }
      });
      activityTypes.forEach(({ id, ...rest }, idx) => {
        if (!actSnaps[idx].exists()) {
          batch2.set(doc(db, 'crmActivityTypes', id), {
            ...rest,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch2 = true;
        }
      });
      if (hasBatch2) {
        await batch2.commit();
      }

      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // ignore
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'crmStages');
    }
  });
}

export async function seedErpDemoData(uid: string): Promise<void> {
  return runOncePerKey(`seed_demo_${uid}`, async () => {
    try {
      const today = todayISO();

      // 1. Products (5 items)
      const products = [
        {
          id: 'prod_dell_5440',
          sku: 'LAP-DELL-5440',
          name: 'Laptop Dell Latitude 5440 Core i7',
          category: 'Thiết bị CNTT',
          unit: 'Chiếc',
          costPrice: 21500000,
          salePrice: 26900000,
          qtyOnHand: 28,
          qtyReserved: 4,
          minStock: 8,
          warehouse: 'Kho Tổng HCM',
          status: 'active',
        },
        {
          id: 'prod_lg_34',
          sku: 'MON-LG-34WP',
          name: 'Màn hình LG UltraWide 34 inch 2K',
          category: 'Thiết bị hiển thị',
          unit: 'Chiếc',
          costPrice: 8200000,
          salePrice: 10900000,
          qtyOnHand: 15,
          qtyReserved: 2,
          minStock: 5,
          warehouse: 'Kho Tổng HCM',
          status: 'active',
        },
        {
          id: 'prod_keychron_k2',
          sku: 'ACC-KEY-K2PRO',
          name: 'Bàn phím cơ Keychron K2 Pro RGB',
          category: 'Phụ kiện văn phòng',
          unit: 'Bộ',
          costPrice: 1750000,
          salePrice: 2490000,
          qtyOnHand: 6,
          qtyReserved: 0,
          minStock: 10,
          warehouse: 'Kho Hà Nội',
          status: 'active',
        },
        {
          id: 'prod_sihoo_m57',
          sku: 'FUR-SIHOO-M57',
          name: 'Ghế công thái học Sihoo M57 Pro',
          category: 'Nội thất văn phòng',
          unit: 'Chiếc',
          costPrice: 3400000,
          salePrice: 4850000,
          qtyOnHand: 22,
          qtyReserved: 5,
          minStock: 6,
          warehouse: 'Kho Tổng HCM',
          status: 'active',
        },
        {
          id: 'prod_cisco_sw',
          sku: 'NET-CISCO-24P',
          name: 'Switch mạng Cisco Catalyst 24 Port',
          category: 'Hạ tầng mạng',
          unit: 'Thiết bị',
          costPrice: 14500000,
          salePrice: 18900000,
          qtyOnHand: 4,
          qtyReserved: 1,
          minStock: 5,
          warehouse: 'Kho Hà Nội',
          status: 'active',
        },
      ];

      // 2. Stock Moves (3 items)
      const stockMoves = [
        {
          id: 'move_in_001',
          reference: 'WH/IN/2026/001',
          productId: 'prod_dell_5440',
          productName: 'Laptop Dell Latitude 5440 Core i7',
          moveType: 'in',
          quantity: 20,
          warehouse: 'Kho Tổng HCM',
          partnerName: 'Nhà phân phối Synnex FPT',
          status: 'done',
          note: 'Nhập lô hàng quý 4 theo hợp đồng khung',
        },
        {
          id: 'move_out_002',
          reference: 'WH/OUT/2026/002',
          productId: 'prod_sihoo_m57',
          productName: 'Ghế công thái học Sihoo M57 Pro',
          moveType: 'out',
          quantity: 10,
          warehouse: 'Kho Tổng HCM',
          partnerName: 'Công ty CP Công nghệ Minh Khang',
          status: 'done',
          note: 'Xuất giao đơn hàng SO0001',
        },
        {
          id: 'move_in_003',
          reference: 'WH/IN/2026/003',
          productId: 'prod_keychron_k2',
          productName: 'Bàn phím cơ Keychron K2 Pro RGB',
          moveType: 'in',
          quantity: 15,
          warehouse: 'Kho Hà Nội',
          partnerName: 'Công ty TNHH SiliconZ',
          status: 'draft',
          note: 'Chờ kiểm đếm nhập kho Hà Nội',
        },
      ];

      // 3. Sales Orders (3 items)
      const salesOrders = [
        {
          id: 'so_0001',
          orderNumber: 'SO0001',
          customerName: 'Công ty CP Công nghệ Minh Khang',
          customerPhone: '0903 812 455',
          salespersonName: 'Trần Minh Nghĩa',
          orderDate: today,
          status: 'invoiced',
          items: [
            {
              productId: 'prod_dell_5440',
              productName: 'Laptop Dell Latitude 5440 Core i7',
              qty: 4,
              unitPrice: 26900000,
              subtotal: 107600000,
            },
            {
              productId: 'prod_sihoo_m57',
              productName: 'Ghế công thái học Sihoo M57 Pro',
              qty: 10,
              unitPrice: 4850000,
              subtotal: 48500000,
            },
          ],
          subtotal: 156100000,
          taxRate: 8,
          taxAmount: 12488000,
          totalAmount: 168588000,
          invoiceStatus: 'invoiced',
          deliveryStatus: 'done',
          notes: 'Giao tận nơi tại Quận 1, xuất hóa đơn VAT điện tử.',
        },
        {
          id: 'so_0002',
          orderNumber: 'SO0002',
          customerName: 'Tập đoàn Bán lẻ Phương Nam',
          customerPhone: '0918 224 900',
          salespersonName: 'Nguyễn Thảo Vy',
          orderDate: today,
          status: 'confirmed',
          items: [
            {
              productId: 'prod_lg_34',
              productName: 'Màn hình LG UltraWide 34 inch 2K',
              qty: 6,
              unitPrice: 10900000,
              subtotal: 65400000,
            },
          ],
          subtotal: 65400000,
          taxRate: 10,
          taxAmount: 6540000,
          totalAmount: 71940000,
          invoiceStatus: 'to_invoice',
          deliveryStatus: 'pending',
          notes: 'Khách yêu cầu giao trước thứ Sáu tuần này.',
        },
        {
          id: 'so_0003',
          orderNumber: 'SO0003',
          customerName: 'Công ty TNHH Thiết kế Sáng tạo Nova',
          customerPhone: '0987 551 312',
          salespersonName: 'Nguyễn Thảo Vy',
          orderDate: today,
          status: 'quotation',
          items: [
            {
              productId: 'prod_cisco_sw',
              productName: 'Switch mạng Cisco Catalyst 24 Port',
              qty: 2,
              unitPrice: 18900000,
              subtotal: 37800000,
            },
          ],
          subtotal: 37800000,
          taxRate: 10,
          taxAmount: 3780000,
          totalAmount: 41580000,
          invoiceStatus: 'nothing',
          deliveryStatus: 'pending',
          notes: 'Báo giá hiệu lực 15 ngày.',
        },
      ];

      // 4. Invoices (2 items)
      const invoices = [
        {
          id: 'inv_2026_0001',
          invoiceNumber: 'INV/2026/0001',
          type: 'customer_invoice',
          partnerName: 'Công ty CP Công nghệ Minh Khang',
          sourceOrderNumber: 'SO0001',
          invoiceDate: today,
          dueDate: plusDaysISO(15),
          untaxedAmount: 156100000,
          taxAmount: 12488000,
          totalAmount: 168588000,
          amountPaid: 168588000,
          status: 'paid',
          paymentMethod: 'transfer',
        },
        {
          id: 'bill_2026_0001',
          invoiceNumber: 'BILL/2026/0001',
          type: 'vendor_bill',
          partnerName: 'Nhà phân phối Synnex FPT',
          sourceOrderNumber: 'PO0008',
          invoiceDate: today,
          dueDate: plusDaysISO(30),
          untaxedAmount: 430000000,
          taxAmount: 34400000,
          totalAmount: 464400000,
          amountPaid: 200000000,
          status: 'posted',
          paymentMethod: 'bank',
        },
      ];

      // 5. Journal Entries (2 items)
      const journals = [
        {
          id: 'je_2026_0001',
          entryNumber: 'SINV/2026/0001',
          date: today,
          journal: 'Nhật ký Bán hàng',
          reference: 'INV/2026/0001 - Công ty CP Công nghệ Minh Khang',
          debitAccount: '131 - Phải thu khách hàng',
          creditAccount: '511 - Doanh thu bán hàng',
          amount: 168588000,
          status: 'posted',
        },
        {
          id: 'je_2026_0002',
          entryNumber: 'BNK1/2026/0001',
          date: today,
          journal: 'Ngân hàng Vietcombank',
          reference: 'Thu tiền hóa đơn INV/2026/0001',
          debitAccount: '1121 - Tiền gửi ngân hàng',
          creditAccount: '131 - Phải thu khách hàng',
          amount: 168588000,
          status: 'posted',
        },
      ];

      // 6. Employees (4 items)
      const employees = [
        {
          id: 'emp_nv001',
          empCode: 'NV001',
          fullName: 'Trần Minh Nghĩa',
          department: 'Ban Giám Đốc',
          jobTitle: 'Giám đốc Điều hành',
          workEmail: 'nghia.tran@roar-erp.vn',
          workPhone: '0901 234 567',
          contractType: 'full_time',
          baseSalary: 48000000,
          joinDate: '2022-03-01',
          status: 'active',
          uid: uid,
        },
        {
          id: 'emp_nv002',
          empCode: 'NV002',
          fullName: 'Nguyễn Thảo Vy',
          department: 'Kinh doanh',
          jobTitle: 'Trưởng nhóm Bán hàng B2B',
          workEmail: 'vy.nguyen@roar-erp.vn',
          workPhone: '0908 774 112',
          contractType: 'full_time',
          baseSalary: 24500000,
          joinDate: '2023-06-15',
          status: 'active',
          uid: '',
        },
        {
          id: 'emp_nv003',
          empCode: 'NV003',
          fullName: 'Lê Hoàng Nam',
          department: 'Kế toán',
          jobTitle: 'Kế toán trưởng',
          workEmail: 'nam.le@roar-erp.vn',
          workPhone: '0913 552 890',
          contractType: 'full_time',
          baseSalary: 31000000,
          joinDate: '2022-11-10',
          status: 'active',
          uid: '',
        },
        {
          id: 'emp_nv004',
          empCode: 'NV004',
          fullName: 'Phạm Quốc Bảo',
          department: 'Kho vận',
          jobTitle: 'Thủ kho tổng HCM',
          workEmail: 'bao.pham@roar-erp.vn',
          workPhone: '0938 661 404',
          contractType: 'full_time',
          baseSalary: 16500000,
          joinDate: '2024-01-08',
          status: 'on_leave',
          uid: '',
        },
      ];

      // 7. Leave Requests (2 items; Firestore rules require status == 'pending' on create)
      const leaves = [
        {
          id: 'leave_001',
          employeeId: 'emp_nv004',
          employeeName: 'Phạm Quốc Bảo',
          department: 'Kho vận',
          leaveType: 'annual',
          startDate: today,
          endDate: plusDaysISO(2),
          days: 2,
          reason: 'Nghỉ phép năm giải quyết việc gia đình',
          status: 'pending',
        },
        {
          id: 'leave_002',
          employeeId: 'emp_nv002',
          employeeName: 'Nguyễn Thảo Vy',
          department: 'Kinh doanh',
          leaveType: 'remote',
          startDate: plusDaysISO(3),
          endDate: plusDaysISO(3),
          days: 1,
          reason: 'Đi gặp khách hàng khu công nghệ cao Quận 9',
          status: 'pending',
        },
      ];

      // Check existing documents in parallel to keep seeding idempotent
      const [
        prodSnaps,
        moveSnaps,
        soSnaps,
        invSnaps,
        jeSnaps,
        empSnaps,
        leaveSnaps,
      ] = await Promise.all([
        Promise.all(products.map((p) => getDoc(doc(db, 'products', p.id)))),
        Promise.all(stockMoves.map((m) => getDoc(doc(db, 'stockMoves', m.id)))),
        Promise.all(salesOrders.map((s) => getDoc(doc(db, 'salesOrders', s.id)))),
        Promise.all(invoices.map((i) => getDoc(doc(db, 'invoices', i.id)))),
        Promise.all(journals.map((j) => getDoc(doc(db, 'journalEntries', j.id)))),
        Promise.all(employees.map((e) => getDoc(doc(db, 'employees', e.id)))),
        Promise.all(leaves.map((l) => getDoc(doc(db, 'leaveRequests', l.id)))),
      ]);

      // Batch 1: Products + SalesOrders + Invoices + JournalEntries + Employees + LeaveRequests
      const batch1 = writeBatch(db);
      let hasBatch1 = false;

      products.forEach((p, idx) => {
        if (!prodSnaps[idx].exists()) {
          batch1.set(doc(db, 'products', p.id), {
            sku: p.sku,
            name: p.name,
            category: p.category,
            unit: p.unit,
            costPrice: p.costPrice,
            salePrice: p.salePrice,
            qtyOnHand: p.qtyOnHand,
            qtyReserved: p.qtyReserved,
            minStock: p.minStock,
            warehouse: p.warehouse,
            status: p.status,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      salesOrders.forEach(({ id, ...soData }, idx) => {
        if (!soSnaps[idx].exists()) {
          batch1.set(doc(db, 'salesOrders', id), {
            ...soData,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      invoices.forEach(({ id, ...invData }, idx) => {
        if (!invSnaps[idx].exists()) {
          batch1.set(doc(db, 'invoices', id), {
            ...invData,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      journals.forEach(({ id, ...jeData }, idx) => {
        if (!jeSnaps[idx].exists()) {
          batch1.set(doc(db, 'journalEntries', id), {
            ...jeData,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      employees.forEach(({ id, ...empData }, idx) => {
        if (!empSnaps[idx].exists()) {
          batch1.set(doc(db, 'employees', id), {
            ...empData,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      leaves.forEach(({ id, ...lvData }, idx) => {
        if (!leaveSnaps[idx].exists()) {
          batch1.set(doc(db, 'leaveRequests', id), {
            ...lvData,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasBatch1 = true;
        }
      });

      if (hasBatch1) {
        await batch1.commit();
      }

      // Batch 2: Stock Moves (requires products to exist first)
      const movesBatch = writeBatch(db);
      let hasMoves = false;
      stockMoves.forEach((m, idx) => {
        if (!moveSnaps[idx].exists()) {
          movesBatch.set(doc(db, 'stockMoves', m.id), {
            reference: m.reference,
            productId: m.productId,
            productName: m.productName,
            moveType: m.moveType,
            quantity: m.quantity,
            warehouse: m.warehouse,
            partnerName: m.partnerName,
            status: m.status,
            note: m.note,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasMoves = true;
        }
      });

      if (hasMoves) {
        await movesBatch.commit();
      }

      // Approve leave_002 after creation (best effort if user has Admin/HR Edit permission)
      if (!leaveSnaps[1].exists()) {
        try {
          await setDoc(
            doc(db, 'leaveRequests', 'leave_002'),
            { status: 'approved', updatedAt: serverTimestamp() },
            { merge: true }
          );
        } catch {
          // Ignore if non-admin doesn't have hrEdit permission
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seedErpDemoData');
    }
  });
}
