# Kế Hoạch Triển Khai: Đấu Trường Trắc Nghiệm (Chế Độ Game Kiểu Quiz.com)

- **Chức năng**: Đấu trường Trắc nghiệm theo mã PIN 6 số / QR Code (`Quiz.com`-style Self-paced Challenge)
- **Trạng thái**: Đã hoàn thành (2026-12-05 — đã đẩy schema Supabase, review chéo bảo mật & vượt qua `tsc --noEmit` + `npm run build`)
- **Ngày lập**: 2026-12-05

---

## 1. Tổng Quan & Cách Tiếp Cận (Approach)

Tích hợp chế độ **Đấu trường Game Trắc nghiệm theo mã PIN 6 số / QR Code (Self-paced Challenge)** ngay trên hạ tầng **Next.js 15 + Supabase PostgreSQL + Prisma + Gemini AI + Vercel** hiện có — không cần dựng thêm server WebSocket ngoài hay dịch vụ trả phí mới.

- **Giáo viên** có thể chọn **đề trắc nghiệm sẵn có** hoặc dùng **AI tạo nhanh bộ câu hỏi từ 1 chủ đề** → mở phòng sinh **mã PIN 6 số + mã QR** và theo dõi **Bảng xếp hạng trực tiếp** (tự làm mới mỗi 4 giây).
- **Học sinh & Khách** chỉ cần nhập mã PIN (hoặc quét QR) tại `/choi` → nhập tên + chọn biểu tượng → **tự bấm qua từng câu** với đếm ngược, điểm thưởng tốc độ, chuỗi **Streak**, âm thanh nhẹ (Web Audio API), lời giải tức thì sau mỗi câu và **Bục vinh danh Top 3**.

### Decision Log (Các quyết định đã chốt)
| Hạng mục | Quyết định | Lý do |
| :--- | :--- | :--- |
| Quyền tham gia | Mở bằng mã PIN 6 số / QR cho cả học sinh lẫn khách nhập tên tự do | Vào chơi trong 3 giây, tiện tổ chức trò chơi đầu giờ/cuối giờ hoặc mini-game tuyển sinh. |
| Kiểu điều khiển | Self-paced gamified (người chơi tự bấm qua câu) + BXH chung của phòng | Chạy mượt 100% trên Vercel Serverless + Supabase Free, không bị lỗi đồng bộ mạng yếu trên điện thoại. |
| Nguồn câu hỏi | Dùng đề MCQ có sẵn trong `/quan-tri/de-thi` + nút AI tạo nhanh từ chủ đề | Tận dụng ngân hàng đề sẵn có và tăng tốc soạn mini-game chỉ trong 10 giây. |
| Âm thanh & QR | QR sinh nội bộ bằng gói nhẹ `qrcode`; âm thanh dùng Web Audio API (0 file MP3); pháo giấy dùng Canvas thuần | Nhẹ bundle, không phụ thuộc API QR bên thứ 3, tôn trọng `prefers-reduced-motion`. |

---

## 2. Phạm Vi (Scope)

### Trong phạm vi (In Scope)
- **Database**: Thêm 2 model `GameRoom` và `GameParticipant` vào `prisma/schema.prisma`, đẩy lên Supabase bằng `prisma db push` (tuyệt đối không reset/xóa dữ liệu cũ).
- **Quản trị Giáo viên (`/quan-tri/game` & `/quan-tri/game/[pin]`)**:
  - AI tạo nhanh bộ câu hỏi trắc nghiệm (5–20 câu) từ chủ đề Ngữ văn + khối lớp + độ khó, lưu thành `Quiz` mới và mở phòng ngay.
  - Mở phòng Game từ bất kỳ đề nào có câu trắc nghiệm (`MCQ`), tùy chỉnh thời gian/câu (`15s / 20s / 30s / 45s / 60s`).
  - Màn hình trình chiếu mã PIN lớn + mã QR + nút Copy link + nút Đóng/Mở lại phòng + **Bảng xếp hạng phòng tự cập nhật mỗi 4 giây**.
