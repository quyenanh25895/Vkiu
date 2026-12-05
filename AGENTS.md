# Project Architecture & Constraints

## Tech Stack (Bắt buộc tuân thủ)

- Framework: Next.js (App Router) + TypeScript + Tailwind CSS.
- Database: PostgreSQL (Supabase / Neon) kết hợp Prisma ORM (`DATABASE_URL` + `DIRECT_URL`; không dùng MongoDB hay SQLite).
- Authentication: Auth.js (NextAuth) lưu session/user trực tiếp trong PostgreSQL.
- File Storage: Lưu trữ giáo án, PDF, Word trên Google Drive cá nhân (5TB) thông qua lưu URL/File ID vào database; video bài giảng nhúng từ YouTube Unlisted. Tuyệt đối không lưu file upload vào thư mục `public/` của Next.js.

## Role & Access Control (RBAC)

Hệ thống chỉ có 3 vai trò: `GUEST` (chưa đăng nhập), `STUDENT` (học sinh được giáo viên cấp tài khoản), và `TEACHER` (quản trị viên duy nhất).

- Không tạo trang đăng ký tài khoản công khai (`/register` hoặc `/signup`) cho người lạ tự tạo nick.
- Mọi Server Action và API Route thuộc `/lop-hoc/*` và `/quan-tri/*` bắt buộc kiểm tra session và role ở phía server trước khi trả dữ liệu.

## Coding Standards

- Sử dụng Zod để validate toàn bộ dữ liệu đầu vào từ form và Server Actions.
- Tách biệt rõ Server Components (fetch dữ liệu) và Client Components (làm bài trắc nghiệm đếm ngược, tương tác UI).
- Không tự ý thay đổi cấu trúc thư mục hoặc cài thêm UI library nặng nếu Tailwind CSS đã giải quyết được.

## Tự động quét & kích hoạt Skills (Auto Skill Router)

Người dùng không cần nhớ tên skill để gọi thủ công. Với mỗi yêu cầu (trừ câu hỏi ngắn đơn giản hoặc lệnh git thuần túy), agent **BẮT BUỘC** thực hiện quy trình sau trước khi bắt đầu:

1. **Tự quét & chọn lọc**: Đối chiếu yêu cầu của người dùng với bảng định tuyến bên dưới và toàn bộ danh sách `<skills>` hiện có trong `.agents/skills/` (bao gồm cả các skill mới cài thêm sau này) để chọn **1–3 skill liên quan nhất** (không nạp tràn lan gây tốn ngữ cảnh).
2. **Đọc `SKILL.md` trước khi làm**: Chủ động đọc hướng dẫn của các skill được chọn và áp dụng đúng quy trình của chúng.
3. **Báo ngắn 1 dòng**: Khi phản hồi, ghi chú gọn 1 dòng những skill đã tự động kích hoạt (ví dụ: `⚡ Tự động kích hoạt skill: ui-ux-pro-max, tailwind-patterns`).

### Bảng định tuyến nhanh các Workspace Skills

| Loại yêu cầu / Tình huống | Skill tự động ưu tiên kích hoạt |
| :--- | :--- |
| Lên ý tưởng tính năng mới, kiến trúc còn mở | `brainstorming` |
| Lập kế hoạch triển khai nhiều bước / checklist | `concise-planning` |
| Nhiệm vụ lớn gồm nhiều phần độc lập / cần review chéo | `subagent-driven-development` |
| Hỏi về cấu trúc codebase, quan hệ file/module (`graphify-out/`) | `graphify` |
| Thiết kế, nâng cấp giao diện, màu sắc, font, bố cục, UX | `ui-ux-pro-max` + `tailwind-patterns` |
| Tối ưu component React, hooks, state, hiệu năng UI | `react-patterns` |
| Routing, Server/Client Components, data fetching Next.js | `nextjs-best-practices` |
| Tạo trang mới, API mới, kiểm tra phân quyền 3 vai trò | `rbac-route-guard` + `api-security-best-practices` |
| Phòng thi, đếm ngược, nộp bài, chấm điểm, lời giải | `quiz-engine-builder` |
| Nhập hàng loạt câu hỏi, parser Word/PDF/AI, LaTeX | `bulk-question-importer` |
| Quản lý link Google Drive, xem trước/tải PDF & giáo án | `gdrive-material-manager` |
| Gặp lỗi, bug, crash, hành vi bất thường cần điều tra | `systematic-debugging` |
| Viết/sửa/refactor code theo hướng gọn nhẹ, không thừa thãi | `ponytail` (luôn ưu tiên tinh thần tinh gọn) |
| Người dùng nhờ review code / PR / commit | `ponytail-review` |
| Xong tính năng lớn, chuẩn bị merge/push cần kiểm tra chéo | `requesting-code-review` (và `receiving-code-review` khi xử lý góp ý) |
| Kiểm tra SEO, metadata, indexation | `seo-audit` |
| Triển khai Vercel, env production, tối ưu build | `vercel-deployment` |
| **Trước khi báo hoàn thành mọi thay đổi code** | `verification-before-completion` (kết hợp `lint-and-validate` khi cần) |

