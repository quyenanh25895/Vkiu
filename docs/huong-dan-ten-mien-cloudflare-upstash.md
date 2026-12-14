# Hướng dẫn kích hoạt Upstash Redis (0đ), Tên miền riêng & Cloudflare WAF

Hệ thống **Lớp Ngữ Văn Online** đã tích hợp sẵn lớp chịu tải (Distributed Rate Limit + 2-tier Cache) và SEO động (`robots.txt`, `sitemap.xml`). Tài liệu này hướng dẫn 3 bước cài đặt ngoài code khi bạn muốn nâng cấp lên quy mô lớp lớn hoặc gắn tên miền riêng.

---

## Phần 1: Kích hoạt Upstash Redis Free (0đ — tăng chịu tải 10x cho phòng Game)

> Hiện tại khi chưa điền 2 biến môi trường Upstash, website vẫn chạy bình thường bằng bộ nhớ RAM nội bộ (fallback tự động). Khi lớp đông 50–200 học sinh cùng lúc hoặc chạy nhiều instance Vercel, hãy bật Upstash Redis miễn phí (10.000 lệnh/ngày):

1. Truy cập [https://console.upstash.com](https://console.upstash.com) và đăng nhập bằng GitHub / Google.
2. Nhấn **Create Database**:
   - **Name**: `quizznv-cache`
   - **Region**: chọn **Singapore (`ap-southeast-1`)** (gần Việt Nam nhất).
   - **Plan**: **Free**.
3. Trong trang chi tiết Database, cuộn xuống mục **REST API** và sao chép 2 giá trị:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
4. Vào **Vercel Dashboard → Project `quizznv` → Settings → Environment Variables**, dán 2 biến trên (chọn Production & Preview) rồi nhấn **Redeploy**.

**Tác dụng ngay lập tức:**
- Chống spam đăng ký tư vấn, đổi mật khẩu, spam vào phòng PIN và spam nút trợ giúp đồng bộ trên toàn bộ serverless instances.
- Bảng xếp hạng phòng Game (`GET /api/game/[pin]`) được cache 3 giây trên Redis, giảm ~85% số truy vấn vào Supabase PostgreSQL khi 100 học sinh cùng chơi.
- Gợi ý **Hỏi cô AI** trong chế độ *Ai là Triệu phú* được cache 1 giờ theo `(roomId, questionId)` — cả lớp 40 em chỉ tốn tối đa 1 lượt gọi Gemini API cho mỗi câu hỏi!

---

## Phần 2: Mua & Trỏ Tên Miền Riêng (Custom Domain)

1. Mua tên miền (gợi ý `.vn`, `.edu.vn`, hoặc `.com` tại iNET, MatBao, TinoHost hoặc Cloudflare Registrar).
2. Vào **Vercel Dashboard → Project → Settings → Domains → Add**: nhập tên miền (ví dụ `nguvancoanh.vn` và `www.nguvancoanh.vn`).
3. Vercel sẽ hiển thị 2 bản ghi DNS chuẩn:
   - Bản ghi `A` cho `@`: `76.76.21.21`
   - Bản ghi `CNAME` cho `www`: `cname.vercel-dns.com`
4. Cập nhật 2 biến môi trường quan trọng trên Vercel rồi **Redeploy**:
   - `NEXT_PUBLIC_SITE_URL=https://ten-mien-cua-ban.vn`
   - `AUTH_URL=https://ten-mien-cua-ban.vn`
5. Tự động đồng bộ SEO: `https://ten-mien-cua-ban.vn/robots.txt` và `https://ten-mien-cua-ban.vn/sitemap.xml` sẽ tự dùng tên miền mới mà không cần sửa code.

---

## Phần 3: Bật Cloudflare DNS & WAF Miễn Phí (Chống DDoS & Bot)

1. Tạo tài khoản miễn phí tại [https://dash.cloudflare.com](https://dash.cloudflare.com) → **Add a site** → nhập tên miền của bạn → chọn gói **Free**.
2. Cloudflare sẽ quét bản ghi DNS hiện có và cung cấp 2 **Nameserver** (`*.ns.cloudflare.com`).
3. Vào trang quản trị nhà cung cấp tên miền, thay Nameserver sang 2 địa chỉ của Cloudflare.
4. Trong mục **SSL/TLS → Overview** trên Cloudflare, chọn chế độ **Full (strict)** để tránh lỗi redirect loop với Vercel.
5. Trong mục **Security → Settings**, bật **Bot Fight Mode** (miễn phí).
6. Khi đã bật Cloudflare Proxy (đám mây màu cam) trỏ về Vercel, thêm biến môi trường `TRUST_CLOUDFLARE_PROXY=true` trên Vercel để hệ thống rate-limit (`src/lib/rate-limit.ts`) ưu tiên đọc header `cf-connecting-ip` an toàn (mặc định tắt để tránh giả mạo header khi chưa qua Cloudflare).

---

## Ghi chú khi mở rộng Thương mại hóa (Giai đoạn 3B về sau)

- **Thanh toán tự động (PayOS / SePay / VNPay)**: Cần đăng ký tài khoản doanh nghiệp/Hộ kinh doanh (HKD) hợp pháp và tích hợp webhook xác thực chữ ký HMAC vào bảng đơn hàng.
- **Pháp lý Website**: Khi bán khóa học trực tuyến có thu phí, cần hoàn tất thông báo/đăng ký website TMĐT tại Cổng thông tin Bộ Công Thương (`online.gov.vn`) và gắn logo xanh "Đã thông báo Bộ Công Thương" ở Footer.
