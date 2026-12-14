# Kế Hoạch Triển Khai: Hệ Sinh Thái 6 Trò Chơi Ngữ Văn (Trung Tâm Game `/choi` & `/quan-tri/game`)

- **Chức năng**: Mở rộng Đấu trường Trắc nghiệm thành **Trung tâm Trò chơi Ngữ văn gồm 6 mẫu game** (Đấu tổ, Vòng quay gọi tên, Ghép đôi Thần tốc, Lật thẻ Flashcards, Điền thơ / Sắp xếp câu văn, Ai là Triệu phú Văn học).
- **Trạng thái**: **Đã hoàn thành 100% cả 4 Giai đoạn (6/6 Trò chơi Ngữ văn)** — đã review chéo bảo mật & vượt qua Unit Test, `tsc --noEmit` và `next build` (2026-12-14).
- **Ngày lập**: 2026-12-05

---

## 1. Tổng Quan & Kiến Trúc Tối Giản (Approach)

Thay vì dựng 6 hệ thống rời rạc làm phình database và rối thanh điều hướng, toàn bộ **6 mẫu game** được quy tụ về **2 đầu mối duy nhất** đang có:
- **Người chơi**: `/choi` (Trung tâm Trò chơi: nhập mã PIN 6 số cho mọi phòng thi đấu + khu tự luyện **Lật thẻ Flashcards**).
- **Giáo viên**: `/quan-tri/game` (gồm 3 tab gọn nhẹ: **Phòng Đấu trường PIN**, **Kho Bộ Thẻ & Điền Thơ**, **Vòng quay gọi tên**).

Về cơ sở dữ liệu (Supabase PostgreSQL), chỉ cần **thêm duy nhất 1 bảng mới (`GameDeck`)** và **vài cột mở rộng tương thích ngược** trên `GameRoom` / `GameParticipant` là chạy trọn cả 6 game — không làm ảnh hưởng phòng `CLASSIC` đang hoạt động và chỉ tốn vài KB/bộ đề.

### Decision Log (Các quyết định đã chốt)
| Hạng mục | Quyết định | Lý do |
| :--- | :--- | :--- |
| Phạm vi game | Toàn bộ **6 mẫu game**, chia thành **4 Giai đoạn** độc lập | Mỗi giai đoạn đều chạy thực tế & deploy ngay được, tránh rủi ro ôm đồm 1 lần. |
| Bố cục điều hướng | Gộp vào `/choi` và `/quan-tri/game` | Không thêm link thừa lên Navbar hay Sidebar Quản trị. |
| Kiến trúc dữ liệu | 1 bảng `GameDeck` dùng chung cho *Ghép đôi* + *Flashcards* + *Điền thơ*; *Đấu tổ* & *Triệu phú* dùng lại bảng `Quiz`; *Vòng quay* dùng lại `ClassGroup` + `User` | Tối giản bảng DB (tinh thần YAGNI), cô tạo 1 bộ thẻ AI có thể chơi được cả **Ghép đôi** lẫn **Lật thẻ ôn thi**. |
| Hạ tầng & Chi phí | 100% Next.js App Router + Supabase PostgreSQL + Gemini AI + Canvas thuần + Web Audio API | 0 đồng chi phí thêm, không cần WebSocket server ngoài, siêu nhẹ bundle. |

---

## 2. Phạm Vi & Bản Đồ 6 Mẫu Game (Scope)

