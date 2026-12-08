# Kế Hoạch: Hệ Thống Thông Báo Phản Hồi Toàn Diện Khu Quản Trị (`/quan-tri/*`)

- **Chức năng**: Bổ sung phản hồi trực quan (trạng thái đang lưu + thông báo Toast thành công/lỗi + thông báo nội dòng cho form cài đặt + xác nhận khi xóa) cho toàn bộ các form thao tác trong khu quản trị giáo viên.
- **Trạng thái**: Hoàn thành 100% (2026-12-08 — đã qua review chéo độc lập, xử lý 5 Important + 4 Minor, `tsc --noEmit` + `next build` đạt 0 lỗi)
- **Ngày lập**: 2026-12-08

---

## 1. Tổng Quan & Cách Tiếp Cận (Approach)

Thay vì viết lặp state `loading / success / error` cho từng form trong 8 trang quản trị, triển khai kiến trúc 2 tầng gọn nhẹ:

1. **`AdminToastProvider` (`src/components/AdminToastProvider.tsx`)**: Gắn tại `src/app/quan-tri/layout.tsx`, hiển thị Toast nổi góc màn hình (`role="status"` / `role="alert"`, tự ẩn sau 4s, có nút đóng tay) và tự giữ hiển thị xuyên qua điều hướng nội bộ `/quan-tri/*`.
2. **`AdminActionForm` (`src/components/AdminActionForm.tsx`)**: Component bọc `<form>` dùng chung:
   - Khi submit: tự động dùng `useTransition` + `<fieldset disabled={isPending} className="contents">` để chống bấm đúp và hiện thanh trạng thái đang xử lý.
   - Đọc kết quả `{ ok, message, error }` từ Server Action (tương thích cả action trả `void` lẫn action có `redirect()`, re-throw `NEXT_REDIRECT` chuẩn của Next.js).
   - Hiện Toast + tùy chọn banner nội dòng (`showInlineStatus`) cho các form cài đặt dài, tùy chọn `resetOnSuccess` cho form tạo mới, và `confirmMessage` cho các thao tác xóa dữ liệu.
3. **Nâng cấp Server Actions (`src/app/quan-tri/actions.ts`)**: Thay vì im lặng `return;` khi validate lỗi hoặc gặp trùng dữ liệu (VD: link DMCA không hợp lệ, tên lớp trùng, username học sinh trùng, mật khẩu quá ngắn), trả về `{ ok: false, error: "..." }` rõ ràng bằng tiếng Việt.

---

## 2. Phạm Vi (Scope)

### Trong phạm vi (In Scope)
- `src/components/AdminToastProvider.tsx`, `src/components/AdminActionForm.tsx`, `src/app/quan-tri/layout.tsx`
- `src/app/quan-tri/actions.ts` (trả `AdminActionResult` rõ lỗi/thành công cho các form action)
- Toàn bộ 8 trang quản trị: `cai-dat`, `hoc-sinh`, `chuyen-de`, `de-thi`, `de-thi/[id]`, `game`, `game/[pin]`, `tu-van`
- Các component form con trong quản trị: `QuestionForm.tsx`, `EditableQuestionCard.tsx`, `ExistingQuizRoomForm.tsx`, `TeacherGradingForm.tsx`

### Ngoài phạm vi (Out of Scope)
- Không cài thư viện toast bên ngoài (giữ bundle nhẹ bằng React Context + Tailwind CSS).
- Không thay đổi Prisma schema hay API endpoints hiện có.

---

## 3. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1**: Tạo `src/components/AdminToastProvider.tsx` (memoize context, timeout an toàn 30s cho loading toast, có nút đóng), `src/components/AdminActionForm.tsx` (chống bấm đúp đồng bộ, dọn loading toast khi unmount, kiểm tra URL đích khi `NEXT_REDIRECT`, ẩn lỗi kỹ thuật thô) và gắn Provider vào `src/app/quan-tri/layout.tsx`.
- [x] **Bước 2**: Nâng cấp toàn bộ form Server Actions trong `src/app/quan-tri/actions.ts` (kể cả `gradeEssayAttempt`) trả về `AdminActionResult` (`{ ok: true, message? } | { ok: false, error }`) với thông báo tiếng Việt rõ ràng (link DMCA sai định dạng, trùng username/tên lớp, dữ liệu thiếu, số câu nhập từ CSV).
- [x] **Bước 3**: Cập nhật toàn bộ form trên 8 trang quản trị (`cai-dat`, `hoc-sinh`, `chuyen-de`, `de-thi`, `de-thi/[id]`, `game`, `game/[pin]`, `tu-van`), 3 component form con (`QuestionForm`, `EditableQuestionCard`, `TeacherGradingForm`) và đồng bộ `reset` cho `ClassTargetSelector`.
- [x] **Bước 4**: Chạy subagent review chéo (`research`) kiểm tra xử lý `NEXT_REDIRECT`, RBAC, khả năng truy cập (a11y) và xử lý triệt để toàn bộ 5 góp ý Important + 4 góp ý Minor.
- [x] **Bước 5**: Chạy `npx tsc --noEmit` + `npx next build` (đạt 0 lỗi), cập nhật `[x]` vào file plan này.
