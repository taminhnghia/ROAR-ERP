import React, { useEffect, useMemo, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  Check,
  X,
  Lock,
  Trash2,
  Calendar,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { Employee, LeaveRequest, RoleDefinition } from '../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../utils/format';

interface HrModuleProps {
  activeTab: string;
  uid: string;
  userDisplayName: string;
  role: RoleDefinition;
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  deepLink?: { query: string; nonce: number } | null;
}

export const HrModule: React.FC<HrModuleProps> = ({
  activeTab,
  uid,
  userDisplayName,
  role,
  employees,
  leaveRequests,
  deepLink,
}) => {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (deepLink?.query) {
      setSearch(deepLink.query);
    }
  }, [deepLink?.nonce]);
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Employee form
  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Kinh doanh');
  const [jobTitle, setJobTitle] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [workPhone, setWorkPhone] = useState('');
  const [baseSalary, setBaseSalary] = useState(18000000);

  // Leave form
  const [leaveType, setLeaveType] = useState<'annual' | 'sick' | 'unpaid' | 'remote'>('annual');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(plusDaysISO(1));
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(
      (e) =>
        !q ||
        e.fullName.toLowerCase().includes(q) ||
        e.empCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [employees, search]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empCode.trim() || !fullName.trim()) return;
    const id = sanitizeId('emp');
    setBusyId('create-emp');
    try {
      await setDoc(doc(db, 'employees', id), {
        empCode: empCode.trim().toUpperCase().slice(0, 20),
        fullName: fullName.trim().slice(0, 100),
        department: department.trim().slice(0, 80),
        jobTitle: jobTitle.trim().slice(0, 80),
        workEmail: workEmail.trim().slice(0, 120),
        workPhone: workPhone.trim().slice(0, 30),
        contractType: 'full_time',
        baseSalary: role.hrSalaryView ? Math.max(0, baseSalary) : 0,
        joinDate: todayISO(),
        status: 'active',
        uid: '',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowEmpModal(false);
      setEmpCode('');
      setFullName('');
      setJobTitle('');
      setWorkEmail('');
      setWorkPhone('');
      setFeedback(`Đã thêm hồ sơ nhân viên ${fullName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `employees/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const id = sanitizeId('leave');
    const matchedEmp = employees.find((emp) => emp.uid === uid);

    setBusyId('create-leave');
    try {
      await setDoc(doc(db, 'leaveRequests', id), {
        employeeId: matchedEmp?.id || 'self_user',
        employeeName: (matchedEmp?.fullName || userDisplayName || 'Nhân viên').slice(0, 100),
        department: (matchedEmp?.department || 'Văn phòng').slice(0, 80),
        leaveType,
        startDate,
        endDate,
        days: Math.max(1, days),
        reason: reason.trim().slice(0, 300),
        status: 'pending',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowLeaveModal(false);
      setReason('');
      setFeedback('Đã gửi đơn xin nghỉ phép chờ phê duyệt.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `leaveRequests/${id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleLeaveDecision = async (
    lv: LeaveRequest,
    decision: 'approved' | 'refused'
  ) => {
    setBusyId(lv.id);
    try {
      await updateDoc(doc(db, 'leaveRequests', lv.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        decision === 'approved'
          ? `Đã phê duyệt đơn nghỉ phép của ${lv.employeeName}.`
          : `Đã từ chối đơn nghỉ phép của ${lv.employeeName}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leaveRequests/${lv.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    setBusyId(emp.id);
    try {
      await deleteDoc(doc(db, 'employees', emp.id));
      setFeedback(`Đã xóa hồ sơ nhân viên ${emp.fullName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `employees/${emp.id}`);
    } finally {
      setBusyId(null);
    }
  };

  if (activeTab === 'leaves' || activeTab === 'approvals') {
    return (
      <div className="max-w-7xl mx-auto p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {activeTab === 'approvals'
                ? 'Trung tâm Phê duyệt Nghỉ phép'
                : 'Quản lý Ngày nghỉ & Làm việc từ xa'}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Đăng ký nghỉ phép năm, nghỉ ốm và theo dõi trạng thái phê duyệt từ quản lý
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calendar className="w-4 h-4" />
            <span>Gửi đơn xin nghỉ</span>
          </button>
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

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Nhân viên</th>
                  <th className="py-3 px-4 font-medium">Phòng ban</th>
                  <th className="py-3 px-4 font-medium">Loại nghỉ</th>
                  <th className="py-3 px-4 font-medium">Thời gian</th>
                  <th className="py-3 px-4 font-medium">Lý do</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Phê duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaveRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                      Chưa có đơn nghỉ phép nào.
                    </td>
                  </tr>
                ) : (
                  leaveRequests.map((lv) => (
                    <tr key={lv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {lv.employeeName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{lv.department}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {lv.leaveType === 'annual' && 'Nghỉ phép năm'}
                        {lv.leaveType === 'sick' && 'Nghỉ ốm'}
                        {lv.leaveType === 'remote' && 'Làm từ xa'}
                        {lv.leaveType === 'unpaid' && 'Nghỉ không lương'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                        {lv.startDate} → {lv.endDate} ({lv.days} ngày)
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {lv.reason}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {lv.status === 'pending' && (
                          <span className="text-amber-700">Chờ duyệt</span>
                        )}
                        {lv.status === 'approved' && (
                          <span className="text-emerald-700">Đã duyệt</span>
                        )}
                        {lv.status === 'refused' && (
                          <span className="text-rose-600">Từ chối</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {lv.status === 'pending' && role.hrEdit && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === lv.id}
                              onClick={() => handleLeaveDecision(lv, 'approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Duyệt</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === lv.id}
                              onClick={() => handleLeaveDecision(lv, 'refused')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-md cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showLeaveModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Đăng ký nghỉ phép
                </h2>
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateLeave} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Loại nghỉ phép
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) =>
                      setLeaveType(
                        e.target.value as 'annual' | 'sick' | 'unpaid' | 'remote'
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="annual">Nghỉ phép năm</option>
                    <option value="remote">Làm việc từ xa</option>
                    <option value="sick">Nghỉ ốm</option>
                    <option value="unpaid">Nghỉ không lương</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Từ ngày
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Đến ngày
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số ngày
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={days}
                      onChange={(e) => setDays(Number(e.target.value))}
                      className="w-full px-2 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lý do *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLeaveModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={busyId === 'create-leave'}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                  >
                    Gửi đơn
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
            Hồ sơ Nhân sự & Phòng ban
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản lý danh sách nhân viên, vị trí công việc và mức lương theo phân quyền
          </p>
        </div>

        {role.hrCreate && (
          <button
            type="button"
            onClick={() => setShowEmpModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm nhân viên</span>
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
          placeholder="Tìm mã NV, họ tên, phòng ban..."
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#714B67]"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Mã NV</th>
                <th className="py-3 px-4 font-medium">Họ và tên</th>
                <th className="py-3 px-4 font-medium">Phòng ban</th>
                <th className="py-3 px-4 font-medium">Chức danh</th>
                <th className="py-3 px-4 font-medium">Liên hệ</th>
                <th className="py-3 px-4 font-medium text-right">Lương cơ bản</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Chưa có hồ sơ nhân viên nào.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {emp.empCode}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {emp.fullName}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {emp.department}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{emp.jobTitle}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      <div>{emp.workEmail || '—'}</div>
                      <div className="font-mono">{emp.workPhone}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {role.hrSalaryView ? (
                        <span className="font-semibold text-slate-900">
                          {formatVND(emp.baseSalary)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="w-3 h-3" /> Ẩn theo RBAC
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {role.hrDelete && (
                        <button
                          type="button"
                          disabled={busyId === emp.id}
                          onClick={() => handleDeleteEmployee(emp)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Xóa hồ sơ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showEmpModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Thêm hồ sơ nhân viên mới
              </h2>
              <button
                type="button"
                onClick={() => setShowEmpModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã NV *
                  </label>
                  <input
                    required
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="NV005"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phòng ban *
                  </label>
                  <input
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Họ và tên *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Chức danh *
                </label>
                <input
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email công việc
                  </label>
                  <input
                    type="email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Điện thoại
                  </label>
                  <input
                    value={workPhone}
                    onChange={(e) => setWorkPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              {role.hrSalaryView && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lương cơ bản (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEmpModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create-emp'}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
                >
                  Lưu nhân viên
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