### Trong phạm vi (In Scope)
1. **Đấu tổ / Chia đội (`TEAM_BATTLE`)**: Nâng cấp trực tiếp phòng PIN hiện có — cô chọn 2–4 tên đội (mặc định *Tổ 1–4* hoặc *Sơn Tinh vs Thủy Tinh*), học sinh chọn đội lúc vào PIN, màn chiếu hiển thị **BXH Đội (theo điểm trung bình + tổng điểm)** song song BXH cá nhân.
2. **Vòng quay Nhân phẩm & Thử thách (`/quan-tri/game/vong-quay`)**: Dành riêng cho giáo viên trình chiếu trên lớp — nạp thẳng danh sách học sinh theo từng lớp (`ClassGroup`) hoặc dán danh sách tự do, quay bằng Canvas mượt + âm thanh, có tùy chọn *"Không gọi trùng em đã quay"* và *"Bật ngay 1 câu hỏi ngẫu nhiên từ đề đã chọn"*.
3. **Ghép đôi Thần tốc (`MATCH_CARDS`)**: Thi đấu theo mã PIN 6 số từ bộ thẻ `GameDeck` (6–8 cặp *Tác phẩm ↔ Tác giả*, *Câu thơ ↔ Biện pháp tu từ*...) — chấm điểm theo **tổng thời gian hoàn thành (giây) + phạt +3s mỗi lần ghép sai** xác thực bằng đồng hồ Server.
4. **Lật thẻ Ôn nhanh (`FLASHCARDS`)**: Tự ôn thi miễn phí ngay trên `/choi/the-nho/[deckId]` từ chính các bộ `GameDeck` cô đánh dấu công khai (`isPublic: true`) — hiệu ứng lật 3D (tôn trọng `prefers-reduced-motion`), phím tắt `Space`/`←`/`→`, tự lưu tiến độ **"Đã thuộc / Ôn lại"** trong `localStorage`.
5. **Điền thơ / Nối vế Câu văn (`POEM_FILL`)**: Thi đấu theo mã PIN 6 số — hiện câu thơ/văn bản khuyết 1–3 chỗ trống và các mảnh từ bị xáo trộn (kèm từ nhiễu), học sinh bấm ghép đúng thứ tự trong thời gian đếm ngược, cộng điểm tốc độ + Streak + hiện câu hoàn chỉnh & giải thích ngắn.
6. **Ai là Triệu phú Văn học (`MILLIONAIRE`)**: Thi đấu theo mã PIN 6 số từ đề `MCQ` (10 hoặc 15 câu, mốc an toàn tại câu 5 & 10) với **3 quyền trợ giúp bảo vệ phía Server**:
   - **50:50**: Server ẩn 2 đáp án sai ngẫu nhiên.
   - **Hỏi cô AI**: Server gọi Gemini đưa 1 câu gợi ý tư duy Ngữ văn *(tuyệt đối không nêu ký tự đáp án A/B/C/D)*.
   - **Đổi câu / Bỏ qua an toàn**: Bỏ qua câu hiện tại giữ nguyên mốc (dùng tối đa 1 lần/người).

### Ngoài phạm vi (Out of Scope)
- Không làm chế độ kéo-thả đồng thời thời gian thực kiểu WebSocket giữa các máy học sinh.
- Không gộp điểm trò chơi vào bảng điểm kiểm tra chính thức (`QuizAttempt`).
- Không yêu cầu học sinh đăng nhập bắt buộc để chơi (giữ nguyên cơ chế PIN / QR mở tự do + tự điền tên nếu đã đăng nhập).

---

## 3. Thiết Kế Dữ Liệu & Kiến Trúc Kỹ Thuật

### 3.1. Cập nhật Schema ([prisma/schema.prisma](file:///e:/Test%20Quiz/prisma/schema.prisma)) — 100% tương thích ngược

