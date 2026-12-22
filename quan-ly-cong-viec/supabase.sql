-- =============================================================
-- Bảng dữ liệu cho app Quản lý công việc
-- Chạy file này một lần trong Supabase > SQL Editor.
-- Trước khi chạy: thay EMAIL_CUA_THAY (2 chỗ) bằng email tài khoản đăng nhập của thầy.
-- =============================================================
create table if not exists public.qlcv_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.qlcv_items enable row level security;

-- Chỉ đúng tài khoản của thầy đọc và ghi được dữ liệu của chính mình.
drop policy if exists "qlcv_chi_chu_so_huu" on public.qlcv_items;
create policy "qlcv_chi_chu_so_huu" on public.qlcv_items
  for all to authenticated
  using (user_id = auth.uid() and (auth.jwt() ->> 'email') = 'EMAIL_CUA_THAY')
  with check (user_id = auth.uid() and (auth.jwt() ->> 'email') = 'EMAIL_CUA_THAY');

-- Cho phép tài khoản đã đăng nhập và Apps Script (service_role) dùng bảng (RLS ở trên vẫn giới hạn đúng email).
grant select, insert, update, delete on public.qlcv_items to authenticated;
grant all on public.qlcv_items to service_role;
