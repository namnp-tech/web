# Hệ thống cho thuê cửa hàng online

Người bán tự đăng ký một trang bán hàng; chủ hệ thống thu phí (chuyển khoản, ngoài hệ thống) rồi bấm kích hoạt.
Trang đặt hàng Cá Heo (thư mục `dat-hang`) không liên quan và không bị thay đổi.

## Các trang

| Trang | Dành cho |
|---|---|
| `index.html` | Trang giới thiệu, bảng giá |
| `dang-ky.html` | Người bán đăng ký mở cửa hàng |
| `quan-tri.html` | Người bán quản lý sản phẩm, đơn, tin nhắn, cấu hình, xem gói |
| `shop.html?s=<đường-dẫn>` | Trang bán hàng của từng cửa hàng (cho khách) |
| `chu.html` | Chủ hệ thống: duyệt, kích hoạt, gia hạn, khóa; đặt gói và giá; tài khoản nhận tiền |

## Cài đặt (làm 1 lần)

1. Mở `setup.sql`, thay `EMAIL_CUA_THAY` ở cuối file bằng email đăng nhập của chủ hệ thống (tài khoản phải có sẵn).
2. Supabase > SQL Editor > New query > dán toàn bộ > Run. Kết quả cuối cùng phải là dòng bắt đầu bằng `XONG`.
3. Mở `chu.html`, đăng nhập, vào **Gói dịch vụ** để thêm gói, vào **Thông tin hệ thống** để điền tài khoản nhận tiền.

Nếu Supabase đang bật "Confirm email", người bán phải bấm liên kết trong email trước khi đăng nhập.
Thêm `https://namnp-tech.github.io/web/cua-hang/quan-tri.html` vào Supabase > Authentication > URL Configuration > Redirect URLs
để liên kết xác nhận và liên kết đặt lại mật khẩu đưa người bán về đúng trang quản trị.

## Dữ liệu

Các bảng `mt_*` (cửa hàng, gói, khoản thu, sản phẩm, danh mục, mã giảm giá, đơn hàng, tin nhắn) và thư mục ảnh `mt-images`.
Mỗi người bán chỉ đọc/ghi được dữ liệu cửa hàng mình. Cửa hàng mở cho khách khi trạng thái "hoạt động" và còn hạn dùng.
Kích hoạt hoặc gia hạn cộng thêm số tháng vào hạn hiện tại (hoặc từ hôm nay nếu đã hết hạn) và ghi một khoản thu.
