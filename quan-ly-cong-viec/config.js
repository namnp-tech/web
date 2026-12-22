// =============================================================
// CẤU HÌNH APP QUẢN LÝ CÔNG VIỆC — thầy chỉ cần sửa file này
// Lấy ở Supabase > Project Settings > API (Project URL và anon public key).
// anon key là khóa công khai, an toàn khi để ở đây vì bảng dữ liệu đã khóa bằng RLS.
// TUYỆT ĐỐI KHÔNG dán service_role key vào file này.
// =============================================================
window.QLCV_CONFIG = {
  SUPABASE_URL: "https://gfbofynqdvodnprcgehx.supabase.co",
  SUPABASE_ANON_KEY: ""   // thầy dán anon public key vào giữa hai dấu ngoặc kép
};
