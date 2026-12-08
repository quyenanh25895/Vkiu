# QuizzNV — Nền tảng Học tập & Đấu trường Ngữ Văn Trực tuyến

Nền tảng giáo dục cá nhân dành cho giáo viên Ngữ văn và các lớp học thêm (THCS & THPT), xây dựng trên **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Prisma ORM + PostgreSQL (Supabase / Neon)**, **Auth.js (NextAuth v5)**, **Google Drive 5 TB**, **YouTube Unlisted** và **Gemini AI**.

---

## 1. Tính năng chính

### Khu vực công khai (Khách / Phụ huynh)
- **Trang chủ giới thiệu (`/`)**: Lộ trình học, thống kê thực tế, form đăng ký tư vấn (có rate limiting & honeypot chống spam).
- **Kho tài liệu miễn phí (`/tai-lieu-mien-phi`)**: Xem trước PDF/Slide và tải trực tiếp từ Google Drive công khai.
- **Trung tâm Trò chơi Ngữ Văn (`/choi`)**: Học sinh quét mã QR hoặc nhập mã PIN 6 số để tham gia **Đấu trường Trắc nghiệm** (Cá nhân Classic / Đấu tổ chia đội) ngay trên điện thoại mà không cần tạo tài khoản.
- **Chính sách & Pháp lý**: `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung`, tự động xuất `robots.txt` và `sitemap.xml`.

### Khu vực Lớp học nội bộ (`/lop-hoc` — chỉ dành cho học sinh được cấp tài khoản)
- **Phân quyền RBAC 3 vai trò**: `GUEST` (khách), `STUDENT` (học sinh), `TEACHER` (giáo viên quản trị duy nhất). Không có trang tự đăng ký công khai.
- **Bài giảng & Tài liệu lớp**: Xem video bài giảng YouTube Unlisted, đọc tài liệu PDF/Word từ Google Drive nội bộ, ghi chú học tập theo bài.
- **Phòng thi & Luyện tập (`/lop-hoc/bai-tap/[id]`)**:
  - Hỗ trợ **Trắc nghiệm (MCQ)**, **Tự luận (ESSAY)** và **Kết hợp (MIXED)** có ngữ liệu đọc hiểu.
  - Đồng hồ đếm ngược đồng bộ phía server, tự động lưu nháp (`autosave` + `localStorage` chống mất bài khi rớt mạng), nhắc nhở chuyển tab an toàn cho camera điện thoại.
  - Học sinh làm tự luận có thể gõ trực tiếp, chụp ảnh bài viết tay hoặc tải PDF — hệ thống tự đóng gói thành 1 file PDF duy nhất đẩy lên Google Drive theo cây `Khối / Mã lớp / Tên đề`.
  - Xem lại bài làm, điểm số và lời giải chi tiết sau khi nộp/được giáo viên duyệt điểm.

### Khu vực Quản trị Giáo viên (`/quan-tri`)
- **Quản lý Khối lớp, Chuyên đề, Bài giảng, Đề thi & Học sinh**: Cấp/khóa/đổi mật khẩu tài khoản học sinh, gán lớp & chuyên đề.
- **Tạo & Bóc tách đề thông minh**:
  - **Bộ đọc trực tiếp (0đ, 0ms)**: Tách nhanh file Word (`.docx`) / PDF dạng chữ / văn bản kể cả file chứa nhiều đề cùng lúc.
  - **AI Gemini**: Tự đọc đề từ ảnh chụp, PDF scan hoặc tự soạn nhanh bộ câu hỏi trắc nghiệm Đấu trường theo chủ đề & khối lớp.
- **Đấu trường & Vòng quay lớp học (`/quan-tri/game`, `/quan-tri/game/vong-quay`)**:
  - Tạo phòng thi live kèm mã PIN + QR code chiếu bảng, bảng xếp hạng thời gian thực theo tốc độ & chuỗi đúng (`streak`), hỗ trợ chế độ **Cá nhân** và **Đấu tổ / Chia đội**.
  - **Vòng quay gọi tên lớp**: Chọn danh sách theo lớp hoặc nhập nhanh để gọi ngẫu nhiên học sinh trả lời.
- **AI Trợ giảng chấm sơ bộ theo Barem (`/quan-tri/cham-bai/[attemptId]`)**:
  - Tải file Barem chấm (Word/PDF/Ảnh/Text) theo từng đề.
  - AI đọc trực tiếp bài gõ chữ và file PDF bài viết tay trên Google Drive để chấm nháp & gợi ý nhận xét (luôn giữ ở trạng thái nháp để giáo viên duyệt trước khi công bố cho học sinh).
