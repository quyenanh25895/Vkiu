# QuizzNV — Nền tảng Học tập, Luyện đề & Đấu trường Ngữ Văn Trực tuyến

Nền tảng giáo dục cá nhân dành cho giáo viên Ngữ văn và các lớp học thêm (THCS & THPT), xây dựng trên **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Prisma ORM + PostgreSQL (Supabase / Neon)**, **Auth.js (NextAuth v5)**, **Upstash Redis**, **Google Drive 5 TB**, **YouTube Unlisted** và **Gemini AI**.

> **Kiến trúc hiện tại:** `24` trang App Router · `22` API Routes · `47` Admin Server Actions · `15` bảng Prisma PostgreSQL · `53` bài kiểm thử tự động (Vitest + Playwright).

---

## 1. Tính năng nổi bật

### Khu vực Công khai (Khách / Phụ huynh / Học sinh tự luyện)
- **Trang chủ giới thiệu (`/`)**: Thông tin giáo viên, lịch khai giảng/thông báo ghim, thống kê lớp học và form đăng ký tư vấn (có rate limiting phân tán & Zod validation).
- **Kho tài liệu miễn phí (`/tai-lieu-mien-phi`)**: Xem trước trực tiếp PDF/Slide (iframe) và tải xuống từ thư mục Google Drive công khai.
- **Trung tâm Trò chơi Ngữ Văn (`/choi`) — Hệ sinh thái 6 trò chơi không cần đăng nhập**:
  - **5 chế độ đấu trường theo mã PIN 6 số / QR Code (`/choi/[pin]`)**:
    1. **Đấu trường Cá nhân (`CLASSIC`)**: Tính điểm tốc độ + chuỗi `streak`, xếp hạng thời gian thực.
    2. **Đấu tổ / Chia đội (`TEAM_BATTLE`)**: Xếp hạng công bằng theo điểm trung bình từng đội.
    3. **Ai là Triệu phú Văn học (`MILLIONAIRE`)**: Leo thang 5–15 bậc với Mốc an toàn và 3 quyền trợ giúp bảo vệ nguyên tử phía server (`50:50`, `Hỏi cô AI` có cache phòng & lọc ký tự đáp án, `Vượt câu an toàn`).
    4. **Ghép đôi Thần tốc (`MATCH_CARDS`)**: Đua thời gian ghép cặp Tác giả – Tác phẩm (token ngẫu nhiên chống soi DevTools, phạt `+3s`/lần ghép nhầm).
    5. **Điền thơ / Nối vế câu văn (`POEM_FILL`)**: Ghép từ hoàn thiện câu thơ/nhận định kèm giải thích cảm thụ.
  - **Trạm Luyện Thi Bộ Thẻ 4 chế độ (`/choi/the-nho/[deckId]`)**: Lật thẻ 3D quẹt trái/phải • Sinh tồn 3 tim • Ghép đôi Kỷ lục • Phản xạ Đúng/Sai 45s (tự lưu tiến độ trên máy, không cần mã PIN).
- **Pháp lý & SEO**: `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung`, DMCA Protected badge, tự động xuất `robots.txt` và `sitemap.xml` theo tên miền.

### Khu vực Lớp học Nội bộ (`/lop-hoc` — chỉ dành cho học sinh được cấp tài khoản)
- **Phân quyền RBAC 3 vai trò (`GUEST` / `STUDENT` / `TEACHER`)**: Không mở trang đăng ký công khai (`/register`, `/signup` trả `404`), cô lập tuyệt đối tài liệu/chuyên đề/đề thi theo **Khối & Mã lớp**.
- **Bài giảng & Ghi chú (`/lop-hoc/bai-giang/[id]`)**: Video YouTube Unlisted (`youtube-nocookie.com`), tài liệu Google Drive nội bộ và khung ghi chú cá nhân tự lưu theo từng học sinh.
- **Phòng thi & Chấm điểm (`/lop-hoc/bai-tap/[id]`, `/lop-hoc/bai-lam/[attemptId]`)**:
  - Hỗ trợ **Trắc nghiệm (MCQ)**, **Tự luận (ESSAY)** và **Kết hợp (MIXED)** chia phần ngữ liệu đọc hiểu chuẩn GDPT 2018.
  - **Trộn đề & trộn đáp án xác định** theo `attemptId` (`src/lib/quiz-shuffle.ts` — giữ nguyên ranh giới phần, tự khóa thứ tự với câu có `"Cả A và B"`, giữ nguyên sau F5).
  - **Chống gian lận phía Server**: Không gửi `correctOption` hay `explanationMarkdown` về client khi `IN_PROGRESS`; tính giờ phía server kèm ân hạn `15s` và tự chốt bài quá hạn; tự động lưu nháp (`PATCH /autosave` + `localStorage` offline recovery).
  - **Đóng gói 1 file PDF nộp bài duy nhất**: Tự ghép văn bản tiếng Việt + ảnh chụp bài viết tay + PDF đính kèm thành 1 PDF đẩy lên Google Drive theo cây `Khối / Mã lớp / Tên đề`, đồng thời dọn media nặng khỏi PostgreSQL.
  - **4 chế độ mở đáp án (`AUTO`, `AFTER_SUBMIT`, `AFTER_GRADED`, `AFTER_CLOSE`)** & thang điểm bước `0.25`.

