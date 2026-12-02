---
name: bulk-question-importer
description: Xây dựng bộ phân tích (parser) và giao diện nhập nhanh hàng loạt câu hỏi trắc nghiệm từ văn bản copy-paste, hỗ trợ công thức toán học LaTeX/KaTeX và lưu hàng loạt vào Neon PostgreSQL.
---

# Quy trình Nhập nhanh Ngân hàng Câu hỏi (Bulk Importer)

Giúp giáo viên copy-paste danh sách câu hỏi từ file Word/Text vào khung soạn thảo để tạo đề thi nhanh thay vì nhập tay từng câu.

## 1. Định dạng văn bản đầu vào chuẩn

Parser cần nhận diện được cấu trúc phổ biến của đề thi tại Việt Nam:

```text
Câu 1: Nội dung câu hỏi (có thể chứa công thức $x^2 + 2x + 1 = 0$)?
A. Đáp án A
B. Đáp án B
C. Đáp án C
D. Đáp án D
Đáp án: B
Lời giải: Giải thích chi tiết (tùy chọn)