- **Giao diện Người chơi (`/choi` & `/choi/[pin]`)**:
  - Nhập mã PIN 6 số hoặc quét QR vào thẳng phòng; tự điền tên nếu học sinh đã đăng nhập; chọn biểu tượng avatar.
  - Tự lưu `playerToken` trong `localStorage` để F5/rớt mạng quay lại chơi tiếp không mất điểm.
  - Từng câu hỏi có thanh đếm ngược, 4 nút A/B/C/D lớn dễ bấm 1 tay, tính điểm tốc độ + thưởng chuỗi Streak, bật/tắt âm thanh, hiện đáp án & giải thích ngắn sau khi trả lời.
  - Màn hình tổng kết: **Bục vinh danh Top 3 (Podium)** + pháo giấy + Bảng xếp hạng toàn phòng.
- **Điều hướng**: Thêm liên kết gọn **"Chơi Game"** ở `src/components/Navbar.tsx` và mục **"Đấu trường Game"** ở sidebar `src/app/quan-tri/layout.tsx`.

### Ngoài phạm vi (Out of Scope)
- Không làm chế độ Host ép chuyển câu đồng thời từng giây qua WebSocket (kiểu Kahoot Live Classic).
- Không chấm câu Tự luận (`ESSAY`) trong phòng Game (chỉ lọc lấy các câu `MCQ` của đề).
- Không ghi đè hay trộn điểm Game vào bảng điểm kiểm tra chính thức (`QuizAttempt`) của học sinh.

---

## 3. Thiết Kế Dữ Liệu & Kiến Trúc Kỹ Thuật

### 3.1. Bổ sung 2 bảng trong `prisma/schema.prisma`

```prisma
model GameRoom {
  id                 String            @id @default(cuid())
  pinCode            String            @unique // Mã PIN 6 chữ số (VD: "482915")
  quizId             String
  quiz               Quiz              @relation(fields: [quizId], references: [id], onDelete: Cascade)
  title              String
  status             String            @default("OPEN") // "OPEN" | "CLOSED"
  secondsPerQuestion Int               @default(25)
  participants       GameParticipant[]
  createdAt          DateTime          @default(now())
  updatedAt          DateTime          @updatedAt
}

model GameParticipant {
  id                String    @id @default(cuid())
  roomId            String
  room              GameRoom  @relation(fields: [roomId], references: [id], onDelete: Cascade)
  playerToken       String    @unique // Token bí mật ngẫu nhiên (32 hex) để xác thực & reconnect
  userId            String?   // Liên kết tùy chọn nếu người chơi đã đăng nhập
  nickname          String
  avatar            String    @default("🦉")
  score             Int       @default(0)
  streak            Int       @default(0)
  bestStreak        Int       @default(0)
  correctCount      Int       @default(0)
  currentIndex      Int       @default(0) // Chỉ số câu hiện tại (0..totalQuestions)
  questionStartedAt DateTime? // Mốc giờ server bắt đầu câu hiện tại để tính điểm tốc độ
  answersJson       String    @default("{}") // { [questionId]: { selected, isCorrect, earnedPoints, timeMs } }
  finishedAt        DateTime?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  @@index([roomId, score(sort: Desc)])
}
```
*(Bổ sung quan hệ `gameRooms GameRoom[]` trên model `Quiz`.)*

### 3.2. Công thức tính điểm Game (Chống gian lận 100% ở Server)
- **Khi hết giờ hoặc chọn sai**: `+0 điểm`, `streak = 0`.
- **Khi chọn đúng trong thời gian `secondsPerQuestion`**:
  - Điểm cơ bản: `600` điểm.
  - Điểm thưởng tốc độ: `0 → 400` điểm dựa trên tỷ lệ thời gian còn lại tính theo **đồng hồ Server** (`serverNow - participant.questionStartedAt`, cộng thêm 2 giây dung sai trễ mạng).
  - Điểm thưởng chuỗi Streak: `+50 * min(streak - 1, 5)` (tối đa `+250` điểm khi đúng liên tiếp từ câu thứ 2 trở đi).
- **Chống xem trước đáp án & chống spam**:
  - API chỉ trả về đúng **1 câu hỏi tại `currentIndex`** (tuyệt đối không trả `correctOption` hay `explanationMarkdown`).
  - API `/answer` chỉ nhận đáp án cho đúng câu `currentIndex`, cập nhật nguyên tử `currentIndex = currentIndex + 1` (tránh gửi trùng request cộng điểm 2 lần), rồi mới trả về `correctOption`, `explanationMarkdown`, `earnedPoints`, `streak`, và câu hỏi tiếp theo (nếu còn).