```prisma
model GameDeck {
  id          String     @id @default(cuid())
  title       String
  deckType    String     @default("PAIR") // "PAIR" (dùng chung Match Cards + Flashcards) | "POEM_FILL"
  targetGrade String     @default("")     // "" | "6".."12"
  description String     @default("")
  itemsJson   String     @default("[]")   // JSON mảng thẻ / câu thơ (validate bằng Zod)
  isPublic    Boolean    @default(true)   // Cho phép học sinh tự ôn Flashcards tại /choi
  gameRooms   GameRoom[]
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
}

// Mở rộng model GameRoom hiện có (chỉ thêm cột có default hoặc nullable):
// - mode       String    @default("CLASSIC") // "CLASSIC" | "TEAM_BATTLE" | "MILLIONAIRE" | "MATCH_CARDS" | "POEM_FILL"
// - quizId     String?   // Đổi sang nullable (dùng cho CLASSIC, TEAM_BATTLE, MILLIONAIRE)
// - deckId     String?   // FK tới GameDeck (dùng cho MATCH_CARDS, POEM_FILL), onDelete: Cascade
// - configJson String    @default("{}")      // Cấu hình riêng (VD: danh sách tên đội, mốc thưởng Triệu phú)
// - @@index([deckId])

// Mở rộng model GameParticipant hiện có:
// - teamName   String    @default("")        // Tên đội cho TEAM_BATTLE
// - durationMs Int       @default(0)         // Tổng thời gian hoàn thành (ms) cho MATCH_CARDS
// - metaJson   String    @default("{}")      // Trạng thái quyền trợ giúp / thẻ đã ghép / mốc an toàn
```

#### Cấu trúc JSON trong `GameDeck.itemsJson` (Validate bằng Zod)
- **`deckType = "PAIR"`** (dùng chung cho **Ghép đôi** & **Lật thẻ Flashcards**):
  ```json
  [
    { "id": "p1", "front": "Truyện Kiều", "back": "Nguyễn Du", "note": "Thơ lục bát 3.254 câu, sáng tác đầu thế kỷ XIX." }
  ]
  ```
- **`deckType = "POEM_FILL"`** (dùng cho **Điền thơ / Nối vế**):
  ```json
  [
    {
      "id": "f1",
      "prompt": "Hoàn chỉnh hai câu mở đầu bài thơ Tây Tiến (Quang Dũng):",
      "template": "Sông Mã xa rồi ___ ơi! / Nhớ về ___ nhớ chơi vơi.",
      "answers": ["Tây Tiến", "rừng núi"],
      "distractors": ["Việt Bắc", "núi đồi"],
      "explanation": "Nỗi nhớ da diết gắn với không gian sông Mã, rừng núi miền Tây."
    }
  ]
  ```

### 3.2. Sơ đồ Tổng thể Hệ sinh thái Game (Mermaid)

```mermaid
flowchart TD
    Teacher["Giáo viên (/quan-tri/game)"]
    Teacher --> Tab1["Tab 1: Phòng Đấu trường PIN"]
    Teacher --> Tab2["Tab 2: Kho Bộ Thẻ & Điền Thơ (AI / Thủ công)"]
    Teacher --> Tab3["Tab 3: Vòng quay gọi tên (/quan-tri/game/vong-quay)"]

    Tab1 -->|Từ Quiz MCQ| ModesQ["CLASSIC • TEAM_BATTLE • MILLIONAIRE"]
    Tab2 -->|Lưu GameDeck| DeckDB[(GameDeck)]
    Tab1 -->|Từ GameDeck| ModesD["MATCH_CARDS • POEM_FILL"]
    Tab3 -->|Đọc ClassGroup + User + Quiz| ClassDB[(ClassGroup & Quiz)]

    Hub["Trung tâm Game (/choi)"]
    Hub -->|Nhập PIN 6 số / QR| Arena["/choi/[pin] (Tự nhận diện mode)"]
    Hub -->|Tự ôn thi miễn phí| Flash["/choi/the-nho/[deckId] (Flashcards 2 mặt)"]

    Arena --> ModesQ
    Arena --> ModesD
    Flash --> DeckDB
```