## Quy tắc BẮT BUỘC lưu Plan lớn trước khi triển khai

Với mọi kế hoạch tính năng mới hoặc thay đổi quy mô lớn (sửa từ **3 file code trở lên**, thêm bảng DB, hoặc triển khai tính năng nhiều bước), agent **BẮT BUỘC** thực hiện đúng trình tự sau trước khi viết code:

1. **Lưu file plan vào dự án**: Lưu đầy đủ kế hoạch vào thư mục `docs/plans/` và **đặt tên file theo tên chức năng** dạng `docs/plans/plan-<ten-chuc-nang>.md` (ví dụ: `docs/plans/plan-dau-truong-trac-nghiem-quiz-game.md`).
2. **Xác nhận rồi mới triển khai**: Chỉ bắt đầu viết code sau khi file plan đã được lưu trong `docs/plans/` (và được người dùng duyệt nếu đang ở bước lập kế hoạch).
3. **Cập nhật trạng thái sau khi xong**: Khi hoàn thành triển khai, đánh dấu `[x]` các bước đã xong và cập nhật trạng thái trong file plan tương ứng.

## Quy tắc BẮT BUỘC Review chéo bằng Subagent

Trước khi báo hoàn thành, agent **BẮT BUỘC** gọi một subagent độc lập (`research`, ngữ cảnh sạch — chỉ truyền mục tiêu yêu cầu và `git diff` / danh sách file thay đổi) để kiểm tra chéo theo tiêu chí của `requesting-code-review` + `ponytail-review` nếu thay đổi thỏa **ít nhất 1** điều kiện sau:

1. **Thay đổi quy mô lớn**: Sửa từ **3 file code trở lên** trong cùng một nhiệm vụ, hoặc thay đổi lớn (**> 100 dòng code** / triển khai tính năng mới).
2. **Chạm vào các file trọng yếu của dự án**:
   - **Database & Schema**: `prisma/**`.
   - **Xác thực & Phân quyền (RBAC)**: `src/auth.ts`, `src/middleware.ts`, `src/lib/auth-guard.ts`.
   - **API & Server Actions**: `src/app/api/**`, `src/app/**/actions.ts`.
   - **Phòng thi, Chấm điểm & Nộp PDF lên Drive**: `src/components/QuizRunner.tsx`, `src/lib/submission-pdf.ts`, `src/lib/gdrive.ts`, `google-apps-script/**`.
   - **Parser nhập đề (AI / Word / PDF)**: `src/lib/gemini.ts` và các route/component nhập câu hỏi hàng loạt.

**Yêu cầu xử lý kết quả review chéo:**
- Subagent phải soi kỹ: đúng yêu cầu, bảo mật RBAC (không lộ đáp án khi đang làm bài, không hở quyền `/lop-hoc/*` hay `/quan-tri/*`), an toàn dữ liệu PostgreSQL (Supabase / Neon), edge cases và code dư thừa.
- Bắt buộc sửa triệt để mọi vấn đề mức **Critical** và **Important** trước khi chạy `tsc --noEmit` / `npm run build` và báo hoàn thành.
- Trong câu trả lời cuối, ghi gọn 1 dòng kết quả review chéo (ví dụ: `🔍 Subagent review chéo: Đạt — đã xử lý X góp ý`).
- *Ngoại lệ*: Sửa nhỏ 1–2 file thuần giao diện (font, màu sắc, text, CSS) hoặc chỉnh file Markdown không cần gọi subagent để giữ tốc độ nhanh.
