import React, { useEffect, useMemo, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  Check,
  Trash2,
  X,
  ExternalLink,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { Invoice, Product, RoleDefinition, SalesOrder, StockMove } from '../../types/erp';
import { formatNumber, formatVND, sanitizeId } from '../../utils/format';

interface InventoryModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  role: RoleDefinition;
  products: Product[];
  stockMoves: StockMove[];
  salesOrders?: SalesOrder[];
  invoices?: Invoice[];
  deepLink?: { query: string; nonce: number } | null;
  onNavigateModule?: (moduleId: string, tabId?: string, query?: string) => void;
}

export const InventoryModule: React.FC<InventoryModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  role,
  products,
  stockMoves,
  salesOrders = [],
  invoices = [],
  deepLink,
  onNavigateModule,
}) => {
  const [search, setSearch] = useState('');
  const [showProductModal, setShowProductModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (deepLink?.query) {
      setSearch(deepLink.query);
    }
  }, [deepLink?.nonce]);

  // Product form
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Thiết bị CNTT');
  const [unit, setUnit] = useState('Chiếc');
  const [costPrice, setCostPrice] = useState(1000000);
  const [salePrice, setSalePrice] = useState(1450000);
  const [qtyOnHand, setQtyOnHand] = useState(10);
  const [minStock, setMinStock] = useState(5);
  const [warehouse, setWarehouse] = useState('Kho Tổng HCM');

  // Stock move form
  const [moveProductId, setMoveProductId] = useState('');
  const [moveType, setMoveType] = useState<'in' | 'out' | 'adjust'>('in');
  const [moveQty, setMoveQty] = useState(5);
  const [partnerName, setPartnerName] = useState('');
  const [moveNote, setMoveNote] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.warehouse.toLowerCase().includes(q)
    );
  }, [products, search]);

  const filteredMoves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockMoves.filter(
      (m) =>
        !q ||
        m.reference.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        m.warehouse.toLowerCase().includes(q) ||
        (m.partnerName || '').toLowerCase().includes(q) ||
        (m.note || '').toLowerCase().includes(q)
    );
  }, [stockMoves, search]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !name.trim()) return;
    const id = sanitizeId('prod');
    setBusyId('create-prod');
    try {
      await setDoc(doc(db, 'products', id), {
        sku: sku.trim().toUpperCase().slice(0, 40),
        name: name.trim().slice(0, 120),
        category: category.trim().slice(0, 60),
        unit: unit.trim().slice(0, 24),
        costPrice: Math.max(0, costPrice),
        salePrice: Math.max(0, salePrice),
        qtyOnHand: Math.max(0, qtyOnHand),
        qtyReserved: 0,
        minStock: Math.max(0, minStock),
        warehouse: warehouse.trim().slice(0, 80),
        status: 'active',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowProductModal(false);
      setSku('');
      setName('');
      setFeedback(`Đã thêm vật tư ${sku.toUpperCase()} vào danh mục kho.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMove = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === moveProductId);
    if (!prod || moveQty <= 0) return;

    const id = sanitizeId('move');
    const prefix = moveType === 'in' ? 'IN' : moveType === 'out' ? 'OUT' : 'ADJ';
    const ref = `WH/${prefix}/${String(stockMoves.length + 1).padStart(3, '0')}`;

    setBusyId('create-move');
    try {
      await setDoc(doc(db, 'stockMoves', id), {
        reference: ref,
        productId: prod.id,
        productName: prod.name,
        moveType,
        quantity: moveQty,
        warehouse: prod.warehouse,
        partnerName: partnerName.trim().slice(0, 120),
        status: 'draft',
        note: moveNote.trim().slice(0, 300),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowMoveModal(false);
      setPartnerName('');
      setMoveNote('');
      setFeedback(`Đã tạo phiếu kho nháp ${ref}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stockMoves/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleValidateMove = async (move: StockMove) => {
    const prod = products.find((p) => p.id === move.productId);
    if (!prod) return;

    setBusyId(move.id);
    try {
      const batch = writeBatch(db);
      let nextQty = prod.qtyOnHand;
      if (move.moveType === 'in') nextQty += move.quantity;
      else if (move.moveType === 'out') nextQty = Math.max(0, prod.qtyOnHand - move.quantity);
      else nextQty = move.quantity;

      batch.update(doc(db, 'stockMoves', move.id), {
        status: 'done',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'products', prod.id), {
        qtyOnHand: nextQty,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFeedback(`Đã xác nhận phiếu ${move.reference} và cập nhật tồn kho thực tế.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stockMoves/${move.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    setBusyId(prod.id);
    try {
      await deleteDoc(doc(db, 'products', prod.id));
      setFeedback(`Đã xóa sản phẩm ${prod.sku}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${prod.id}`);
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'moves') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Phiếu Nhập / Xuất / Kiểm kê kho
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Xác nhận phiếu để đồng bộ số lượng tồn kho thực tế
            </p>
          </div>
          {role.inventoryCreate && (
            <button
              type="button"
              onClick={() => setShowMoveModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo phiếu kho</span>
            </button>
          )}
        </div>

        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu, đơn nguồn, sản phẩm..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Mã phiếu & Liên kết</th>
                  <th className="py-3 px-4 font-medium">Loại</th>
                  <th className="py-3 px-4 font-medium">Sản phẩm</th>
                  <th className="py-3 px-4 font-medium">Đối tác / Kho</th>
                  <th className="py-3 px-4 font-medium text-right">Số lượng</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMoves.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                      Chưa có phiếu kho nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredMoves.map((m) => {
                    const linkedOrder = salesOrders.find(
                      (o) =>
                        m.reference.includes(o.orderNumber) ||
                        (m.note || '').includes(o.orderNumber)
                    );
                    const linkedInv = linkedOrder
                      ? invoices.find((i) => i.sourceOrderNumber === linkedOrder.orderNumber)
                      : undefined;

                    return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        <div>{m.reference}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 font-sans">
                          {linkedOrder && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigateModule?.('sales', 'orders', linkedOrder.orderNumber)
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-50 text-[#714B67] text-[10px] font-semibold hover:bg-purple-100 cursor-pointer"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                              <span>Đơn: {linkedOrder.orderNumber}</span>
                            </button>
                          )}
                          {linkedInv && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigateModule?.('accounting', 'invoices', linkedInv.invoiceNumber)
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold hover:bg-emerald-100 cursor-pointer"
                            >
                              <span>HĐ: {linkedInv.invoiceNumber}</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {m.moveType === 'in' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <ArrowDownToLine className="w-3.5 h-3.5" /> Nhập kho
                          </span>
                        )}
                        {m.moveType === 'out' && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <ArrowUpFromLine className="w-3.5 h-3.5" /> Xuất kho
                          </span>
                        )}
                        {m.moveType === 'adjust' && (
                          <span className="text-sky-700 font-medium">Kiểm kê</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium">
                        <button
                          type="button"
                          onClick={() => {
                            setSearch(m.productName);
                            onSelectTab('products');
                          }}
                          className="text-left hover:text-[#714B67] hover:underline cursor-pointer"
                        >
                          {m.productName}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{m.warehouse}</div>
                        {m.partnerName && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateModule?.('contacts', 'contacts', m.partnerName)
                            }
                            className="text-[11px] text-teal-700 hover:underline cursor-pointer mt-0.5"
                          >
                            {m.partnerName}
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(m.quantity)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {m.status === 'draft' && (
                          <span className="text-slate-500">Chờ xử lý</span>
                        )}
                        {m.status === 'done' && (
                          <span className="text-emerald-700">Hoàn thành</span>
                        )}
                        {m.status === 'cancelled' && (
                          <span className="text-rose-600">Đã hủy</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {m.status === 'draft' && role.inventoryAdjust && (
                          <button
                            type="button"
                            disabled={busyId === m.id}
                            onClick={() => handleValidateMove(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Xác nhận</span>
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showMoveModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Lập phiếu điều chuyển kho
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMoveModal(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateMove} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Loại phiếu
                  </label>
                  <select
                    value={moveType}
                    onChange={(e) =>
                      setMoveType(e.target.value as 'in' | 'out' | 'adjust')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="in">Nhập kho (+)</option>
                    <option value="out">Xuất kho (-)</option>
                    <option value="adjust">Đặt lại số lượng kiểm kê (=)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sản phẩm *
                  </label>
                  <select
                    required
                    value={moveProductId}
                    onChange={(e) => setMoveProductId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Chọn sản phẩm --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name} (Hiện có: {p.qtyOnHand})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số lượng *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={moveQty}
                    onChange={(e) => setMoveQty(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Đối tác / Nguồn giao nhận
                  </label>
                  <input
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="Tên NCC hoặc khách hàng"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ghi chú
                  </label>
                  <input
                    value={moveNote}
                    onChange={(e) => setMoveNote(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowMoveModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={busyId === 'create-move'}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                  >
                    Lưu phiếu
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Quản lý Kho hàng & Danh mục Sản phẩm
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Theo dõi tồn kho thực tế, định mức tối thiểu và giá trị hàng hóa theo kho
          </p>
        </div>

        {role.inventoryCreate && (
          <button
            type="button"
            onClick={() => setShowProductModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm sản phẩm mới</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo SKU, tên sản phẩm, kho..."
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Mã SKU</th>
                <th className="py-3 px-4 font-medium">Tên sản phẩm</th>
                <th className="py-3 px-4 font-medium">Kho lưu trữ</th>
                <th className="py-3 px-4 font-medium text-right">Giá vốn</th>
                <th className="py-3 px-4 font-medium text-right">Giá bán</th>
                <th className="py-3 px-4 font-medium text-right">Tồn kho</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Không có sản phẩm nào trong kho.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const isLow = p.qtyOnHand <= p.minStock;
                  const moveCount = stockMoves.filter((m) => m.productId === p.id || m.productName === p.name).length;
                  const orderCount = salesOrders.filter((o) =>
                    o.items.some((it) => it.productId === p.id || it.productName === p.name)
                  ).length;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {p.sku}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-xs text-slate-400">{p.category}</span>
                          {moveCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearch(p.name);
                                onSelectTab('moves');
                              }}
                              className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-semibold hover:bg-sky-100 cursor-pointer"
                            >
                              {moveCount} phiếu kho
                            </button>
                          )}
                          {orderCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onNavigateModule?.('sales', 'orders', p.name)}
                              className="px-1.5 py-0.5 rounded bg-purple-50 text-[#714B67] text-[10px] font-semibold hover:bg-purple-100 cursor-pointer"
                            >
                              {orderCount} đơn bán
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{p.warehouse}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatVND(p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatVND(p.salePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isLow ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                          {formatNumber(p.qtyOnHand)} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {role.inventoryDelete && (
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleDeleteProduct(p)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa sản phẩm"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Thêm sản phẩm mới vào kho
              </h2>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã SKU *
                  </label>
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="VD: LAP-HP-840"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Đơn vị tính
                  </label>
                  <input
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên sản phẩm *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nhóm hàng
                  </label>
                  <input
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kho lưu trữ
                  </label>
                  <input
                    required
                    value={warehouse}
                    onChange={(e) => setWarehouse(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giá vốn (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giá bán (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={salePrice}
                    onChange={(e) => setSalePrice(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tồn ban đầu
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={qtyOnHand}
                    onChange={(e) => setQtyOnHand(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Định mức tối thiểu
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create-prod'}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu sản phẩm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
