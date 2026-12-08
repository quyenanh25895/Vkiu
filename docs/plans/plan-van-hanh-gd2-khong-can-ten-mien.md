# Kế Hoạch Triển Khai Giai Đoạn 2 (Các Hạng Mục Không Cần Tên Miền) — QuizzNV

- **Chức năng**: Hoàn thiện toàn bộ các hạng mục vận hành, chống gian lận và bảo vệ bản quyền thuộc **Giai đoạn 2** trong `Kế hoạch Vận hành & Phát triển Toàn diện - QuizzNV.pdf` có thể thực hiện ngay 0đ trước khi mua tên miền riêng.
- **Trạng thái**: Hoàn thành 100% (2026-12-08 — đã qua review chéo độc lập, xử lý 1 Critical + 5 Important + 2 Minor, unit test + `tsc --noEmit` + `next build` đạt 0 lỗi)
- **Ngày lập**: 2026-12-08

---

## 1. Tổng Quan & Cách Tiếp Cận (Approach)

Tận dụng hạ tầng miễn phí sẵn có (Supabase PostgreSQL, Google Drive 5 TB qua Apps Script Webhook, GitHub Actions và `AppSetting`) để bổ sung 4 lớp gia cố vận hành mà **không cần thêm dịch vụ trả phí hay thay đổi schema DB**:

1. **Sao lưu dữ liệu tự động hàng ngày (Daily Auto Backup)**: Tách logic xuất 11 nhóm dữ liệu ra `src/lib/backup-export.ts`, nâng cấp `google-apps-script/drive-upload.gs` hỗ trợ riêng `action: "backup"` ở chế độ **RIÊNG TƯ tuyệt đối** (`DriveApp.Access.PRIVATE`, tự dọn giữ 30 bản gần nhất), bổ sung script `scripts/daily-backup.ts` (nén gzip `.json.gz`) và workflow `.github/workflows/daily-backup.yml` chạy lúc 02:00 sáng giờ Việt Nam hàng ngày.
2. **Chống gian lận phòng thi — Trộn câu hỏi & trộn đáp án A–D**: Lưu cấu hình trộn theo từng đề trong `AppSetting` (`QUIZ_SHUFFLE_<quizId>`), trộn xác định theo `attemptId` (mỗi học sinh 1 thứ tự khác nhau, F5 giữ nguyên thứ tự), giữ nguyên thứ tự ngữ liệu & câu tự luận Ngữ văn, chỉ trộn các câu trắc nghiệm trong cùng phần và tự động không trộn đáp án nếu chứa cụm phụ thuộc vị trí (*"Cả A và B"*, *"Tất cả các đáp án trên"*).
3. **Sẵn sàng chứng nhận bản quyền DMCA**: Thêm cấu hình `DMCA_BADGE_URL` (validate domain `dmca.com`) trong `/quan-tri/cai-dat` để gắn huy hiệu **DMCA Protected** trực tiếp vào `Footer.tsx` ngay cả khi đang chạy trên `quizznv.vercel.app` lẫn khi gắn tên miền riêng sau này.
4. **Chống chạm giới hạn RPM gói Free cho AI chấm hàng loạt**: Bổ sung khoảng nghỉ ngắn giữa các lượt gọi trong `BatchAiGradeButton.tsx`.

---

## 2. Phạm Vi (Scope)

### Trong phạm vi (In Scope)
- `src/lib/backup-export.ts`, `src/app/api/admin/backup/route.ts`
- `google-apps-script/drive-upload.gs`, `scripts/daily-backup.ts`, `.github/workflows/daily-backup.yml`
- `src/lib/quiz-shuffle.ts`, `src/lib/quiz-access.ts`, `src/components/QuizRunner.tsx`
- `src/app/lop-hoc/bai-tap/[id]/page.tsx`, `src/app/quan-tri/de-thi/[id]/page.tsx`, `src/app/quan-tri/actions.ts`
- `src/lib/site-settings.ts`, `src/app/quan-tri/cai-dat/page.tsx`, `src/components/Footer.tsx`
- `src/components/BatchAiGradeButton.tsx`, `README.md` (ghi ngắn gọn cách bật 3 GitHub Secrets cho Daily Backup)

