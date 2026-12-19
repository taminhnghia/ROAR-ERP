import { PermissionKey } from '../../../types/erp';

export type DashboardPeriod = '30d' | '90d' | '365d' | 'all';

export interface DashboardCategoryItem {
  id: string;
  label: string;
  categoryId: string;
  categoryLabel: string;
  requiredPerm?: PermissionKey;
  linkedModule: string;
  description: string;
}

export interface DashboardCategoryGroup {
  id: string;
  label: string;
  items: DashboardCategoryItem[];
}

export const DASHBOARD_GROUPS: DashboardCategoryGroup[] = [
  {
    id: 'sales_grp',
    label: 'BÁN HÀNG',
    items: [
      {
        id: 'sales_main',
        label: 'Bán hàng',
        categoryId: 'sales_grp',
        categoryLabel: 'BÁN HÀNG',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Báo giá, đơn hàng, doanh thu và top sản phẩm/khách hàng/team',
      },
      {
        id: 'sales_products',
        label: 'Sản phẩm',
        categoryId: 'sales_grp',
        categoryLabel: 'BÁN HÀNG',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Hiệu suất doanh thu & sản lượng theo từng mặt hàng và danh mục',
      },
      {
        id: 'sales_pos',
        label: 'POS',
        categoryId: 'sales_grp',
        categoryLabel: 'BÁN HÀNG',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Phiên bán lẻ tại quầy, đơn hàng POS và nhân viên thu ngân',
      },
      {
        id: 'sales_pos_restaurant',
        label: 'POS - Nhà hàng',
        categoryId: 'sales_grp',
        categoryLabel: 'BÁN HÀNG',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Doanh thu theo giờ/ngày, biên lợi nhuận món và doanh thu theo bàn',
      },
      {
        id: 'sales_rental',
        label: 'Cho thuê',
        categoryId: 'sales_grp',
        categoryLabel: 'BÁN HÀNG',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Hợp đồng cho thuê thiết bị, báo giá và khách hàng thuê',
      },
    ],
  },
  {
    id: 'subs_grp',
    label: 'GÓI ĐĂNG KÝ',
    items: [
      {
        id: 'sub_overview',
        label: 'Gói đăng ký',
        categoryId: 'subs_grp',
        categoryLabel: 'GÓI ĐĂNG KÝ',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'MRR định kỳ hàng tháng, tỷ lệ chuyển đổi gói và chu kỳ thanh toán',
      },
      {
        id: 'sub_mrr',
        label: 'Tiến triển MRR',
        categoryId: 'subs_grp',
        categoryLabel: 'GÓI ĐĂNG KÝ',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Biến động MRR mới, nâng cấp, hạ cấp và rời bỏ theo tháng',
      },
      {
        id: 'sub_retention',
        label: 'Tỷ lệ giữ chân',
        categoryId: 'subs_grp',
        categoryLabel: 'GÓI ĐĂNG KÝ',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Tỷ lệ giữ chân ròng, rời bỏ khách hàng/doanh thu và LTV',
      },
      {
        id: 'sub_salesperson',
        label: 'Chuyên viên sales',
        categoryId: 'subs_grp',
        categoryLabel: 'GÓI ĐĂNG KÝ',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Hiệu quả phát triển thuê bao mới và mở rộng theo nhân viên sales',
      },
    ],
  },
  {
    id: 'crm_grp',
    label: 'CRM',
    items: [
      {
        id: 'crm_leads',
        label: 'Lead',
        categoryId: 'crm_grp',
        categoryLabel: 'CRM',
        requiredPerm: 'salesView',
        linkedModule: 'crm',
        description: 'Tỷ lệ chốt lead, giá trị trung bình, thời gian phân công & thắng deal',
      },
      {
        id: 'crm_pipeline',
        label: 'Quy trình',
        categoryId: 'crm_grp',
        categoryLabel: 'CRM',
        requiredPerm: 'salesView',
        linkedModule: 'crm',
        description: 'Phễu cơ hội theo giai đoạn, dự báo doanh thu và tỷ lệ thành công',
      },
    ],
  },
  {
    id: 'fin_grp',
    label: 'TÀI CHÍNH',
    items: [
      {
        id: 'fin_accounting',
        label: 'Kế toán',
        categoryId: 'fin_grp',
        categoryLabel: 'TÀI CHÍNH',
        requiredPerm: 'accountingView',
        linkedModule: 'accounting',
        description: 'Thu nhập, chi phí, phải thu/phải trả và đối chiếu kỳ kế toán',
      },
      {
        id: 'fin_invoicing',
        label: 'Xuất hóa đơn',
        categoryId: 'fin_grp',
        categoryLabel: 'TÀI CHÍNH',
        requiredPerm: 'accountingView',
        linkedModule: 'accounting',
        description: 'Tổng hóa đơn đã xuất, DSO và hóa đơn giá trị cao nhất',
      },
      {
        id: 'fin_ratios',
        label: 'Tiêu chuẩn',
        categoryId: 'fin_grp',
        categoryLabel: 'TÀI CHÍNH',
        requiredPerm: 'accountingView',
        linkedModule: 'accounting',
        description: '10 chỉ số sức khỏe tài chính: biên lợi nhuận, thanh khoản, nợ/vốn',
      },
      {
        id: 'fin_expenses',
        label: 'Chi phí',
        categoryId: 'fin_grp',
        categoryLabel: 'TÀI CHÍNH',
        requiredPerm: 'accountingView',
        linkedModule: 'accounting',
        description: 'Chi phí nhân viên chờ báo cáo, chờ duyệt và chờ hoàn ứng',
      },
    ],
  },
  {
    id: 'log_grp',
    label: 'LOGISTICS',
    items: [
      {
        id: 'log_daily',
        label: 'Hoạt động hàng ngày',
        categoryId: 'log_grp',
        categoryLabel: 'LOGISTICS',
        requiredPerm: 'inventoryView',
        linkedModule: 'inventory',
        description: 'Theo dõi giao hàng trễ, nhập kho trễ và điều chuyển nội bộ',
      },
      {
        id: 'log_operations',
        label: 'Phân tích nghiệp vụ',
        categoryId: 'log_grp',
        categoryLabel: 'LOGISTICS',
        requiredPerm: 'inventoryView',
        linkedModule: 'inventory',
        description: 'Tỷ lệ lấp đầy, giao đúng hạn, lead time và điều chỉnh/hủy hỏng',
      },
      {
        id: 'log_inventory',
        label: 'Số liệu kho',
        categoryId: 'log_grp',
        categoryLabel: 'LOGISTICS',
        requiredPerm: 'inventoryView',
        linkedModule: 'inventory',
        description: 'Tồn kho khả dụng/đặt trước, tuổi tồn kho và tồn kho âm',
      },
      {
        id: 'log_purchase',
        label: 'Phân tích mua hàng & nhà cung cấp',
        categoryId: 'log_grp',
        categoryLabel: 'LOGISTICS',
        requiredPerm: 'inventoryView',
        linkedModule: 'inventory',
        description: 'Đơn mua hàng, lead time nhà cung cấp và tỷ lệ nhập hàng trễ',
      },
      {
        id: 'log_manufacturing',
        label: 'Sản xuất',
        categoryId: 'log_grp',
        categoryLabel: 'LOGISTICS',
        requiredPerm: 'inventoryView',
        linkedModule: 'inventory',
        description: 'Lệnh sản xuất, sản lượng, chỉ số OEE và chi phí đơn vị',
      },
    ],
  },
  {
    id: 'srv_grp',
    label: 'DỊCH VỤ',
    items: [
      {
        id: 'srv_project',
        label: 'Dự án',
        categoryId: 'srv_grp',
        categoryLabel: 'DỊCH VỤ',
        linkedModule: 'todo',
        description: 'Nhiệm vụ theo giai đoạn, trạng thái, giờ ghi nhận và tiến độ đóng',
      },
      {
        id: 'srv_timesheet',
        label: 'Bảng chấm công',
        categoryId: 'srv_grp',
        categoryLabel: 'DỊCH VỤ',
        linkedModule: 'hr',
        description: 'Tỷ lệ giờ tính phí (Billable), chi phí giờ không tính phí theo dự án',
      },
      {
        id: 'srv_helpdesk',
        label: 'Hỗ trợ',
        categoryId: 'srv_grp',
        categoryLabel: 'DỊCH VỤ',
        linkedModule: 'discuss',
        description: 'Phiếu hỗ trợ (Tickets), CSAT, thời gian phản hồi và đóng ticket',
      },
      {
        id: 'srv_phone',
        label: 'Phone',
        categoryId: 'srv_grp',
        categoryLabel: 'DỊCH VỤ',
        linkedModule: 'discuss',
        description: 'Cuộc gọi đến/đi, tổng thời lượng và xếp hạng nhân viên gọi',
      },
    ],
  },
  {
    id: 'mkt_grp',
    label: 'MARKETING',
    items: [
      {
        id: 'mkt_events',
        label: 'Sự kiện',
        categoryId: 'mkt_grp',
        categoryLabel: 'MARKETING',
        linkedModule: 'appointments',
        description: 'Số sự kiện, doanh thu vé, người tham dự và địa điểm tổ chức',
      },
      {
        id: 'mkt_email',
        label: 'Marketing qua email',
        categoryId: 'mkt_grp',
        categoryLabel: 'MARKETING',
        linkedModule: 'crm',
        description: 'Số email đã gửi, tỷ lệ mở, tỷ lệ nhấp và hiệu quả chiến dịch',
      },
    ],
  },
  {
    id: 'web_grp',
    label: 'TRANG WEB',
    items: [
      {
        id: 'web_livechat',
        label: 'Live Chat',
        categoryId: 'web_grp',
        categoryLabel: 'TRANG WEB',
        linkedModule: 'discuss',
        description: 'Phiên trò chuyện trực tuyến, đánh giá hài lòng và hiệu suất bot/agent',
      },
      {
        id: 'web_livechat_ongoing',
        label: 'Live Chat - Ongoing Sessions',
        categoryId: 'web_grp',
        categoryLabel: 'TRANG WEB',
        linkedModule: 'discuss',
        description: 'Giám sát các phiên live chat đang diễn ra, ngôn ngữ và chuyên môn',
      },
      {
        id: 'web_ecommerce',
        label: 'Thương mại điện tử',
        categoryId: 'web_grp',
        categoryLabel: 'TRANG WEB',
        requiredPerm: 'salesView',
        linkedModule: 'sales',
        description: 'Giỏ hàng, đơn hàng trực tuyến, giỏ hàng bỏ dở và doanh thu web',
      },
    ],
  },
  {
    id: 'hr_grp',
    label: 'NHÂN SỰ',
    items: [
      {
        id: 'hr_payroll',
        label: 'Bảng lương',
        categoryId: 'hr_grp',
        categoryLabel: 'NHÂN SỰ',
        requiredPerm: 'hrView',
        linkedModule: 'hr',
        description: 'Chi phí sử dụng lao động, lương thực nhận, FTE và phân tích lương',
      },
      {
        id: 'hr_employee',
        label: 'Employee',
        categoryId: 'hr_grp',
        categoryLabel: 'NHÂN SỰ',
        requiredPerm: 'hrView',
        linkedModule: 'hr',
        description: 'Biểu đồ tháp nhân sự theo độ tuổi, phòng ban và xếp hạng đánh giá',
      },
    ],
  },
];

export const ALL_DASHBOARD_ITEMS: DashboardCategoryItem[] =
  DASHBOARD_GROUPS.flatMap((g) => g.items);

export const PERIOD_OPTIONS: { id: DashboardPeriod; label: string }[] = [
  { id: '30d', label: '30 ngày qua' },
  { id: '90d', label: '90 ngày qua' },
  { id: '365d', label: '365 ngày qua' },
  { id: 'all', label: 'Toàn thời gian' },
];

export interface DashboardConfigPrefs {
  defaultDashboardId: string;
  defaultPeriod: DashboardPeriod;
  compactNumbers: boolean;
  hiddenDashboardIds: string[];
  favoriteDashboardIds: string[];
}

export const DEFAULT_DASHBOARD_PREFS: DashboardConfigPrefs = {
  defaultDashboardId: 'sales_main',
  defaultPeriod: 'all',
  compactNumbers: true,
  hiddenDashboardIds: [],
  favoriteDashboardIds: ['sales_main', 'crm_pipeline', 'fin_accounting', 'hr_payroll'],
};
