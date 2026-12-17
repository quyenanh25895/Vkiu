# Kế hoạch Kiểm thử Toàn diện (Master Test Plan & Test Cases) — QuizzNV

- **Dự án**: QuizzNV — Website Giáo dục Cá nhân & Đấu trường Ngữ văn (`lop-ngu-van-online`)
- **Phạm vi kiến trúc thực tế**: 24 trang App Router · 22 API Routes · 47 Admin Server Actions · 21 Module `src/lib/*` · 15 bảng Prisma PostgreSQL
- **Trạng thái**: Hoàn thành triển khai tự động hóa 3 giai đoạn & đã chạy đợt kiểm thử trực tiếp đầu tiên (53/53 PASS)
- **Ngày lập**: 2026-12-17

---

## 1. Chiến lược Kiểm thử & Phạm vi (Scope)

### Mục tiêu
Đảm bảo độ tin cậy vận hành lớp học thật cho toàn bộ 3 vai trò (`GUEST`, `STUDENT`, `TEACHER`), ưu tiên tuyệt đối:
1. **Bảo mật & Phân quyền (RBAC / Anti-Cheat)**: Không rò rỉ đáp án khi đang thi, không hở dữ liệu giữa các lớp/khối (IDOR), không thể vượt quyền `/lop-hoc/*` hay `/quan-tri/*`.
2. **Toàn vẹn dữ liệu bài làm**: Không mất bài khi rớt mạng/hết giờ, xuất đúng 1 PDF nộp bài lên Google Drive, tính điểm và thang điểm Ngữ văn (bước `0.25`) chính xác.
3. **Ổn định vận hành & AI**: Chuỗi fallback Gemini hoạt động trơn tru, game đấu trường chịu tải nhiều học sinh bấm đồng thời không bị race condition, hiển thị sạch trên di động `320px–430px`.

### Trong phạm vi (In Scope)
- Toàn bộ 10 phân hệ nghiệp vụ: Auth/RBAC, Cổng công khai, Lớp học nội bộ, Phòng thi & Nộp PDF, Hệ sinh thái 6 Game & Thẻ nhớ, Quản trị 47 Actions, Gemini AI Fallback, Bảo mật API & Rate Limit, Backup/Vận hành, và Mobile/UI Responsive.
- Lộ trình thiết lập bộ test tự động (Unit bằng Vitest + E2E bằng Playwright) bổ sung vào CI.

### Ngoài phạm vi (Out of Scope)
- Kiểm thử tải DDoS tầng mạng (Cloudflare WAF đảm nhiệm).
- Nội dung học thuật/ngữ liệu bên trong file Google Drive và video YouTube cá nhân của giáo viên.

### Phân loại Mức độ ưu tiên (Priority)
| Mức | Ý nghĩa | Điều kiện Release |
| :--- | :--- | :--- |
| **P0 — Blocker** | Lộ đáp án, vượt quyền RBAC/IDOR, mất bài thi, hỏng đăng nhập/build | **100% Pass** (chặn deploy nếu fail) |
| **P1 — Critical** | Luồng cốt lõi: nộp bài PDF, chấm điểm, chơi game PIN, AI fallback, rate limit | **100% Pass** |
| **P2 — Major** | CRUD quản trị, parser đề, lọc lớp, xuất CSV, backup, mobile layout | **≥ 95% Pass**, không có lỗi làm treo luồng |
| **P3 — Minor** | Chi tiết UI, toast, sắp xếp, nhãn hiển thị, SEO phụ | Cho phép ghi nhận vào backlog |

---

## 2. Môi trường & Dữ liệu Kiểm thử (Test Data Matrix)

Chuẩn bị sẵn dữ liệu seed (`npm run db:seed` + dữ liệu bổ sung trên DB Staging/Branch riêng, **tuyệt đối không chạy test destructive trên DB Production**):

| Tài khoản / Fixture | Vai trò | Thuộc tính kiểm thử |
| :--- | :--- | :--- |
| `GUEST` | Chưa đăng nhập | Không có cookie session |
| `teacher_qa` | `TEACHER` | Toàn quyền `/quan-tri/*` và `/lop-hoc/*` |
| `student_12a` | `STUDENT` | `isActive = true`, thuộc `ClassGroup` Khối `12` — Mã lớp `12-A` |
| `student_9a` | `STUDENT` | `isActive = true`, thuộc `ClassGroup` Khối `9` — Mã lớp `9-A` (dùng test IDOR chéo lớp/khối) |
| `student_locked` | `STUDENT` | `isActive = false` (dùng test chặn đăng nhập & thu hồi phiên lập tức) |
| `quiz_mcq_12a` | `Quiz` | `examType = MCQ`, chỉ mở cho `12-A`, `durationMinutes = 5`, `maxAttempts = 2`, bật trộn câu + trộn đáp án |
| `quiz_mixed_scheduled` | `Quiz` | `examType = MIXED` (có ngữ liệu chung + câu hỏi chia nhiều phần `sectionTitle`), có `openAt`/`closeAt`, có `Rubric` |
| `quiz_game_only` | `Quiz` | `isGameOnly = true` (ẩn khỏi `/lop-hoc`, chỉ dùng cho GameRoom) |
| `deck_pair_public` & `deck_poem_public` | `GameDeck` | `PAIR` (≥ 6 cặp) và `POEM_FILL` (≥ 5 câu thơ), `isPublic = true` |

---

## 3. Bộ Test Cases Chi Tiết Theo 10 Phân Hệ (80 Test Cases)