### 3.3. Quy tắc Chống gian lận & Bảo mật theo từng Mode
- **`TEAM_BATTLE`**: Chấm điểm y hệt `CLASSIC` (server timer + `updateMany` nguyên tử); `teamName` bắt buộc nằm trong danh sách đội cấu hình của phòng (`configJson.teams`), không cho người chơi tự bịa tên đội lạ; BXH đội tính theo **Điểm trung bình/thành viên đã chơi** (kèm tổng điểm & số thành viên) để công bằng khi các tổ chênh nhau 1–2 học sinh.
- **`MATCH_CARDS`**: API `/join` chỉ trả về 2 mảng `leftCards` (`{ id, text }`) và `rightCards` (`{ token, text }`) đã xáo trộn độc lập — **tuyệt đối không gắn chung ID cặp** để tránh soi DevTools; mỗi lượt ghép hoặc nộp bảng đều chấm ở server, tính `durationMs = serverNow - questionStartedAt + wrongAttempts * 3000` (phạt +3 giây/lần ghép sai).
- **`POEM_FILL`**: API chỉ trả `template` + mảng `wordBank` đã xáo trộn (`answers + distractors`), ẩn hoàn toàn `answers` & `explanation`; API `/answer` nhận mảng `selectedWords[]`, so khớp chính xác ở server + tính tốc độ/streak nguyên tử theo `currentIndex`.
- **`MILLIONAIRE`**: API mới `POST /api/game/[pin]/lifeline` (`50_50` | `ASK_AI` | `SKIP`) xác thực bằng `playerToken`, khóa nguyên tử `metaJson.lifelines` để mỗi quyền chỉ dùng **tối đa 1 lần** (F5 không hồi lại); `ASK_AI` giới hạn tối đa 1 lần gọi Gemini/người chơi và prompt cấm tuyệt đối AI tiết lộ chữ cái đáp án.
- **`WHEEL` (`/quan-tri/game/vong-quay`)**: Thuộc `/quan-tri/*`, bảo vệ kép bằng `middleware.ts` + `requireTeacher()`, không bao giờ lộ danh sách tên học sinh cho khách (`GUEST`).
- **`FLASHCARDS`**: Chỉ hiển thị các `GameDeck` có `isPublic: true` và `deckType: "PAIR"`.

---

## 4. Lộ Trình Thực Thi Theo 4 Giai Đoạn (Action Items)

### Giai đoạn 1 — Nền tảng Schema + Đấu Tổ (`TEAM_BATTLE`) + Vòng Quay Gọi Tên (`WHEEL`)
> *Mục tiêu: Triển khai nhanh 2 game dùng được ngay trên lớp học tuần tới mà ít thay đổi nhất.*

- [x] **1.1. Cập nhật Database (`prisma/schema.prisma`)**: Thêm model `GameDeck` và mở rộng các cột tương thích ngược trên `GameRoom` (`mode`, `quizId?`, `deckId?`, `configJson`, `@@index([deckId])`) và `GameParticipant` (`teamName`, `durationMs`, `metaJson`); chạy `npx prisma db push` (tuyệt đối không `--force-reset`) & `npx prisma generate`.
- [x] **1.2. Mở rộng helper & API cho `TEAM_BATTLE`**:
  - Cập nhật `src/lib/game.ts`: thêm type `GameMode`, `TeamScoreSummary`, helper parse `configJson` & tổng hợp BXH theo đội (`getRoomTeamLeaderboard`).
  - Cập nhật `src/app/quan-tri/actions.ts` (`createGameRoom`) cho phép chọn chế độ `CLASSIC` hoặc `TEAM_BATTLE` kèm danh sách tên đội tùy chỉnh (2–6 đội).
  - Cập nhật `GET /api/game/[pin]` trả thêm `mode`, `teams`, `teamLeaderboard`; `POST /api/game/[pin]/join` validate `teamName` thuộc danh sách đội của phòng.
- [x] **1.3. Cập nhật UI Đấu Tổ**:
  - Cập nhật `src/components/HostGameBoard.tsx`: thêm bảng **Xếp hạng theo Đội** trực tiếp (thanh tiến độ điểm trung bình & tổng điểm từng đội) cạnh BXH cá nhân khi `mode === "TEAM_BATTLE"`.
  - Cập nhật `src/components/GamePlayerArena.tsx`: thêm bước chọn Đội ở màn hình gia nhập + hiển thị huy hiệu Đội trên HUD & màn hình tổng kết.
