import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Crown, Plus, ShieldCheck, Trash2, Check, X } from 'lucide-react';
import { PERMISSION_GROUPS } from '../../data/defaultRoles';
import { db, handleFirestoreError, isSuperAdminEmail, OperationType } from '../../firebase';
import { PermissionKey, RoleDefinition, UserAccount } from '../../types/erp';
import { sanitizeId } from '../../utils/format';

interface SettingsRbacModuleProps {
  activeTab: string;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  role: RoleDefinition;
  roles: RoleDefinition[];
  users: UserAccount[];
  currentUid: string;
}

export const SettingsRbacModule: React.FC<SettingsRbacModuleProps> = ({
  activeTab,
  isAdmin,
  isSuperAdmin = false,
  role,
  roles,
  users,
  currentUid,
}) => {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    roles[0]?.id || 'sales_manager'
  );
  const [showNewRoleModal, setShowNewRoleModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin || role.settingsManageRbac;
  const activeEditRole =
    roles.find((r) => r.id === selectedRoleId) || roles[0] || role;

  const handleTogglePerm = async (
    targetRole: RoleDefinition,
    permKey: PermissionKey
  ) => {
    if (!canManage) return;
    if (targetRole.id === 'admin' && (!isSuperAdmin || permKey === 'settingsManageRbac')) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'roles', targetRole.id), {
        [permKey]: !targetRole[permKey],
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã cập nhật quyền cho vai trò "${targetRole.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `roles/${targetRole.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !newRoleName.trim()) return;
    const id = sanitizeId('role');
    setBusy(true);
    try {
      await setDoc(doc(db, 'roles', id), {
        id,
        name: newRoleName.trim().slice(0, 80),
        description: newRoleDesc.trim().slice(0, 240),
        isSystem: false,
        salesView: true,
        salesCreate: false,
        salesEdit: false,
        salesDelete: false,
        salesApprove: false,
        accountingView: false,
        accountingCreate: false,
        accountingEdit: false,
        accountingDelete: false,
        accountingPost: false,
        inventoryView: false,
        inventoryCreate: false,
        inventoryEdit: false,
        inventoryDelete: false,
        inventoryAdjust: false,
        hrView: false,
        hrCreate: false,
        hrEdit: false,
        hrDelete: false,
        hrSalaryView: false,
        settingsView: false,
        settingsManageRbac: false,
        updatedAt: serverTimestamp(),
      });
      setSelectedRoleId(id);
      setShowNewRoleModal(false);
      setNewRoleName('');
      setNewRoleDesc('');
      setFeedback(`Đã tạo nhóm vai trò mới "${newRoleName}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `roles/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async (targetRole: RoleDefinition) => {
    if (!canManage || targetRole.isSystem) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'roles', targetRole.id));
      setSelectedRoleId('admin');
      setFeedback(`Đã xóa vai trò "${targetRole.name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `roles/${targetRole.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateUserRole = async (
    user: UserAccount,
    nextRoleId: string,
    nextStatus: 'active' | 'inactive',
    nextDept: string
  ) => {
    if (!canManage) return;
    const targetIsSuper = isSuperAdminEmail(user.email);
    if (targetIsSuper) return;
    if (!isSuperAdmin && (user.roleId === 'admin' || nextRoleId === 'admin')) {
      setFeedback('Chỉ Super Admin (taminhnghia.com@gmail.com) mới có quyền phân bổ hoặc thay đổi vai trò Quản trị viên.');
      return;
    }

    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        roleId: nextRoleId,
        status: nextStatus,
        department: nextDept.slice(0, 80),
        updatedAt: serverTimestamp(),
      });

      if (isSuperAdmin && user.uid !== currentUid) {
        if (nextRoleId === 'admin' && user.roleId !== 'admin') {
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            email: user.email,
            createdAt: serverTimestamp(),
          });
        } else if (nextRoleId !== 'admin' && user.roleId === 'admin') {
          await deleteDoc(doc(db, 'admins', user.uid));
        }
      }

      setFeedback(`Đã cập nhật phân quyền cho tài khoản ${user.email}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  if (activeTab === 'users') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Quản lý Tài khoản & Gán Vai trò
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Phân bổ vai trò RBAC và trạng thái kích hoạt cho từng thành viên trong doanh nghiệp
          </p>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Người dùng</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Phòng ban</th>
                  <th className="py-3 px-4 font-medium">Vai trò RBAC</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                      Chỉ Quản trị viên mới có quyền xem danh sách tài khoản hệ thống.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const targetIsSuper = isSuperAdminEmail(u.email);
                    const targetIsAdmin = u.roleId === 'admin';
                    const roleSelectLocked =
                      !canManage ||
                      busy ||
                      targetIsSuper ||
                      (!isSuperAdmin && targetIsAdmin);
                    const statusSelectLocked =
                      !canManage ||
                      busy ||
                      u.uid === currentUid ||
                      targetIsSuper ||
                      (!isSuperAdmin && targetIsAdmin);

                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-medium text-slate-900">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{u.displayName}</span>
                            {u.uid === currentUid && (
                              <span className="text-[11px] text-[#714B67] font-normal">
                                (Bạn)
                              </span>
                            )}
                            {targetIsSuper && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67] text-white text-[10px] font-bold">
                                <Crown className="w-3 h-3" />
                                <span>Super Admin</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600">
                          {u.email}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {targetIsSuper ? 'Chủ sở hữu / Super Admin' : u.department || 'Văn phòng'}
                        </td>
                        <td className="py-3 px-4">
                          {targetIsSuper ? (
                            <span className="inline-block px-2.5 py-1 text-xs font-semibold text-[#714B67] bg-[#714B67]/10 rounded-md">
                              Super Admin (Quyền cao nhất)
                            </span>
                          ) : (
                            <select
                              disabled={roleSelectLocked}
                              value={u.roleId}
                              onChange={(e) =>
                                handleUpdateUserRole(
                                  u,
                                  e.target.value,
                                  u.status,
                                  u.department
                                )
                              }
                              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md disabled:opacity-60"
                            >
                              {roles
                                .filter((r) => isSuperAdmin || r.id !== 'admin' || u.roleId === 'admin')
                                .map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={statusSelectLocked}
                            value={u.status}
                            onChange={(e) =>
                              handleUpdateUserRole(
                                u,
                                u.roleId,
                                e.target.value as 'active' | 'inactive',
                                u.department
                              )
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md disabled:opacity-60"
                          >
                            <option value="active">Đang hoạt động</option>
                            <option value="inactive">Tạm khóa</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'company') {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Thông tin Doanh nghiệp</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Thiết lập đơn vị tiền tệ, chế độ kế toán và thông tin công ty ROAR
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs text-slate-500">Tên doanh nghiệp</p>
            <p className="font-semibold text-slate-900 mt-1">ROAR Enterprise JSC</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Đồng tiền hạch toán</p>
            <p className="font-semibold text-slate-900 mt-1 font-mono">VND (₫)</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Chuẩn mực kế toán</p>
            <p className="font-semibold text-slate-900 mt-1">Thông tư 200 / 133 BTC</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Cơ chế bảo mật</p>
            <p className="font-semibold text-slate-900 mt-1">
              Firebase Auth + Firestore RBAC Rules
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Ma trận Phân quyền Chi tiết (RBAC)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kiểm soát chi tiết từng quyền Xem, Tạo, Sửa, Xóa, Duyệt, Ghi sổ và Xem lương theo vai trò
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowNewRoleModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo vai trò mới</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Role List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-600">
            Danh sách Vai trò ({roles.length})
          </div>
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRoleId(r.id)}
              className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                activeEditRole.id === r.id
                  ? 'bg-[#714B67]/[0.07]'
                  : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">{r.name}</span>
                {!r.isSystem && canManage && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteRole(r);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Xóa vai trò tùy chỉnh"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                {r.description}
              </p>
            </button>
          ))}
        </div>

        {/* Permission Matrix for Selected Role */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-start justify-between border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#714B67]" />
                <h2 className="text-base font-bold text-slate-900">
                  {activeEditRole.name}
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {activeEditRole.description}
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {PERMISSION_GROUPS.map((group) => (
              <div key={group.module} className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-700 border-b border-slate-100 pb-1.5">
                  {group.module}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {group.items.map((item) => {
                    const key = item.key as PermissionKey;
                    const checked = Boolean(activeEditRole[key]);
                    const locked =
                      !canManage ||
                      (activeEditRole.id === 'admin' &&
                        (!isSuperAdmin || key === 'settingsManageRbac'));
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={locked || busy}
                        onClick={() => handleTogglePerm(activeEditRole, key)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                          checked
                            ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67]'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        } ${locked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer hover:border-[#714B67]'}`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#714B67] text-white'
                              : 'bg-white border border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showNewRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Tạo nhóm vai trò mới
              </h2>
              <button
                type="button"
                onClick={() => setShowNewRoleModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên vai trò *
                </label>
                <input
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="VD: Giám sát Kho khu vực"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mô tả phạm vi công việc
                </label>
                <textarea
                  rows={2}
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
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
                  disabled={busy}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Tạo vai trò
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
