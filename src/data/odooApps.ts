import { AppModuleTile } from '../types/erp';

export const ODOO_APP_TILES: AppModuleTile[] = [
  // Row 1
  { id: 'discuss', label: 'Thảo luận', implemented: true, category: 'productivity', description: 'Kênh trao đổi nội bộ, nhắn tin trực tiếp, cuộc gọi và cấu hình thông báo.', iconKey: 'discuss' },
  { id: 'meeting', label: 'Phòng họp', implemented: true, category: 'productivity', description: 'Đặt lịch phòng họp theo dòng thời gian, quản lý phòng và chế độ máy tính bảng.', iconKey: 'meeting' },
  { id: 'calendar', label: 'Lịch', implemented: true, category: 'productivity', description: 'Lịch làm việc đồng bộ cuộc hẹn khách hàng, nhắc nhở và lịch nội bộ.', iconKey: 'calendar' },
  { id: 'todo', label: 'Việc cần làm', implemented: true, category: 'productivity', description: 'Danh sách công việc cá nhân và nhắc việc nhanh.', iconKey: 'todo' },
  { id: 'appointments', label: 'Lịch hẹn', implemented: true, category: 'productivity', description: 'Trang đặt lịch hẹn tự động với khách hàng và đối tác.', iconKey: 'appointments' },
  { id: 'knowledge', label: 'Kiến thức', implemented: true, category: 'productivity', description: 'Cơ sở tri thức nội bộ, quy trình SOP và tài liệu hướng dẫn.', iconKey: 'knowledge' },

  // Row 2
  { id: 'contacts', label: 'Liên hệ', implemented: true, category: 'core', description: 'Danh bạ tập trung khách hàng, nhà cung cấp và đối tác.', iconKey: 'contacts' },
  { id: 'crm', label: 'CRM', implemented: true, category: 'core', description: 'Quản lý cơ hội bán hàng, pipeline và chăm sóc khách hàng.', iconKey: 'crm' },
  { id: 'sales', label: 'Bán hàng', implemented: true, requiredPerm: 'salesView', category: 'core', description: 'Quản lý báo giá, đơn bán hàng, giao hàng và xuất hóa đơn tích hợp.', iconKey: 'sales' },
  { id: 'overview', label: 'Báo cáo tổng quan', implemented: true, category: 'core', description: 'Bảng điều hành chỉ số doanh thu, tồn kho, công nợ và nhân sự.', iconKey: 'overview' },
  { id: 'subscriptions', label: 'Đăng ký', implemented: false, category: 'finance', description: 'Quản lý hợp đồng định kỳ và gia hạn gói dịch vụ.', iconKey: 'subscriptions' },
  { id: 'rental', label: 'Cho thuê', implemented: false, category: 'operations', description: 'Theo dõi hợp đồng cho thuê thiết bị và lịch thu hồi.', iconKey: 'rental' },

  // Row 3
  { id: 'pos', label: 'POS', implemented: false, category: 'core', description: 'Điểm bán lẻ tại quầy tích hợp xuất kho và thanh toán tức thì.', iconKey: 'pos' },
  { id: 'ai', label: 'AI', implemented: false, category: 'productivity', description: 'Trợ lý phân tích dữ liệu và gợi ý tự động hóa quy trình.', iconKey: 'ai' },
  { id: 'kitchen', label: 'Màn hình nhà bếp', implemented: false, category: 'operations', description: 'Màn hình điều phối đơn chế biến theo thời gian thực.', iconKey: 'kitchen' },
  { id: 'accounting', label: 'Kế toán', implemented: true, requiredPerm: 'accountingView', category: 'finance', description: 'Hóa đơn bán/mua, bút toán nhật ký kép, công nợ và thanh toán.', iconKey: 'accounting' },
  { id: 'equity', label: 'Vốn chủ sở hữu', implemented: false, category: 'finance', description: 'Theo dõi cổ phần, vốn góp và phân phối lợi nhuận.', iconKey: 'equity' },
  { id: 'documents_db', label: 'Cơ sở dữ liệu', implemented: false, category: 'system', description: 'Quản trị cấu trúc bảng dữ liệu và kết nối đồng bộ.', iconKey: 'documents_db' },

  // Row 4
  { id: 'esg', label: 'ESG', implemented: false, category: 'finance', description: 'Báo cáo phát triển bền vững và phát thải doanh nghiệp.', iconKey: 'esg' },
  { id: 'documents', label: 'Tài liệu', implemented: false, category: 'productivity', description: 'Lưu trữ số hóa chứng từ, hợp đồng và hóa đơn điện tử.', iconKey: 'documents' },
  { id: 'project', label: 'Dự án', implemented: false, category: 'operations', description: 'Quản lý tiến độ dự án, nhiệm vụ và phân bổ nguồn lực.', iconKey: 'project' },
  { id: 'timesheets', label: 'Bảng chấm công', implemented: false, category: 'hr', description: 'Ghi nhận giờ làm theo dự án và tính chi phí nhân công.', iconKey: 'timesheets' },
  { id: 'planning', label: 'Kế hoạch', implemented: false, category: 'operations', description: 'Lập lịch ca làm việc và điều phối nhân sự theo tuần.', iconKey: 'planning' },
  { id: 'helpdesk', label: 'Hỗ trợ', implemented: false, category: 'core', description: 'Tiếp nhận phiếu yêu cầu hỗ trợ khách hàng và SLA.', iconKey: 'helpdesk' },

  // Row 5
  { id: 'website', label: 'Trang web', implemented: false, category: 'marketing', description: 'Trình dựng website doanh nghiệp và thương mại điện tử.', iconKey: 'website' },
  { id: 'elearning', label: 'Học online', implemented: false, category: 'hr', description: 'Cổng đào tạo nội bộ và khóa học hội nhập nhân viên.', iconKey: 'elearning' },
  { id: 'social', label: 'Marketing trên M...', implemented: false, category: 'marketing', description: 'Quản lý bài đăng và tương tác mạng xã hội đa kênh.', iconKey: 'social' },
  { id: 'marketing_auto', label: 'Tự động hóa mar...', implemented: false, category: 'marketing', description: 'Thiết lập kịch bản nuôi dưỡng khách hàng tự động.', iconKey: 'marketing_auto' },
  { id: 'email_marketing', label: 'Marketing qua e...', implemented: false, category: 'marketing', description: 'Gửi chiến dịch email và đo lường tỷ lệ mở, nhấp chuột.', iconKey: 'email_marketing' },
  { id: 'sms_marketing', label: 'Marketing qua SMS', implemented: false, category: 'marketing', description: 'Chiến dịch tin nhắn chăm sóc khách hàng qua SMS.', iconKey: 'sms_marketing' },

  // Row 6
  { id: 'events', label: 'Sự kiện', implemented: false, category: 'marketing', description: 'Tổ chức hội thảo, bán vé và check-in khách mời.', iconKey: 'events' },
  { id: 'surveys', label: 'Khảo sát', implemented: false, category: 'marketing', description: 'Khảo sát mức độ hài lòng khách hàng và nhân viên.', iconKey: 'surveys' },
  { id: 'purchase', label: 'Mua hàng', implemented: false, category: 'operations', description: 'Đề nghị mua hàng, đơn mua nhà cung cấp và nhập kho.', iconKey: 'purchase' },
  { id: 'inventory', label: 'Tồn kho', implemented: true, requiredPerm: 'inventoryView', category: 'operations', description: 'Quản lý danh mục SKU, tồn kho thực tế, phiếu nhập/xuất và cảnh báo.', iconKey: 'inventory' },
  { id: 'manufacturing', label: 'Sản xuất', implemented: false, category: 'operations', description: 'Định mức BOM, lệnh sản xuất và hoạch định MRP.', iconKey: 'manufacturing' },
  { id: 'shopfloor', label: 'Xưởng', implemented: false, category: 'operations', description: 'Giám sát công đoạn sản xuất tại phân xưởng.', iconKey: 'shopfloor' },

  // Row 7
  { id: 'quality', label: 'Chất lượng', implemented: false, category: 'operations', description: 'Điểm kiểm tra chất lượng đầu vào và thành phẩm QC.', iconKey: 'quality' },
  { id: 'barcode', label: 'Mã vạch', implemented: false, category: 'operations', description: 'Quét mã vạch kiểm kê và đóng gói giao hàng nhanh.', iconKey: 'barcode' },
  { id: 'maintenance', label: 'Bảo dưỡng', implemented: false, category: 'operations', description: 'Lịch bảo trì định kỳ máy móc và thiết bị.', iconKey: 'maintenance' },
  { id: 'repairs', label: 'Sửa chữa', implemented: false, category: 'operations', description: 'Quản lý phiếu sửa chữa bảo hành sản phẩm.', iconKey: 'repairs' },
  { id: 'plm', label: 'QLVĐSP', implemented: false, category: 'operations', description: 'Quản lý vòng đời sản phẩm và thay đổi kỹ thuật ECO.', iconKey: 'plm' },
  { id: 'sign', label: 'Ký tên', implemented: false, category: 'productivity', description: 'Ký số hợp đồng và văn bản điện tử trực tuyến.', iconKey: 'sign' },

  // Row 8
  { id: 'hr', label: 'Nhân viên', implemented: true, requiredPerm: 'hrView', category: 'hr', description: 'Hồ sơ nhân sự, hợp đồng lao động, cơ cấu phòng ban và lương.', iconKey: 'hr' },
  { id: 'appraisal', label: 'Đánh giá', implemented: false, category: 'hr', description: 'Đánh giá KPI định kỳ và lộ trình thăng tiến.', iconKey: 'appraisal' },
  { id: 'attendance', label: 'Chấm công', implemented: false, category: 'hr', description: 'Theo dõi giờ vào/ra và tổng hợp công tháng.', iconKey: 'attendance' },
  { id: 'recruitment', label: 'Tuyển dụng', implemented: false, category: 'hr', description: 'Quản lý tin tuyển dụng và quy trình phỏng vấn ứng viên.', iconKey: 'recruitment' },
  { id: 'referrals', label: 'Giới thiệu', implemented: false, category: 'hr', description: 'Chương trình nhân viên giới thiệu ứng viên nội bộ.', iconKey: 'referrals' },
  { id: 'timeoff', label: 'Ngày nghỉ', implemented: true, category: 'hr', description: 'Đăng ký nghỉ phép, làm từ xa và phê duyệt nghỉ phép.', iconKey: 'timeoff' },

  // Row 9
  { id: 'fleet', label: 'Đội xe', implemented: false, category: 'operations', description: 'Quản lý phương tiện, nhiên liệu và lịch đăng kiểm.', iconKey: 'fleet' },
  { id: 'payroll', label: 'Bảng lương', implemented: false, category: 'hr', description: 'Tính lương, khấu trừ bảo hiểm, thuế TNCN và phiếu lương.', iconKey: 'payroll' },
  { id: 'expenses', label: 'Chi phí', implemented: false, category: 'finance', description: 'Đề nghị hoàn ứng công tác phí và chi phí nhân viên.', iconKey: 'expenses' },
  { id: 'frontdesk', label: 'Quầy lễ tân', implemented: false, category: 'hr', description: 'Check-in khách đến làm việc và thông báo người tiếp đón.', iconKey: 'frontdesk' },
  { id: 'lunch', label: 'Bữa ăn', implemented: false, category: 'hr', description: 'Đặt suất ăn văn phòng cho nhân viên hàng ngày.', iconKey: 'lunch' },
  { id: 'livechat', label: 'Trò chuyện trực ti...', implemented: false, category: 'marketing', description: 'Kênh chat trực tuyến hỗ trợ khách truy cập website.', iconKey: 'livechat' },

  // Row 10
  { id: 'data_cleaning', label: 'Làm sạch Dữ liệu', implemented: false, category: 'system', description: 'Khử trùng lặp và chuẩn hóa danh bạ dữ liệu.', iconKey: 'data_cleaning' },
  { id: 'approvals', label: 'Phê duyệt', implemented: true, category: 'productivity', description: 'Trung tâm phê duyệt tập trung đơn hàng, phiếu kho và nghỉ phép.', iconKey: 'approvals' },
  { id: 'whatsapp', label: 'WhatsApp', implemented: false, category: 'marketing', description: 'Tích hợp gửi tin nhắn và chăm sóc qua WhatsApp.', iconKey: 'whatsapp' },
  { id: 'voip', label: 'Điện thoại', implemented: false, category: 'productivity', description: 'Tổng đài VoIP gọi trực tiếp từ hồ sơ khách hàng.', iconKey: 'voip' },
  { id: 'iot', label: 'IoT', implemented: false, category: 'operations', description: 'Kết nối cân điện tử, máy in tem và thiết bị IoT.', iconKey: 'iot' },
  { id: 'marketing_cards', label: 'Thiệp marketing', implemented: false, category: 'marketing', description: 'Thiết kế thẻ chia sẻ mạng xã hội đồng bộ.', iconKey: 'marketing_cards' },

  // Row 11
  { id: 'obox', label: 'Obox', implemented: false, category: 'system', description: 'Kho lưu trữ đám mây và đồng bộ tệp doanh nghiệp.', iconKey: 'obox' },
  { id: 'apps', label: 'Ứng dụng', implemented: false, category: 'system', description: 'Cửa hàng cài đặt và nâng cấp phân hệ ERP.', iconKey: 'apps' },
  { id: 'settings', label: 'Cài đặt', implemented: true, requiredPerm: 'settingsView', category: 'system', description: 'Cấu hình doanh nghiệp, quản lý người dùng và ma trận phân quyền RBAC.', iconKey: 'settings' },
];
