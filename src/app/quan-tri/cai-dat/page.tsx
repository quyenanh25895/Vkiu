import { requireTeacher } from "@/lib/auth-guard";
import { getSiteSettings } from "@/lib/site-settings";
import { saveSiteSettings } from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { KeyRound, Save, Settings } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireTeacher();

  const settings = await getSiteSettings();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Cài đặt Trang chủ & Bảo mật Tài khoản
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Cập nhật tên giáo viên, số điện thoại/Zalo, lời giới thiệu ngoài trang chủ và đổi mật khẩu đăng nhập.
        </p>
      </div>

      {/* Form thông tin giáo viên & trang chủ */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
          <Settings className="h-5 w-5 text-[#9B3B2E]" />
          Thông tin giáo viên & Hiển thị công khai
        </h2>
        <AdminActionForm
          action={saveSiteSettings}
          successMessage="Đã lưu thông tin trang chủ thành công!"
          pendingMessage="Đang lưu cài đặt trang chủ..."
          showInlineStatus
          className="mt-4 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#4A433C]">
                Tên thương hiệu lớp học *
              </label>
              <input
                name="brandName"
                required
                defaultValue={settings.brandName}
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#4A433C]">
                Tên giáo viên *
              </label>
              <input
                name="teacherName"
                required
                defaultValue={settings.teacherName}
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A433C]">
              Chức danh / Giới thiệu ngắn dưới tên giáo viên
            </label>
            <input
              name="teacherTitle"
              defaultValue={settings.teacherTitle}
              className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#4A433C]">
                Số điện thoại / Zalo
              </label>
              <input
                name="teacherPhone"
                defaultValue={settings.teacherPhone}
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#4A433C]">
                Email liên hệ
              </label>
              <input
                name="teacherEmail"
                type="email"
                defaultValue={settings.teacherEmail}
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#4A433C]">
                Địa điểm / Hình thức lớp
              </label>
              <input
                name="teacherLocation"
                defaultValue={settings.teacherLocation}
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A433C]">
              Câu trích dẫn / Triết lý giảng dạy trên trang chủ
            </label>
            <textarea
              name="teacherQuote"
              rows={3}
              defaultValue={settings.teacherQuote}
              className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A433C]">
              Link chứng nhận bản quyền DMCA (Tùy chọn — hiện huy hiệu DMCA Protected dưới Footer)
            </label>
            <input
              name="dmcaBadgeUrl"
              type="url"
              defaultValue={settings.dmcaBadgeUrl}
              placeholder="https://www.dmca.com/Protection/Status.aspx?ID=..."
              className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
            <p className="mt-1 text-[11px] text-[#6B635B]">
              Chỉ chấp nhận liên kết chính thức từ <code>https://www.dmca.com/...</code>. Có thể đăng ký miễn phí tại dmca.com cho địa chỉ hiện tại hoặc cập nhật sau khi có tên miền riêng.
            </p>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#4A433C]">
            <input
              type="checkbox"
              name="showDemoCredentials"
              defaultChecked={settings.showDemoCredentials}
            />
            <span>
              Hiển thị khung tài khoản mẫu trên trang Đăng nhập{" "}
              <em className="text-[#57534E]">
                (nên <strong>tắt</strong> khi đưa website cho học sinh dùng thật)
              </em>
            </span>
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23]"
          >
            <Save className="h-4 w-4" />
            Lưu thông tin trang chủ
          </button>
        </AdminActionForm>
      </section>

      {/* Form đổi mật khẩu giáo viên */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
          <KeyRound className="h-5 w-5 text-[#2F5D50]" />
          Đổi mật khẩu tài khoản Giáo viên
        </h2>
        <p className="mt-1 text-xs text-[#6B635B]">
          Khuyến nghị đổi ngay mật khẩu mặc định trước khi chia sẻ website lên mạng.
        </p>
        <div className="mt-4 max-w-xl">
          <ChangePasswordForm />
        </div>
      </section>
    </div>
  );
}
