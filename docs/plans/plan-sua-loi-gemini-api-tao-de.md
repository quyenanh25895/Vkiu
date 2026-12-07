# Kế hoạch sửa lỗi Gemini API khi tạo đề & bóc tách đề

- **Trạng thái**: Hoàn thành
- **Ngày lập**: 2026-12-07
- **Phạm vi**: Khắc phục tận gốc tình trạng tạo đề / bóc tách đề bằng Gemini AI thường xuyên báo lỗi.

## 1. Kết quả chẩn đoán thực tế (Root Cause)

Kiểm tra trực tiếp trên mã nguồn và gọi thử API bằng `GEMINI_API_KEY` hiện tại của dự án cho thấy 4 nguyên nhân gốc:

1. **Danh sách model mặc định trong `src/lib/gemini.ts` bị lỗi 404/503 toàn bộ**:
   - `gemini-3.8-flash` → HTTP **503** (`UNAVAILABLE` / high demand).
   - `gemini-3.8-flash-lite` → HTTP **404** (model không tồn tại trên API).
   - `gemini-flash-latest` → HTTP **503** (`UNAVAILABLE` / high demand).
   - Test thực tế các model GA hiện khả dụng và ổn định cho key hiện tại:
     - `gemini-3.5-flash-lite`: HTTP 200 (~1.7s, hỗ trợ Text/Image/PDF/JSON, thinking `minimal`).
     - `gemini-3.1-flash-lite`: HTTP 200 (~2–3.8s cho 10 câu JSON chuẩn, rất ổn định).
     - `gemini-4-hydrogen` (`thinkingLevel: "low"`): HTTP 200 (chất lượng Ngữ văn cao, giảm độ trễ so với mặc định `high`).
     - `gemini-flash-lite-latest`: HTTP 200 (~2.1s).
2. **Thiếu `export const maxDuration = 60` trên 2 API tạo/trích xuất đề**:
   - `src/app/api/admin/parse-exam-ai/route.ts` và `src/app/api/admin/extract-questions/route.ts` chưa khai báo `maxDuration = 60`, dễ bị Vercel cắt timeout sớm khi đọc ảnh/PDF hoặc đề dài.
3. **Thiếu timeout, ngân sách thời gian & lọc `thought` parts trong `src/lib/gemini.ts`**:
   - Không có `AbortSignal.timeout` mỗi lượt gọi và không bắt lỗi mạng/timeout để chuyển model dự phòng.
   - Chưa lọc `part.thought === true` khi ghép text (có thể làm hỏng JSON với model thinking).
   - Gặp 503 lại retry đúng model đang nghẽn trước khi chuyển sang model dự phòng khác, lãng phí thời gian.
   - Không kiểm tra `finishReason === "MAX_TOKENS"` và chưa đặt `maxOutputTokens` đủ lớn cho đề 15–20 câu.
4. **Validate JSON/Zod quá khắt khe & lỗi HTTP không phải JSON bị nuốt**:
   - `parse-exam-ai/route.ts` và `generate-ai/route.ts` bị fail nếu AI trả `null` ở trường phụ, chữ thường `"a"`, `"A."`, hoặc chuỗi dài hơn ngưỡng `max(400)`.
   - `generate-ai/route.ts` nuốt thông báo lỗi thật (401/403 sai key, 429 hết quota).
   - `AiExamImporter.tsx` và `AiGameGenerator.tsx` gọi `res.json()` trực tiếp nên khi gặp HTTP 413 (file vượt 4.5 MB Vercel) hoặc 504 (timeout) sẽ hiện nhầm thành "Lỗi kết nối mạng".

## 2. Các bước triển khai

- [x] **Bước 1**: Nâng cấp `src/lib/gemini.ts`:
  - Cập nhật `DEFAULT_FALLBACK_MODELS` sang chuỗi model GA đã kiểm chứng (`gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-4-hydrogen` với `thinkingLevel: "LOW"`, `gemini-flash-lite-latest`).
  - Thêm per-request timeout (`18s`) + tổng ngân sách thời gian (`48s`), gửi API key qua header `x-goog-api-key`, fallback ngay sang model khác khi gặp 503/429/404/timeout/lỗi mạng, chỉ retry vòng 2 nếu còn đủ ngân sách.
  - Lọc bỏ các part có `thought: true`, đặt `maxOutputTokens: 16384`, kiểm tra `finishReason === "MAX_TOKENS"`.
  - Xuất các helper dùng chung (`extractJsonFromGeminiText`, `normalizeGeminiOptionLetter`, `coerceGeminiText`, `GeminiApiError`, `getGeminiErrorHttpStatus`).
- [x] **Bước 2**: Thêm `export const maxDuration = 60` và tối ưu xử lý JSON/Zod/HTTP status trong:
  - `src/app/api/admin/parse-exam-ai/route.ts`
  - `src/app/api/admin/extract-questions/route.ts`
  - `src/app/api/admin/game/generate-ai/route.ts`
  - `src/app/api/admin/attempts/[attemptId]/ai-grade/route.ts` (bù thời gian tải PDF Drive vào `totalBudgetMs`)
  - `src/app/api/admin/quizzes/[id]/rubric/route.ts`
- [x] **Bước 3**: Cải thiện xử lý response lỗi (413/504/non-JSON/empty payload) trong:
  - `src/components/AiExamImporter.tsx`
  - `src/components/AiGameGenerator.tsx`
  - `src/components/BulkQuestionImporter.tsx`
  - `src/components/TeacherGradingForm.tsx`
- [x] **Bước 4**: Chạy subagent review chéo (`research`) và xử lý triệt để toàn bộ 7 góp ý Important + 3 góp ý Minor.
- [x] **Bước 5**: Kiểm chứng thực tế (gọi live `generateWithGeminiFallback` sinh 10 câu Ngữ văn thành công 2/2 lần, chạy `npx tsc --noEmit` và `npx next build` đạt) và cập nhật trạng thái file plan.
