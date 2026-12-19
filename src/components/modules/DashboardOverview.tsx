import React from 'react';
import { ArrowRight, AlertTriangle, TrendingUp, Package, Users, FileText } from 'lucide-react';
import {
  Employee,
  Invoice,
  LeaveRequest,
  Product,
  RoleDefinition,
  SalesOrder,
} from '../../types/erp';
import { formatNumber, formatVND } from '../../utils/format';

interface DashboardOverviewProps {
  role: RoleDefinition;
  salesOrders: SalesOrder[];
  invoices: Invoice[];
  products: Product[];
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  onNavigateModule: (moduleId: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  role,
  salesOrders,
  invoices,
  products,
  employees,
  leaveRequests,
  onNavigateModule,
}) => {
  const totalSales = salesOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((acc, o) => acc + (o.totalAmount || 0), 0);

  const collectedRevenue = invoices
    .filter((i) => i.type === 'customer_invoice' && i.status !== 'cancelled')
    .reduce((acc, i) => acc + (i.amountPaid || 0), 0);

  const receivableOpen = invoices
    .filter((i) => i.type === 'customer_invoice' && i.status === 'posted')
    .reduce((acc, i) => acc + Math.max(0, (i.totalAmount || 0) - (i.amountPaid || 0)), 0);

  const inventoryValue = products.reduce(
    (acc, p) => acc + (p.qtyOnHand || 0) * (p.costPrice || 0),
    0
  );
  const lowStockProducts = products.filter((p) => p.qtyOnHand <= p.minStock);
  const pendingLeaves = leaveRequests.filter((l) => l.status === 'pending');

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Báo cáo tổng quan điều hành
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tổng hợp số liệu thời gian thực từ Bán hàng, Kế toán, Kho hàng và Nhân sự
          </p>
        </div>
        <div className="text-xs text-slate-500">
          Vai trò: <strong className="text-slate-800">{role.name}</strong>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Tổng giá trị đơn bán</span>
            <TrendingUp className="w-4 h-4 text-[#714B67]" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {role.salesView ? formatVND(totalSales) : 'Hạn chế quyền'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {role.salesView ? `${salesOrders.length} đơn hàng / báo giá` : 'Cần quyền salesView'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Thực thu & Công nợ</span>
            <FileText className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {role.accountingView ? formatVND(collectedRevenue) : 'Hạn chế quyền'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {role.accountingView
              ? `Phải thu mở: ${formatVND(receivableOpen)}`
              : 'Cần quyền accountingView'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Giá trị tồn kho</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {role.inventoryView ? formatVND(inventoryValue) : 'Hạn chế quyền'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {role.inventoryView
              ? `${formatNumber(products.length)} mã SKU · ${lowStockProducts.length} dưới định mức`
              : 'Cần quyền inventoryView'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium">Nhân sự & Nghỉ phép</span>
            <Users className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {role.hrView ? `${employees.length} nhân sự` : 'Hạn chế quyền'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {pendingLeaves.length} đơn nghỉ phép chờ duyệt
          </p>
        </div>
      </div>

      {/* Operational Alerts + Quick Module Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Đơn bán hàng gần đây
            </h2>
            {role.salesView && (
              <button
                type="button"
                onClick={() => onNavigateModule('sales')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#714B67] hover:underline cursor-pointer"
              >
                <span>Mở phân hệ Bán hàng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {!role.salesView ? (
            <div className="p-6 text-xs text-slate-500">
              Vai trò hiện tại chưa được cấp quyền xem đơn bán hàng.
            </div>
          ) : salesOrders.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              Chưa có đơn hàng nào trong hệ thống.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4 font-medium">Số đơn</th>
                    <th className="py-2.5 px-4 font-medium">Khách hàng</th>
                    <th className="py-2.5 px-4 font-medium">Trạng thái</th>
                    <th className="py-2.5 px-4 font-medium text-right">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesOrders.slice(0, 6).map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                        {o.orderNumber}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{o.customerName}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {o.status === 'quotation' && 'Báo giá'}
                        {o.status === 'confirmed' && 'Đã xác nhận'}
                        {o.status === 'delivered' && 'Đã giao hàng'}
                        {o.status === 'invoiced' && 'Đã xuất HĐ'}
                        {o.status === 'cancelled' && 'Đã hủy'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatVND(o.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Cảnh báo định mức tồn kho
            </h2>
            {role.inventoryView && (
              <button
                type="button"
                onClick={() => onNavigateModule('inventory')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#714B67] hover:underline cursor-pointer"
              >
                <span>Mở Kho hàng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {!role.inventoryView ? (
            <div className="p-6 text-xs text-slate-500">
              Vai trò hiện tại chưa được cấp quyền xem tồn kho.
            </div>
          ) : lowStockProducts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              Tất cả mặt hàng đều đang ở mức tồn kho an toàn.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockProducts.map((p) => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {p.sku} · {p.warehouse}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-amber-700 shrink-0 font-mono text-xs tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      {p.qtyOnHand}/{p.minStock} {p.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