### Ngoài phạm vi (Out of Scope)
- Mua tên miền riêng (`.vn`/`.edu.vn`/`.com`), cấu hình Cloudflare DNS + WAF (sẽ làm khi người dùng có tên miền).
- Không thay đổi `prisma/schema.prisma`.

---

## 3. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1 — Sao lưu tự động hàng ngày lên Google Drive 5 TB**:
  - Tạo `src/lib/backup-export.ts` (nhận `db: PrismaClient` tường minh) và tái sử dụng trong `src/app/api/admin/backup/route.ts`.
  - Cập nhật `google-apps-script/drive-upload.gs` hỗ trợ `action: "backup"` (tách riêng thư mục `QuizzNV-Backups-Private` ở gốc My Drive, đọc `backupBase64`, gỡ mọi viewer/editor và xác minh thực tế quyền `PRIVATE` trước khi trả `privacyEnforced: true`, tự dọn giữ tối đa 30 file khớp mẫu sao lưu).
  - Tạo `scripts/daily-backup.ts` (nén gzip, gửi webhook, kiểm tra `privacyEnforced === true` & bắt lỗi HTML redirect) và `.github/workflows/daily-backup.yml` (`0 19 * * *` UTC = 02:00 VN + `workflow_dispatch`).
- [x] **Bước 2 — Trộn câu hỏi & trộn đáp án A–D phòng thi**:
  - Tạo `src/lib/quiz-shuffle.ts` (PRNG xác định theo `attemptId`, trộn MCQ trong từng section giữ nguyên ESSAY & `.trim()` đồng bộ, trộn đáp án A–D thông minh bằng Unicode regex tránh câu tham chiếu vị trí mà không khớp nhầm tiếng Việt thường).
  - Bổ sung `getQuizShuffleSettings` / `getQuizShuffleSettingKey` trong `src/lib/quiz-access.ts`.
  - Cập nhật `updateQuizSettings` + `deleteQuiz` dọn rác key (`src/app/quan-tri/actions.ts`) và giao diện cài đặt đề (`src/app/quan-tri/de-thi/[id]/page.tsx`).
  - Cập nhật `src/app/lop-hoc/bai-tap/[id]/page.tsx` và `src/components/QuizRunner.tsx` (không lộ đáp án, gửi đúng canonical key khi lưu nháp & nộp bài).
- [x] **Bước 3 — Chứng nhận bản quyền DMCA & chống nghẽn RPM chấm bài hàng loạt**:
  - Thêm `dmcaBadgeUrl` (`normalizeDmcaBadgeUrl` kiểm tra chặt host `dmca.com`, path `/protection/status` hoặc `/r/`, không credentials/port) vào `src/lib/site-settings.ts`, `saveSiteSettings`, `src/app/quan-tri/cai-dat/page.tsx` và hiển thị huy hiệu ở `src/components/Footer.tsx`.
  - Bổ sung độ trễ 2.5s giữa các bài trong `src/components/BatchAiGradeButton.tsx`.
  - Cập nhật ngắn mục Daily Backup trong `README.md`.
- [x] **Bước 4 — Review chéo bắt buộc bằng subagent (`research`)**:
  - Kiểm tra bảo mật (RBAC, quyền private của backup, không lộ đáp án khi trộn đề, validate URL DMCA chống XSS) và xử lý triệt để 1 Critical + 5 Important + 2 Minor.
- [x] **Bước 5 — Kiểm chứng & hoàn tất**:
  - Chạy unit test cho `quiz-shuffle.ts` & `normalizeDmcaBadgeUrl` (100% pass) + `npx tsc --noEmit` (0 lỗi) + `npx next build` (exit 0), và đánh dấu `[x]` vào file plan này.
