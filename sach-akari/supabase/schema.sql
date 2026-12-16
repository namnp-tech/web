-- =============================================================
-- Cơ sở dữ liệu cho website bán sách "Quản trị nhà chung cư từ thực tiễn Akari City"
-- Chạy toàn bộ file này một lần trong Supabase > SQL Editor, sau đó chạy seed.sql.
-- =============================================================

-- 1. Bảng chương sách (ai cũng xem được danh mục)
create table if not exists public.chapters (
  id text primary key,            -- trùng tên file PDF, ví dụ chuong-01
  sort int not null,
  no int,
  title text not null,
  pages int not null,
  preview_pages int not null,
  free boolean not null default false,
  price int not null default 25000
);

-- 2. Cài đặt chung (giá trọn bộ)
create table if not exists public.settings (
  key text primary key,
  value text not null
);
insert into public.settings (key, value) values ('full_price', '299000')
on conflict (key) do nothing;

-- 3. Hồ sơ người dùng (tự tạo khi đăng ký)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          coalesce(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- 4. Đơn hàng
create table if not exists public.orders (
  id bigserial primary key,
  code text unique not null,      -- nội dung chuyển khoản, ví dụ AKARI 482913
  user_id uuid not null references auth.users (id) on delete cascade,
  items text[] not null default '{}',
  is_full boolean not null default false,
  amount int not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- 5. Quyền đọc: mỗi dòng là một chương; chapter_id = 'ALL' nghĩa là trọn bộ
create table if not exists public.entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  chapter_id text not null,
  order_id bigint references public.orders (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, chapter_id)
);

-- 6. Hàm kiểm tra
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.has_access(p_chapter text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.entitlements
    where user_id = auth.uid() and (chapter_id = p_chapter or chapter_id = 'ALL')
  ) or exists (select 1 from public.chapters where id = p_chapter and free);
$$;

-- 7. Tạo đơn: giá được tính ở máy chủ, khách không sửa được
create or replace function public.create_order(p_items text[], p_full boolean)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_amount int;
  v_items text[];
  v_code text;
  v_row public.orders;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập'; end if;
  if p_full then
    select value::int into v_amount from public.settings where key = 'full_price';
    v_items := '{}';
  else
    select coalesce(array_agg(id order by sort), '{}'), coalesce(sum(price), 0)
      into v_items, v_amount
      from public.chapters
     where id = any(p_items) and not free
       and not public.has_access(id);
    if array_length(v_items, 1) is null then raise exception 'Giỏ hàng trống hoặc bạn đã có các chương này'; end if;
  end if;
  loop
    v_code := 'AKARI ' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;
  insert into public.orders (code, user_id, items, is_full, amount)
  values (v_code, auth.uid(), v_items, p_full, v_amount)
  returning * into v_row;
  return v_row;
end $$;

-- 8. Quản trị: xác nhận đã nhận tiền -> cấp quyền
create or replace function public.confirm_order(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'Không tìm thấy đơn'; end if;
  update public.orders set status = 'paid', paid_at = now() where id = p_order;
  if o.is_full then
    insert into public.entitlements (user_id, chapter_id, order_id)
    values (o.user_id, 'ALL', o.id) on conflict do nothing;
  else
    insert into public.entitlements (user_id, chapter_id, order_id)
    select o.user_id, unnest(o.items), o.id on conflict do nothing;
  end if;
end $$;

create or replace function public.cancel_order(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  update public.orders set status = 'cancelled' where id = p_order and status = 'pending';
end $$;

-- 9. Quản trị: cấp quyền trực tiếp cho một email (ví dụ tặng sách)
create or replace function public.grant_access(p_email text, p_chapters text[])
returns int language plpgsql security definer set search_path = public as $$
declare v_uid uuid; n int;
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  select id into v_uid from public.profiles where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'Email này chưa đăng ký tài khoản trên website'; end if;
  insert into public.entitlements (user_id, chapter_id)
  select v_uid, unnest(p_chapters) on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.revoke_access(p_user uuid, p_chapter text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  delete from public.entitlements where user_id = p_user and chapter_id = p_chapter;
end $$;

-- 10. Bảo mật theo dòng (RLS)
alter table public.chapters enable row level security;
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.entitlements enable row level security;

drop policy if exists chapters_read on public.chapters;
create policy chapters_read on public.chapters for select using (true);

drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists entitlements_read on public.entitlements;
create policy entitlements_read on public.entitlements for select using (user_id = auth.uid() or public.is_admin());
-- Không có policy insert/update/delete: mọi thay đổi đi qua các hàm ở trên.

grant usage on schema public to anon, authenticated;
grant select on public.chapters, public.settings to anon, authenticated;
grant select on public.profiles, public.orders, public.entitlements to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.has_access(text) to anon, authenticated;
grant execute on function public.create_order(text[], boolean) to authenticated;
grant execute on function public.confirm_order(bigint) to authenticated;
grant execute on function public.cancel_order(bigint) to authenticated;
grant execute on function public.grant_access(text, text[]) to authenticated;
grant execute on function public.revoke_access(uuid, text) to authenticated;

-- 11. Kho file chương (riêng tư). Tên file phải là <id chương>.pdf, ví dụ chuong-01.pdf
insert into storage.buckets (id, name, public) values ('chapters', 'chapters', false)
on conflict (id) do nothing;

drop policy if exists chapters_files_read on storage.objects;
create policy chapters_files_read on storage.objects for select to authenticated
using (bucket_id = 'chapters' and public.has_access(split_part(name, '.', 1)));

-- 12. Sau khi thầy đăng ký tài khoản trên website, chạy dòng dưới (thay email) để thành quản trị viên:
-- update public.profiles set is_admin = true where email = 'email-cua-thay@gmail.com';
