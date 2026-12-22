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
-- Tài khoản chỉ xem: người trong bảng này đọc được dữ liệu của chủ, không ghi được.
create table if not exists public.qlcv_viewers (
  viewer_id uuid primary key references auth.users(id) on delete cascade,
  owner_id  uuid not null references auth.users(id) on delete cascade,
  ghi_chu   text,
  created_at timestamptz default now()
);
alter table public.qlcv_viewers enable row level security;
drop policy if exists "qlcv_viewers_doc" on public.qlcv_viewers;
create policy "qlcv_viewers_doc" on public.qlcv_viewers for select to authenticated
  using (viewer_id = auth.uid() or owner_id = auth.uid());
grant select on public.qlcv_viewers to authenticated;
grant all on public.qlcv_viewers to service_role;
drop policy if exists "qlcv_nguoi_xem_chi_doc" on public.qlcv_items;
create policy "qlcv_nguoi_xem_chi_doc" on public.qlcv_items for select to authenticated
  using (exists (select 1 from public.qlcv_viewers v where v.viewer_id = auth.uid() and v.owner_id = qlcv_items.user_id));
