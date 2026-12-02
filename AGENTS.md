# Project Architecture & Constraints

## Tech Stack (Bắt buộc tuân thủ)

- Framework: Next.js (App Router) + TypeScript + Tailwind CSS.
- Database: Neon PostgreSQL kết hợp Prisma ORM (không dùng Supabase, MongoDB hay SQLite).
- Authentication: Auth.js (NextAuth) hoặc Better Auth lưu session/user trực tiếp trong Neon PostgreSQL.
- File Storage: Lưu trữ giáo án, PDF, Word trên Google Drive cá nhân (5TB) thông qua lưu URL/File ID vào database; video bài giảng nhúng từ YouTube Unlisted. Tuyệt đối không lưu file upload vào thư mục `public/` của Next.js.

## Role & Access Control (RBAC)

Hệ thống chỉ có 3 vai trò: `GUEST` (chưa đăng nhập), `STUDENT` (học sinh được giáo viên cấp tài khoản), và `TEACHER` (quản trị viên duy nhất).

- Không tạo trang đăng ký tài khoản công khai (`/register` hoặc `/signup`) cho người lạ tự tạo nick.
- Mọi Server Action và API Route thuộc `/lop-hoc/*` và `/quan-tri/*` bắt buộc kiểm tra session và role ở phía server trước khi trả dữ liệu.

## Coding Standards

- Sử dụng Zod để validate toàn bộ dữ liệu đầu vào từ form và Server Actions.
- Tách biệt rõ Server Components (fetch dữ liệu) và Client Components (làm bài trắc nghiệm đếm ngược, tương tác UI).
- Không tự ý thay đổi cấu trúc thư mục hoặc cài thêm UI library nặng nếu Tailwind CSS đã giải quyết được.