### Phân hệ 1: Xác thực & Phân quyền 3 Vai trò (`TC-AUTH`)
*Mục tiêu: `src/auth.ts`, `src/middleware.ts`, `src/lib/auth-guard.ts`, `src/app/dang-nhap/page.tsx`, 12 trang `/quan-tri/**`, 4 trang `/lop-hoc/**`, `/api/account/password`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-AUTH-01` | P0 | Cấm đăng ký tự do công khai | Truy cập `/register`, `/signup`, `/dang-ky` | Trả về `404 Not Found`; không có đường dẫn tự tạo tài khoản trên UI |
| `TC-AUTH-02` | P0 | Đăng nhập thành công theo đúng vai trò | Đăng nhập `teacher_qa` và `student_12a` tại `/dang-nhap` | `TEACHER` điều hướng về `/quan-tri`; `STUDENT` điều hướng về `/lop-hoc`; cookie HttpOnly được thiết lập |
| `TC-AUTH-03` | P0 | Chặn đăng nhập sai mật khẩu / user không tồn tại | Gửi sai mật khẩu hoặc username lạ | Trả thông báo lỗi chung (không lộ username có tồn tại hay không), không tạo session |
| `TC-AUTH-04` | P0 | Chặn tài khoản bị khóa (`isActive = false`) | 1) Đăng nhập `student_locked`<br>2) Khóa `student_12a` khi đang đăng nhập rồi gọi lại `/lop-hoc` và `/api/notes` | 1) Từ chối đăng nhập<br>2) Server Component redirect `/dang-nhap?error=locked`; API trả `401` ngay lập tức (không đợi hết hạn JWT) |
| `TC-AUTH-05` | P0 | Bảo vệ `/lop-hoc/*` với `GUEST` | Truy cập trực tiếp `/lop-hoc`, `/lop-hoc/bai-giang/[id]`, `/lop-hoc/bai-tap/[id]`, `/lop-hoc/bai-lam/[attemptId]` khi chưa đăng nhập | Redirect về `/dang-nhap` |
| `TC-AUTH-06` | P0 | Bảo vệ phòng thủ đa lớp 12 trang `/quan-tri/**` | Dùng session `student_12a` gọi trực tiếp cả 12 URL `/quan-tri/**` (bao gồm `page`, `cai-dat`, `cham-bai/[id]`, `chuyen-de`, `de-thi`, `de-thi/[id]`, `hoc-sinh`, `thong-ke`, `tu-van`, `game`, `game/[pin]`, `game/vong-quay`) | Redirect về `/lop-hoc?denied=1`; không trả bất kỳ dữ liệu HTML/RSC payload quản trị nào |
| `TC-AUTH-07` | P0 | Chặn gọi trực tiếp 47 Admin Server Actions & 9 `/api/admin/*` | Dùng session `GUEST` và `student_12a` gửi POST tới `/api/admin/*` và gọi trực tiếp Server Actions từ `quan-tri/actions.ts` | API trả `403` (hoặc `401`); Server Action bị chặn bởi `requireTeacher()` ở dòng đầu tiên, không ghi DB |
| `TC-AUTH-08` | P1 | Đổi mật khẩu & Rate Limit `/api/account/password` | 1) Nhập sai mật khẩu cũ<br>2) Nhập mật khẩu mới < 6 ký tự<br>3) Đổi hợp lệ và đăng nhập lại<br>4) Gửi vượt ngưỡng rate limit | 1) `400`<br>2) Zod từ chối `400`<br>3) Hash bcrypt mới lưu thành công, đăng nhập mật khẩu cũ thất bại<br>4) Trả `429` kèm `Retry-After` |

---

### Phân hệ 2: Cổng Công khai, Tài liệu Miễn phí, Tư vấn & SEO (`TC-PUB`)
*Mục tiêu: `/`, `/tai-lieu-mien-phi`, `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung`, `/api/consultations`, `robots.txt`, `sitemap.xml`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-PUB-01` | P1 | Trang chủ hiển thị đúng dữ liệu công khai | Mở `/` ở chế độ `GUEST` | Hiển thị thông tin giáo viên từ `AppSetting`, thông báo `isPublic = true` (ghim lên đầu), không lộ bài giảng/đề thi nội bộ |
| `TC-PUB-02` | P1 | Kho tài liệu miễn phí không lộ tài liệu nội bộ | Mở `/tai-lieu-mien-phi` khi có cả tài liệu `isPublic = true` và `isPublic = false` | Chỉ hiển thị tài liệu `isPublic = true`; liên kết Google Drive mở đúng URL xem trước (`preview`) và tải về (`uc?export=download`) |
| `TC-PUB-03` | P1 | Đăng ký tư vấn & chống spam | 1) Gửi form thiếu tên/SĐT sai định dạng<br>2) Gửi hợp lệ<br>3) Spam liên tục từ 1 IP | 1) Zod trả `400`<br>2) Tạo bản ghi `ConsultationRequest` với `status = NEW`<br>3) Trả `429` khi vượt rate limit |
| `TC-PUB-04` | P2 | Trang pháp lý & Crawl-control SEO | Truy cập `/chinh-sach-bao-mat`, `/dieu-khoan-su-dung`, `/robots.txt`, `/sitemap.xml` | Các trang pháp lý trả `200`; `robots.txt` chặn crawl `/quan-tri`, `/lop-hoc`, `/api`; `sitemap.xml` trả XML hợp lệ đúng domain |
| `TC-PUB-05` | P2 | Chặn hiển thị nội dung nguy hiểm trong Markdown/Thông báo | Tạo thông báo chứa thẻ `<script>alert(1)</script>` | `react-markdown` không thực thi JS, render an toàn dưới dạng text thuần |

---

### Phân hệ 3: Lớp học Nội bộ & Phân quyền Khối/Lớp (`TC-CLS`)
*Mục tiêu: `/lop-hoc`, `/lop-hoc/bai-giang/[id]`, `/api/notes`, `src/lib/quiz-access.ts`, `src/lib/gdrive.ts`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-CLS-01` | P0 | Cô lập Chuyên đề & Bài giảng theo Khối/Mã lớp | Đăng nhập `student_9a`, truy cập trực tiếp URL `/lop-hoc/bai-giang/[lesson_thuoc_12a]` | `canUserAccessCourse()` chặn quyền, trả `403`/`notFound` hoặc redirect, không lộ video YouTube hay tài liệu Drive của lớp 12-A |
| `TC-CLS-02` | P0 | Ẩn đề `isGameOnly = true` khỏi lớp học | Tạo `quiz_game_only`, đăng nhập `student_12a` vào `/lop-hoc` và gọi trực tiếp `/lop-hoc/bai-tap/[quiz_game_only]` | Không hiện trên danh sách lớp; truy cập trực tiếp bị chặn bởi `canUserAccessQuiz()` |
| `TC-CLS-03` | P1 | Nhúng YouTube Unlisted & chuẩn hóa URL | Gắn các biến thể link (`youtu.be/`, `watch?v=`, `embed/`) vào `Lesson` | `getYouTubeEmbedUrl()` chuyển sang `youtube-nocookie.com/embed/{id}?rel=0`; URL rác không làm vỡ trang |
| `TC-CLS-04` | P1 | Chuẩn hóa link Google Drive tài liệu bài giảng | Gắn link dạng `/file/d/{id}/view`, `?id={id}`, `/document/d/{id}` | `extractDriveFileId()` tách đúng File ID, nút Xem trước và Tải xuống hoạt động chính xác |
| `TC-CLS-05` | P1 | Ghi chú cá nhân `/api/notes` cô lập theo học sinh | `student_12a` lưu ghi chú cho bài giảng A → reload → đăng nhập `student_9a` mở bài giảng công khai đó | Ghi chú của `student_12a` được upsert theo khóa duy nhất `(userId, lessonId)`; `student_9a` không thấy ghi chú của `student_12a` |
| `TC-CLS-06` | P2 | Validate ghi chú vượt giới hạn / bài giảng không tồn tại | Gửi `POST /api/notes` với `lessonId` giả hoặc nội dung quá dài | Zod hoặc kiểm tra tồn tại/quyền bài giảng trả `400`/`403`/`404` |

---

### Phân hệ 4: Phòng thi, Chống lộ đáp án, Nộp PDF & Chấm điểm (`TC-QUIZ`)
*Mục tiêu: `/lop-hoc/bai-tap/[id]`, `/lop-hoc/bai-lam/[attemptId]`, `QuizRunner.tsx`, `start/autosave/submit`, `quiz-shuffle.ts`, `submission-pdf.ts`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-QUIZ-01` | P0 | **Tuyệt đối không lộ đáp án khi đang làm bài** | Bắt đầu làm `quiz_mcq_12a` (`IN_PROGRESS`), kiểm tra toàn bộ Network JSON response (`start`, `page` RSC payload) | Không xuất hiện trường `correctOption` hay `explanationMarkdown` trong bất kỳ response nào xuống client |
| `TC-QUIZ-02` | P0 | Chặn bắt đầu/nộp bài sai lớp hoặc ngoài giờ `openAt`/`closeAt` | 1) `student_9a` gọi `POST /api/quizzes/[quiz_mcq_12a]/start`<br>2) `student_12a` gọi trước `openAt` hoặc sau `closeAt` | Trả `403`, không tạo bản ghi `QuizAttempt` |
| `TC-QUIZ-03` | P0 | Giới hạn số lượt làm bài (`maxAttempts`) | Hoàn thành đủ `maxAttempts = 2` lượt trên `quiz_mcq_12a`, thử gọi `/start` lần 3 | Trả `403`/`409` báo hết lượt; không tạo lượt thứ 3 |
| `TC-QUIZ-04` | P0 | Chấm điểm phía server & tính thang điểm 0.25 | Nộp bài `MIXED` (MCQ đúng 3/4 + Tự luận), kiểm tra DB `QuizAttempt` và UI | Điểm MCQ tính hoàn toàn trên server; không tin bất kỳ trường `score` nào client tự gửi kèm; `gradingStatus = PENDING_REVIEW` nếu có câu `ESSAY`, ngược lại `AUTO_GRADED` |
| `TC-QUIZ-05` | P0 | Hết giờ phía server + ân hạn 15s + tự chốt bài | Đợi quá `durationMinutes + 15s`, gọi `PATCH /autosave` và `POST /start` (hoặc reload trang) | `autosave` bị từ chối sau hạn; `start` tự động chốt (`SUBMITTED`) bài đang mở dựa trên `answersJson` đã lưu, sinh PDF (nếu có tự luận) và tính điểm |
| `TC-QUIZ-06` | P0 | IDOR xem lại bài làm `/lop-hoc/bai-lam/[attemptId]` | `student_9a` truy cập `/lop-hoc/bai-lam/[attemptId_cua_12a]` | Trả `403`/`notFound`; chỉ chủ bài làm hoặc `TEACHER` mới xem được |
| `TC-QUIZ-07` | P1 | Trộn đề & trộn phương án xác định theo `attemptId` | Mở cùng `attemptId` trên 2 tab / reload trang khi bật `shuffleQuestions` + `shuffleOptions` | Thứ tự câu trong từng `sectionTitle` và thứ tự A/B/C/D giữ nguyên ổn định khi reload, nhưng khác nhau giữa 2 `attemptId` khác nhau; nộp bài vẫn map đúng `option` gốc trên server |
| `TC-QUIZ-08` | P1 | Lưu nháp tự động + khôi phục nháp offline | Ngắt mạng khi đang gõ tự luận → bật mạng lại / reload trang | Nháp lưu tạm trong `localStorage` được khôi phục không mất chữ; đồng bộ lại vào `PATCH /autosave` khi có mạng |
| `TC-QUIZ-09` | P1 | Pipeline gộp 1 PDF duy nhất lên Google Drive & làm sạch DB | Nộp bài tự luận gồm văn bản tiếng Việt có dấu + 2 ảnh chụp nén + 1 PDF đính kèm | `generateAndUploadSubmissionPdf()` dựng đúng 1 PDF font tiếng Việt không lỗi dấu, upload lên đúng cây thư mục Drive (`Khối/Lớp/Đề`), lưu `submissionPdfUrl`, và `stripHeavyMediaFromAnswers()` xóa base64 nặng khỏi `answersJson` trong PostgreSQL |
| `TC-QUIZ-10` | P1 | Kiểm soát dung lượng `autosave` (4MB) & chống double-submit | 1) Gửi payload > 4MB lên `/autosave`<br>2) Bấm nút Nộp bài 2 lần liên tiếp (race condition) | 1) Trả `413`<br>2) Chỉ 1 request chốt bài thành công, request thứ 2 trả kết quả đã nộp hoặc `409`, không tạo 2 file PDF trùng |
| `TC-QUIZ-11` | P1 | 4 chế độ mở đáp án (`evaluateAnswerReveal`) | Kiểm tra xem lại bài làm với từng cấu hình `AUTO`, `AFTER_SUBMIT`, `AFTER_GRADED`, `AFTER_CLOSE` | Đáp án & barem chỉ hiển thị đúng điều kiện cấu hình (đặc biệt `AUTO` ẩn khi đang `PENDING_REVIEW` hoặc chưa qua `closeAt`) |
| `TC-QUIZ-12` | P2 | Hiển thị ngữ liệu thơ & chia phần (`groupQuestionsBySection`) | Mở đề có nhiều phần (`Phần I. Đọc hiểu`, `Phần II. Làm văn`) chứa đoạn thơ có xuống dòng | Mỗi phần hiển thị đúng khung ngữ liệu riêng (`sectionPassage`), giữ nguyên ngắt dòng thơ |

---

### Phân hệ 5: Hệ sinh thái 6 Trò chơi Ngữ văn & Trạm Thẻ nhớ (`TC-GAME`)
*Mục tiêu: `/choi`, `/choi/[pin]`, `/choi/the-nho/[deckId]`, `/quan-tri/game/*`, 5 API `/api/game/[pin]/*`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-GAME-01` | P0 | Không lộ đáp án qua API công khai của Game | Kiểm tra response của `GET /api/game/[pin]` và `POST /api/game/[pin]/join` ở cả 5 chế độ | Không trả `correctOption` hoặc cặp ghép đáp án chưa giải về client trước khi người chơi trả lời |
| `TC-GAME-02` | P1 | Tham gia phòng qua mã PIN 6 số & Reconnect bằng `playerToken` | Nhập sai PIN (< 6 số / không tồn tại), nhập đúng PIN + biệt danh → reload trình duyệt | PIN sai báo `400`/`404`; PIN đúng cấp `playerToken`; reload tự nối lại đúng câu đang chơi, điểm và streak |
| `TC-GAME-03` | P1 | Chế độ `CLASSIC` & `TEAM_BATTLE` (chấm tốc độ + streak + BXH đội) | 2 học sinh vào 2 đội khác nhau trả lời đúng nhanh/chậm và sai | Điểm tốc độ + streak cộng chuẩn trên server; trả lời sai reset streak về 0; `teamLeaderboard` cộng đúng tổng điểm từng đội |
| `TC-GAME-04` | P0 | Chống gian lận thời gian & double-submit câu hỏi | Gửi cùng `questionId` 2 lần song song hoặc gửi sau `secondsPerQuestion + NETWORK_GRACE_MS` | Khóa cập nhật nguyên tử chặn cộng điểm 2 lần (`409`); quá giờ ghi nhận `0` điểm |
| `TC-GAME-05` | P1 | Chế độ `MILLIONAIRE` — 3 Quyền trợ giúp (`lifeline`) | 1) Dùng `50_50` 2 lần<br>2) Dùng `ASK_AI` đồng thời từ 2 học sinh cùng câu hỏi<br>3) Dùng `SKIP` ở câu thường và ở câu cuối cùng (đỉnh Triệu phú) | 1) Lần 1 loại đúng 2 phương án sai, lần 2 trả `409`<br>2) `ASK_AI` khóa nguyên tử trước khi gọi Gemini (chỉ 1 lần/người), tái sử dụng cache phòng (chỉ gọi Gemini 1 lần/câu/phòng), gợi ý không lộ chữ A/B/C/D<br>3) Câu thường qua bậc an toàn; câu cuối bị chặn `400` |
| `TC-GAME-06` | P1 | Chế độ `MATCH_CARDS` (`/api/game/[pin]/match`) | Ghép đúng cặp và ghép nhầm cặp, hoàn thành bảng | Ghép nhầm cộng phạt `MATCH_WRONG_PENALTY_MS`; tính điểm hoàn thành phía server chính xác |
| `TC-GAME-07` | P1 | Chế độ `POEM_FILL` (Điền từ vào câu thơ/câu văn) | Kéo/chọn từ vào chỗ trống, đổi/xóa ô, nộp đáp án | Khớp đúng cụm từ chuẩn, tính điểm và tiến tới câu tiếp theo |
| `TC-GAME-08` | P1 | Đóng phòng chơi (`CLOSED`) | Giáo viên bấm đóng phòng trên `/quan-tri/game/[pin]` → học sinh mới thử `join` và học sinh cũ thử `answer`/`lifeline` | Mọi thao tác bị từ chối `403`, hiển thị thông báo phòng đã đóng |
| `TC-GAME-09` | P1 | Trạm tự luyện Bộ thẻ 4 chế độ (`/choi/the-nho/[deckId]`) | Chơi đủ 4 chế độ: Lật thẻ (Swipe), Sinh tồn 3 tim, Nối thẻ Solo, Đúng/Sai 45s trên bộ thẻ `isPublic = true` và thử truy cập bộ thẻ `isPublic = false` | Cả 4 chế độ chạy mượt 100% không cần đăng nhập; bộ thẻ ẩn (`isPublic = false`) không truy cập được từ `GUEST` |
| `TC-GAME-10` | P2 | Vòng quay gọi tên học sinh (`/quan-tri/game/vong-quay`) | Chọn lớp có danh sách học sinh, chọn bộ câu hỏi, quay vòng và loại tên đã gọi | Quay ngẫu nhiên công bằng, không trùng học sinh đã loại, âm thanh bật/tắt ổn định |

---

### Phân hệ 6: Quản trị Giáo viên & 47 Server Actions (`TC-ADM`)
*Mục tiêu: Toàn bộ `/quan-tri/*` và `src/app/quan-tri/actions.ts`, `question-parser.ts`, `AdminToastProvider.tsx`, `export-scores/route.ts`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-ADM-01` | P1 | CRUD Lớp học & Học sinh + Xử lý trùng `username` | Tạo lớp `12-A`, tạo học sinh, thử tạo trùng `username`, đổi lớp, reset mật khẩu, khóa/mở tài khoản | Trùng `username` trả lỗi thân thiện qua `AdminActionResult` (không crash trang); mật khẩu mới đăng nhập được ngay |
| `TC-ADM-02` | P1 | CRUD Chuyên đề, Bài giảng & Tài liệu | Tạo/sửa/xóa chuyên đề, bài giảng, bật/tắt `isPublic` cho tài liệu | Dữ liệu cập nhật tức thì qua `revalidatePath`, toast thành công hiển thị rõ ràng |
| `TC-ADM-03` | P1 | Quét thư mục Google Drive & Nhập hàng loạt | Dán link folder Drive công khai vào `DriveFolderImporter` → chọn lọc → nhập hàng loạt | `/api/admin/drive-folder` trả đúng danh sách file; `bulkImportDriveMaterials` lưu sạch link & File ID |
| `TC-ADM-04` | P1 | Bộ tách câu hỏi Copy-Paste chuẩn GDPT 2018 (`question-parser.ts`) | Dán đề có `Phần I. Đọc hiểu`, `Phần II. Làm văn`, câu trắc nghiệm A/B/C/D, câu tự luận có `(0,5 điểm)`, đáp án/hướng dẫn chấm ở cuối | Nhận diện đúng `sectionTitle`, `sectionPassage`, `questionType`, `maxScore`, cắt bỏ phần rubric thừa đúng quy tắc |
| `TC-ADM-05` | P1 | Nhập đề bằng CSV & AI (`AiExamImporter`) | 1) Import file CSV hợp lệ và lỗi cột<br>2) Tải file Word (`.docx`)/PDF/ảnh đề thi cho AI phân tích rồi lưu chọn lọc vào đề | CSV hợp lệ tạo đủ câu; AI trả draft chuẩn Zod để giáo viên duyệt/sửa trước khi lưu |
| `TC-ADM-06` | P1 | Quản lý Barem chấm điểm (`/api/admin/quizzes/[id]/rubric`) | Tải barem dạng text, `.docx`, PDF text, PDF scan/ảnh | Trích xuất đúng nội dung barem (tự gọi Gemini OCR nếu PDF scan/ảnh), cắt giới hạn `40.000` ký tự, không làm mất barem cũ nếu file lỗi |
| `TC-ADM-07` | P1 | Chấm tự luận thủ công & Chấm AI (`TeacherGradingForm`, `ai-grade`, `BatchAiGradeButton`) | 1) Chấm AI 1 bài có ảnh/PDF trên Drive<br>2) Chấm hàng loạt nhiều bài chờ chấm<br>3) Giáo viên chỉnh điểm bước `0.25`, nhập nhận xét và Lưu | AI đọc được PDF/ảnh từ Drive và trả điểm gợi ý làm tròn bước `0.25`; khi giáo viên lưu: `gradingStatus = GRADED`, tổng điểm cập nhật đúng |
| `TC-ADM-08` | P1 | Xuất bảng điểm CSV & chống CSV Formula Injection | Học sinh có tên `=CMD|' /C calc'!A0` hoặc chứa dấu phẩy/xuống dòng → gọi `GET /api/admin/export-scores` | `csvEscape()` vô hiệu hóa ký tự công thức đầu ô và bọc dấu ngoặc kép chuẩn UTF-8 BOM (mở Excel không lỗi tiếng Việt) |
| `TC-ADM-09` | P2 | Quản lý Bộ thẻ Game (`GameDeckManager`) & AI sinh bộ thẻ | Tạo/sửa/xóa bộ `PAIR` và `POEM_FILL`, sinh bằng AI (`generate-deck-ai`), bật/tắt công khai | Validate số lượng tối thiểu (`MIN_PAIR_DECK_ITEMS`), toast phản hồi rõ, đồng bộ ngay ra `/choi` |
| `TC-ADM-10` | P2 | Quản lý Tư vấn CRM, Thông báo & Cài đặt trang chủ | Đổi trạng thái tư vấn (`NEW → CONTACTED → ENROLLED`), ghim thông báo, đổi tên thương hiệu/SĐT | Cập nhật DB và hiển thị đúng ngoài trang chủ `/` |
| `TC-ADM-11` | P2 | Hệ thống phản hồi Toast 2 tầng (`AdminToastProvider` + `AdminActionForm`) | Thực hiện thao tác thành công và thất bại (lỗi validation Zod) | Hiển thị trạng thái đang xử lý (`pending`), toast xanh khi thành công, toast đỏ kèm thông báo tiếng Việt cụ thể khi lỗi |

---

### Phân hệ 7: Chuỗi Fallback Gemini AI (`TC-AI`)
*Mục tiêu: `src/lib/gemini.ts` và 6 route gọi AI (`parse-exam-ai`, `extract-questions`, `ai-grade`, `generate-ai`, `generate-deck-ai`, `lifeline`).*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-AI-01` | P1 | Tự động chuyển model khi gặp 404 / 429 / 503 | Mock model đầu tiên trả `503` hoặc `429`, model thứ 2 trả JSON hợp lệ | `generateWithGeminiFallback()` tự động nhảy sang model kế tiếp trong hàng đợi và trả kết quả thành công |
| `TC-AI-02` | P1 | Bóc JSON chịu lỗi Markdown fence & Thought parts | Model trả về kèm `thought: true` parts hoặc bọc ```` ```json ... ``` ```` | Bỏ qua thought parts, `extractJsonFromGeminiText()` và `coerceGeminiText()` tách sạch JSON vượt qua Zod schema |
| `TC-AI-03` | P1 | Xử lý lỗi khi thiếu `GEMINI_API_KEY` hoặc hết toàn bộ quota | Xóa/đặt sai `GEMINI_API_KEY` rồi gọi từng route AI | Trả mã HTTP chuẩn qua `getGeminiErrorHttpStatus()` (`429`/`503`/`422`) kèm thông báo tiếng Việt thân thiện; riêng `lifeline` (`ASK_AI`) trả về câu gợi ý fallback ấm áp thay vì báo lỗi 500 |
| `TC-AI-04` | P2 | Throttle RPM khi chấm AI hàng loạt (`BatchAiGradeButton`) | Bấm chấm hàng loạt 5+ bài chờ chấm | Gọi tuần tự có giãn cách, hiển thị tiến độ từng bài, 1 bài lỗi không làm dừng các bài còn lại |

---

### Phân hệ 8: Bảo mật API, Input Validation, Rate Limit & Upload (`TC-SEC`)
*Mục tiêu: `src/app/api/**`, `src/lib/rate-limit.ts`, `src/lib/redis.ts`, `next.config.ts`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-SEC-01` | P0 | Chặn IDOR & sai khung giờ trên `/api/submissions/upload` | 1) `student_9a` upload vào `quiz_mcq_12a`<br>2) `student_12a` upload trước `openAt` hoặc sau `closeAt` | Cả 2 trả `403`, không gọi Google Apps Script webhook |
| `TC-SEC-02` | P0 | Chặn giả mạo tệp upload bằng Magic Bytes & MIME | 1) Đổi tên file `.exe`/`.html` thành `bai-lam.pdf` rồi upload<br>2) Gửi `file.name = "test.pdf"` kèm `Content-Type: text/html`<br>3) Gửi file > 10MB hoặc file rỗng 0 byte | Đều bị chặn `400` trước khi mã hóa base64 gửi lên Google Drive |
| `TC-SEC-03` | P1 | Rate limit & Timeout trên `/api/submissions/upload` | 1) Gửi 21 request trong 10 phút từ 1 tài khoản<br>2) Mô phỏng webhook treo > 25s | 1) Request thứ 21 trả `429` + `Retry-After`<br>2) Trả `504`, không treo serverless function |
| `TC-SEC-04` | P1 | Chặn giao thức độc hại trong URL bài làm (`safeHttpUrlSchema`) | Gửi `fileUrl: "javascript:alert(1)"` hoặc `data:text/html,...` lên `/autosave` và `/submit` | Zod từ chối `400`, chỉ chấp nhận `http://` hoặc `https://` |
| `TC-SEC-05` | P1 | Rate Limiter phân tán Upstash & fallback RAM | 1) Bật Upstash Redis → kiểm tra `INCR + PEXPIRE NX + PTTL`<br>2) Ngắt kết nối/sai token Upstash → tiếp tục gửi request | 1) Đếm xuyên instance, trả `Retry-After` chính xác<br>2) Tự động fallback về RAM không crash `500` |
| `TC-SEC-06` | P1 | Chống giả mạo IP header (`getClientIp`) | Gửi header giả `cf-connecting-ip: 1.2.3.4` khi `TRUST_CLOUDFLARE_PROXY !== "true"` | Bỏ qua `cf-connecting-ip`, dùng `x-vercel-forwarded-for` / `x-real-ip` |
| `TC-SEC-07` | P2 | HTTP Security Headers (`next.config.ts`) | Kiểm tra response headers trên `/` và `/quan-tri` | Có đầy đủ `X-Content-Type-Options: nosniff`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy` |
| `TC-SEC-08` | P2 | Không rò rỉ stack trace / lỗi nội bộ ở phản hồi `500` | Gửi body JSON hỏng hoặc `multipart/form-data` hỏng tới các POST/PATCH endpoint | Trả `400` gọn gàng; khi có lỗi không lường trước trả `500` với thông báo chung, không lộ query Prisma hay secret |

---

### Phân hệ 9: Vận hành, Backup & Hiệu năng (`TC-OPS`)
*Mục tiêu: `/api/admin/backup`, `scripts/daily-backup.ts`, `backup-export.ts`, `cache.ts`, `error-reporter.ts`, `.github/workflows/*`.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-OPS-01` | P1 | Xuất Backup toàn bộ bảng dữ liệu (`buildFullBackupPayload`) | Giáo viên gọi `GET /api/admin/backup` và kiểm tra file JSON tải về | Chứa đầy đủ các bảng nghiệp vụ, loại trừ hoặc bảo vệ đúng định dạng; không cho `STUDENT`/`GUEST` tải (`403`) |
| `TC-OPS-02` | P1 | Script backup tự động hằng ngày (`scripts/daily-backup.ts`) | Chạy thử script với env staging (`DATABASE_URL`, `DRIVE_UPLOAD_WEBHOOK_URL`, `DRIVE_UPLOAD_SECRET`) | Nén gzip sạch và đẩy thành công lên thư mục backup Google Drive |
| `TC-OPS-03` | P1 | Cache-aside 3 giây chịu tải phòng Game (`GET /api/game/[pin]`) | Gửi 50 request `GET /api/game/[pin]` đồng thời trong 2 giây | Chỉ phát sinh 1 lượt query Prisma trong cửa sổ 3s (cache hit ở các request còn lại), phản hồi < 150ms |
| `TC-OPS-04` | P2 | CI Typecheck & Build Gate (`.github/workflows/ci-typecheck.yml`) | Push commit/PR thử nghiệm lỗi type và commit sạch | CI bắt lỗi ngay khi `tsc --noEmit` fail; xanh hoàn toàn khi sạch lỗi |
| `TC-OPS-05` | P2 | Báo lỗi Zero-SDK Sentry (`error-reporter.ts`) | Gọi `reportError()` khi có và không có `SENTRY_DSN` | Không có DSN thì no-op an toàn (không throw); có DSN thì gửi envelope không chặn luồng chính |

---

### Phân hệ 10: Giao diện Mobile (320px–430px), iOS Safari & Accessibility (`TC-UI`)
*Mục tiêu: Toàn bộ layout công khai, `QuizRunner`, 5 Game Arena, 4 chế độ Thẻ nhớ, và Sidebar/Table quản trị.*

| Mã TC | Ưu tiên | Kịch bản kiểm thử | Bước thực hiện chính | Kết quả mong đợi |
| :--- | :---: | :--- | :--- | :--- |
| `TC-UI-01` | P1 | Không tràn ngang (`horizontal overflow`) ở 320px / 375px / 430px | Mở toàn bộ các trang chính trên viewport 320px và 375px (kiểm tra `document.documentElement.scrollWidth <= window.innerWidth`) | Không bị cắt mép phải, không xuất hiện thanh cuộn ngang toàn trang; các bảng rộng cuộn gọn trong container `overflow-x-auto` |
| `TC-UI-02` | P1 | Phòng thi `QuizRunner` trên di động & iOS Safari | Làm bài trắc nghiệm + gõ tự luận + chụp/chọn ảnh trên màn hình 375px | Đồng hồ đếm ngược luôn dễ thấy, nút bấm đạt vùng chạm `≥ 44px`, input không bị iOS Safari tự zoom (`font-size ≥ 16px`), nút nộp bài không bị bàn phím ảo che khuất |
| `TC-UI-03` | P2 | Giao diện chơi Game (`/choi/[pin]`, `/choi/the-nho/[deckId]`) trên di động | Chơi `CLASSIC`, `MILLIONAIRE`, `MATCH_CARDS`, `POEM_FILL` và 4 chế độ thẻ nhớ ở 375px | Các thẻ/đáp án căn đều, không tràn chữ dài tiếng Việt, confetti không chặn click |
| `TC-UI-04` | P2 | Điều hướng Quản trị & Skeleton Loading | Chuyển tab trên sidebar `/quan-tri/*` ở mobile và desktop | Menu quản trị cuộn ngang mượt trên mobile; hiển thị đúng `loading.tsx` ở root, `/lop-hoc`, và `/quan-tri` |
| `TC-UI-05` | P3 | Khả năng tiếp cận cơ bản (Accessibility) | Kiểm tra điều hướng bàn phím (`Tab`/`Enter`), `aria-label` trên nav/nút icon, độ tương phản chữ | Tất cả nút icon có nhãn hỗ trợ đọc màn hình, focus ring rõ ràng, phím tắt chọn đáp án trên `GamePlayerArena` hoạt động đúng |

---

## 4. Lộ trình Triển khai Kiểm thử Tự động (Actionable Checklist)

Hiện tại `package.json` chưa cài framework kiểm thử. Khuyến nghị triển khai gọn nhẹ theo 3 bước (ưu tiên **ROI cao nhất trước**):

### Giai đoạn 1 — Unit Tests thuần cho `src/lib/*` (Vitest — 0 phụ thuộc DB, chạy < 3s)
- [x] Cài `vitest` (`devDependencies`) và thêm script `"test": "vitest run"`, `"test:watch": "vitest"` vào `package.json` (`vitest.config.mts`).
- [x] Viết unit test cho `src/lib/quiz-access.ts` (`tests/unit/quiz-access.test.ts` — 9 tests).
- [x] Viết unit test cho `src/lib/quiz-shuffle.ts` (`tests/unit/quiz-shuffle.test.ts` — 4 tests).
- [x] Viết unit test cho `src/lib/question-parser.ts` (`tests/unit/question-parser.test.ts` — 5 tests).
- [x] Viết unit test cho `src/lib/game.ts`, `src/lib/game-deck.ts`, `src/lib/game-millionaire.ts` (`tests/unit/game-engines.test.ts` — 8 tests).
- [x] Viết unit test cho `src/lib/gdrive.ts`, `src/lib/utils.ts`, và `src/lib/rate-limit.ts` (`tests/unit/utils-gdrive-ratelimit.test.ts` — 5 tests).

### Giai đoạn 2 — API Contract & Security Tests (Vitest + Mock Prisma / Fetch)
- [x] Viết test ma trận RBAC 3 vai trò cho `/api/admin/*`, `/api/notes`, `/api/quizzes/[id]/autosave` (`tests/api/rbac-matrix.test.ts` — 3 tests).
- [x] Viết test negative cases cho `/api/submissions/upload` (`tests/api/upload-security.test.ts` — 5 tests: 401, IDOR 403, `openAt`/`closeAt` 403, magic bytes/MIME 400, upload 200, timeout 504).
- [x] Viết test cho `src/lib/gemini.ts` (`tests/api/gemini-fallback.test.ts` — 6 tests: fallback 503→404→429, lọc thought parts, AUTH 403 dừng ngay, RATE_LIMIT 429).

### Giai đoạn 3 — E2E Smoke Suite & Tích hợp CI (Playwright)
- [x] Cài `@playwright/test` + Chromium (`playwright.config.ts`) và viết bộ E2E không phá hủy dữ liệu DB thật:
  - `tests/e2e/smoke-and-security.spec.ts` (6 tests): chặn `/register` & `/signup` (404), chặn `/lop-hoc` & 6 trang `/quan-tri/*` redirect `/dang-nhap`, chặn API chưa xác thực, kiểm tra trang công khai + `robots.txt` + `sitemap.xml` + Security Headers, kiểm tra Game API PIN + 4 chế độ Trạm Thẻ nhớ `/choi/the-nho/[deckId]`, kiểm tra đăng nhập sai & cảnh báo tài khoản bị khóa.
  - `tests/e2e/mobile.spec.ts` (2 tests): kiểm tra không tràn ngang (`scrollWidth <= innerWidth + 1`) và 0 JS error trên 6 màn hình chính ở cả `320px` và `375px`.
- [x] Thêm bước `npm test` (Vitest) vào `.github/workflows/ci-typecheck.yml` để chặn mọi PR làm hỏng logic lõi.

---

## 4.5. Báo cáo Kết quả Đợt Kiểm thử Thực tế (2026-12-17)

| Tầng kiểm thử | Lệnh chạy | Kết quả | Thời gian |
| :--- | :--- | :--- | :--- |
| Unit Tests (`tests/unit/*`) | `npm test` | **31 / 31 PASS** (5 file) | ~0.9s |
| API Security & AI Fallback (`tests/api/*`) | `npm test` | **14 / 14 PASS** (3 file) | (chung lượt) |
| E2E Live Website Desktop + Mobile (`tests/e2e/*`) | `npm run test:e2e` | **8 / 8 PASS** (2 file, trên `next start`) | ~37.2s |
| **Tổng cộng tự động** | | **53 / 53 PASS (100%)** | |

### Phát hiện thực tế rút ra trong lúc chạy E2E (đề xuất tối ưu tiếp theo)
1. **Hiệu năng bundle Client (`/choi/the-nho/[deckId]` & `/choi/[pin]`)**: Do `FlashcardStudyDeck.tsx` và `MatchCardsArena.tsx` (`"use client"`) import `formatMatchDuration` từ `src/lib/game-deck.ts` (file có `import { randomBytes, randomInt } from "crypto"`), Webpack phải đóng gói thêm **~325 KB `crypto-browserify`/`bignum`** xuống trình duyệt di động. Nên tách hàm pure `formatMatchDuration` sang `src/lib/utils.ts` để giảm ~300 KB JS trên di động.
2. **Phạm vi chưa chạy trên DB Production**: Các test ghi/xóa DB có xác thực thật (`STUDENT` tạo `QuizAttempt`, `TEACHER` chấm điểm/xóa dữ liệu) giữ ở tầng Unit/API mock để tuân thủ tuyệt đối quy tắc an toàn dữ liệu (`.agents/rules/database-safety.md`), không tạo dữ liệu rác trên DB thật.

---

## 5. Tiêu chí Nghiệm thu trước khi Deploy (Go-Live Gate)

- [ ] `npx tsc --noEmit` thoát mã `0`.
- [ ] `npm run build` (bao gồm `prisma generate` & `next lint`) thoát mã `0`.
- [ ] **100%** Test Cases mức **P0** và **P1** đạt `PASS`.
- [ ] Đã kiểm tra không có file bí mật/dữ liệu test nhạy cảm lọt vào Git (`git status`, `.gitignore`).
- [ ] Đã chạy kiểm thử thủ công ít nhất 1 vòng trên điện thoại thật (iOS Safari / Android Chrome) cho phòng thi và 1 chế độ Game.

### Mẫu ghi nhận lỗi (Bug Report Template)
```markdown
- **Mã TC liên quan**: TC-QUIZ-09
- **Mức độ**: P0 / P1 / P2 / P3
- **Vai trò & Thiết bị**: STUDENT (12-A) · iPhone Safari 375x812
- **URL / Endpoint**: POST /api/quizzes/[id]/submit
- **Bước tái hiện**: 1. ... 2. ... 3. ...
- **Kết quả thực tế**: ...
- **Kết quả mong đợi**: ...
- **Bằng chứng**: Screenshot / Network status / Console log
```
