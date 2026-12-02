---
name: quiz-engine-builder
description: Xây dựng và bảo mật hệ thống làm bài tập trắc nghiệm có đếm ngược thời gian, chấm điểm phía server trên Neon PostgreSQL và hiển thị lời giải sau khi nộp bài. Kích hoạt khi code giao diện làm bài, API lấy đề, Server Action nộp bài hoặc tính điểm.
---

# Quy trình xây dựng Quiz Engine (Bài tập & Đề thi)

Khi tạo hoặc chỉnh sửa tính năng làm bài tập/kiểm tra, tuân thủ nghiêm ngặt 4 bước sau:

## 1. Tách biệt dữ liệu đề thi (Chống lộ đáp án)

- **Tuyệt đối không** trả về trường `correctAnswer` và `explanation` trong payload gửi xuống Client Component khi trạng thái bài làm (`status`) đang là `IN_PROGRESS`.
- Chỉ select các trường cần thiết cho học sinh: `id`, `content`, `imageUrl`, `options` (JSON mảng A, B, C, D), `order`.

## 2. Quản lý thời gian làm bài phía Server

- Khi học sinh bấm "Bắt đầu làm bài", tạo bản ghi `QuizAttempt` trong Neon PostgreSQL với `startedAt = new Date()` và `status = 'IN_PROGRESS'`.
- Đồng hồ đếm ngược ở Client chỉ mang tính hiển thị UI. Khi nộp bài, Server Action tính `deadline = startedAt + durationMinutes + 15 giây (ân hạn độ trễ mạng)`. Nếu `submittedAt > deadline`, tự động khóa và chấm trên các đáp án đã lưu trước đó.

## 3. Lưu nháp tự động (Auto-save)

- Debounce 2–3 giây mỗi khi học sinh chọn đáp án để gọi Server Action cập nhật trường `answers` (JSON dạng `{ [questionId]: "A" }`) vào `QuizAttempt`. Giúp học sinh không bị mất bài nếu rớt mạng hoặc tải lại trang.

## 4. Chấm điểm & Trả kết quả

- Toàn bộ logic so khớp đáp án và tính điểm (`score`) phải chạy trong Server Action / Route Handler.
- Cập nhật `status = 'SUBMITTED'`, `submittedAt = new Date()`, `score` trong một transaction Prisma.
- Chỉ sau khi `status === 'SUBMITTED'`, mới cho phép query trả về `correctAnswer` và `explanation` để học sinh xem lại bài làm.
