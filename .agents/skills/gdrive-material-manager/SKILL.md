---
name: gdrive-material-manager
description: Quản lý liên kết tài liệu, chuẩn hóa URL Google Drive (xem trước PDF/Slide và tải trực tiếp) và phân quyền tài liệu công khai cho khách vs tài liệu nội bộ cho học sinh. Kích hoạt khi làm tính năng thêm, hiển thị hoặc tải giáo án/tài liệu.
---

# Quy trình quản lý Tài liệu & Giáo án Google Drive

Hệ thống tận dụng kho lưu trữ Google Drive cá nhân (5TB) thông qua lưu trữ `driveFileId` và metadata trong Neon PostgreSQL, không lưu file vật lý trên server Next.js.

## 1. Chuẩn hóa Google Drive URL / File ID

Khi giáo viên dán bất kỳ dạng link Google Drive nào (ví dụ: `https://drive.google.com/file/d/FILE_ID/view?usp=sharing` hoặc `https://drive.google.com/open?id=FILE_ID`), viết hàm tiện ích `extractDriveFileId(url)` để bóc tách chính xác `FILE_ID` và lưu vào DB:

- **Link xem trước nhúng trực tiếp (Iframe Preview):** `https://drive.google.com/file/d/${fileId}/preview`
- **Link tải trực tiếp (Direct Download):** `https://drive.google.com/uc?export=download&id=${fileId}`
- **Link mở tab mới (View):** `https://drive.google.com/file/d/${fileId}/view`

## 2. Phân quyền truy cập tài liệu

- Mỗi bản ghi `Material` phải có trường `isPublic` (Boolean, mặc định `false`).
- **Tài liệu công khai (`isPublic: true`):** Hiển thị ở khu vực dành cho Khách (đề thi thử, bài giảng mẫu), không yêu cầu đăng nhập.
- **Tài liệu nội bộ (`isPublic: false`):** Không render `driveFileId` ra HTML hoặc API công khai. Bắt buộc kiểm tra session học sinh đã đăng nhập và thuộc đúng lớp học (`classId`) trước khi trả về link xem/tải.

## 3. Nhúng Video bài giảng

- Không dùng Google Drive để stream video bài giảng. Dùng hàm chuẩn hóa YouTube URL sang dạng nhúng `https://www.youtube-nocookie.com/embed/${videoId}` cho các video chế độ Không công khai (Unlisted).