- [x] **1.4. Xây dựng Vòng quay Nhân phẩm & Thử thách (`/quan-tri/game/vong-quay`)**:
  - Tạo `src/app/quan-tri/game/vong-quay/page.tsx` (`requireTeacher()`, nạp danh sách `ClassGroup` + học sinh `isActive: true` + các đề `MCQ`).
  - Tạo `src/components/ClassWheelSpinner.tsx` (vòng quay HTML5 Canvas mượt có gia tốc giảm dần, tôn trọng `prefers-reduced-motion`, âm thanh tick Web Audio API, chọn lớp / dán danh sách tùy chỉnh, nút loại học sinh vừa gọi, hộp bật câu hỏi ngẫu nhiên + nút hiện đáp án cho cô chiếu).
  - Gắn nút truy cập nhanh **"Vòng quay gọi tên"** trên đầu trang `/quan-tri/game`.
- [x] **1.5. Kiểm chứng Giai đoạn 1**: Chạy subagent review chéo + `npx tsc --noEmit` + `npm run build`.

---

### Giai đoạn 2 — Kho Bộ Thẻ (`GameDeck`) + Ghép Đôi Thần Tốc (`MATCH_CARDS`) + Lật Thẻ (`FLASHCARDS`)
> *Mục tiêu: Tạo 1 bộ thẻ bằng AI hoặc nhập tay, dùng được song song cho cả thi đấu trên lớp lẫn tự ôn thi ở nhà.*

- [x] **2.1. Tạo API & Server Actions quản lý `GameDeck`**:
  - Tạo `src/lib/game-deck.ts` (Zod schema cho `PAIR`, helper xáo trộn không lộ cặp bằng token ngẫu nhiên độc lập).
  - Tạo `src/app/api/admin/game/generate-deck-ai/route.ts` (`TEACHER`-only, `maxDuration = 60`, gọi `generateWithGeminiFallback` sinh 6–15 cặp thẻ kiến thức Ngữ văn 1-1).
  - Thêm Server Actions trong `src/app/quan-tri/actions.ts`: `createGameDeck`, `updateGameDeck`, `toggleGameDeckPublic`, `deleteGameDeck`, `createDeckGameRoom` (mở phòng PIN cho `MATCH_CARDS`).
- [x] **2.2. Xây dựng UI Quản trị Kho Bộ Thẻ trong `/quan-tri/game`**:
  - Tạo `src/components/AiDeckGenerator.tsx` & `src/components/GameDeckManager.tsx` (tạo bằng AI, soạn tay / dán nhanh nhiều dòng `Mặt trước | Mặt sau | Ghi chú`, sửa/thêm/xóa từng thẻ, bật/tắt công khai Flashcards, nút 1-click **"Mở phòng Ghép đôi"**).
- [x] **2.3. Xây dựng Game Ghép Đôi Thần Tốc (`MATCH_CARDS`)**:
  - Mở rộng `GET /api/game/[pin]`, `POST /api/game/[pin]/join` & tạo `POST /api/game/[pin]/match` (xác thực cặp ghép nguyên tử với khóa `metaJson` + chống phạt oan khi trùng mặt sau, tính `durationMs` + phạt +3s/lần sai, xếp hạng nhanh nhất).
  - Tạo `src/components/MatchCardsArena.tsx` (lưới thẻ 2 cột chạm 1 tay trên điện thoại, đồng hồ bấm giây 0.1s neo theo server, âm thanh Web Audio, bảng vàng theo giây).
  - Cập nhật `src/app/choi/[pin]/page.tsx`, `src/app/quan-tri/game/[pin]/page.tsx` & `HostGameBoard.tsx` để tự hiển thị đúng giao diện & BXH theo giây khi `mode === "MATCH_CARDS"`.
