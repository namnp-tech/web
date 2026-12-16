# Website bán sách "Quản trị nhà chung cư từ thực tiễn Akari City"

Website một trang, chạy trên GitHub Pages. Tài khoản khách, đơn hàng, quyền đọc và file các chương lưu trên Supabase (gói miễn phí).

- Khách xem mục lục và đọc thử vài trang đầu mỗi chương. Phần Mở đầu, Lời bạt và Tài liệu tham khảo đọc miễn phí toàn bộ.
- Khách tạo tài khoản, đặt mua từng chương hoặc trọn bộ, rồi chuyển khoản bằng mã VietQR có sẵn số tiền và mã đơn.
- Thầy vào trang **Quản trị**, đối chiếu sao kê, bấm **Đã nhận tiền**. Khách được đọc ngay các chương đã mua. Bản đọc có in mờ email của người mua lên trang.
- Thầy cũng cấp quyền trực tiếp được cho một email (tặng sách) và thu hồi quyền khi cần.

Khi chưa điền thông tin Supabase vào `config.js`, website chạy ở **chế độ thử**: mọi dữ liệu chỉ lưu trong trình duyệt. Đăng nhập bằng `admin@demo.vn` (mật khẩu bất kỳ, lần đầu sẽ được tạo) để xem trang quản trị.

## Cấu trúc thư mục

| Tệp | Nội dung |
| --- | --- |
| `index.html` | Toàn bộ website |
| `config.js` | Cấu hình: Supabase, tài khoản ngân hàng, liên hệ |
| `chapters.json` | Danh mục 53 phần của sách (dùng ở chế độ thử) |
| `preview/*.pdf` | Bản đọc thử, công khai |
| `bia.jpg` | Ảnh bìa |
| `supabase/schema.sql` | Tạo bảng, hàm và quy tắc bảo mật |
| `supabase/seed.sql` | Danh mục chương và giá |

**File toàn văn từng chương không nằm trong GitHub** (ai cũng tải được nếu để ở đây). Thầy tải chúng lên kho riêng của Supabase ở bước 3.

## Cài đặt (khoảng 20 phút, làm một lần)

**Bước 1. Tạo dự án Supabase.** Vào supabase.com, đăng ký bằng tài khoản GitHub, bấm *New project*, đặt tên `sach-akari`, chọn khu vực Singapore.

**Bước 2. Tạo cơ sở dữ liệu.** Trong dự án, mở *SQL Editor* → *New query*, dán toàn bộ nội dung `supabase/schema.sql`, bấm *Run*. Làm tiếp như vậy với `supabase/seed.sql`.

**Bước 3. Tải file các chương lên.** Mở *Storage* → bucket `chapters` (đã được tạo ở bước 2) → *Upload files*, kéo thả toàn bộ file trong thư mục `full` (từ `chuong-01.pdf` đến `chuong-49.pdf` và `phu-luc.pdf`). Giữ nguyên tên file. Bucket này phải để chế độ riêng tư (không bật *Public*).

**Bước 4. Cấu hình đăng nhập.** Vào *Authentication* → *URL Configuration*, điền *Site URL* là địa chỉ website (ví dụ `https://namnp-tech.github.io/web/sach-akari/`) và thêm địa chỉ này vào *Redirect URLs*.

**Bước 5. Điền `config.js`.** Vào *Project Settings* → *API*, chép *Project URL* vào `SUPABASE_URL` và khóa *anon public* vào `SUPABASE_ANON_KEY`. Khóa *anon* được phép công khai; **tuyệt đối không dán khóa `service_role`** vào website. Điền thêm mã ngân hàng (`BANK_ID`, ví dụ VCB, TCB, MB, ACB, BIDV, ICB), số tài khoản, tên chủ tài khoản (không dấu, viết hoa) và Zalo hoặc email hỗ trợ.

**Bước 6. Bật GitHub Pages.** Trong repo `namnp-tech/web` → *Settings* → *Pages* → *Source: Deploy from a branch* → nhánh `main`, thư mục `/ (root)`. Website sẽ ở `https://namnp-tech.github.io/web/sach-akari/`. Nếu repo đang dùng Pages theo cách khác (Vite), có thể tách thư mục này sang một repo riêng để chạy độc lập.

**Bước 7. Tạo tài khoản quản trị.** Mở website, tạo tài khoản bằng email của thầy, xác nhận email. Sau đó vào *SQL Editor* chạy:

```sql
update public.profiles set is_admin = true where email = 'email-cua-thay@gmail.com';
```

Tải lại trang, mục **Quản trị** sẽ hiện trên thanh menu.

## Vận hành hằng ngày

1. Khi có khách chuyển khoản, mở trang **Quản trị** → mục *Đơn chờ xác nhận thanh toán*.
2. Đối chiếu với sao kê: đúng mã đơn (ví dụ `AKARI 482913`) và đúng số tiền → bấm **Đã nhận tiền**. Khách không chuyển thì bấm **Hủy**.
3. Tặng sách hoặc khách trả tiền mặt: dùng mục *Cấp quyền đọc trực tiếp* (người nhận phải tạo tài khoản trước).

## Đổi giá

Trong *SQL Editor*:

```sql
-- Giá trọn bộ
update public.settings set value = '299000' where key = 'full_price';
-- Giá mọi chương
update public.chapters set price = 25000 where not free;
-- Giá riêng một phần
update public.chapters set price = 49000 where id = 'phu-luc';
```

## Giới hạn cần biết

- Thanh toán đang xác nhận bằng tay. Muốn khách trả xong được mở ngay, cần tài khoản doanh nghiệp với cổng thanh toán (VNPay, MoMo, PayOS…) và thêm một hàm máy chủ nhận thông báo thanh toán.
- Không có cách nào chặn tuyệt đối việc chụp màn hình. Website làm khó việc sao chép: không có nút tải về, link file chỉ sống 10 phút, chặn in và chuột phải, in mờ email người mua lên từng trang để truy được nguồn nếu bị phát tán.
- Gói miễn phí của Supabase tạm dừng dự án nếu không có truy cập trong 7 ngày; khi đó chỉ cần vào bảng điều khiển bấm *Restore*.
