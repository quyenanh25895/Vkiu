# Kế hoạch Phòng thủ Đa lớp RBAC cho các trang Quản trị (`/quan-tri/**/page.tsx`)

- **Trạng thái**: Hoàn thành
- **Nguồn phát hiện**: Bypass check từ đồ thị tri thức `graphify-out/graph.json` quanh `requireTeacher()` (`src/lib/auth-guard.ts`).

## Mục tiêu
Bổ sung `await requireTeacher()` ngay dòng đầu tiên của 9 Server Component `page.tsx` trong khu vực `/quan-tri/*` trước mọi truy vấn Prisma / đọc dữ liệu, đảm bảo bảo vệ độc lập theo chuẩn Defense in Depth của Next.js App Router (không chỉ phụ thuộc vào `middleware.ts` và `src/app/quan-tri/layout.tsx`).

- **Chi phí DB**: Bằng `0` truy vấn phát sinh thêm trong cùng request vì `getCachedCurrentUser` trong `src/lib/auth-guard.ts` đã bọc `React.cache()`.
- **Tính nhất quán**: Đồng bộ với 3 trang `/quan-tri/game/page.tsx`, `/quan-tri/game/[pin]/page.tsx`, và `/quan-tri/game/vong-quay/page.tsx` vốn đã gọi `await requireTeacher()` trực tiếp.

## Danh sách 9 file cần bổ sung
- [x] `src/app/quan-tri/page.tsx` (`AdminDashboardPage`)
- [x] `src/app/quan-tri/cai-dat/page.tsx` (`AdminSettingsPage`)
- [x] `src/app/quan-tri/cham-bai/[attemptId]/page.tsx` (`TeacherGradeAttemptPage`)
- [x] `src/app/quan-tri/chuyen-de/page.tsx` (`AdminCoursesPage`)
- [x] `src/app/quan-tri/de-thi/page.tsx` (`AdminQuizzesPage`)
- [x] `src/app/quan-tri/de-thi/[id]/page.tsx` (`AdminQuizDetailPage`)
- [x] `src/app/quan-tri/hoc-sinh/page.tsx` (`AdminStudentsPage`)
- [x] `src/app/quan-tri/thong-ke/page.tsx` (`AdminStatsPage`)
- [x] `src/app/quan-tri/tu-van/page.tsx` (`AdminConsultationsPage`)

## Xác minh & Review chéo
- [x] Gọi subagent `research` độc lập review chéo `git diff` theo tiêu chí `requesting-code-review` + `ponytail-review` (Kết quả: PASS, 0 Critical, 0 Important).
- [x] Chạy `npx tsc --noEmit` và `npm run build` xác nhận thoát với mã `0`.
- [x] Cập nhật đồ thị `graphify` để phản ánh 9 cạnh bảo vệ mới trong `graphify-out/`.
