import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Layers, ArrowRight, Lock } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen odoo-launcher-bg flex items-center justify-center p-6">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-9 h-9 rounded-xl bg-[#714B67] text-white flex items-center justify-center font-display font-bold text-base">
                R
              </div>
              <span className="font-display font-bold text-xl tracking-tight text-slate-900">
                ROAR ERP
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-3 text-balance">
              Nền tảng quản trị doanh nghiệp hợp nhất
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-8">
              Kết nối xuyên suốt Bán hàng, Kế toán, Kho hàng và Nhân sự trên cùng một cơ sở dữ liệu thời gian thực với cơ chế phân quyền chi tiết theo vai trò.
            </p>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Layers className="w-5 h-5 text-[#714B67] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Liên thông dữ liệu 4 phân hệ lõi
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Báo giá bán hàng tự động trừ tồn kho và hạch toán hóa đơn sang Kế toán.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#00A09D] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Kiểm soát truy cập RBAC chi tiết
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Phân tách quyền Xem, Tạo, Sửa, Xóa, Duyệt và Xem lương theo từng vai trò.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400 mt-8">
            Xác thực bảo mật qua Google Workspace · Dữ liệu lưu trữ trên Cloud Firestore
          </p>
        </div>

        <div className="md:col-span-5 bg-slate-50/90 border-t md:border-t-0 md:border-l border-slate-200/80 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-4">
              <Lock className="w-5 h-5 text-[#714B67]" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Đăng nhập hệ thống
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Sử dụng tài khoản Google doanh nghiệp của bạn để truy cập không gian làm việc.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] disabled:opacity-60 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{loading ? 'Đang kết nối...' : 'Đăng nhập với Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-xs text-slate-500 mt-4 leading-relaxed">
            Tài khoản quản trị mặc định được cấp toàn quyền phân hệ và quản lý phân quyền người dùng.
          </p>
        </div>
      </div>
    </div>
  );
};