- **Thống kê, Xuất điểm & Sao lưu (`/quan-tri/thong-ke`)**: Xuất bảng điểm CSV và sao lưu toàn bộ 11 nhóm dữ liệu ra file JSON.

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
| :--- | :--- |
| Framework | Next.js 15 (App Router, Turbopack), React 19, TypeScript |
| Giao diện | Tailwind CSS v4, Lucide React, React Markdown (`remark-gfm`) |
| Cơ sở dữ liệu | PostgreSQL (**Supabase** hoặc **Neon**) + Prisma ORM v6 |
| Xác thực | Auth.js (`next-auth` v5) + `bcryptjs` |
| AI | Gemini API (chuỗi 7 model dự phòng tự động cho văn bản / 5 model đa phương tiện) |
| Lưu trữ file & Video | Google Drive 5 TB (Apps Script Webhook) + YouTube Unlisted |
| Giám sát & Phân tích | Vercel Web Analytics (`@vercel/analytics`) + Sentry (tùy chọn, không cần SDK nặng) |

---

## 3. Cài đặt & Chạy trên máy cá nhân (Local)

### Yêu cầu
- Node.js `>= 20` và `npm`
- Một database PostgreSQL miễn phí trên **Supabase** hoặc **Neon**

### Các bước chạy nhanh

```bash
# 1. Cài đặt thư viện
npm install

# 2. Tạo file biến môi trường từ mẫu
cp .env.example .env
# (Trên Windows PowerShell: Copy-Item .env.example .env)
```

Điền tối thiểu các biến bắt buộc trong `.env`: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`.

```bash
# 3. Sinh Prisma Client và đẩy cấu trúc bảng lên PostgreSQL
npx prisma generate
npm run db:push

# 4. (Tùy chọn) Tạo dữ liệu & tài khoản mẫu
npm run db:seed

# 5. Khởi chạy server phát triển
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Tài khoản mẫu (sau khi chạy `npm run db:seed`)
| Vai trò | Tên đăng nhập | Mật khẩu mặc định | Khu vực truy cập |
| :--- | :--- | :--- | :--- |
| Giáo viên (Admin) | `giaovien` | `admin123` | `/quan-tri` và `/lop-hoc` |
| Học sinh 1 (Lớp 12) | `hocsinh1` | `123456` | `/lop-hoc` |
| Học sinh 2 (Lớp 12) | `hocsinh2` | `123456` | `/lop-hoc` |
| Học sinh 3 (Lớp 9) | `hocsinh3` | `123456` | `/lop-hoc` |

> **Quan trọng:** Sau khi deploy lên môi trường thật, hãy đổi ngay mật khẩu tài khoản `giaovien` trong mục Tài khoản / Quản trị.

---

