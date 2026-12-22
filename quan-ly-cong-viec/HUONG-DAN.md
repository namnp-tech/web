# App Quản lý công việc — hướng dẫn cài đặt

Trang: https://namnp-tech.github.io/web/quan-ly-cong-viec/

Mã nguồn công khai nhưng **không có dữ liệu**. Dữ liệu (việc, lịch, thu chi) nằm trong Supabase
(project "namnp@ueh.edu.vn's Project", bảng `qlcv_items`), chỉ tài khoản namnp@ueh.edu.vn đọc và ghi được.

## Đã cài sẵn
- Bảng `qlcv_items` và quy tắc bảo vệ (chạy `supabase.sql` với email namnp@ueh.edu.vn).
- Cho phép đăng nhập Google quay về trang này (Authentication > URL Configuration).
- `config.js` đã có Project URL.

## Thầy còn làm
1. **Dán anon key:** trên GitHub chọn nhánh **gh-pages** (trang web chạy từ nhánh này), mở `quan-ly-cong-viec/config.js` (bút chì Edit), dán anon public key
   (Supabase > Project Settings > API Keys) vào `SUPABASE_ANON_KEY`, bấm Commit changes.
   Không dán service_role key vào file này.
2. **Đăng nhập:** mở trang, bấm "Đăng nhập bằng Google" với namnp@ueh.edu.vn, hoặc dùng email và mật khẩu của tài khoản đó.
3. **Đồng bộ lịch tự động:** trong project Apps Script, thêm Script property `QLCV_SERVICE_KEY`
   (service_role key), rồi chạy hàm `caiDatDongBoApp` một lần và cho phép quyền. Từ đó mỗi giờ lịch 3 tháng tới tự vào app.
4. **Chuyển dữ liệu:** ở bản app trên Claude bấm Sao lưu, sang trang này bấm Khôi phục và chọn file đó.
