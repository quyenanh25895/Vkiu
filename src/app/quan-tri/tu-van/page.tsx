import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  createAnnouncement,
  deleteAnnouncement,
  updateConsultationStatus,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { CONSULTATION_STATUS_LABELS, formatDateTimeVN } from "@/lib/utils";
import { Megaphone, MessageSquare, Plus, Trash2 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminConsultationsPage() {
  await requireTeacher();

  const [consultations, announcements] = await Promise.all([
    prisma.consultationRequest.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.announcement.findMany({ orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }] }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Đăng ký Tư vấn & Thông báo Lớp học
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Theo dõi danh sách phụ huynh/học sinh để lại thông tin trên trang chủ và đăng lịch khai giảng/thông báo mới.
        </p>
      </div>

      {/* Yêu cầu tư vấn */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
          <MessageSquare className="h-5 w-5 text-[#9B3B2E]" />
          Danh sách đăng ký tư vấn ({consultations.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE8DD] text-xs uppercase text-[#6B635B]">
                <th className="py-2.5 pr-4">Người đăng ký</th>
                <th className="py-2.5 pr-4">SĐT / Zalo</th>
                <th className="py-2.5 pr-4">Khóa học & Ghi chú</th>
                <th className="py-2.5 pr-4">Ngày gửi</th>
                <th className="py-2.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4EFE6]">
              {consultations.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 pr-4 font-semibold text-[#1F2421]">{item.name}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#9B3B2E]">{item.phone}</td>
                  <td className="py-3 pr-4 text-xs text-[#4A433C]">
                    <p className="font-semibold">{item.grade}</p>
                    {item.note && <p className="mt-0.5 text-[#6B635B]">{item.note}</p>}
                  </td>
                  <td className="py-3 pr-4 text-xs text-[#6B635B]">
                    {formatDateTimeVN(item.createdAt)}
                  </td>
                  <td className="py-3">
                    <AdminActionForm
                      action={updateConsultationStatus}
                      successMessage="Đã cập nhật trạng thái tư vấn!"
                      pendingMessage="Đang lưu trạng thái..."
                      className="flex items-center gap-1.5"
                    >
                      <input type="hidden" name="id" value={item.id} />
                      <select
                        name="status"
                        defaultValue={item.status}
                        className="rounded-lg border border-[#D8CEC0] bg-white px-2 py-1 text-xs"
                      >
                        {Object.entries(CONSULTATION_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#F3ECE1] px-2.5 py-1 text-xs font-semibold text-[#3A332C] hover:bg-[#E6DAC7]"
                      >
                        Lưu
                      </button>
                    </AdminActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quản lý thông báo */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <Megaphone className="h-5 w-5 text-[#2F5D50]" />
            Đăng thông báo / Lịch khai giảng mới
          </h2>
          <AdminActionForm
            action={createAnnouncement}
            successMessage="Đã đăng thông báo mới!"
            pendingMessage="Đang đăng thông báo..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <input
              name="title"
              required
              placeholder="Tiêu đề thông báo *"
              className="w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
            />
            <input
              name="scheduleTag"
              placeholder="Nhãn lịch học (vd: Thứ 3 & Thứ 5 | 19:30)"
              className="w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
            />
            <textarea
              name="content"
              required
              rows={3}
              placeholder="Nội dung chi tiết thông báo *"
              className="w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-4 text-xs text-[#4A433C]">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" name="isPublic" defaultChecked />
                Hiển thị công khai trên trang chủ
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" name="isPinned" />
                Ghim lên đầu
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244A3F]"
            >
              <Plus className="h-4 w-4" /> Đăng thông báo
            </button>
          </AdminActionForm>
        </section>

        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary text-lg font-bold text-[#1F2421]">
            Thông báo hiện có ({announcements.length})
          </h2>
          <ul className="mt-3 divide-y divide-[#F0E9DE]">
            {announcements.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1 break-words">
                  <p className="font-semibold text-[#1F2421]">
                    {a.isPinned && (
                      <span className="mr-1.5 rounded bg-[#9B3B2E] px-1.5 py-0.5 text-[10px] text-white">
                        Ghim
                      </span>
                    )}
                    {a.title}
                  </p>
                  <p className="mt-1 text-xs text-[#544C44]">{a.content}</p>
                </div>
                <AdminActionForm
                  action={deleteAnnouncement}
                  successMessage="Đã xóa thông báo."
                  pendingMessage="Đang xóa thông báo..."
                  className="shrink-0"
                >
                  <input type="hidden" name="id" value={a.id} />
                  <ConfirmSubmitButton
                    confirmMessage={`Xác nhận xóa thông báo "${a.title}"?`}
                    title="Xóa thông báo"
                    className="cursor-pointer rounded-lg p-1.5 text-[#8C837A] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </ConfirmSubmitButton>
                </AdminActionForm>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
