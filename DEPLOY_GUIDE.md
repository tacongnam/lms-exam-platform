# Hướng dẫn Đóng gói & Deploy ScholarExam LMS Miễn phí 24/7

ScholarExam sử dụng **Next.js App Router** (có Server Components và API Routes `/api/...`) kết hợp với **Supabase Free** (PostgreSQL + Auth + Storage). Vì có API Routes và SSR, ứng dụng cần nền tảng hỗ trợ **Next.js SSR / Node.js** (không dùng static export thuần).

---

## Phương án 1 (Khuyên dùng): Vercel Hobby (Miễn phí 24/7, Tối ưu nhất cho Next.js)

1. Đẩy thư mục `lms-exam-platform` lên một repository **GitHub** (Public hoặc Private).
2. Truy cập [vercel.com](https://vercel.com), đăng nhập bằng GitHub → **Add New Project** → chọn repo.
3. Trong **Environment Variables**, thêm 3 biến từ Supabase Dashboard (`Project Settings → API`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Giữ nguyên Build Command `npm run build` → nhấn **Deploy**.
5. **Ưu điểm:** Hoạt động 24/7 không bị ngủ đông (no sleep), hỗ trợ đầy đủ API Routes, SSR, SSL miễn phí và tự động deploy mỗi khi `git push`.

---

## Phương án 2: Firebase App Hosting (Google Cloud / Blaze Free Tier)

> Lưu ý: **Firebase Hosting** cổ điển chỉ host file tĩnh (`out/`), không chạy được API Routes của Next.js. Để chạy Next.js App Router trên Firebase, hãy dùng **Firebase App Hosting**.

1. Cài Firebase CLI trên máy:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Đẩy code lên GitHub, vào **Firebase Console → Build → App Hosting → Get Started** (chọn gói Blaze — có hạn mức miễn phí hàng tháng rất rộng cho Cloud Run/CDN).
3. Kết nối GitHub repo và chọn thư mục gốc (`lms-exam-platform`).
4. Khai báo 3 biến môi trường (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) trong cấu hình **apphosting.yaml** hoặc Secret Manager trên Firebase Console:
   ```bash
   firebase apphosting:secrets:set SUPABASE_SERVICE_ROLE_KEY
   ```
5. Nhấn **Deploy** — Firebase App Hosting tự nhận diện Next.js, build và chạy 24/7.

---

## Phương án 3: Koyeb / Render (Docker hoặc Node Service miễn phí)

1. Tạo Web Service mới kết nối với GitHub repo.
2. Cấu hình:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm run start`
   - **Environment Variables:** Thêm 3 biến Supabase như trên.
3. Lưu ý: Gói Free của Render sẽ tạm ngủ sau 15 phút không có truy cập (mất ~20–30s để thức dậy ở request đầu); Koyeb/Vercel không bị độ trễ này.

---

## Kiểm tra trước khi Deploy

1. Chạy toàn bộ file migration trong `supabase/migrations/` (`0001` → `0009`) trên **Supabase SQL Editor**.
2. Kiểm tra build cục bộ:
   ```bash
   npm install
   npm run build
   npm run start
   ```
