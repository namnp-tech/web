# App Quản lý công việc — hướng dẫn cài đặt

Trang: https://namnp-tech.github.io/web/quan-ly-cong-viec/

Mã nguồn công khai nhưng **không có dữ liệu**. Dữ liệu (việc, lịch, thu chi) nằm trong Supabase của thầy,
chỉ đọc được sau khi đăng nhập đúng tài khoản của thầy.

## Bước 1. Tạo bảng
1. Vào Supabase, mở project (dùng project sẵn có hoặc tạo project mới miễn phí).
2. Mở **SQL Editor**, dán toàn bộ file `supabase.sql`, thay `EMAIL_CUA_THAY` (2 chỗ) bằng email đăng nhập của thầy, bấm **Run**.

## Bước 2. Tạo tài khoản đăng nhập
1. **Authentication > Users > Add user > Create new user**: nhập email ở bước 1 và mật khẩu thầy tự đặt (nên dài từ 12 ký tự). Tick **Auto Confirm User**.
2. Nếu project này chỉ dùng cho riêng thầy: **Authentication > Sign In / Providers**, tắt **Allow new users to sign up**.
   (Nếu dùng chung project với web bán sách thì để nguyên, vì khách cần đăng ký. Bảng của app vẫn chỉ cho email của thầy đọc.)
3. Copy **User UID** của tài khoản này (dùng ở bước 4).

## Bước 3. Điền cấu hình
Sửa file `config.js` trong thư mục này trên GitHub: dán **Project URL** và **anon public key**
(Project Settings > API), rồi Commit. Không dán service_role key vào đây.

## Bước 4. Đồng bộ lịch Google tự động
Lịch được đưa vào app bằng Apps Script chạy trong tài khoản Google của thầy (không nằm trên GitHub).
Em gửi riêng file `DongBoAppQuanLy.gs` cùng hướng dẫn.

## Bước 5. Chuyển dữ liệu từ bản trên Claude sang
Mở bản app trên Claude, bấm **Sao lưu** để lấy file. Mở trang GitHub, đăng nhập, bấm **Khôi phục** và chọn file đó.
