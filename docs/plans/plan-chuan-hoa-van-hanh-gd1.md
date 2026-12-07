# Kế Hoạch Gia Cố Vận Hành — Giai Đoạn 1: Nền Tảng & Ổn Định (QuizzNV)

- **Chức năng**: Hoàn thiện 100% các hạng mục Giai đoạn 1 theo tài liệu `Kế hoạch Vận hành & Phát triển Toàn diện - QuizzNV.pdf` (toàn vẹn bài làm khi rớt mạng, trang pháp lý bắt buộc, bảo mật API & Security Headers, giám sát lỗi và nâng cấp sao lưu).
- **Trạng thái**: Đã hoàn thành 100% (2026-12-07 — đã qua review chéo bảo mật độc lập & xác nhận `tsc --noEmit` + `next build` đạt 0 lỗi)
- **Ngày lập**: 2026-12-07

---

## 1. Tổng Quan & Cách Tiếp Cận (Approach)

Bịt kín toàn bộ khoảng trống của **Giai đoạn 1** mà vẫn giữ kiến trúc siêu nhẹ (không cài thư viện nặng làm tăng bundle hay phát sinh chi phí mới):
1. **Bảo vệ bài làm tuyệt đối khi rớt mạng**: Sửa lỗi [QuizRunner.tsx](file:///e:/Test%20Quiz/src/components/QuizRunner.tsx) đã lưu nháp vào `localStorage` nhưng chưa đọc lại để khôi phục, bổ sung tự đồng bộ ngay khi có mạng trở lại (`online`), cảnh báo `beforeunload` khi đang lưu dở, và bộ đếm nhắc nhở nhẹ khi rời tab (`visibilitychange`).
2. **Pháp lý & SEO nền tảng**: Bổ sung `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung` (đọc động tên lớp/giáo viên từ `AppSetting`), gắn liên kết ở [Footer.tsx](file:///e:/Test%20Quiz/src/components/Footer.tsx), thêm `src/app/robots.ts` (chặn index `/quan-tri/`, `/lop-hoc/`, `/api/`) và `src/app/sitemap.ts`.
3. **Gia cố Bảo mật API & HTTP Headers**: Thêm bộ Security Headers chuẩn vào [next.config.ts](file:///e:/Test%20Quiz/next.config.ts), xây dựng `src/lib/rate-limit.ts` (tự dọn bộ nhớ, tính đúng `Retry-After`, phù hợp Wi-Fi NAT lớp học) cho `/api/consultations`, `/api/game/[pin]/join`, `/api/account/password`.
4. **Giám sát lỗi & Sao lưu đầy đủ**: Thêm `src/app/error.tsx`, `src/app/global-error.tsx`, helper gửi lỗi nhẹ sang **Sentry Free** qua HTTP Envelope API khi có `NEXT_PUBLIC_SENTRY_DSN` (0 KB SDK nặng), nâng cấp `/api/admin/backup` xuất đủ toàn bộ 13 bảng dữ liệu (ẩn `passwordHash` & `playerToken`), và thêm GitHub Actions CI kiểm tra TypeScript tự động.

---

## 2. Phạm Vi (Scope)

### Trong phạm vi (In Scope)
- `src/components/QuizRunner.tsx`: Khôi phục nháp `localStorage` theo đúng `attemptId`, đồng bộ lại khi mạng hồi phục, cảnh báo đóng tab khi đang lưu, nhắc nhở nhẹ khi chuyển tab.
- `src/app/chinh-sach-bao-mat/page.tsx`, `src/app/dieu-khoan-su-dung/page.tsx`, `src/components/Footer.tsx`.
- `src/app/robots.ts`, `src/app/sitemap.ts`.
- `next.config.ts`: Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- `src/lib/rate-limit.ts` + áp dụng vào `src/app/api/consultations/route.ts`, `src/app/api/game/[pin]/join/route.ts`, `src/app/api/account/password/route.ts`.
- `src/lib/error-reporter.ts`, `src/app/error.tsx`, `src/app/global-error.tsx`, `.env.example`.
- `src/app/api/admin/backup/route.ts` (đủ toàn bộ bảng, không lộ bí mật).
- `.github/workflows/ci-typecheck.yml` (kiểm tra `prisma generate` + `tsc --noEmit` tự động trên mỗi lần push/PR).

### Ngoài phạm vi (Out of Scope)
- Chưa mua tên miền riêng, chưa cấu hình Cloudflare WAF, chưa gắn DMCA (thuộc Giai đoạn 2).
- Chưa tích hợp thanh toán / Upstash Redis / thông báo Bộ Công Thương (thuộc Giai đoạn 3).
- Không thay đổi Prisma schema hay cấu trúc bảng DB hiện tại.

---

## 3. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1 — Lưu kế hoạch gia cố Giai đoạn 1**: Lưu file `docs/plans/plan-chuan-hoa-van-hanh-gd1.md`.
- [x] **Bước 2 — Hoàn thiện phục hồi `localStorage` & cảnh báo rời tab**: Cập nhật `src/components/QuizRunner.tsx` đọc và hợp nhất nháp `localStorage` an toàn theo `attemptId` + cờ `unsynced`, tự sync khi có mạng trở lại, nút "Thử lưu lại", reset state khi làm lượt mới và nhắc nhở nhẹ khi rời tab (`visibilitychange`, bỏ qua khi mở camera/chọn ảnh tự luận trên điện thoại).
- [x] **Bước 3 — Trang Pháp lý & SEO nền tảng**: Tạo `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung`, gắn vào `Footer.tsx`, tạo `src/app/robots.ts` và `src/app/sitemap.ts`.
- [x] **Bước 4 — Gia cố Bảo mật, Rate Limiting & Backup toàn diện**: Thêm Security Headers trong `next.config.ts`, tạo `src/lib/rate-limit.ts`, áp dụng cho `/api/consultations` (kèm honeypot chống autofill), `/api/game/[pin]/join`, `/api/account/password`, và mở rộng `/api/admin/backup` xuất đủ toàn bộ bảng dữ liệu (compact JSON, `try/catch`, ẩn `passwordHash`, `playerToken` & key nhạy cảm).
- [x] **Bước 5 — Giám sát lỗi & CI tự động**: Tạo `src/lib/error-reporter.ts` (hỗ trợ Sentry Free qua `NEXT_PUBLIC_SENTRY_DSN`, cắt bỏ query string), `src/app/error.tsx`, `src/app/global-error.tsx`, cập nhật `.env.example`, và tạo `.github/workflows/ci-typecheck.yml`.
- [x] **Bước 6 — Review chéo bắt buộc & Kiểm chứng Build**: Gọi subagent độc lập review chéo bảo mật/logic (0 Critical, xử lý triệt để 8 Important + 5 Minor), chạy `npx tsc --noEmit` & `npx next build` xác nhận **0 lỗi**, và cập nhật `[x]` vào file plan này.
