import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  createClassGroup,
  createStudent,
  deleteClassGroup,
  resetStudentPassword,
  toggleStudentActive,
  updateStudentClassGroup,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { GRADE_LEVELS } from "@/lib/utils";
import { KeyRound, Lock, Plus, Trash2, Unlock, UserPlus } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  await requireTeacher();

  const [classGroups, students] = await Promise.all([
    prisma.classGroup.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: { role: "STUDENT" },
      include: {
        classGroup: true,
        _count: { select: { attempts: { where: { status: "SUBMITTED" } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Quản lý Học sinh & Phân lớp
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Tạo tài khoản học sinh, gán lớp, đặt lại mật khẩu và khóa tài khoản khi học sinh nghỉ học.
        </p>
      </div>

      {/* Form tạo nhóm lớp & tạo học sinh */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <UserPlus className="h-5 w-5 text-[#9B3B2E]" />
            Tạo tài khoản học sinh mới
          </h2>
          <AdminActionForm
            action={createStudent}
            successMessage="Đã tạo tài khoản học sinh mới!"
            pendingMessage="Đang tạo tài khoản..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                name="fullName"
                required
                placeholder="Họ và tên học sinh *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <input
                name="username"
                required
                placeholder="Tên đăng nhập (vd: hs_lananh) *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                name="password"
                required
                defaultValue="123456"
                placeholder="Mật khẩu ban đầu *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <select
                name="classGroupId"
                className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chưa phân lớp --</option>
                {classGroups.map((cg) => (
                  <option key={cg.id} value={cg.id}>
                    {cg.classCode ? `[${cg.classCode}] ` : ""}
                    {cg.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              name="email"
              type="email"
              placeholder="Email (tùy chọn)"
              className="w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7F2E23]"
            >
              <Plus className="h-4 w-4" />
              Tạo tài khoản
            </button>
          </AdminActionForm>
        </section>

        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary text-lg font-bold text-[#1F2421]">
            Quản lý Khối lớp & Mã lớp (VD: 12-A, 12-B)
          </h2>
          <AdminActionForm
            action={createClassGroup}
            successMessage="Đã thêm lớp học mới!"
            pendingMessage="Đang tạo lớp..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              <select
                name="gradeLevel"
                required
                defaultValue="12"
                className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-medium"
              >
                {GRADE_LEVELS.map((g) => (
                  <option key={g} value={g}>
                    Khối {g}
                  </option>
                ))}
              </select>
              <input
                name="classCode"
                required
                placeholder="Mã lớp (VD: 12-A) *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm font-semibold"
              />
              <input
                name="schedule"
                placeholder="Lịch học (T2 & T6)"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                name="name"
                required
                placeholder="Tên lớp đầy đủ (VD: Lớp 12-A — Ôn thi THPT) *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <input
                name="description"
                placeholder="Mô tả ngắn về lớp học"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244A3F]"
            >
              <Plus className="h-4 w-4" />
              Thêm mã lớp mới
            </button>
          </AdminActionForm>

          <ul className="mt-4 divide-y divide-[#F0E9DE]">
            {classGroups.map((cg) => (
              <li key={cg.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  {cg.classCode && (
                    <span className="rounded-md bg-[#9B3B2E] px-2 py-0.5 text-xs font-bold text-white">
                      {cg.classCode}
                    </span>
                  )}
                  {cg.gradeLevel && (
                    <span className="rounded-md bg-[#F3ECE1] px-2 py-0.5 text-[11px] font-semibold text-[#6B635B]">
                      Khối {cg.gradeLevel}
                    </span>
                  )}
                  <span className="font-semibold text-[#1F2421]">{cg.name}</span>
                  <span className="text-xs text-[#6B635B]">
                    ({cg._count.users} HS) {cg.schedule ? `• ${cg.schedule}` : ""}
                  </span>
                </div>
                <AdminActionForm
                  action={deleteClassGroup}
                  successMessage="Đã xóa lớp học."
                  pendingMessage="Đang xóa lớp..."
                  className="shrink-0"
                >
                  <input type="hidden" name="id" value={cg.id} />
                  <ConfirmSubmitButton
                    confirmMessage={`Xác nhận xóa lớp "${cg.name}"?\n\n(${cg._count.users} học sinh trong lớp sẽ chuyển về trạng thái "Chưa phân lớp", tài khoản và bài làm không bị xóa.)`}
                    title="Xóa lớp"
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

      {/* Bảng danh sách học sinh */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary text-lg font-bold text-[#1F2421]">
          Danh sách học sinh ({students.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE8DD] text-xs uppercase text-[#6B635B]">
                <th className="py-3 pr-4">Học sinh</th>
                <th className="py-3 pr-4">Phân lớp</th>
                <th className="py-3 pr-4">Bài đã nộp</th>
                <th className="py-3 pr-4">Trạng thái</th>
                <th className="py-3">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4EFE6]">
              {students.map((st) => (
                <tr key={st.id}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#1F2421]">{st.fullName}</p>
                    <p className="text-xs text-[#6B635B]">@{st.username}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <AdminActionForm
                      action={updateStudentClassGroup}
                      successMessage={`Đã cập nhật lớp cho ${st.fullName}!`}
                      pendingMessage="Đang lưu lớp..."
                      className="flex items-center gap-1.5"
                    >
                      <input type="hidden" name="id" value={st.id} />
                      <select
                        name="classGroupId"
                        defaultValue={st.classGroupId ?? ""}
                        className="rounded-lg border border-[#D8CEC0] bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Chưa phân lớp</option>
                        {classGroups.map((cg) => (
                          <option key={cg.id} value={cg.id}>
                            {cg.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#F3ECE1] px-2 py-1 text-xs font-medium text-[#3A332C] hover:bg-[#E6DAC7]"
                      >
                        Lưu
                      </button>
                    </AdminActionForm>
                  </td>
                  <td className="py-3 pr-4 text-xs font-medium text-[#3A332C]">
                    {st._count.attempts} bài
                  </td>
                  <td className="py-3 pr-4">
                    {st.isActive ? (
                      <span className="rounded-full bg-[#EDF5F2] px-2.5 py-1 text-xs font-semibold text-[#2F5D50]">
                        Đang học
                      </span>
                    ) : (
                      <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                        Đã khóa
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminActionForm
                        action={toggleStudentActive}
                        successMessage={
                          st.isActive
                            ? `Đã khóa tài khoản ${st.fullName}.`
                            : `Đã mở khóa tài khoản ${st.fullName}.`
                        }
                        pendingMessage="Đang cập nhật trạng thái..."
                      >
                        <input type="hidden" name="id" value={st.id} />
                        <input type="hidden" name="isActive" value={st.isActive ? "false" : "true"} />
                        <button
                          type="submit"
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            st.isActive
                              ? "border border-red-200 text-red-700 hover:bg-red-50"
                              : "border border-[#2F5D50]/30 text-[#2F5D50] hover:bg-[#EDF5F2]"
                          }`}
                        >
                          {st.isActive ? (
                            <>
                              <Lock className="h-3.5 w-3.5" /> Khóa
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" /> Mở khóa
                            </>
                          )}
                        </button>
                      </AdminActionForm>

                      <AdminActionForm
                        action={resetStudentPassword}
                        successMessage={`Đã đặt lại mật khẩu cho ${st.fullName}!`}
                        pendingMessage="Đang đặt lại mật khẩu..."
                        resetOnSuccess
                        className="flex items-center gap-1"
                      >
                        <input type="hidden" name="id" value={st.id} />
                        <input
                          name="newPassword"
                          required
                          placeholder="Mật khẩu mới"
                          className="w-28 rounded-lg border border-[#D8CEC0] px-2 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          title="Đặt lại mật khẩu"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECE1] px-2.5 py-1.5 text-xs font-medium text-[#3A332C] hover:bg-[#E6DAC7]"
                        >
                          <KeyRound className="h-3.5 w-3.5" /> Đặt lại
                        </button>
                      </AdminActionForm>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