### Khu vực Quản trị Giáo viên (`/quan-tri`)
- **Phòng thủ đa lớp (Defense in Depth)**: Cả `middleware.ts`, `quan-tri/layout.tsx`, **12/12 trang `/quan-tri/**/page.tsx`**, **47 Server Actions** và toàn bộ `/api/admin/*` đều xác thực trực tiếp `requireTeacher()` / `getActiveApiUser()` (dùng chung `React.cache()`, không phát sinh query DB thừa).
- **Quản lý toàn diện**: Lớp học & Học sinh (cấp nick, chuyển lớp, đổi mật khẩu, khóa tài khoản tức thì), Chuyên đề/Bài giảng/Tài liệu (quét hàng loạt thư mục Google Drive), Tư vấn CRM, Thông báo & Cài đặt trang chủ, Toast phản hồi 2 tầng.
- **Nhập đề & Kho thẻ thông minh**:
  - **Bộ tách đề nội bộ (`question-parser.ts`, 0đ, 0ms)**: Tách chuẩn `PHẦN I. ĐỌC HIỂU` / `PHẦN II. VIẾT`, thang điểm `(0,5 điểm)`, cắt phần đáp án cuối đề và tách nhiều đề trong 1 file Word/PDF/văn bản.
  - **Gemini AI**: OCR ảnh chụp/PDF scan, tách đề cấu trúc, sinh bộ câu hỏi Game, sinh bộ thẻ `PAIR`/`POEM_FILL` và đọc file Barem chấm.
- **Trợ giảng AI chấm sơ bộ theo Barem (`/quan-tri/cham-bai/[attemptId]`)**: Đọc trực tiếp bài gõ và PDF bài viết tay trên Google Drive, chấm nháp đơn lẻ hoặc hàng loạt (có throttle RPM) để giáo viên duyệt trước khi công bố.
- **Điều khiển Đấu trường & Vòng quay lớp (`/quan-tri/game`, `/quan-tri/game/vong-quay`)**: Chiếu mã PIN/QR, BXH trực tiếp (cache-aside 3s chịu tải cao), đóng/mở phòng và vòng quay gọi tên ngẫu nhiên theo lớp.
- **Thống kê, Xuất điểm & Sao lưu (`/quan-tri/thong-ke`)**: Xuất CSV chuẩn UTF-8 BOM (chống CSV Formula Injection) và sao lưu toàn bộ dữ liệu ra JSON / `.json.gz`.

---

## 2. Công nghệ & Kiến trúc

| Thành phần | Công nghệ |
| :--- | :--- |
| Framework | Next.js 15 (App Router, Turbopack), React 19, TypeScript 5 |
| Giao diện | Tailwind CSS v4, Lucide React, React Markdown (`remark-gfm`) |
| Cơ sở dữ liệu | PostgreSQL (**Supabase** hoặc **Neon**) + Prisma ORM v6 (15 models) |
| Xác thực & Validation | Auth.js (`next-auth` v5), `bcryptjs`, Zod v3 |
| Cache & Rate Limiting | **Upstash Redis** (phân tán xuyên instance Vercel, tự fallback sang RAM khi chưa cấu hình) |
| AI | Gemini API (chuỗi 7 model văn bản / 5 model đa phương tiện tự động fallback) |
| Lưu trữ file & Video | Google Drive 5 TB (Google Apps Script Webhook) + YouTube Unlisted |
| Kiểm thử & CI | **Vitest** (Unit + API Security) + **Playwright** (E2E Desktop & Mobile) + GitHub Actions |
| Giám sát & Bảo vệ biên | Vercel Web Analytics, Zero-SDK Sentry Envelope, Cloudflare WAF / DNS |

