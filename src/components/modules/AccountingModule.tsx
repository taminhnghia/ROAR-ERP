import React, { useMemo, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { Plus, CheckCircle2, CreditCard, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { Invoice, JournalEntry, RoleDefinition } from '../../types/erp';
import {
  formatVND,
  plusDaysISO,
  sanitizeId,
  todayISO,
} from '../../utils/format';

interface AccountingModuleProps {
  activeTab: string;
  uid: string;
  role: RoleDefinition;
  invoices: Invoice[];
  journalEntries: JournalEntry[];
}

const CHART_OF_ACCOUNTS = [
  { code: '1111', name: 'Tiền mặt tại quỹ (VND)', type: 'Tài sản ngắn hạn' },
  { code: '1121', name: 'Tiền gửi ngân hàng Vietcombank', type: 'Tài sản ngắn hạn' },
  { code: '131', name: 'Phải thu của khách hàng', type: 'Công nợ phải thu' },
  { code: '1561', name: 'Giá mua hàng hóa tồn kho', type: 'Hàng tồn kho' },
  { code: '331', name: 'Phải trả cho người bán', type: 'Công nợ phải trả' },
  { code: '3331', name: 'Thuế GTGT phải nộp', type: 'Thuế & Nghĩa vụ' },
  { code: '334', name: 'Phải trả người lao động', type: 'Nhân sự & Lương' },
  { code: '511', name: 'Doanh thu bán hàng và cung cấp dịch vụ', type: 'Doanh thu' },
  { code: '632', name: 'Giá vốn hàng bán', type: 'Chi phí' },
  { code: '642', name: 'Chi phí quản lý doanh nghiệp', type: 'Chi phí' },
];

export const AccountingModule: React.FC<AccountingModuleProps> = ({
  activeTab,
  uid,
  role,
  invoices,
  journalEntries,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | 'customer_invoice' | 'vendor_bill'>('all');
  const [showModal, setShowModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New invoice form
  const [invType, setInvType] = useState<'customer_invoice' | 'vendor_bill'>('customer_invoice');
  const [partnerName, setPartnerName] = useState('');
  const [untaxedAmount, setUntaxedAmount] = useState(10000000);
  const [taxRate, setTaxRate] = useState(8);
  const [paymentMethod, setPaymentMethod] = useState<'bank' | 'cash' | 'transfer'>('transfer');

  const filteredInvoices = useMemo(() => {
    return invoices.filter((i) => typeFilter === 'all' || i.type === typeFilter);
  }, [invoices, typeFilter]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim()) return;
    const id = sanitizeId('inv');
    const prefix = invType === 'customer_invoice' ? 'INV' : 'BILL';
    const invNum = `${prefix}/2026/${String(invoices.length + 1).padStart(4, '0')}`;
    const taxAmount = Math.round((untaxedAmount * taxRate) / 100);
    const totalAmount = untaxedAmount + taxAmount;

    setBusyId('create');
    try {
      await setDoc(doc(db, 'invoices', id), {
        invoiceNumber: invNum,
        type: invType,
        partnerName: partnerName.trim().slice(0, 120),
        sourceOrderNumber: '',
        invoiceDate: todayISO(),
        dueDate: plusDaysISO(15),
        untaxedAmount,
        taxAmount,
        totalAmount,
        amountPaid: 0,
        status: 'draft',
        paymentMethod,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowModal(false);
      setPartnerName('');
      setFeedback(`Đã tạo hóa đơn nháp ${invNum}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `invoices/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePostInvoice = async (inv: Invoice) => {
    setBusyId(inv.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'invoices', inv.id), {
        status: 'posted',
        updatedAt: serverTimestamp(),
      });

      const jeId = sanitizeId('je');
      const isSale = inv.type === 'customer_invoice';
      batch.set(doc(db, 'journalEntries', jeId), {
        entryNumber: `JRN/${inv.invoiceNumber}`,
        date: todayISO(),
        journal: isSale ? 'Nhật ký Bán hàng' : 'Nhật ký Mua hàng',
        reference: `${inv.invoiceNumber} - ${inv.partnerName}`.slice(0, 120),
        debitAccount: isSale ? '131 - Phải thu khách hàng' : '1561 - Hàng hóa tồn kho',
        creditAccount: isSale ? '511 - Doanh thu bán hàng' : '331 - Phải trả người bán',
        amount: inv.totalAmount,
        status: 'posted',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`Đã ghi sổ ${inv.invoiceNumber} và tự động hạch toán bút toán kép.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `invoices/${inv.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePayInvoice = async (inv: Invoice) => {
    setBusyId(inv.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'invoices', inv.id), {
        status: 'paid',
        amountPaid: inv.totalAmount,
        updatedAt: serverTimestamp(),
      });

      const jeId = sanitizeId('je');
      const isSale = inv.type === 'customer_invoice';
      batch.set(doc(db, 'journalEntries', jeId), {
        entryNumber: `PAY/${inv.invoiceNumber}`,
        date: todayISO(),
        journal: inv.paymentMethod === 'cash' ? 'Quỹ tiền mặt' : 'Ngân hàng Vietcombank',
        reference: `Thanh toán ${inv.invoiceNumber} - ${inv.partnerName}`.slice(0, 120),
        debitAccount: isSale ? '1121 - Tiền gửi ngân hàng' : '331 - Phải trả người bán',
        creditAccount: isSale ? '131 - Phải thu khách hàng' : '1121 - Tiền gửi ngân hàng',
        amount: inv.totalAmount,
        status: 'posted',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`Đã ghi nhận thanh toán đủ cho ${inv.invoiceNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `invoices/${inv.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    setBusyId(inv.id);
    try {
      await deleteDoc(doc(db, 'invoices', inv.id));
      setFeedback(`Đã xóa bản nháp ${inv.invoiceNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `invoices/${inv.id}`);
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'journals') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bút toán nhật ký kép</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tự động phát sinh khi ghi sổ hóa đơn hoặc ghi nhận thanh toán
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Số chứng từ</th>
                <th className="py-3 px-4 font-medium">Ngày</th>
                <th className="py-3 px-4 font-medium">Sổ nhật ký</th>
                <th className="py-3 px-4 font-medium">TK Nợ</th>
                <th className="py-3 px-4 font-medium">TK Có</th>
                <th className="py-3 px-4 font-medium">Diễn giải</th>
                <th className="py-3 px-4 font-medium text-right">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {journalEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Chưa có bút toán nhật ký nào.
                  </td>
                </tr>
              ) : (
                journalEntries.map((je) => (
                  <tr key={je.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {je.entryNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {je.date}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{je.journal}</td>
                    <td className="py-3 px-4 text-xs text-slate-800">{je.debitAccount}</td>
                    <td className="py-3 px-4 text-xs text-slate-800">{je.creditAccount}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{je.reference}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatVND(je.amount)}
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

  if (activeTab === 'accounts') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hệ thống Tài khoản Kế toán</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Chuẩn mực kế toán doanh nghiệp Việt Nam (Thông tư 200 / 133)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Mã TK</th>
                <th className="py-3 px-4 font-medium">Tên tài khoản</th>
                <th className="py-3 px-4 font-medium">Phân loại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CHART_OF_ACCOUNTS.map((acc) => (
                <tr key={acc.code} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#714B67]">
                    {acc.code}
                  </td>
                  <td className="py-3 px-4 text-slate-900 font-medium">{acc.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{acc.type}</td>
                </tr>
              ))}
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
            Hóa đơn & Thanh toán
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản lý hóa đơn bán hàng, hóa đơn nhà cung cấp và ghi sổ công nợ
          </p>
        </div>

        {role.accountingCreate && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo hóa đơn mới</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {[
          { id: 'all', label: 'Tất cả hóa đơn' },
          { id: 'customer_invoice', label: 'Hóa đơn bán (Phải thu)' },
          { id: 'vendor_bill', label: 'Hóa đơn mua (Phải trả)' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setTypeFilter(f.id as typeof typeFilter)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              typeFilter === f.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Số hóa đơn</th>
                <th className="py-3 px-4 font-medium">Loại</th>
                <th className="py-3 px-4 font-medium">Đối tác</th>
                <th className="py-3 px-4 font-medium">Hạn thanh toán</th>
                <th className="py-3 px-4 font-medium">Trạng thái</th>
                <th className="py-3 px-4 font-medium text-right">Tổng tiền</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Chưa có hóa đơn nào.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {inv.invoiceNumber}
                      {inv.sourceOrderNumber && (
                        <span className="block text-[11px] font-normal text-slate-400">
                          Nguồn: {inv.sourceOrderNumber}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {inv.type === 'customer_invoice' ? 'Bán hàng' : 'Nhà cung cấp'}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">
                      {inv.partnerName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {inv.dueDate}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      {inv.status === 'draft' && (
                        <span className="text-slate-500">Nháp</span>
                      )}
                      {inv.status === 'posted' && (
                        <span className="text-amber-700">Đã ghi sổ (Chờ TT)</span>
                      )}
                      {inv.status === 'paid' && (
                        <span className="text-emerald-700">Đã thanh toán</span>
                      )}
                      {inv.status === 'cancelled' && (
                        <span className="text-rose-600">Đã hủy</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatVND(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {inv.status === 'draft' && role.accountingPost && (
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => handlePostInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-md cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ghi sổ</span>
                          </button>
                        )}
                        {inv.status === 'posted' && role.accountingPost && (
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => handlePayInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Thanh toán</span>
                          </button>
                        )}
                        {inv.status === 'draft' && role.accountingDelete && (
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => handleDeleteInvoice(inv)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa nháp"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Tạo hóa đơn kế toán
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Loại chứng từ
                </label>
                <select
                  value={invType}
                  onChange={(e) =>
                    setInvType(e.target.value as 'customer_invoice' | 'vendor_bill')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="customer_invoice">Hóa đơn bán hàng (Phải thu)</option>
                  <option value="vendor_bill">Hóa đơn mua hàng (Phải trả)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên khách hàng / Nhà cung cấp *
                </label>
                <input
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giá trị trước thuế (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={untaxedAmount}
                    onChange={(e) => setUntaxedAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    VAT (%)
                  </label>
                  <select
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={0}>0%</option>
                    <option value={8}>8%</option>
                    <option value={10}>10%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phương thức thanh toán
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as 'bank' | 'cash' | 'transfer')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="transfer">Chuyển khoản ngân hàng</option>
                  <option value="bank">Ủy nhiệm chi</option>
                  <option value="cash">Tiền mặt</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create'}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu hóa đơn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
