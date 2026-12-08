# Kế Hoạch Sửa Lỗi Hiển Thị Block Trên Mobile (320px–430px) — QuizzNV

- **Chức năng**: Khắc phục triệt để toàn bộ 28 điểm lỗi tràn khung, cắt mép phải, bóp hẹp cột và vỡ hàng trên thiết bị di động (iOS Safari & Chrome Android) ở cả khu công khai, khu học sinh và khu quản trị.
- **Trạng thái**: Hoàn thành 100% (đã review chéo & pass `tsc --noEmit` + `next build`)
- **Ngày lập**: 2026-12-08

---

## 1. Nguyên Nhân Gốc & Cách Tiếp Cận

`body { overflow-x: clip; }` ngăn thanh cuộn ngang nhưng đồng thời **cắt cụt phần mép phải** của mọi CSS Grid / Flex item thiếu `min-w-0` khi bên trong chứa `<select>` dài, `<input type="datetime-local">`, `<input type="file">`, link dài hoặc bảng. Giải pháp kết hợp 2 tầng:
1. Gia cố rule toàn cục trong `@layer base` của `src/app/globals.css` cho `input[type="datetime-local"]`, `input[type="date"]`, `input[type="file"]`, `select` (`max-width: 100%; min-width: 0;`).
2. Chuẩn hóa `min-w-0`, `w-full min-w-0`, `max-w-full`, `break-words` / `break-all`, `shrink-0`, `flex-wrap` và tách header/body cho các card bị bóp hẹp trên từng trang & component cụ thể.

---

## 2. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1 — Global CSS + Khu công khai & Điều hướng**:
  - `src/app/globals.css`, `src/app/global-error.tsx`
  - `src/components/Navbar.tsx`, `src/components/Footer.tsx`, `src/components/ConsultationForm.tsx`, `src/components/PinEntryForm.tsx`, `src/components/AdminToastProvider.tsx`
  - `src/app/page.tsx`
- [x] **Bước 2 — Khu học sinh (`/lop-hoc/*`) & Đấu trường Game**:
  - `src/components/QuizRunner.tsx`, `src/components/StudentNoteBox.tsx`, `src/components/ChangePasswordForm.tsx`
  - `src/app/lop-hoc/page.tsx`, `src/app/lop-hoc/bai-lam/[attemptId]/page.tsx`, `src/app/lop-hoc/bai-tap/[id]/page.tsx`
  - `src/components/GamePlayerArena.tsx`, `src/components/HostGameBoard.tsx`, `src/components/ClassWheelSpinner.tsx`
- [x] **Bước 3 — Toàn bộ khu quản trị (`/quan-tri/*`)**:
  - `src/app/quan-tri/page.tsx`, `src/app/quan-tri/de-thi/page.tsx`, `src/app/quan-tri/de-thi/[id]/page.tsx`, `src/app/quan-tri/hoc-sinh/page.tsx`, `src/app/quan-tri/chuyen-de/page.tsx`, `src/app/quan-tri/thong-ke/page.tsx`, `src/app/quan-tri/tu-van/page.tsx`, `src/app/quan-tri/cai-dat/page.tsx`, `src/app/quan-tri/game/page.tsx`
  - `src/components/EditableQuestionCard.tsx`, `src/components/QuestionForm.tsx`, `src/components/ExistingQuizRoomForm.tsx`, `src/components/AiGameGenerator.tsx`, `src/components/DriveFolderImporter.tsx`, `src/components/AiExamImporter.tsx`, `src/components/TeacherGradingForm.tsx`
- [x] **Bước 4 — Review chéo bắt buộc bằng subagent (`research`)** và xử lý triệt để mọi góp ý Important (bọc `@layer base` trong `globals.css`, bổ sung `min-w-0` cho card đội/đề thi còn sót, `max-w-full` cho ảnh bài viết tay).
- [x] **Bước 5 — Chạy `npx tsc --noEmit` + `npx next build`** (pass, exit code 0) và cập nhật `[x]` vào file plan này.
