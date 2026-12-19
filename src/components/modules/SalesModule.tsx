import React, { useMemo, useState } from 'react';
import {
  doc,
  serverTimestamp,
  writeBatch,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  Check,
  Truck,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Product,
  RoleDefinition,
  SalesOrder,
  SalesOrderItem,
} from '../../types/erp';
import {
  formatVND,
  plusDaysISO,
  sanitizeId,
  todayISO,
} from '../../utils/format';

interface SalesModuleProps {
  activeTab: string;
  uid: string;
  userDisplayName: string;
  role: RoleDefinition;
  salesOrders: SalesOrder[];
  products: Product[];
}

export const SalesModule: React.FC<SalesModuleProps> = ({
  activeTab,
  uid,
  userDisplayName,
  role,
  salesOrders,
  products,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [taxRate, setTaxRate] = useState(8);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<SalesOrderItem[]>([
    { productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 },
  ]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesOrders.filter((o) => {
      if (activeTab === 'quotations' && o.status !== 'quotation') return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [salesOrders, activeTab, statusFilter, search]);

  const customersSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; count: number; total: number }
    >();
    for (const o of salesOrders) {
      const existing = map.get(o.customerName) || {
        name: o.customerName,
        phone: o.customerPhone,
        count: 0,
        total: 0,
      };
      existing.count += 1;
      if (o.status !== 'cancelled') existing.total += o.totalAmount || 0;
      map.set(o.customerName, existing);
    }
    return Array.from(map.values());
  }, [salesOrders]);

  const addLineItem = () => {
    if (items.length >= 20) return;
    setItems((prev) => [
      ...prev,
      { productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 },
    ]);
  };

  const updateLineItem = (
    idx: number,
    patch: Partial<SalesOrderItem> & { selectProductId?: string }
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (patch.selectProductId !== undefined) {
          const prod = products.find((p) => p.id === patch.selectProductId);
          if (!prod) return row;
          const qty = row.qty || 1;
          return {
            productId: prod.id,
            productName: prod.name,
            qty,
            unitPrice: prod.salePrice,
            subtotal: qty * prod.salePrice,
          };
        }
        const nextQty = patch.qty !== undefined ? Math.max(1, patch.qty) : row.qty;
        const nextPrice =
          patch.unitPrice !== undefined
            ? Math.max(0, patch.unitPrice)
            : row.unitPrice;
        return {
          ...row,
          ...patch,
          qty: nextQty,
          unitPrice: nextPrice,
          subtotal: nextQty * nextPrice,
        };
      })
    );
  };

  const removeLineItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const draftSubtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const draftTax = Math.round((draftSubtotal * taxRate) / 100);
  const draftTotal = draftSubtotal + draftTax;

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.productId && i.qty > 0);
    if (!customerName.trim() || validItems.length === 0) return;

    const id = sanitizeId('so');
    const orderNum = `SO${String(salesOrders.length + 1).padStart(4, '0')}`;
    setBusyId('create');
    try {
      await setDoc(doc(db, 'salesOrders', id), {
        orderNumber: orderNum,
        customerName: customerName.trim().slice(0, 120),
        customerPhone: customerPhone.trim().slice(0, 30),
        salespersonName: (userDisplayName || 'Nhân viên kinh doanh').slice(0, 80),
        orderDate: todayISO(),
        status: 'quotation',
        items: validItems,
        subtotal: draftSubtotal,
        taxRate,
        taxAmount: draftTax,
        totalAmount: draftTotal,
        invoiceStatus: 'nothing',
        deliveryStatus: 'pending',
        notes: notes.trim().slice(0, 500),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowCreateModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      setItems([{ productId: '', productName: '', qty: 1, unitPrice: 0, subtotal: 0 }]);
      setFeedback(`Đã tạo báo giá ${orderNum}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `salesOrders/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'salesOrders', order.id), {
        status: 'confirmed',
        invoiceStatus: 'to_invoice',
        updatedAt: serverTimestamp(),
      });
      setSelectedOrder({ ...order, status: 'confirmed', invoiceStatus: 'to_invoice' });
      setFeedback(`Đã xác nhận đơn hàng ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeliverOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      const batch = writeBatch(db);
      for (const line of order.items) {
        const prod = products.find((p) => p.id === line.productId);
        if (prod) {
          const moveId = sanitizeId('move');
          batch.set(doc(db, 'stockMoves', moveId), {
            reference: `WH/OUT/${order.orderNumber}`,
            productId: prod.id,
            productName: prod.name,
            moveType: 'out',
            quantity: line.qty,
            warehouse: prod.warehouse,
            partnerName: order.customerName,
            status: 'done',
            note: `Xuất kho giao đơn bán ${order.orderNumber}`,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'products', prod.id), {
            qtyOnHand: Math.max(0, prod.qtyOnHand - line.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'salesOrders', order.id), {
        status: order.invoiceStatus === 'invoiced' ? 'invoiced' : 'delivered',
        deliveryStatus: 'done',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSelectedOrder({
        ...order,
        deliveryStatus: 'done',
        status: order.invoiceStatus === 'invoiced' ? 'invoiced' : 'delivered',
      });
      setFeedback(`Đã xuất kho giao hàng cho ${order.orderNumber} và trừ tồn kho tự động.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateInvoiceFromOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      const batch = writeBatch(db);
      const invId = sanitizeId('inv');
      const invNum = `INV/2026/${String(Math.floor(1000 + Math.random() * 9000))}`;
      batch.set(doc(db, 'invoices', invId), {
        invoiceNumber: invNum,
        type: 'customer_invoice',
        partnerName: order.customerName,
        sourceOrderNumber: order.orderNumber,
        invoiceDate: todayISO(),
        dueDate: plusDaysISO(15),
        untaxedAmount: order.subtotal,
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        amountPaid: 0,
        status: 'draft',
        paymentMethod: 'transfer',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'salesOrders', order.id), {
        status: 'invoiced',
        invoiceStatus: 'invoiced',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSelectedOrder({ ...order, status: 'invoiced', invoiceStatus: 'invoiced' });
      setFeedback(`Đã tạo hóa đơn nháp ${invNum} chuyển sang phân hệ Kế toán.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `invoices`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrder = async (order: SalesOrder) => {
    setBusyId(order.id);
    try {
      await deleteDoc(doc(db, 'salesOrders', order.id));
      if (selectedOrder?.id === order.id) setSelectedOrder(null);
      setFeedback(`Đã xóa báo giá ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'customers') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Danh bạ Khách hàng</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tổng hợp khách hàng phát sinh từ báo giá và đơn bán hàng
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Tên khách hàng / Doanh nghiệp</th>
                <th className="py-3 px-4 font-medium">Điện thoại</th>
                <th className="py-3 px-4 font-medium text-right">Số đơn hàng</th>
                <th className="py-3 px-4 font-medium text-right">Tổng doanh số</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customersSummary.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                    Chưa có dữ liệu khách hàng.
                  </td>
                </tr>
              ) : (
                customersSummary.map((c) => (
                  <tr key={c.name} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-xs">
                      {c.phone || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {c.count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatVND(c.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {activeTab === 'quotations' ? 'Báo giá bán hàng' : 'Quản lý Đơn bán hàng'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tạo báo giá, xác nhận đơn, xuất kho giao hàng và chuyển hóa đơn sang Kế toán
          </p>
        </div>

        {role.salesCreate && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo báo giá mới</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm số đơn hoặc khách hàng..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'quotation', label: 'Báo giá' },
            { id: 'confirmed', label: 'Đã xác nhận' },
            { id: 'delivered', label: 'Đã giao' },
            { id: 'invoiced', label: 'Đã xuất HĐ' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: List + Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`${
            selectedOrder ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Số đơn</th>
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium">Ngày lập</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                      Không có đơn hàng phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedOrder(o)}
                      className={`cursor-pointer transition-colors ${
                        selectedOrder?.id === o.id
                          ? 'bg-[#714B67]/[0.06]'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {o.orderNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{o.customerName}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-xs tabular-nums">
                        {o.orderDate}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {o.status === 'quotation' && (
                          <span className="text-slate-600 font-medium">Báo giá</span>
                        )}
                        {o.status === 'confirmed' && (
                          <span className="text-sky-700 font-medium">Đã xác nhận</span>
                        )}
                        {o.status === 'delivered' && (
                          <span className="text-amber-700 font-medium">Đã giao hàng</span>
                        )}
                        {o.status === 'invoiced' && (
                          <span className="text-emerald-700 font-medium">Đã xuất HĐ</span>
                        )}
                        {o.status === 'cancelled' && (
                          <span className="text-rose-600 font-medium">Đã hủy</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatVND(o.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedOrder && (
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {selectedOrder.orderNumber} · {selectedOrder.orderDate}
                </p>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {selectedOrder.customerName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Phụ trách: {selectedOrder.salespersonName}
                  {selectedOrder.customerPhone ? ` · ${selectedOrder.customerPhone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Buttons respecting RBAC */}
            <div className="flex flex-wrap gap-2">
              {selectedOrder.status === 'quotation' && role.salesApprove && (
                <button
                  type="button"
                  disabled={busyId === selectedOrder.id}
                  onClick={() => handleConfirmOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Xác nhận đơn</span>
                </button>
              )}

              {(selectedOrder.status === 'confirmed' ||
                selectedOrder.status === 'invoiced') &&
                selectedOrder.deliveryStatus === 'pending' &&
                role.salesApprove &&
                role.inventoryAdjust && (
                  <button
                    type="button"
                    disabled={busyId === selectedOrder.id}
                    onClick={() => handleDeliverOrder(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Xuất kho giao hàng</span>
                  </button>
                )}

              {(selectedOrder.status === 'confirmed' ||
                selectedOrder.status === 'delivered') &&
                selectedOrder.invoiceStatus !== 'invoiced' &&
                role.salesApprove &&
                role.accountingCreate && (
                  <button
                    type="button"
                    disabled={busyId === selectedOrder.id}
                    onClick={() => handleCreateInvoiceFromOrder(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Xuất hóa đơn</span>
                  </button>
                )}

              {selectedOrder.status === 'quotation' && role.salesDelete && (
                <button
                  type="button"
                  disabled={busyId === selectedOrder.id}
                  onClick={() => handleDeleteOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa</span>
                </button>
              )}
            </div>

            {/* Line Items */}
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Chi tiết hàng hóa
              </p>
              <div className="divide-y divide-slate-100 text-xs">
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {item.productName}
                      </p>
                      <p className="text-slate-500 font-mono tabular-nums">
                        {item.qty} × {formatVND(item.unitPrice)}
                      </p>
                    </div>
                    <p className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {formatVND(item.subtotal)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tiền hàng trước thuế</span>
                <span className="font-mono tabular-nums">
                  {formatVND(selectedOrder.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Thuế VAT ({selectedOrder.taxRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatVND(selectedOrder.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Tổng thanh toán</span>
                <span className="font-mono tabular-nums">
                  {formatVND(selectedOrder.totalAmount)}
                </span>
              </div>
            </div>

            {selectedOrder.notes && (
              <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg">
                Ghi chú: {selectedOrder.notes}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Create Quotation Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Tạo báo giá bán hàng mới
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Khách hàng *
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tên công ty hoặc khách hàng"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="090x xxx xxx"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Sản phẩm từ Kho hàng *
                  </label>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="text-xs font-medium text-[#714B67] hover:underline cursor-pointer"
                  >
                    + Thêm dòng sản phẩm
                  </button>
                </div>

                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg"
                  >
                    <select
                      required
                      value={item.productId}
                      onChange={(e) =>
                        updateLineItem(idx, { selectProductId: e.target.value })
                      }
                      className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      <option value="">-- Chọn sản phẩm --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Tồn: {p.qtyOnHand})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) =>
                        updateLineItem(idx, { qty: Number(e.target.value) })
                      }
                      className="col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md font-mono tabular-nums"
                    />
                    <div className="col-span-3 text-right text-xs font-mono tabular-nums font-medium text-slate-800">
                      {formatVND(item.subtotal)}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLineItem(idx)}
                      className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Thuế suất VAT (%)
                  </label>
                  <select
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={0}>0% (Không chịu thuế)</option>
                    <option value={8}>8% (VAT ưu đãi)</option>
                    <option value={10}>10% (VAT tiêu chuẩn)</option>
                  </select>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 flex flex-col justify-center items-end">
                  <span className="text-xs text-slate-500">Tổng cộng (gồm VAT)</span>
                  <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                    {formatVND(draftTotal)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú đơn hàng
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create'}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  {busyId === 'create' ? 'Đang lưu...' : 'Lưu báo giá'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
