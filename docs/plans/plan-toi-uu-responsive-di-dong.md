# Kế Hoạch Tối Ưu Responsive Di Động Toàn Diện (320px – 430px)

- **Chức năng**: Khắc phục triệt để toàn bộ lỗi tràn ngang (horizontal overflow), bóp chữ, lệch sticky, iOS Safari auto-zoom / `background-attachment: fixed`, và tối ưu trải nghiệm cảm ứng trên điện thoại cho tất cả trang công khai, học sinh, đấu trường Game và quản trị.
- **Trạng thái**: Đã hoàn thành 100% (2026-12-07 — đã qua review chéo responsive 320px–430px đạt 0 Critical / 0 Important & xác nhận `tsc --noEmit` + `next build` đạt 0 lỗi)
- **Ngày lập**: 2026-12-07

---

## Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1 — Nền tảng CSS, Navbar, Footer, Trang chủ & Form công khai**:
  - `src/app/globals.css`: tắt `background-attachment: fixed` trên mobile (chỉ bật `md:` hoặc dùng `scroll` an toàn iOS Safari), thêm `overflow-x: clip` an toàn trên `body`, chống tràn ngang cho `.prose-literary` (`overflow-wrap: anywhere`, `table` scroll, `pre`/`code`/`img` max-width).
  - `src/components/Navbar.tsx` + `src/components/MobileNavMenu.tsx`: bổ sung menu di động gọn (dưới `lg:`) để truy cập đủ *Giới thiệu, Lịch học, Tài liệu miễn phí, Chơi Game, Đăng ký tư vấn* mà không chật thanh header 320px–390px.
  - `src/components/Footer.tsx`: `min-w-0 break-all` cho email.
  - `src/app/page.tsx`: sửa thanh 3 chỉ số Hero không vỡ chữ ở 320px–360px, thêm `min-w-0` cho các cột grid, `shrink-0` cho icon pill, giảm padding `bookplate-frame` trên mobile.
  - `src/components/MaterialCard.tsx`: thêm `min-w-0` và `break-words` cho tên file Drive dạng `TEN_FILE_KHONG_KHOANG_TRANG.pdf`.
  - `src/components/LoginForm.tsx` & `src/components/ConsultationForm.tsx`: nâng `text-base sm:text-sm` trên input/textarea/select để chặn iOS Safari tự phóng to khi chạm nhập liệu.
- [x] **Bước 2 — Đấu trường Game & Trung tâm `/choi`**:
  - `src/components/GamePlayerArena.tsx`: đổi avatar picker sang `grid-cols-4 sm:grid-cols-6` (đạt chuẩn chạm ≥44px), sửa Podium Top 3 chống tràn điểm ở 320px–360px, chọn đội `grid-cols-1 min-[380px]:grid-cols-2`, thêm `min-w-0 break-words` cho HUD, đáp án và BXH.
  - `src/components/HostGameBoard.tsx`: chống gãy dòng hộp PIN 6 số tại 320px.
  - `src/components/PinEntryForm.tsx`, `src/app/choi/page.tsx`, `src/app/choi/[pin]/page.tsx`: căn giữa chính xác mã PIN, tăng chiều cao chạm nút lọc lớp, `break-all` cho mã PIN sai dài.
- [x] **Bước 3 — Lớp học, Bài giảng & Phòng thi (`QuizRunner`)**:
  - `src/components/QuizRunner.tsx`: chỉnh `sticky top-[64px] sm:top-[68px]` khớp chính xác chiều cao Navbar mobile, giữ thanh đếm ngược gọn 1 dòng tại 360px, giảm padding lồng nhau trên mobile, `min-w-0 break-all`/`break-words` cho tên PDF & văn bản tự luận, `flex-wrap` header kết quả, `text-base sm:text-sm` trên ô nhập tự luận.
  - `src/app/lop-hoc/page.tsx`, `src/app/lop-hoc/bai-giang/[id]/page.tsx`, `src/app/lop-hoc/bai-tap/[id]/page.tsx`, `src/app/lop-hoc/bai-lam/[attemptId]/page.tsx`: thêm `min-w-0`, `flex-wrap`, `break-words`, xếp dọc dòng bài giảng trên mobile, thêm `min-w-[520px]` cho bảng lịch sử nộp bài.
- [x] **Bước 4 — Khu vực Quản trị (`/quan-tri/*`), Bảng biểu & Form**:
  - `src/app/quan-tri/layout.tsx` & `src/components/AdminGameTabs.tsx`: thu gọn menu quản trị trên mobile thành thanh cuộn ngang 1 hàng (thay vì chiếm 400px chiều cao đầu trang).
  - Sửa toàn bộ `<select>` trong CSS Grid thiếu `w-full min-w-0` + bỏ `min-w-64` tại `chuyen-de/page.tsx`, `ClassTargetSelector.tsx`, `hoc-sinh/page.tsx`, `quan-tri/game/page.tsx`, `ClassWheelSpinner.tsx`.
  - Sửa `EditableQuestionCard.tsx` (`flex-wrap`), `AiExamImporter.tsx`, `QuestionForm.tsx`, `AiGameGenerator.tsx`, `cham-bai/[attemptId]/page.tsx` (`h-80 sm:h-[540px]` tránh kẹt cuộn iframe), `TeacherGradingForm.tsx`, `quan-tri/page.tsx`, `thong-ke/page.tsx`, `tu-van/page.tsx`, `DriveFolderImporter.tsx` (thêm `min-w-[...]` cho toàn bộ `<table>`).
- [x] **Bước 5 — Review chéo & Kiểm chứng Build**: Chạy subagent review chéo (0 Critical, 0 Important, xử lý thêm 1 góp ý Minor a11y ở `MobileNavMenu.tsx`), chạy `npx tsc --noEmit` & `npx next build` xác nhận **0 lỗi**, rồi đánh dấu `[x]` vào file plan này.
