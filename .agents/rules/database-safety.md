---
trigger: glob
globs: "prisma/**, src/db/**, **/*.sql"
description: "Quy tắc an toàn khi chỉnh sửa schema và truy vấn Neon PostgreSQL."
---
# Database & Migration Rules

1. Không dùng `prisma db push --force-reset` hoặc các lệnh xóa bảng làm mất dữ liệu đề thi và điểm của học sinh.
2. Mọi bảng bắt buộc có trường `createdAt` và `updatedAt`.
3. Đáp án đúng (`correctAnswer`) của câu hỏi trắc nghiệm tuyệt đối không được gửi về Client Component khi học sinh đang trong trạng thái làm bài (`IN_PROGRESS`). Chỉ trả về sau khi học sinh đã nộp bài (`SUBMITTED`).