### Cấu trúc thư mục chính
```text
├── prisma/
│   ├── schema.prisma          # 15 models PostgreSQL (User, ClassGroup, Course, Quiz, GameRoom...)
│   └── seed.ts                # Dữ liệu khởi tạo & tài khoản mẫu
├── src/
│   ├── app/                   # 24 trang App Router (Public, /lop-hoc/*, /quan-tri/*, /choi/*)
│   │   └── api/               # 22 API Routes (Auth, Quizzes, Game, Admin AI, Backup, Upload...)
│   ├── components/            # UI tương tác (QuizRunner, 5 Game Arenas, 4 Flashcard Modes, Admin)
│   ├── lib/                   # 21 module lõi (auth-guard, quiz-access, quiz-shuffle, gemini, rate-limit...)
│   ├── auth.ts / middleware.ts
├── tests/
│   ├── unit/                  # 31 Unit Tests thuần (parser, shuffle, RBAC, game engines, utils)
│   ├── api/                   # 14 API Security & Gemini Fallback Tests (Vitest)
│   └── e2e/                   # 8 Playwright E2E Smoke & Mobile 320px/375px Tests
├── scripts/daily-backup.ts    # Script sao lưu tự động hằng ngày lên Google Drive riêng tư
├── google-apps-script/        # Webhook nhận PDF bài làm & bản backup gzip
└── docs/plans/                # Hồ sơ thiết kế kỹ thuật & Master Test Plan
```

---

## 3. Cài đặt & Chạy Local

### Yêu cầu môi trường
- **Node.js `>= 22.12`** và `npm` (tương thích hoàn toàn với Next.js 15, Prisma 6, Vitest 5 và Playwright).
- Một database PostgreSQL trên **Supabase** hoặc **Neon**.

### Khởi chạy nhanh
```bash
# 1. Cài đặt thư viện
npm install

# 2. Tạo file biến môi trường từ mẫu
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env
```

Điền tối thiểu 4 biến bắt buộc trong `.env`: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`.

```bash
# 3. Sinh Prisma Client & đồng bộ bảng lên PostgreSQL
npx prisma generate
npm run db:push

# 4. (Tùy chọn) Tạo tài khoản & dữ liệu mẫu
npm run db:seed

# 5. Chạy server phát triển
npm run dev
```

Truy cập `http://localhost:3000`.

### Tài khoản mẫu (sau khi chạy `npm run db:seed`)
| Vai trò | Tên đăng nhập | Mật khẩu mặc định | Khu vực truy cập |
| :--- | :--- | :--- | :--- |
| Giáo viên (`TEACHER`) | `giaovien` | `admin123` | `/quan-tri` và `/lop-hoc` |
| Học sinh 1 (Lớp 12) | `hocsinh1` | `123456` | `/lop-hoc` |
| Học sinh 2 (Lớp 12) | `hocsinh2` | `123456` | `/lop-hoc` |
| Học sinh 3 (Lớp 9) | `hocsinh3` | `123456` | `/lop-hoc` |

> **Lưu ý bảo mật:** Đổi ngay mật khẩu `giaovien` tại `/quan-tri/cai-dat` sau khi deploy production.

---