## 4. Bảng biến môi trường (`.env` & Vercel)

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL chính (Supabase dùng **Transaction Pooler cổng `6543`** kèm `?pgbouncer=true&connection_limit=5&sslmode=require`; Neon dùng trực tiếp URL Neon). |
| `DIRECT_URL` | Có | Chuỗi kết nối trực tiếp cho Prisma migration/push (Supabase dùng **Session Pooler cổng `5432`**; Neon điền giống `DATABASE_URL`). |
| `AUTH_SECRET` | Có | Khóa bí mật mã hóa session của Auth.js (tạo bằng `npx auth secret` hoặc `openssl rand -base64 32`). |
| `AUTH_TRUST_HOST` | Có | Đặt `true` khi chạy trên Vercel / reverse proxy. |
| `GEMINI_API_KEY` | Tùy chọn | API key từ [Google AI Studio](https://aistudio.google.com/apikey) để bật AI tạo đề Game, OCR ảnh/PDF scan, đọc Barem và AI chấm nháp tự luận. |
| `GEMINI_MODEL` | Tùy chọn | Bỏ trống để dùng chuỗi fallback mặc định (khuyến nghị). Chỉ đặt nếu muốn ưu tiên 1 model cụ thể. |
| `DRIVE_UPLOAD_WEBHOOK_URL` | Tùy chọn | URL Web App từ Google Apps Script (`google-apps-script/drive-upload.gs`) để tự lưu bài nộp PDF của học sinh lên Google Drive. |
| `DRIVE_UPLOAD_SECRET` | Tùy chọn | Chuỗi bí mật khớp với biến cấu hình trong `google-apps-script/drive-upload.gs`. |
| `NEXT_PUBLIC_SITE_URL` | Tùy chọn | Tên miền chính thức (VD: `https://quizznv.vercel.app` hoặc tên miền riêng) dùng cho `robots.txt` và `sitemap.xml`. |
| `NEXT_PUBLIC_SENTRY_DSN` | Tùy chọn | DSN từ [Sentry](https://sentry.io) (loại **Config** trên Vercel) để tự động báo lỗi runtime từ thiết bị người dùng. |

---

## 5. Cấu hình Gemini AI & Chuỗi model dự phòng

Hệ thống gọi Gemini trong `src/lib/gemini.ts` đã được tối ưu cho cả gói **Free Tier** và **Paid Tier**:
- Tự động chuyển sang model kế tiếp ngay khi gặp `404`, `429` (chạm giới hạn lượt) hoặc `503` (quá tải), có kiểm soát timeout từng lượt (`18s`) và tổng ngân sách (`48s`) để tránh lỗi 504 trên Vercel.
- Chuỗi fallback mặc định:
  - **Đa phương tiện (Ảnh / PDF / Văn bản)**: `gemini-3.1-flash-lite` → `gemini-3.5-flash-lite` → `gemini-3-flash-preview` → `gemini-4-hydrogen` → `gemini-flash-lite-latest`.
  - **Thuần văn bản (tạo đề Game / bóc Word / chấm bài gõ chữ)**: bổ sung thêm 2 model dự phòng cuối là `gemma-4-31b-it` và `gemma-4-26b-a4b-it`.
- Gửi API key qua HTTP header `x-goog-api-key` (không lộ trong query URL).

---

## 6. Deploy lên Vercel

1. Đẩy mã nguồn lên GitHub (nhánh `main`).
2. Đăng nhập [vercel.com](https://vercel.com) → **Add New Project** → chọn repository.
3. Vào **Settings → Environment Variables**, khai báo các biến ở Mục 4 (nhớ chọn loại **Config** cho các biến bắt đầu bằng `NEXT_PUBLIC_*`).
4. Vào tab **Analytics** trên Vercel Project và nhấn **Enable** để kích hoạt thống kê lượt truy cập (code đã gắn sẵn `<Analytics />` trong `src/app/layout.tsx`).
5. Nhấn **Deploy**. Mọi lần `git push origin main` về sau sẽ tự động build & deploy lại.

---

## 7. Lưu trữ Google Drive & Vận hành định kỳ

- **Tách 2 thư mục trên Google Drive**:
  1. **Tài liệu công khai**: Bật chia sẻ *"Bất kỳ ai có đường liên kết đều có thể xem"* để dùng cho `/tai-lieu-mien-phi`.
  2. **Tài liệu nội bộ lớp học**: Chỉ gắn link vào bài giảng trong khu vực yêu cầu đăng nhập `/lop-hoc`.
- **Tự động lưu bài tự luận lên Google Drive**: Xem hướng dẫn chi tiết ở đầu file `google-apps-script/drive-upload.gs` (cài đặt trong ~3 phút).
- **Video bài giảng**: Tải lên YouTube ở chế độ **Không công khai (Unlisted)** rồi dán link vào phần quản trị bài giảng.
- **Sao lưu dữ liệu**:
  - **Thủ công**: Vào `/quan-tri/thong-ke` bấm **Xuất sao lưu dữ liệu (JSON)** để tải ngay về máy.
  - **Tự động hàng ngày (02:00 sáng VN)**: Đã có sẵn workflow `.github/workflows/daily-backup.yml` và script `scripts/daily-backup.ts` tự nén `.json.gz` đẩy vào thư mục tách biệt `QuizzNV-Backups-Private` ở gốc Google Drive ở chế độ **riêng tư tuyệt đối** (xác minh 0 viewer/editor, tự giữ 30 bản gần nhất). Để kích hoạt: cập nhật code mới nhất trong `google-apps-script/drive-upload.gs` rồi thêm 4 Secrets (`DATABASE_URL`, `DIRECT_URL`, `DRIVE_UPLOAD_WEBHOOK_URL`, `DRIVE_UPLOAD_SECRET`) vào **GitHub Repo → Settings → Secrets and variables → Actions**.

---

## 8. Lệnh phát triển thường dùng

```bash
npm run dev          # Chạy môi trường phát triển (Turbopack)
npm run build        # Sinh Prisma Client + Build production
npx tsc --noEmit     # Kiểm tra lỗi TypeScript toàn dự án
npm run lint         # Chạy ESLint
npm run db:push      # Đồng bộ prisma/schema.prisma lên PostgreSQL
npm run db:seed      # Khởi tạo dữ liệu mẫu
npm run db:studio    # Mở Prisma Studio xem dữ liệu trực quan
```