- [x] **2.4. Xây dựng Chế độ Lật Thẻ Ôn Nhanh (`FLASHCARDS`)**:
  - Tạo `src/app/choi/the-nho/[deckId]/page.tsx` (chặn khách/học sinh xem bộ thẻ nội bộ `isPublic: false`, cho phép giáo viên xem trước).
  - Tạo `src/components/FlashcardStudyDeck.tsx` (thẻ 2 mặt lật 3D chuẩn Safari + tôn trọng `prefers-reduced-motion`, phím tắt `Space`/`←`/`→`/`1`/`2`, nút **"Đã thuộc"** / **"Cần ôn lại"**, xáo thẻ, đảo mặt, chỉ ôn thẻ chưa thuộc, lưu tiến độ bằng `localStorage`).
- [x] **2.5. Kiểm chứng Giai đoạn 2**: Chạy subagent review chéo + xử lý triệt để toàn bộ 1 Critical, 5 Important, 3 Minor + pass `npx tsc --noEmit` & `npx next build`.

---

### Giai đoạn 3 — Điền Thơ (`POEM_FILL`) + Ai Là Triệu Phú Văn Học (`MILLIONAIRE`)
> *Mục tiêu: Bổ sung 2 mẫu game đặc sắc nhất cho chiều sâu môn Ngữ văn và sự kịch tính.*

- [x] **3.1. Xây dựng Game Điền Thơ / Nối Vế Câu Văn (`POEM_FILL`)**:
  - Mở rộng `generate-deck-ai/route.ts` hỗ trợ `deckType: "POEM_FILL"` (sinh 5–12 câu thơ/câu văn khuyết từ khóa + từ nhiễu hợp lý + lời giải ngắn) và thêm soạn tay trong `GameDeckManager.tsx` (`createPoemFillDeck`).
  - Mở rộng `join/route.ts` & `answer/route.ts` nhận `selectedWords: string[]`, chấm nguyên tử theo `currentIndex` + đồng hồ server + điểm tốc độ & Streak.
  - Tạo `src/components/PoemFillArena.tsx` (hiển thị câu thơ với ô trống nổi bật, học sinh bấm mảnh từ theo index để lắp vào/gỡ ra mượt trên điện thoại, hỗ trợ hoàn tác).
- [x] **3.2. Xây dựng Game Ai Là Triệu Phú Văn Học (`MILLIONAIRE`)**:
  - Mở rộng `createGameRoom` & `generate-ai/route.ts` hỗ trợ `mode: "MILLIONAIRE"` (kiểm tra đề có ít nhất 5 câu MCQ, tự động co giãn thang 5–15 bậc điểm, mốc an toàn tại câu 5 & 10 hoặc câu 3 cho bộ 5–9 câu).
  - Tạo `POST /api/game/[pin]/lifeline/route.ts` xử lý 3 quyền trợ giúp bảo vệ phía Server (`50_50`, `ASK_AI` gọi Gemini có bộ lọc Unicode chống lộ đáp án + cache phòng 1 giờ, `SKIP` vượt câu an toàn chặn dùng ở câu cuối), lưu vết nguyên tử vào `metaJson.lifelines`.
  - Cập nhật `answer/route.ts` xử lý luật `MILLIONAIRE`: trả lời đúng leo bậc thang điểm, trả lời sai hoặc hết giờ dừng ngay (`finishedAt = now`) và chốt điểm mốc an toàn.
  - Tạo `src/components/MillionaireArena.tsx` (thang bậc điểm bên cạnh / gọn trên mobile, 3 nút quyền trợ giúp có trạng thái đã dùng, hộp gợi ý của Cô AI, âm thanh kịch tính).