### 3.3. Kiến trúc Luồng Dữ Liệu (Mermaid)

```mermaid
flowchart LR
    T["Giáo viên (/quan-tri/game)"] -->|1. Chọn đề hoặc AI tạo đề| DB[(Supabase PostgreSQL)]
    T -->|2. Mở phòng → PIN 6 số + QR| Room["GameRoom (OPEN)"]
    P["Người chơi (/choi/[pin])"] -->|3. Nhập tên + Avatar| JoinAPI["POST /api/game/[pin]/join"]
    JoinAPI -->|Trả playerToken + Câu #1 không có đáp án| P
    P -->|4. Bấm đáp án A/B/C/D| AnsAPI["POST /api/game/[pin]/answer"]
    AnsAPI -->|Chấm giờ Server + Streak + Lưu DB| DB
    AnsAPI -->|Trả đúng/sai + giải thích + Câu tiếp| P
    T -->|Polling 4s BXH| StateAPI["GET /api/game/[pin]"]
    P -->|Kết thúc → Podium Top 3| StateAPI
```

### 3.4. Danh sách File sẽ tạo mới / chỉnh sửa

| Nhóm | File | Vai trò |
| :--- | :--- | :--- |
| **Schema & Helpers** | `prisma/schema.prisma` | Thêm `GameRoom`, `GameParticipant`, quan hệ trên `Quiz`. |
| | `src/lib/game.ts` | Sinh mã PIN 6 số không trùng, tính điểm tốc độ + streak, danh sách avatar, helper chuẩn hóa trạng thái phòng. |
| | `src/lib/game-sound.ts` | Hiệu ứng âm thanh nhẹ bằng Web Audio API (đúng, sai, streak, chiến thắng) có nút tắt tiếng. |
| **API Giáo viên (TEACHER)** | `src/app/api/admin/game/generate-ai/route.ts` | Gọi Gemini (`generateWithGeminiFallback`, Zod validation) tạo nhanh 5–20 câu MCQ theo chủ đề Ngữ văn và lưu thành `Quiz` (+ tùy chọn mở phòng luôn). |
| | `src/app/quan-tri/actions.ts` | Server Actions: `createGameRoom`, `toggleGameRoomStatus`, `deleteGameRoom` (kèm `requireTeacher()` & Zod). |
| **API Phòng chơi (Public PIN)** | `src/app/api/game/[pin]/route.ts` | `GET`: Trả thông tin phòng (`title`, `status`, `totalQuestions`, `secondsPerQuestion`) + Bảng xếp hạng Top 50 (không lộ `playerToken` hay đáp án). |
| | `src/app/api/game/[pin]/join/route.ts` | `POST`: Gia nhập phòng bằng `nickname` + `avatar` (hoặc khôi phục phiên qua `playerToken` cũ), trả về câu hỏi hiện tại (ẩn `correctOption`). |
| | `src/app/api/game/[pin]/answer/route.ts` | `POST`: Chấm đáp án câu hiện tại bằng `playerToken`, cập nhật điểm/streak/tiến độ, trả kết quả + lời giải ngắn + câu tiếp theo. |
| **UI Quản trị Giáo viên** | `src/app/quan-tri/game/page.tsx` | Trang quản lý Đấu trường: AI tạo bộ câu hỏi Game, form mở phòng từ đề có sẵn, danh sách phòng đang mở/đã đóng. |
| | `src/app/quan-tri/game/[pin]/page.tsx` | Màn hình trình chiếu cho Giáo viên: Mã PIN 6 số lớn, mã QR, nút Copy link, Đóng/Mở phòng, Bảng xếp hạng trực tiếp. |
| | `src/components/AiGameGenerator.tsx` | Client Component nhập chủ đề → gọi AI sinh bộ câu hỏi Game & chuyển thẳng sang phòng vừa tạo. |
| | `src/components/HostGameBoard.tsx` | Client Component hiển thị QR Code (`qrcode`), nút copy link, polling BXH mỗi 4 giây + Top 3 huy chương. |
| **UI Người chơi** | `src/app/choi/page.tsx` | Trang nhập mã PIN 6 số (công khai cho mọi người). |
| | `src/app/choi/[pin]/page.tsx` | Server Component kiểm tra mã PIN hợp lệ và nạp sẵn tên học sinh (nếu đã đăng nhập). |
| | `src/components/GamePlayerArena.tsx` | Client Component trọn bộ trải nghiệm chơi: màn hình chọn tên/avatar → màn hình câu hỏi đếm ngược + 4 nút A/B/C/D + streak + âm thanh → màn hình Podium Top 3 & BXH. |
| **Điều hướng** | `src/components/Navbar.tsx` | Thêm link **"Chơi Game"** → `/choi`. |
| | `src/app/quan-tri/layout.tsx` | Thêm mục **"Đấu trường Game"** → `/quan-tri/game` vào sidebar giáo viên. |