## 4. Biến môi trường (`.env` & Vercel)

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL chính (Supabase: **Transaction Pooler cổng `6543`** kèm `?pgbouncer=true&connection_limit=5&sslmode=require`; Neon: URL kết nối Neon). |
| `DIRECT_URL` | Có | Chuỗi kết nối trực tiếp cho `prisma db push` (Supabase: **Session Pooler cổng `5432`**; Neon: giống `DATABASE_URL`). |
| `AUTH_SECRET` | Có | Khóa bí mật mã hóa session Auth.js (`npx auth secret` hoặc `openssl rand -base64 32`). |
| `AUTH_TRUST_HOST` | Có | Đặt `true` trên Vercel / reverse proxy. |
| `GEMINI_API_KEY` | Tùy chọn | API key từ [Google AI Studio](https://aistudio.google.com/apikey) cho 6 tính năng AI (tạo đề, OCR, tách đề, Barem, chấm nháp, Hỏi cô AI). |
| `GEMINI_MODEL` | Tùy chọn | Bỏ trống để dùng chuỗi fallback mặc định (khuyến nghị). |
| `DRIVE_UPLOAD_WEBHOOK_URL` | Tùy chọn | URL Web App Google Apps Script (`google-apps-script/drive-upload.gs`) để lưu PDF bài nộp & backup. |
| `DRIVE_UPLOAD_SECRET` | Tùy chọn | Chuỗi bí mật khớp với biến cấu hình trong `drive-upload.gs`. |
| `UPSTASH_REDIS_REST_URL` | Tùy chọn | REST URL của Upstash Redis cho rate limit & cache phân tán (không đặt sẽ tự fallback RAM). |
| `UPSTASH_REDIS_REST_TOKEN` | Tùy chọn | REST Token tương ứng của Upstash Redis. |
| `TRUST_CLOUDFLARE_PROXY` | Tùy chọn | Đặt `true` **chỉ khi** tên miền đã bật Proxy cam qua Cloudflare WAF để đọc `cf-connecting-ip`. |
| `NEXT_PUBLIC_SITE_URL` | Tùy chọn | Tên miền chính thức (VD: `https://quizznv.vercel.app` hoặc tên miền riêng) cho `robots.txt` và `sitemap.xml`. |
| `NEXT_PUBLIC_SENTRY_DSN` | Tùy chọn | DSN [Sentry](https://sentry.io) (loại **Config** trên Vercel) cho bộ báo lỗi nhẹ không dùng SDK. |

---

## 5. Kiểm thử Tự động & CI/CD

Kế hoạch kiểm thử chi tiết (80 test cases trên 10 phân hệ) được lưu tại [`docs/plans/plan-test-case-toan-dien-quizznv.md`](docs/plans/plan-test-case-toan-dien-quizznv.md).

```bash
# Kiểm tra kiểu TypeScript toàn dự án
npx tsc --noEmit

# Chạy 45 Unit Tests & API Security Tests (Vitest, không cần DB, ~0.8s)
npm test

# Chạy Vitest ở chế độ watch khi phát triển
npm run test:watch

# Chạy 8 Playwright E2E Tests (Desktop + Mobile 320px/375px, không ghi/xóa DB)
# (Cần chạy `npm run build` trước nếu test local, hoặc trỏ trực tiếp tới domain thật)
npm run test:e2e
# Test trực tiếp lên production/staging URL:
# E2E_BASE_URL=https://quizznv.vercel.app npm run test:e2e
```

### GitHub Actions Workflows
- **`.github/workflows/ci-typecheck.yml`**: Tự động chạy trên mỗi lần push/PR vào `main` (Node.js 22): `npm ci` → `npx tsc --noEmit` → `npm test`.
- **`.github/workflows/daily-backup.yml`**: Tự động chạy lúc **02:00 sáng (giờ VN)** hằng ngày, nén toàn bộ cơ sở dữ liệu thành `.json.gz` đẩy vào thư mục riêng tư `QuizzNV-Backups-Private` trên Google Drive (tự giữ 30 bản gần nhất).

---

## 6. Cấu hình Gemini AI Fallback

Module `src/lib/gemini.ts` kiểm soát timeout từng lượt (`18s`) và tổng ngân sách (`48s`), tự động chuyển model ngay khi gặp `404` / `429` / `503` và lọc bỏ các `thought` parts của model thinking:
- **Đa phương tiện (Ảnh / PDF / Văn bản)**: `gemini-3.1-flash-lite` → `gemini-3.5-flash-lite` → `gemini-3-flash-preview` → `gemini-4-hydrogen` → `gemini-flash-lite-latest`.
- **Thuần văn bản**: Bổ sung thêm 2 model dự phòng cuối `gemma-4-31b-it` và `gemma-4-26b-a4b-it`.
- Gửi khóa qua header `x-goog-api-key` (không đặt trên URL).

---

## 7. Deploy lên Vercel & Vận hành

1. Đẩy mã nguồn lên GitHub (nhánh `main`).
2. Vào [vercel.com](https://vercel.com) → **Add New Project** → chọn repository.
3. Cấu hình các biến ở **Mục 4** trong **Settings → Environment Variables** (biến `NEXT_PUBLIC_*` chọn loại **Config**).
4. Bật tab **Analytics** trên Vercel Project để kích hoạt `<Analytics />`.
5. (Tùy chọn) Gắn tên miền riêng + Cloudflare WAF + Upstash Redis theo hướng dẫn tại [`docs/huong-dan-ten-mien-cloudflare-upstash.md`](docs/huong-dan-ten-mien-cloudflare-upstash.md).
6. (Tùy chọn) Thêm 4 Secrets (`DATABASE_URL`, `DIRECT_URL`, `DRIVE_UPLOAD_WEBHOOK_URL`, `DRIVE_UPLOAD_SECRET`) vào **GitHub Repo → Settings → Secrets and variables → Actions** để bật backup tự động hằng ngày.

---

## 8. Lệnh phát triển thường dùng

```bash
npm run dev          # Chạy môi trường phát triển (Turbopack)
npm run build        # Sinh Prisma Client + Build production
npm test             # Chạy bộ Unit & API Security tests (Vitest)
npm run test:e2e     # Chạy bộ E2E Smoke & Mobile 320px/375px (Playwright)
npx tsc --noEmit     # Kiểm tra TypeScript toàn dự án
npm run db:push      # Đồng bộ prisma/schema.prisma lên PostgreSQL
npm run db:seed      # Khởi tạo dữ liệu & tài khoản mẫu
npm run db:studio    # Mở Prisma Studio quản lý dữ liệu trực quan
```
