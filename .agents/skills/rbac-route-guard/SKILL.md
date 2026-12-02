---
name: rbac-route-guard
description: Kiểm tra xác thực và phân quyền 3 vai trò (GUEST, STUDENT, TEACHER) cho Next.js App Router, Server Components, Server Actions và Route Handlers. Kích hoạt mỗi khi tạo trang mới hoặc endpoint mới.
---

# Quy tắc Phân quyền & Bảo vệ Route (RBAC)

Hệ thống chỉ có 3 vai trò: `GUEST`, `STUDENT` (tài khoản do giáo viên cấp), và `TEACHER` (quản trị viên duy nhất).

## 1. Quy tắc Route & Middleware

- **Khu vực công khai (`/` , `/lich-hoc`, `/tai-lieu-mau`, `/dang-nhap`):** Cho phép mọi truy cập (`GUEST`).
- **Khu vực Học sinh (`/lop-hoc/**`):** Bắt buộc có session hợp lệ (`role === 'STUDENT'` hoặc `'TEACHER'`). Nếu chưa đăng nhập, redirect về `/dang-nhap`.
- **Khu vực Giáo viên (`/quan-tri/**`):** Bắt buộc `role === 'TEACHER'`. Nếu là `STUDENT`, redirect về `/lop-hoc` kèm thông báo từ chối truy cập.
- **Cấm đăng ký tự do:** Không tạo route `/register` hay `/signup`. Tài khoản học sinh chỉ được tạo từ trang quản trị của `TEACHER`.

## 2. Bảo vệ kép ở tầng Dữ liệu (Defense in Depth)

Không bao giờ chỉ dựa vào `middleware.ts` để bảo vệ dữ liệu:

- Mọi **Server Action** và **API Route** làm nhiệm vụ đọc/ghi dữ liệu nội bộ phải gọi helper `requireAuth()` hoặc `requireTeacher()` ở ngay dòng đầu tiên trước khi thực hiện query Prisma.
- Mọi dữ liệu đầu vào từ client phải được kiểm tra bằng **Zod schema** trước khi xử lý.