- [x] **3.3. Kiểm chứng Giai đoạn 3**: Chạy subagent review chéo độc lập (đã xử lý toàn bộ 3 Critical, 4 Important, 5 Minor) + Unit Test + `npx tsc --noEmit` + `npx next build` đạt 0 lỗi.

---

### Giai đoạn 4 — Hoàn Thiện Trung Tâm Trò Chơi `/choi` & Tab Quản Trị `/quan-tri/game`
> *Mục tiêu: Kết nối toàn bộ 6 mẫu game thành trải nghiệm đồng nhất, gọn đẹp, dễ dùng nhất cho giáo viên và học sinh.*

- [x] **4.1. Nâng cấp Trang Trung tâm `/choi/page.tsx`**:
  - Giữ khung nhập **Mã PIN 6 số** nổi bật nhất trên cùng (tự động nhận diện mọi chế độ: Classic, Đấu tổ, Ghép đôi, Điền thơ, Triệu phú).
  - Thêm mục **"Tự ôn thi với Lật thẻ Flashcards"** bên dưới (liệt kê các `GameDeck` công khai lọc theo khối lớp 6–12, bấm vào học ngay không cần mã PIN).
- [x] **4.2. Tổ chức lại Trang Quản trị `/quan-tri/game/page.tsx`**:
  - Chia 3 tab rõ ràng bằng URL searchParams (`?tab=rooms | decks` + link sang `/quan-tri/game/vong-quay`):
    - **Phòng Đấu trường PIN**: mở phòng cho các chế độ PIN + danh sách phòng có gắn badge chế độ.
    - **Kho Bộ Thẻ & Điền Thơ**: sẵn sàng bảng `GameDeck` và khung quản lý cho Giai đoạn 2 & 3.
    - **Vòng quay gọi tên**: mở màn hình trình chiếu chọn học sinh theo lớp.
- [x] **4.3. Kiểm chứng tổng thể & Cập nhật tài liệu**:
  - Chạy subagent review chéo toàn diện responsive (360px → 1440px), RBAC & bảo mật.
  - Chạy `npx prisma generate`, `npx tsc --noEmit` và `npx next build` xác nhận **0 lỗi**.
  - Đánh dấu `[x]` hoàn thành Giai đoạn 1 & Giai đoạn 4 trong file plan này.

---

## 5. Rủi Ro, Dung Lượng & Cách Phòng Tránh

| Hạng mục / Rủi ro | Cách phòng tránh trong thiết kế |
| :--- | :--- |
| Dung lượng Supabase Free (500 MB) | Toàn bộ 6 game chỉ lưu văn bản JSON (~5–15 KB/bộ đề hoặc bộ thẻ); 1.000 bộ thẻ + hàng chục nghìn lượt chơi chỉ tốn < 5% dung lượng. |
| Học sinh bấm quyền **Hỏi cô AI** liên tục làm tốn quota Gemini | Khóa `lifelines.askAi` nguyên tử trong `GameParticipant.metaJson` → mỗi người chơi chỉ gọi được đúng **1 lần/phòng**, kèm cache gợi ý theo `(roomId, questionId)` hoặc giới hạn chặt trên phòng. |
| Học sinh soi Network lấy cặp thẻ đúng trong `MATCH_CARDS` | Server tách riêng mảng trái/phải với ID ngẫu nhiên độc lập, chỉ kiểm chứng khớp cặp ở server. |
| Đổi `GameRoom.quizId` sang nullable làm vỡ phòng `CLASSIC` cũ | Chỉ nới lỏng cột (`String?`), không xóa/đổi tên cột cũ; mọi API đều kiểm tra `room.mode` rõ ràng trước khi đọc `quiz` hoặc `deck`. |
| Mở phòng `MILLIONAIRE` bằng đề chỉ có 2–3 câu MCQ | Kiểm tra số câu MCQ hợp lệ tối thiểu (`>= 5` câu) trước khi tạo phòng và tự động co thang mốc tương ứng (`5 / 10 / 15` câu). |