---

## 4. Lộ Trình Thực Thi Từng Bước (Action Items)

- [x] **Bước 1 — Cài gói `qrcode` & cập nhật Database**: Cài `qrcode` + `@types/qrcode`; thêm `GameRoom`, `GameParticipant` (kèm `@@index([quizId])`) và cờ `Quiz.isGameOnly` vào `prisma/schema.prisma`; chạy `npx prisma db push` (lên Supabase) và `npx prisma generate`.
- [x] **Bước 2 — Xây dựng Core Logic & API Game**: Tạo `src/lib/game.ts`, `src/lib/game-sound.ts`, 3 API phòng chơi (`/api/game/[pin]`, `/join`, `/answer`) với khóa chống lộ đáp án + chốt điểm phía server + chặn nộp khi `questionStartedAt === null`, API AI tạo bộ câu hỏi (`/api/admin/game/generate-ai` với `isGameOnly: true`), và 3 Server Actions quản lý phòng trong `src/app/quan-tri/actions.ts`.
- [x] **Bước 3 — Xây dựng Khu vực Quản trị Đấu trường**: Tạo `AiGameGenerator.tsx`, `HostGameBoard.tsx`, `/quan-tri/game/page.tsx`, `/quan-tri/game/[pin]/page.tsx` và gắn vào sidebar `src/app/quan-tri/layout.tsx` (kèm `ConfirmSubmitButton` khi xóa phòng).
- [x] **Bước 4 — Xây dựng Giao diện Người chơi**: Tạo `/choi/page.tsx`, `/choi/[pin]/page.tsx`, `PinEntryForm.tsx`, `GamePlayerArena.tsx` (tối ưu điện thoại, đồng hồ wall-clock không trễ tab, điểm tốc độ, chuỗi streak, âm thanh tắt/bật, Podium Top 3 + pháo giấy, tự đồng bộ 409) và gắn nút vào `src/components/Navbar.tsx`.
- [x] **Bước 5 — Review chéo bắt buộc & Kiểm chứng Build**:
  - Gọi **subagent độc lập** review chéo toàn bộ bảo mật (phát hiện và xử lý triệt để 2 lỗi Critical, 4 lỗi Important, 4 điểm Minor).
  - Chạy `npx tsc --noEmit` và `npm run build` xác nhận **0 lỗi**.

---

## 5. Rủi Ro & Cách Phòng Tránh

| Rủi ro | Cách phòng tránh trong thiết kế |
| :--- | :--- |
| Học sinh bấm đúp hoặc gửi 2 request `/answer` cùng lúc để nhân đôi điểm | Dùng cập nhật điều kiện nguyên tử `updateMany({ where: { id, currentIndex: expectedIndex }, ... })` trong Prisma — chỉ 1 request đầu tiên được tính điểm. |
| Học sinh xem Network DevTools để lấy đáp án trước khi chọn | API `/join` và `/answer` chỉ trả về đúng câu hỏi kế tiếp đã loại bỏ `correctOption` & `explanationMarkdown`. |
| Lộ `playerToken` qua API Bảng xếp hạng | API `GET /api/game/[pin]` dùng Prisma `select` tường minh, tuyệt đối không trả `playerToken` hay `answersJson`. |
| Khách gõ tên quá dài hoặc spam mở hàng trăm lượt chơi | Validate nickname (`2–25` ký tự, trim khoảng trắng), giới hạn tối đa `200` lượt/phòng và chỉ cho gia nhập khi phòng ở trạng thái `OPEN`. |
| Chọn đề chỉ có câu Tự luận (`ESSAY`) để mở phòng Game | Kiểm tra `mcqCount > 0` trước khi cho phép mở phòng, báo rõ chỉ hỗ trợ đề có câu hỏi Trắc nghiệm (`MCQ`). |
