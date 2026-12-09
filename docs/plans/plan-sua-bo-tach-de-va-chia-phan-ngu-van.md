# Kế Hoạch Sửa Lỗi Bóc Tách & Chia Phần Đề Thi Ngữ Văn

- **Chức năng**: Khắc phục triệt để lỗi câu hỏi cuối Phần I (Đọc hiểu) bị dính liền với `PHẦN II. VIẾT (4.0 điểm)` khi duyệt/bóc tách đề thi Word/PDF/văn bản, giữ đúng cấu trúc từng phần (`sectionTitle` + `sectionPassage`), điểm số chuẩn xác và giữ nguyên xuống dòng thơ khi hiển thị.
- **Trạng thái**: Hoàn thành 100% (10/10 bộ test hồi quy + review chéo + `tsc --noEmit` + `next build` đạt)
- **Ngày lập**: 2026-12-09

---

## 1. Nguyên Nhân Gốc Đã Xác Minh

1. **Bộ tách câu hỏi nội bộ (`src/lib/question-parser.ts`)** chỉ tách theo đầu dòng `Câu <số>:` mà không nhận diện ranh giới phần (`PHẦN I. ĐỌC HIỂU`, `PHẦN II. VIẾT`, `I. ĐỌC HIỂU`, `II. LÀM VĂN`...), kể cả khi bị dính cùng dòng do trích xuất PDF. Khi Phần II là đề Viết không có nhãn `Câu 1:` / `Câu 8:`, toàn bộ Phần II bị nuốt vào câu cuối Phần I (và cướp luôn điểm `(4.0 điểm)` của Phần II gán cho Câu 7).
2. **Thiếu truyền `sectionTitle` & `sectionPassage` xuyên suốt pipeline**: Schema `Question` và UI phòng thi/chấm bài (`QuizRunner`, `TeacherGradingForm`, `/quan-tri/de-thi/[id]`) đã hỗ trợ gom nhóm theo `sectionTitle`/`sectionPassage`, nhưng `question-parser.ts`, `parse-exam-ai/route.ts`, `AiExamImporter.tsx` và `actions.ts` (`createQuizzesFromAiImport`, `importQuestionsBulk`) chưa truyền trường này.
3. **Biểu thức tách câu hỏi bỏ sót dạng `Câu 1 (0,5 điểm):`** (điểm đứng trước dấu hai chấm/chấm) và chưa cắt ranh giới `HƯỚNG DẪN CHẤM` / `--- Hết ---` cuối file đề.
4. **Thơ bị dính thành 1 dòng ngang trong `MarkdownRenderer.tsx`**: CommonMark mặc định gộp dấu xuống dòng đơn `\n` thành khoảng trắng, khiến các khổ thơ bị chảy ngang.

## 2. Lộ Trình Thực Thi (Action Items)

- [x] **Bước 1**: Nâng cấp `src/lib/question-parser.ts`:
  - Chuẩn hóa tiêu đề phần dính cùng dòng (`PHẦN I/II`, `PHẦN ĐỌC HIỂU/LÀM VĂN`, `I. PHẦN ĐỌC HIỂU`, `II. PHẦN VIẾT`...), tuyệt đối không cắt nhầm cụm chữ thường giữa câu (VD *"ở phần I. Đọc hiểu, em hãy viết..."*).
  - Tự động tách riêng phần Viết không có nhãn `Câu X:` thành câu `ESSAY` độc lập mang đúng `sectionTitle` và ưu tiên điểm trên tiêu đề phần (`4.0 điểm`), chống nhận nhầm danh từ như *"2 điểm tương đồng"*.
  - Hỗ trợ `Câu 1 (0,5 điểm):`, giữ ngữ liệu chung trước `I. TRẮC NGHIỆM`, chỉ cắt tiêu đề `HƯỚNG DẪN CHẤM` độc lập cuối đề (giữ nguyên *"Hướng dẫn chấm:"* của từng câu).
  - Trả `sectionTitle` & `sectionPassage` trên từng `ParsedQuestion`; khi đề có nhiều phần thì đặt ngữ liệu Phần I vào `sectionPassage` (tránh lặp 2 lần với `passageMarkdown`).
- [x] **Bước 2**: Nâng cấp `src/app/api/admin/parse-exam-ai/route.ts`:
  - Bổ sung `sectionTitle` & `sectionPassage` vào `aiQuestionSchema` và `SYSTEM_PROMPT`, nhấn mạnh quy tắc tách riêng `PHẦN II. VIẾT` khỏi câu cuối Phần I và giữ nguyên xuống dòng thơ.
  - Thêm hậu xử lý an toàn `splitGluedSectionQuestions` (kiểm tra cả `contentMarkdown` và `optionD`) nếu AI vẫn lỡ dính `PHẦN II. VIẾT` vào cuối một câu.
- [x] **Bước 3**: Nối `sectionTitle` & `sectionPassage` qua `src/app/quan-tri/actions.ts` (`importQuestionsBulk`, `createQuizzesFromAiImport`, `appendAiQuestionsToQuiz`) và hiển thị rõ từng Phần & ngữ liệu trong xem trước của `src/components/AiExamImporter.tsx` & `src/components/BulkQuestionImporter.tsx`.
- [x] **Bước 4**: Nâng cấp `src/components/MarkdownRenderer.tsx` giữ nguyên xuống dòng đơn cho thơ/văn bản mà không phá bảng, danh sách, code block hay hard-break `\` Markdown.
- [x] **Bước 5**: Chạy 10 bộ unit test hồi quy thực tế (pass 10/10), chạy subagent review chéo độc lập (`research`), xử lý triệt để 2 lỗi Critical + 4 lỗi Important, pass `npx tsc --noEmit` + `npx next build` và đánh dấu `[x]` hoàn thành.
