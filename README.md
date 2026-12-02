# Lớp Ngữ Văn Online — Website Giáo Dục Cá Nhân

Nền tảng học tập trực tuyến gọn nhẹ dành cho giáo viên Ngữ văn và nhóm học thêm (10–50 học sinh), xây dựng với **Next.js (App Router)**, **Tailwind CSS**, **Prisma ORM**, **Auth.js (NextAuth v5)**, **Google Drive** và **YouTube**.

## 1. Chạy thử ngay trên máy cá nhân (Local)

Dự án đã được cấu hình sẵn SQLite cục bộ (`prisma/dev.db`) kèm dữ liệu mẫu môn **Ngữ văn** để chạy thử ngay mà chưa cần kết nối Neon:

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Tài khoản mẫu đã tạo sẵn
- **Giáo viên (Quản trị)**: `giaovien` / `admin123` → truy cập `/quan-tri` và `/lop-hoc`
- **Học sinh 1 (Lớp Văn 12)**: `hocsinh1` / `123456` → truy cập `/lop-hoc`
- **Học sinh 2 (Lớp Văn 12)**: `hocsinh2` / `123456`
- **Học sinh 3 (Lớp Văn 9)**: `hocsinh3` / `123456`

*(Nếu cần tạo lại dữ liệu mẫu, chạy `npx prisma db push && npm run db:seed`.)*

---

## 2. Chuyển sang Neon PostgreSQL & Deploy lên Vercel (0đ)

### Bước 1: Tạo cơ sở dữ liệu miễn phí trên Neon
1. Truy cập [neon.tech](https://neon.tech) và đăng nhập (có thể dùng tài khoản Google/GitHub).
2. Tạo Project mới (chọn Region gần Việt Nam như **Singapore — AWS ap-southeast-1**).
3. Copy chuỗi kết nối **Connection String** (dạng `postgresql://...sslmode=require`).

### Bước 2: Đổi Prisma sang PostgreSQL
1. Mở file `prisma/schema.prisma`, đổi dòng:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Cập nhật `DATABASE_URL` trong file `.env` bằng chuỗi kết nối từ Neon.
3. Chạy lệnh đẩy cấu trúc bảng và tạo tài khoản Giáo viên lên Neon:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

### Bước 3: Deploy lên Vercel & Trỏ tên miền
1. Đẩy mã nguồn lên một repository GitHub (Private hoặc Public).
2. Đăng nhập [vercel.com](https://vercel.com), chọn **Add New Project** → chọn repository vừa tạo.
3. Trong mục **Environment Variables**, thêm 3 biến:
   - `DATABASE_URL`: chuỗi kết nối Neon PostgreSQL
   - `AUTH_SECRET`: chuỗi ngẫu nhiên bảo mật (có thể tạo bằng `npx auth secret`)
   - `AUTH_TRUST_HOST`: `true`
4. Nhấn **Deploy**. Sau khi hoàn tất, vào **Settings → Domains** trên Vercel để trỏ tên miền `.com` (Cloudflare / Namecheap).

---

## 3. Lưu ý vận hành & Bảo mật Google Drive
- **Tách 2 thư mục trên Google Drive 5 TB**:
  1. `Tài liệu công khai`: chia sẻ chế độ *"Bất kỳ ai có đường liên kết đều có thể xem"* để gắn vào mục `/tai-lieu-mien-phi`.
  2. `Tài liệu lớp học`: tắt tìm kiếm công khai, chỉ chia sẻ đường dẫn bên trong bài giảng thuộc khu vực đã đăng nhập `/lop-hoc`.
- **Video YouTube**: Tải video lên YouTube ở chế độ **Không công khai (Unlisted)** rồi dán link vào mục Quản trị bài giảng.
- **Sao lưu định kỳ**: Mỗi tháng vào `/quan-tri/thong-ke` và bấm **Xuất sao lưu dữ liệu (JSON)** để lưu thêm 1 bản dự phòng lên Google Drive.
