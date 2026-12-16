// =============================================================
// CẤU HÌNH WEBSITE — thầy chỉ cần sửa file này
// =============================================================
window.SITE_CONFIG = {
  // Lấy ở Supabase > Project Settings > API. Để trống thì website chạy ở CHẾ ĐỘ THỬ (dữ liệu lưu trong trình duyệt).
  SUPABASE_URL: "https://gfbofynqdvodnprcgehx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdmYm9meW5xZHZvZG5wcmNnZWh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0NTIxMDUsImV4cCI6MjExMzAyODEwNX0.IriUSyJWjfhddu59-q3fjHgq0zBsiKFFd6ceCCb6aVI",

  // Tài khoản nhận chuyển khoản (dùng để tạo mã VietQR).
  // BANK_ID là mã ngân hàng theo VietQR, ví dụ: VCB, TCB, ACB, MB, BIDV, ICB (VietinBank), VPB, TPB...
  BANK_ID: "VCB",
  ACCOUNT_NO: "0071004551512",
  ACCOUNT_NAME: "NGUYEN PHUONG NAM",

  // Đăng nhập bằng Google: chỉ bật (true) sau khi đã bật Google trong Supabase > Authentication > Sign In / Providers.
  GOOGLE_LOGIN: false,

  // Liên hệ hỗ trợ khách hàng
  CONTACT_ZALO: "0919226505",            // ví dụ "0901234567"
  CONTACT_EMAIL: "namnp211083@gmail.com",           // ví dụ "email@gmail.com"

  // Giá hiển thị ở CHẾ ĐỘ THỬ. Khi dùng Supabase, giá lấy từ bảng chapters và settings.
  DEMO_CHAPTER_PRICE: 25000,
  DEMO_FULL_PRICE: 299000,
  // Ở chế độ thử, đăng nhập bằng email này để xem trang quản trị.
  DEMO_ADMIN_EMAIL: "admin@demo.vn"
};
