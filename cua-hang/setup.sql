-- ============================================================================
-- HỆ THỐNG CHO THUÊ CỬA HÀNG ONLINE (thư mục cua-hang)
-- Chạy trong Supabase > SQL Editor > New query > dán toàn bộ > Run.
-- Chạy lại nhiều lần cũng không sao. KHÔNG đụng tới các bảng shop_* của cửa hàng Cá Heo.
--
-- TRƯỚC KHI CHẠY: thay EMAIL_CUA_THAY ở cuối file bằng email thầy dùng để đăng nhập
-- trang quản trị Cá Heo (tài khoản đó trở thành "chủ hệ thống").
-- ============================================================================

-- 0. Kiểm tra an toàn: mọi website của thầy dùng chung tài khoản đăng nhập.
--    Nếu trang quản trị Cá Heo cho BẤT KỲ tài khoản nào vào được, người bán mới sẽ vào nhầm.
--    Khi đó lệnh dừng ở đây và không tạo gì cả.
do $$
declare v boolean;
begin
  if to_regprocedure('public.shop_is_admin()') is null then return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid()::text, 'role', 'authenticated',
    'email', 'kiem-tra-nguoi-ban@example.invalid')::text, true);
  begin
    execute 'select public.shop_is_admin()' into v;
  exception when others then v := false;
  end;
  perform set_config('request.jwt.claims', '', true);
  if coalesce(v, false) then
    raise exception 'DỪNG LẠI: trang quản trị Cá Heo đang cho mọi tài khoản đăng nhập làm quản trị. Thầy gửi em thông báo này để em sửa trước, rồi mới chạy lại.';
  end if;
end $$;

-- 1. Bảng của hệ thống ---------------------------------------------------------
create table if not exists public.mt_admins (
  user_id uuid primary key references auth.users on delete cascade,
  created timestamptz not null default now()
);

create table if not exists public.mt_platform (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);
insert into public.mt_platform (id, data) values (1, jsonb_build_object(
  'name', '', 'intro', '', 'phone', '', 'zalo', '', 'email', '',
  'bank_name', '', 'bank_account', '', 'bank_owner', '', 'pay_note', ''))
on conflict (id) do nothing;

create table if not exists public.mt_plans (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  price bigint not null default 0 check (price >= 0),
  months int not null default 1 check (months between 1 and 60),
  max_products int not null default 0 check (max_products >= 0),
  note text not null default '' check (char_length(note) <= 1000),
  active boolean not null default true,
  position int not null default 0,
  created timestamptz not null default now()
);

create table if not exists public.mt_stores (
  id bigint generated always as identity primary key,
  owner uuid not null unique references auth.users on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  status text not null default 'pending' check (status in ('pending', 'active', 'locked')),
  plan_id bigint references public.mt_plans on delete set null,
  paid_until date,
  email text not null default '',
  contact_phone text not null default '',
  owner_note text not null default '',
  settings jsonb not null default '{}',
  created timestamptz not null default now()
);

create table if not exists public.mt_payments (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.mt_stores on delete cascade,
  plan_name text not null default '',
  months int not null,
  amount bigint not null default 0,
  note text not null default '',
  paid_until date,
  created timestamptz not null default now()
);

-- 2. Hàm nhận diện ---------------------------------------------------------------
create or replace function public.mt_my_store() returns bigint
language sql stable security definer set search_path = public as $$
  select id from mt_stores where owner = auth.uid()
$$;

create or replace function public.mt_is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mt_admins where user_id = auth.uid())
$$;

create or replace function public.mt_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

create or replace function public.mt_active(s public.mt_stores) returns boolean
language sql stable as $$ select s.status = 'active' and s.paid_until is not null and s.paid_until >= public.mt_today() $$;

-- 3. Bảng dữ liệu của từng cửa hàng ---------------------------------------------------
create table if not exists public.mt_categories (
  id bigint generated always as identity primary key,
  store_id bigint not null default public.mt_my_store() references public.mt_stores on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  visible boolean not null default true,
  pinned boolean not null default false,
  position int not null default 0
);
create index if not exists mt_categories_store_idx on public.mt_categories (store_id);

create table if not exists public.mt_products (
  id bigint generated always as identity primary key,
  store_id bigint not null default public.mt_my_store() references public.mt_stores on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  sku text not null default '' check (char_length(sku) <= 60),
  description text not null default '' check (char_length(description) <= 5000),
  images text[] not null default '{}' check (cardinality(images) <= 12),
  variants jsonb not null default '[{"name":"Mặc định","price":0}]',
  categories bigint[] not null default '{}',
  visible boolean not null default true,
  available boolean not null default true,
  created timestamptz not null default now()
);
create index if not exists mt_products_store_idx on public.mt_products (store_id);

create table if not exists public.mt_coupons (
  id bigint generated always as identity primary key,
  store_id bigint not null default public.mt_my_store() references public.mt_stores on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{1,40}$'),
  kind text not null default 'percent' check (kind in ('percent', 'amount')),
  value bigint not null check (value > 0),
  min_total bigint not null default 0 check (min_total >= 0),
  max_uses int not null default 0 check (max_uses >= 0),
  used int not null default 0,
  active boolean not null default true,
  unique (store_id, code),
  check (kind = 'amount' or value <= 100)
);

create table if not exists public.mt_orders (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.mt_stores on delete cascade,
  code text not null unique,
  name text not null,
  phone text not null,
  method text not null check (method in ('delivery', 'pickup')),
  address text not null default '',
  items jsonb not null,
  subtotal bigint not null,
  discount bigint not null default 0,
  coupon text not null default '',
  ship_name text not null default '',
  ship_fee bigint not null default 0,
  total bigint not null,
  payment text not null check (payment in ('cod', 'transfer')),
  paid boolean not null default false,
  status text not null default 'new' check (status in ('new', 'confirmed', 'shipping', 'done', 'cancelled')),
  note text not null default '',
  admin_note text not null default '',
  created timestamptz not null default now()
);
create index if not exists mt_orders_store_idx on public.mt_orders (store_id, id desc);

create table if not exists public.mt_messages (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.mt_stores on delete cascade,
  visitor uuid not null,
  sender text not null check (sender in ('customer', 'shop')),
  name text not null default '',
  phone text not null default '',
  body text not null check (char_length(body) between 1 and 1000),
  seen boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists mt_messages_store_idx on public.mt_messages (store_id, visitor, id);

-- 4. Quyền đọc/ghi: mỗi người bán chỉ thấy dữ liệu cửa hàng mình -------------------------
alter table public.mt_admins enable row level security;
alter table public.mt_platform enable row level security;
alter table public.mt_plans enable row level security;
alter table public.mt_stores enable row level security;
alter table public.mt_payments enable row level security;
alter table public.mt_categories enable row level security;
alter table public.mt_products enable row level security;
alter table public.mt_coupons enable row level security;
alter table public.mt_orders enable row level security;
alter table public.mt_messages enable row level security;

revoke all on public.mt_admins, public.mt_platform, public.mt_plans, public.mt_stores, public.mt_payments,
  public.mt_categories, public.mt_products, public.mt_coupons, public.mt_orders, public.mt_messages from anon, authenticated;

grant select on public.mt_plans to anon, authenticated;
grant insert, update, delete on public.mt_plans to authenticated;
drop policy if exists mt_plans_read on public.mt_plans;
create policy mt_plans_read on public.mt_plans for select using (active or (select public.mt_is_platform_admin()));
drop policy if exists mt_plans_write on public.mt_plans;
create policy mt_plans_write on public.mt_plans for all to authenticated
  using ((select public.mt_is_platform_admin())) with check ((select public.mt_is_platform_admin()));

grant select, insert, update, delete on public.mt_categories, public.mt_products, public.mt_coupons to authenticated;
grant select on public.mt_orders to authenticated;
do $$ declare t text; begin
  foreach t in array array['mt_categories', 'mt_products', 'mt_coupons'] loop
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated using (store_id = (select public.mt_my_store())) with check (store_id = (select public.mt_my_store()))', t || '_own', t);
  end loop;
end $$;
drop policy if exists mt_orders_own on public.mt_orders;
create policy mt_orders_own on public.mt_orders for select to authenticated using (store_id = (select public.mt_my_store()));

-- Kiểm tra dữ liệu sản phẩm và danh mục trước khi lưu
create or replace function public.mt_products_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; n int; v jsonb;
begin
  if tg_op = 'UPDATE' then new.store_id := old.store_id; new.created := old.created; end if;
  if jsonb_typeof(new.variants) <> 'array' or jsonb_array_length(new.variants) not between 1 and 30 then
    raise exception using errcode = 'P0001', message = 'Sản phẩm cần từ 1 đến 30 phiên bản';
  end if;
  for v in select * from jsonb_array_elements(new.variants) loop
    if jsonb_typeof(v->'price') <> 'number' or (v->>'price')::numeric < 0 or (v->>'price')::numeric <> floor((v->>'price')::numeric)
       or jsonb_typeof(v->'name') <> 'string' or char_length(v->>'name') > 80 then
      raise exception using errcode = 'P0001', message = 'Giá bán phải là số nguyên, tên phiên bản tối đa 80 ký tự';
    end if;
  end loop;
  new.variants := (select jsonb_agg(jsonb_build_object('name', coalesce(nullif(btrim(x->>'name'), ''), 'Mặc định'), 'price', (x->>'price')::bigint))
    from jsonb_array_elements(new.variants) x);
  new.categories := array(select c.id from mt_categories c where c.store_id = new.store_id and c.id = any(new.categories) order by c.id);
  if tg_op = 'INSERT' then
    select p.max_products into lim from mt_stores s left join mt_plans p on p.id = s.plan_id where s.id = new.store_id;
    select count(*) into n from mt_products where store_id = new.store_id;
    if coalesce(lim, 0) > 0 and n >= lim then
      raise exception using errcode = 'P0001', message = format('Gói hiện tại cho tối đa %s sản phẩm', lim);
    end if;
    if n >= 2000 then raise exception using errcode = 'P0001', message = 'Đã đạt giới hạn 2000 sản phẩm'; end if;
  end if;
  return new;
end $$;
drop trigger if exists mt_products_check on public.mt_products;
create trigger mt_products_check before insert or update on public.mt_products for each row execute function public.mt_products_check();

create or replace function public.mt_categories_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.store_id := old.store_id;
  else
    if (select count(*) from mt_categories where store_id = new.store_id) >= 200 then
      raise exception using errcode = 'P0001', message = 'Đã đạt giới hạn 200 danh mục';
    end if;
    new.position := coalesce((select max(position) + 1 from mt_categories where store_id = new.store_id), 0);
  end if;
  return new;
end $$;
drop trigger if exists mt_categories_check on public.mt_categories;
create trigger mt_categories_check before insert or update on public.mt_categories for each row execute function public.mt_categories_check();

create or replace function public.mt_coupons_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.store_id := old.store_id;
  elsif (select count(*) from mt_coupons where store_id = new.store_id) >= 200 then
    raise exception using errcode = 'P0001', message = 'Đã đạt giới hạn 200 mã giảm giá';
  end if;
  return new;
end $$;
drop trigger if exists mt_coupons_check on public.mt_coupons;
create trigger mt_coupons_check before insert or update on public.mt_coupons for each row execute function public.mt_coupons_check();

-- 5. Ảnh sản phẩm: thư mục riêng cho từng cửa hàng -------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mt-images', 'mt-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.mt_can_upload(p_name text) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select public.mt_my_store() is not null
    and split_part(p_name, '/', 1) = public.mt_my_store()::text
    and (select count(*) from storage.objects where bucket_id = 'mt-images' and split_part(name, '/', 1) = public.mt_my_store()::text) < 500
$$;
drop policy if exists mt_images_insert on storage.objects;
create policy mt_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'mt-images' and public.mt_can_upload(name));

-- 6. Cấu hình cửa hàng -----------------------------------------------------------------------
create or replace function public.mt_default_settings(p_name text default '', p_phone text default '') returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'name', coalesce(nullif(btrim(p_name), ''), 'Cửa hàng của tôi'), 'description', '', 'phone', coalesce(p_phone, ''),
    'address', '', 'zalo', coalesce(p_phone, ''), 'messenger', '', 'notice', '', 'about', '', 'banner', '',
    'open', true, 'auto_approve', false, 'coupon_on', false, 'ship_on', false, 'ship_services', '[]'::jsonb,
    'pay_cod', true, 'pay_transfer', false, 'bank_name', '', 'bank_account', '', 'bank_owner', '', 'pay_note', '',
    'privacy_show', false, 'privacy_text', '', 'terms_show', false, 'terms_text', '', 'delivery_show', false, 'delivery_text', '')
$$;

create or replace function public.mt_reserved(p_slug text) returns boolean
language sql immutable as $$
  select p_slug = any(array['admin', 'quan-tri', 'dang-ky', 'dang-nhap', 'chu', 'api', 'www', 'shop', 'cua-hang', 'dat-hang', 'he-thong', 'support', 'ho-tro'])
$$;

create or replace function public.mt_slug_free(p_slug text) returns json
language plpgsql stable security definer set search_path = public as $$
declare s text := lower(btrim(coalesce(p_slug, '')));
begin
  if s !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then
    return json_build_object('ok', false, 'message', 'Đường dẫn dài 3–40 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch ngang');
  end if;
  if public.mt_reserved(s) or exists (select 1 from mt_stores where slug = s) then
    return json_build_object('ok', false, 'message', 'Đường dẫn này đã có người dùng, vui lòng chọn tên khác');
  end if;
  return json_build_object('ok', true, 'message', 'Đường dẫn dùng được');
end $$;

-- Tạo cửa hàng cho một tài khoản (dùng khi đăng ký, hoặc khi tài khoản có sẵn muốn mở cửa hàng)
create or replace function public.mt_make_store(p_uid uuid, p_email text, p_name text, p_slug text, p_phone text, p_plan text, p_strict boolean)
returns public.mt_stores language plpgsql security definer set search_path = public as $$
declare base text := lower(btrim(coalesce(p_slug, ''))); s text; n int := 0; r public.mt_stores; plan bigint;
begin
  if exists (select 1 from mt_stores where owner = p_uid) then
    raise exception using errcode = 'P0001', message = 'Tài khoản này đã có cửa hàng';
  end if;
  if p_strict and coalesce(btrim(p_name), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tên cửa hàng'; end if;
  if base !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then
    if p_strict then raise exception using errcode = 'P0001', message = 'Đường dẫn dài 3–40 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch ngang'; end if;
    base := 'shop-' || substr(md5(p_uid::text), 1, 6);
  end if;
  s := base;
  while public.mt_reserved(s) or exists (select 1 from mt_stores where slug = s) loop
    if p_strict then raise exception using errcode = 'P0001', message = 'Đường dẫn này đã có người dùng, vui lòng chọn tên khác'; end if;
    n := n + 1; s := left(base, 34) || '-' || n;
  end loop;
  if coalesce(p_plan, '') ~ '^\d{1,12}$' then select id into plan from mt_plans where id = p_plan::bigint and active; end if;
  insert into mt_stores (owner, slug, plan_id, email, contact_phone, settings)
  values (p_uid, s, plan, coalesce(p_email, ''), left(btrim(coalesce(p_phone, '')), 20),
    public.mt_default_settings(left(btrim(coalesce(p_name, '')), 100), left(btrim(coalesce(p_phone, '')), 20)))
  returning * into r;
  return r;
end $$;

-- Khi có người đăng ký từ trang dang-ky.html, tự tạo cửa hàng (chờ kích hoạt).
-- Đăng ký từ các website khác của thầy không bị ảnh hưởng; lỗi ở đây không bao giờ làm hỏng việc đăng ký.
create or replace function public.mt_on_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if coalesce(m->>'mt_signup', '') <> '1' then return new; end if;
  begin
    perform public.mt_make_store(new.id, new.email, m->>'mt_name', m->>'mt_slug', m->>'mt_phone', m->>'mt_plan', false);
  exception when others then
    raise warning 'mt_on_signup: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists mt_on_signup on auth.users;
create trigger mt_on_signup after insert on auth.users for each row execute function public.mt_on_signup();

create or replace function public.mt_create_store(p_name text, p_slug text, p_phone text, p_plan text default '')
returns json language plpgsql security definer set search_path = public as $$
declare r public.mt_stores;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Vui lòng đăng nhập'; end if;
  r := public.mt_make_store(auth.uid(), (select email from auth.users where id = auth.uid()), p_name, p_slug, p_phone, p_plan, true);
  return json_build_object('slug', r.slug);
end $$;

-- 7. Thông tin công khai và tài khoản đang đăng nhập ---------------------------------------
create or replace function public.mt_public_plans() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'price', price, 'months', months, 'max_products', max_products, 'note', note)
    order by position, price, id), '[]'::jsonb) from mt_plans where active
$$;

create or replace function public.mt_public_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'platform', (select jsonb_build_object('name', data->>'name', 'intro', data->>'intro', 'phone', data->>'phone', 'zalo', data->>'zalo', 'email', data->>'email') from mt_platform where id = 1),
    'plans', public.mt_public_plans())
$$;

create or replace function public.mt_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.mt_stores; out jsonb;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Vui lòng đăng nhập'; end if;
  select * into s from mt_stores where owner = auth.uid();
  out := jsonb_build_object('email', (select email from auth.users where id = auth.uid()), 'is_admin', public.mt_is_platform_admin(),
    'platform', (select data from mt_platform where id = 1), 'plans', public.mt_public_plans(), 'today', public.mt_today());
  if s.id is null then return out || jsonb_build_object('store', null); end if;
  return out || jsonb_build_object('store', jsonb_build_object(
    'id', s.id, 'slug', s.slug, 'name', s.settings->>'name', 'status', s.status, 'active', public.mt_active(s), 'paid_until', s.paid_until,
    'created', s.created, 'plan', (select jsonb_build_object('id', id, 'name', name, 'price', price, 'months', months, 'max_products', max_products) from mt_plans where id = s.plan_id),
    'products', (select count(*) from mt_products where store_id = s.id)));
end $$;

create or replace function public.mt_choose_plan(p_plan bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.mt_my_store() is null then raise exception using errcode = '42501', message = 'Tài khoản chưa có cửa hàng'; end if;
  if not exists (select 1 from mt_plans where id = p_plan and active) then raise exception using errcode = 'P0001', message = 'Gói này không còn'; end if;
  -- Chỉ đổi gói đăng ký khi chưa được kích hoạt; gói đang dùng do chủ hệ thống đổi.
  update mt_stores set plan_id = p_plan where id = public.mt_my_store() and status = 'pending';
end $$;

create or replace function public.mt_settings_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select public.mt_default_settings() || settings from mt_stores where owner = auth.uid()
$$;

create or replace function public.mt_settings_save(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb := public.mt_default_settings(); k text; v jsonb; out jsonb := '{}'::jsonb; ships jsonb;
begin
  if public.mt_my_store() is null then raise exception using errcode = '42501', message = 'Tài khoản chưa có cửa hàng'; end if;
  for k, v in select * from jsonb_each(d) loop
    if jsonb_typeof(v) = 'boolean' then
      out := out || jsonb_build_object(k, coalesce(p->>k = 'true', false));
    elsif jsonb_typeof(v) = 'string' then
      out := out || jsonb_build_object(k, left(coalesce(p->>k, ''),
        case when k in ('about', 'privacy_text', 'terms_text', 'delivery_text', 'pay_note', 'description', 'notice') then 10000 else 300 end));
    end if;
  end loop;
  ships := case when jsonb_typeof(p->'ship_services') = 'array' then p->'ship_services' else '[]'::jsonb end;
  if jsonb_array_length(ships) > 20 then raise exception using errcode = 'P0001', message = 'Tối đa 20 mức phí giao hàng'; end if;
  if exists (select 1 from jsonb_array_elements(ships) x where coalesce(btrim(x->>'name'), '') = '' or coalesce(x->>'fee', '') !~ '^\d{1,10}$') then
    raise exception using errcode = 'P0001', message = 'Mỗi mức phí giao hàng cần có tên và số tiền';
  end if;
  out := out || jsonb_build_object('ship_services', coalesce((select jsonb_agg(jsonb_build_object('name', left(btrim(x->>'name'), 60), 'fee', (x->>'fee')::bigint))
    from jsonb_array_elements(ships) x), '[]'::jsonb));
  if btrim(out->>'name') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tên cửa hàng'; end if;
  if not ((out->>'pay_cod')::boolean or (out->>'pay_transfer')::boolean) then raise exception using errcode = 'P0001', message = 'Chọn ít nhất một phương thức thanh toán'; end if;
  if out->>'banner' <> '' and out->>'banner' !~ '^https://' then out := out || '{"banner": ""}'::jsonb; end if;
  update mt_stores set settings = out where id = public.mt_my_store();
end $$;

-- 8. Trang bán hàng (khách, không cần đăng nhập) -------------------------------------------------
create or replace function public.mt_find(p_slug text) returns public.mt_stores
language plpgsql stable security definer set search_path = public as $$
declare s public.mt_stores;
begin
  select * into s from mt_stores where slug = lower(btrim(coalesce(p_slug, '')));
  if s.id is null then raise exception using errcode = 'P0001', message = 'Không tìm thấy cửa hàng này. Vui lòng kiểm tra lại đường dẫn.'; end if;
  if not public.mt_active(s) then raise exception using errcode = 'P0001', message = 'Cửa hàng đang tạm ngưng hoạt động. Vui lòng quay lại sau.'; end if;
  return s;
end $$;

create or replace function public.mt_store(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.mt_stores := public.mt_find(p_slug); st jsonb; vis bigint[];
begin
  st := public.mt_default_settings() || s.settings;
  vis := array(select id from mt_categories where store_id = s.id and visible);
  return jsonb_build_object(
    'store', jsonb_build_object('slug', s.slug, 'name', st->>'name', 'description', st->>'description', 'phone', st->>'phone',
      'address', st->>'address', 'zalo', st->>'zalo', 'messenger', st->>'messenger', 'notice', st->>'notice', 'about', st->>'about',
      'banner', st->>'banner', 'pay_note', st->>'pay_note', 'open', (st->>'open')::boolean, 'pay_cod', (st->>'pay_cod')::boolean,
      'pay_transfer', (st->>'pay_transfer')::boolean, 'coupon_on', (st->>'coupon_on')::boolean, 'ship_on', (st->>'ship_on')::boolean,
      'ship_services', st->'ship_services',
      'privacy_text', case when (st->>'privacy_show')::boolean then st->>'privacy_text' else '' end,
      'terms_text', case when (st->>'terms_show')::boolean then st->>'terms_text' else '' end,
      'delivery_text', case when (st->>'delivery_show')::boolean then st->>'delivery_text' else '' end),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by pinned desc, position, id)
      from mt_categories where store_id = s.id and visible), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'sku', p.sku, 'description', p.description,
        'images', to_jsonb(p.images), 'variants', p.variants, 'available', p.available,
        'categories', to_jsonb(array(select c from unnest(p.categories) c where c = any(vis)))) order by p.id)
      from mt_products p where p.store_id = s.id and p.visible and (cardinality(p.categories) = 0 or p.categories && vis)), '[]'::jsonb));
end $$;

-- Tính tiền giỏ hàng ở máy chủ (không tin giá do trình duyệt gửi lên)
create or replace function public.mt_cart(p_store bigint, p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare it jsonb; pr public.mt_products; v jsonb; q int; idx int; items jsonb := '[]'::jsonb; sub bigint := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception using errcode = 'P0001', message = 'Giỏ hàng đang trống'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception using errcode = 'P0001', message = 'Giỏ hàng quá nhiều dòng'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if coalesce(it->>'id', '') !~ '^\d{1,15}$' or coalesce(it->>'variant', '') !~ '^\d{1,3}$' or coalesce(it->>'qty', '') !~ '^\d{1,3}$' then
      raise exception using errcode = 'P0001', message = 'Giỏ hàng chưa hợp lệ, vui lòng tải lại trang';
    end if;
    select * into pr from mt_products where id = (it->>'id')::bigint and store_id = p_store and visible;
    if pr.id is null or not pr.available then raise exception using errcode = 'P0001', message = 'Có sản phẩm đã hết hàng hoặc ngừng bán, vui lòng tải lại trang'; end if;
    q := (it->>'qty')::int; idx := (it->>'variant')::int;
    if q < 1 then raise exception using errcode = 'P0001', message = 'Số lượng chưa hợp lệ'; end if;
    v := pr.variants -> idx;
    if v is null then raise exception using errcode = 'P0001', message = 'Phiên bản sản phẩm đã thay đổi, vui lòng tải lại trang'; end if;
    items := items || jsonb_build_array(jsonb_build_object('id', pr.id, 'name', pr.name,
      'variant', case when v->>'name' = 'Mặc định' then '' else v->>'name' end,
      'price', (v->>'price')::bigint, 'qty', q, 'note', left(coalesce(it->>'note', ''), 200)));
    sub := sub + (v->>'price')::bigint * q;
  end loop;
  return jsonb_build_object('items', items, 'subtotal', sub);
end $$;

create or replace function public.mt_coupon_calc(p_store bigint, p_code text, p_sub bigint, p_lock boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.mt_coupons; d bigint;
begin
  if p_lock then
    select * into c from mt_coupons where store_id = p_store and code = upper(btrim(p_code)) for update;
  else
    select * into c from mt_coupons where store_id = p_store and code = upper(btrim(p_code));
  end if;
  if c.id is null or not c.active then raise exception using errcode = 'P0001', message = 'Mã giảm giá không đúng hoặc đã hết hạn'; end if;
  if c.max_uses > 0 and c.used >= c.max_uses then raise exception using errcode = 'P0001', message = 'Mã giảm giá đã hết lượt dùng'; end if;
  if p_sub < c.min_total then raise exception using errcode = 'P0001', message = format('Mã này áp dụng cho đơn từ %s đ', to_char(c.min_total, 'FM999G999G999G999')); end if;
  d := case when c.kind = 'percent' then floor(p_sub * c.value / 100.0) else least(c.value, p_sub) end;
  if p_lock then update mt_coupons set used = used + 1 where id = c.id; end if;
  return jsonb_build_object('code', c.code, 'discount', d);
end $$;

create or replace function public.mt_coupon(p_slug text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.mt_stores := public.mt_find(p_slug); cart jsonb;
begin
  if not coalesce((s.settings->>'coupon_on')::boolean, false) then raise exception using errcode = 'P0001', message = 'Cửa hàng chưa dùng mã giảm giá'; end if;
  if coalesce(btrim(p->>'code'), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập mã giảm giá'; end if;
  cart := public.mt_cart(s.id, p->'items');
  return public.mt_coupon_calc(s.id, p->>'code', (cart->>'subtotal')::bigint, false);
end $$;

create or replace function public.mt_order_json(o public.mt_orders, st jsonb) returns jsonb
language sql stable as $$
  select jsonb_build_object('code', o.code, 'name', o.name, 'phone', o.phone, 'method', o.method, 'address', o.address,
    'items', o.items, 'subtotal', o.subtotal, 'discount', o.discount, 'coupon', o.coupon, 'ship_name', o.ship_name,
    'ship_fee', o.ship_fee, 'total', o.total, 'payment', o.payment, 'paid', o.paid, 'status', o.status, 'created', o.created,
    'bank', case when o.payment = 'transfer' then jsonb_build_object('name', st->>'bank_name', 'account', st->>'bank_account', 'owner', st->>'bank_owner') end)
$$;

create or replace function public.mt_order(p_slug text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.mt_stores := public.mt_find(p_slug); st jsonb; cart jsonb; cp jsonb; o public.mt_orders;
  nm text := left(btrim(coalesce(p->>'name', '')), 100); ph text := left(btrim(coalesce(p->>'phone', '')), 20);
  meth text := case when p->>'method' = 'pickup' then 'pickup' else 'delivery' end;
  addr text := ''; fee bigint := 0; sname text := ''; svc jsonb; pay text; v_code text; disc bigint := 0; ccode text := '';
begin
  st := public.mt_default_settings() || s.settings;
  if not (st->>'open')::boolean then raise exception using errcode = 'P0001', message = 'Cửa hàng đang tạm ngưng nhận đơn'; end if;
  if nm = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập họ và tên'; end if;
  if ph !~ '^[+0-9][0-9 .-]{7,}$' then raise exception using errcode = 'P0001', message = 'Số điện thoại chưa đúng'; end if;
  if (select count(*) from mt_orders where store_id = s.id and regexp_replace(phone, '\D', '', 'g') = regexp_replace(ph, '\D', '', 'g') and created > now() - interval '10 minutes') >= 5 then
    raise exception using errcode = 'P0001', message = 'Bạn vừa đặt nhiều đơn, vui lòng gọi cửa hàng để được hỗ trợ';
  end if;
  if (select count(*) from mt_orders where store_id = s.id and created > now() - interval '1 minute') >= 30 then
    raise exception using errcode = 'P0001', message = 'Cửa hàng đang nhận nhiều đơn, vui lòng thử lại sau ít phút';
  end if;
  if meth = 'delivery' then
    if coalesce(btrim(p->>'street'), '') = '' or coalesce(btrim(p->>'ward'), '') = '' or coalesce(btrim(p->>'province'), '') = '' then
      raise exception using errcode = 'P0001', message = 'Vui lòng nhập đủ địa chỉ nhận hàng';
    end if;
    addr := left(concat_ws(', ', btrim(p->>'street'), btrim(p->>'ward'), btrim(p->>'province')), 400);
    if (st->>'ship_on')::boolean and jsonb_array_length(st->'ship_services') > 0 then
      svc := st->'ship_services' -> (case when coalesce(p->>'ship', '') ~ '^\d{1,2}$' then (p->>'ship')::int else 0 end);
      if svc is null then svc := st->'ship_services'->0; end if;
      fee := (svc->>'fee')::bigint; sname := svc->>'name';
    end if;
  end if;
  pay := p->>'payment';
  if pay is null or pay not in ('cod', 'transfer') or not coalesce((st->>('pay_' || pay))::boolean, false) then
    pay := case when (st->>'pay_cod')::boolean then 'cod' else 'transfer' end;
  end if;
  cart := public.mt_cart(s.id, p->'items');
  if coalesce(btrim(p->>'coupon'), '') <> '' and (st->>'coupon_on')::boolean then
    cp := public.mt_coupon_calc(s.id, p->>'coupon', (cart->>'subtotal')::bigint, true);
    disc := (cp->>'discount')::bigint; ccode := cp->>'code';
  end if;
  loop
    v_code := 'DH' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from mt_orders where mt_orders.code = v_code);
  end loop;
  insert into mt_orders (store_id, code, name, phone, method, address, items, subtotal, discount, coupon, ship_name, ship_fee, total, payment, status, note)
  values (s.id, v_code, nm, ph, meth, addr, cart->'items', (cart->>'subtotal')::bigint, disc, ccode, sname, fee,
    (cart->>'subtotal')::bigint - disc + fee, pay, case when (st->>'auto_approve')::boolean then 'confirmed' else 'new' end,
    left(coalesce(p->>'note', ''), 1000))
  returning * into o;
  return public.mt_order_json(o, st);
end $$;

create or replace function public.mt_track(p_slug text, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.mt_stores; o public.mt_orders;
begin
  select * into s from mt_stores where slug = lower(btrim(coalesce(p_slug, '')));
  select * into o from mt_orders where store_id = s.id and code = upper(btrim(coalesce(p->>'code', '')))
    and regexp_replace(phone, '\D', '', 'g') = regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g');
  if o.id is null then raise exception using errcode = 'P0001', message = 'Không tìm thấy đơn hàng. Kiểm tra lại mã đơn và số điện thoại.'; end if;
  return public.mt_order_json(o, public.mt_default_settings() || s.settings);
end $$;

-- 9. Khung chat ---------------------------------------------------------------------------
create or replace function public.mt_chat_send(p_slug text, p_visitor uuid, p_body text, p_name text default '', p_phone text default '')
returns json language plpgsql security definer set search_path = public as $$
declare s public.mt_stores := public.mt_find(p_slug); r public.mt_messages;
begin
  if p_visitor is null then raise exception using errcode = 'P0001', message = 'Thiếu mã phiên chat'; end if;
  if coalesce(btrim(p_body), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tin nhắn'; end if;
  if char_length(p_body) > 1000 then raise exception using errcode = 'P0001', message = 'Tin nhắn tối đa 1000 ký tự'; end if;
  if (select count(*) from mt_messages where visitor = p_visitor and sender = 'customer' and created > now() - interval '1 minute') >= 8 then
    raise exception using errcode = 'P0001', message = 'Bạn gửi hơi nhanh, vui lòng chờ một chút';
  end if;
  if (select count(*) from mt_messages where store_id = s.id and sender = 'customer' and created > now() - interval '1 minute') >= 60 then
    raise exception using errcode = 'P0001', message = 'Cửa hàng đang bận, vui lòng thử lại sau ít phút';
  end if;
  insert into mt_messages (store_id, visitor, sender, name, phone, body)
  values (s.id, p_visitor, 'customer', left(btrim(coalesce(p_name, '')), 100), left(btrim(coalesce(p_phone, '')), 20), btrim(p_body))
  returning * into r;
  return json_build_object('id', r.id, 'sender', r.sender, 'body', r.body, 'created', r.created);
end $$;

create or replace function public.mt_chat_get(p_slug text, p_visitor uuid, p_after bigint default 0)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'created', m.created) order by m.id), '[]'::json)
  from mt_messages m join mt_stores s on s.id = m.store_id
  where s.slug = lower(btrim(coalesce(p_slug, ''))) and m.visitor = p_visitor and m.id > coalesce(p_after, 0);
$$;

create or replace function public.mt_need_store() returns bigint
language plpgsql stable security definer set search_path = public as $$
declare id bigint := public.mt_my_store();
begin
  if id is null then raise exception using errcode = '42501', message = 'Tài khoản chưa có cửa hàng'; end if;
  return id;
end $$;

create or replace function public.mt_chat_threads() returns json
language plpgsql security definer set search_path = public as $$
declare sid bigint := public.mt_need_store();
begin
  return (select coalesce(json_agg(t order by t.last_id desc), '[]'::json) from (
    select visitor,
      coalesce((array_agg(name order by id desc) filter (where sender = 'customer' and name <> ''))[1], '') as name,
      coalesce((array_agg(phone order by id desc) filter (where sender = 'customer' and phone <> ''))[1], '') as phone,
      max(id) as last_id, max(created) as last,
      (array_agg(body order by id desc))[1] as body,
      (array_agg(sender order by id desc))[1] as sender,
      count(*) filter (where sender = 'customer' and not seen) as unread
    from mt_messages where store_id = sid group by visitor) t);
end $$;

create or replace function public.mt_chat_thread(p_visitor uuid) returns json
language plpgsql security definer set search_path = public as $$
declare sid bigint := public.mt_need_store();
begin
  update mt_messages set seen = true where store_id = sid and visitor = p_visitor and sender = 'customer' and not seen;
  return (select coalesce(json_agg(json_build_object('id', id, 'sender', sender, 'body', body, 'created', created) order by id), '[]'::json)
    from mt_messages where store_id = sid and visitor = p_visitor);
end $$;

create or replace function public.mt_chat_reply(p_visitor uuid, p_body text) returns json
language plpgsql security definer set search_path = public as $$
declare sid bigint := public.mt_need_store(); r public.mt_messages;
begin
  if coalesce(btrim(p_body), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tin nhắn'; end if;
  if char_length(p_body) > 1000 then raise exception using errcode = 'P0001', message = 'Tin nhắn tối đa 1000 ký tự'; end if;
  if not exists (select 1 from mt_messages where store_id = sid and visitor = p_visitor) then
    raise exception using errcode = 'P0001', message = 'Không tìm thấy cuộc trò chuyện';
  end if;
  insert into mt_messages (store_id, visitor, sender, body) values (sid, p_visitor, 'shop', btrim(p_body)) returning * into r;
  return json_build_object('id', r.id, 'sender', r.sender, 'body', r.body, 'created', r.created);
end $$;

-- 10. Quản trị của người bán ------------------------------------------------------------------
create or replace function public.mt_update_order(p_id bigint, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare sid bigint := public.mt_need_store(); fee bigint;
begin
  if coalesce(p->>'status', '') not in ('new', 'confirmed', 'shipping', 'done', 'cancelled') then
    raise exception using errcode = 'P0001', message = 'Trạng thái chưa hợp lệ';
  end if;
  fee := case when coalesce(p->>'ship_fee', '') ~ '^\d{1,10}$' then (p->>'ship_fee')::bigint else null end;
  update mt_orders set status = p->>'status', paid = coalesce(p->>'paid' = 'true', false),
    admin_note = left(coalesce(p->>'admin_note', ''), 2000),
    ship_fee = coalesce(fee, ship_fee), total = subtotal - discount + coalesce(fee, ship_fee)
  where id = p_id and store_id = sid;
  if not found then raise exception using errcode = 'P0001', message = 'Không tìm thấy đơn hàng'; end if;
end $$;

create or replace function public.mt_category_order(ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
declare sid bigint := public.mt_need_store();
begin
  update mt_categories c set position = t.n - 1 from unnest(ids) with ordinality t(id, n) where c.id = t.id and c.store_id = sid;
end $$;

create or replace function public.mt_customers() returns json
language plpgsql stable security definer set search_path = public as $$
declare sid bigint := public.mt_need_store();
begin
  return (select coalesce(json_agg(t order by t.last desc), '[]'::json) from (
    select (array_agg(name order by id desc))[1] as name, (array_agg(phone order by id desc))[1] as phone,
      coalesce((array_agg(address order by id desc) filter (where address <> ''))[1], '') as address,
      max(created) as last, count(*) as orders, coalesce(sum(total) filter (where status <> 'cancelled'), 0) as total
    from mt_orders where store_id = sid group by regexp_replace(phone, '\D', '', 'g')) t);
end $$;

create or replace function public.mt_report(p_days int default 7) returns json
language plpgsql stable security definer set search_path = public as $$
declare sid bigint := public.mt_need_store(); n int := least(greatest(coalesce(p_days, 7), 1), 366); since date := public.mt_today() - (n - 1);
begin
  return json_build_object(
    'pending', (select count(*) from mt_orders where store_id = sid and status = 'new'),
    'orders', (select count(*) from mt_orders where store_id = sid and status <> 'cancelled' and (created at time zone 'Asia/Ho_Chi_Minh')::date >= since),
    'revenue', (select coalesce(sum(total), 0) from mt_orders where store_id = sid and status <> 'cancelled' and (created at time zone 'Asia/Ho_Chi_Minh')::date >= since),
    'paid', (select coalesce(sum(total), 0) from mt_orders where store_id = sid and paid and status <> 'cancelled' and (created at time zone 'Asia/Ho_Chi_Minh')::date >= since),
    'cancelled', (select count(*) from mt_orders where store_id = sid and status = 'cancelled' and (created at time zone 'Asia/Ho_Chi_Minh')::date >= since),
    'days', (select json_agg(json_build_object('day', to_char(d, 'DD/MM'), 'total', coalesce((select sum(total) from mt_orders
        where store_id = sid and status <> 'cancelled' and (created at time zone 'Asia/Ho_Chi_Minh')::date = d), 0)) order by d)
      from generate_series(since, public.mt_today(), interval '1 day') g(d0), lateral (select g.d0::date as d) x),
    'top', (select coalesce(json_agg(t order by t.total desc), '[]'::json) from (
      select i->>'name' as name, sum((i->>'qty')::int) as qty, sum((i->>'qty')::bigint * (i->>'price')::bigint) as total
      from mt_orders o, jsonb_array_elements(o.items) i
      where o.store_id = sid and o.status <> 'cancelled' and (o.created at time zone 'Asia/Ho_Chi_Minh')::date >= since
      group by i->>'name' order by 3 desc limit 10) t));
end $$;

-- 11. Trang của chủ hệ thống (thầy) ------------------------------------------------------------------
create or replace function public.mt_need_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mt_is_platform_admin() then raise exception using errcode = '42501', message = 'Tài khoản không có quyền'; end if;
end $$;

create or replace function public.mt_admin_stores() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.mt_need_admin();
  return (select coalesce(json_agg(json_build_object('id', s.id, 'slug', s.slug, 'name', s.settings->>'name', 'email', s.email,
      'phone', s.contact_phone, 'status', s.status, 'active', public.mt_active(s), 'paid_until', s.paid_until,
      'plan_id', s.plan_id, 'plan', p.name, 'owner_note', s.owner_note, 'created', s.created,
      'products', (select count(*) from mt_products where store_id = s.id),
      'orders', (select count(*) from mt_orders where store_id = s.id),
      'collected', (select coalesce(sum(amount), 0) from mt_payments where store_id = s.id)) order by s.id desc), '[]'::json)
    from mt_stores s left join mt_plans p on p.id = s.plan_id);
end $$;

create or replace function public.mt_admin_activate(p_store bigint, p_plan bigint, p_months int, p_amount bigint, p_note text default '')
returns json language plpgsql security definer set search_path = public as $$
declare s public.mt_stores; pl public.mt_plans; until date;
begin
  perform public.mt_need_admin();
  select * into s from mt_stores where id = p_store for update;
  if s.id is null then raise exception using errcode = 'P0001', message = 'Không tìm thấy cửa hàng'; end if;
  if p_months is null or p_months not between 1 and 120 then raise exception using errcode = 'P0001', message = 'Số tháng từ 1 đến 120'; end if;
  if p_amount is null or p_amount < 0 then raise exception using errcode = 'P0001', message = 'Số tiền đã thu phải là số không âm'; end if;
  select * into pl from mt_plans where id = p_plan;
  until := (greatest(coalesce(s.paid_until, public.mt_today()), public.mt_today()) + make_interval(months => p_months))::date;
  update mt_stores set status = 'active', paid_until = until, plan_id = coalesce(pl.id, plan_id) where id = s.id;
  insert into mt_payments (store_id, plan_name, months, amount, note, paid_until)
  values (s.id, coalesce(pl.name, ''), p_months, p_amount, left(coalesce(p_note, ''), 500), until);
  return json_build_object('paid_until', until);
end $$;

create or replace function public.mt_admin_update_store(p_store bigint, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.mt_need_admin();
  if coalesce(p->>'status', '') not in ('pending', 'active', 'locked') then raise exception using errcode = 'P0001', message = 'Trạng thái chưa hợp lệ'; end if;
  if coalesce(p->>'paid_until', '') <> '' and p->>'paid_until' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode = 'P0001', message = 'Ngày hết hạn chưa đúng'; end if;
  update mt_stores set status = p->>'status',
    paid_until = nullif(p->>'paid_until', '')::date,
    plan_id = case when coalesce(p->>'plan_id', '') ~ '^\d{1,12}$' and exists (select 1 from mt_plans where id = (p->>'plan_id')::bigint) then (p->>'plan_id')::bigint else null end,
    owner_note = left(coalesce(p->>'owner_note', ''), 1000)
  where id = p_store;
  if not found then raise exception using errcode = 'P0001', message = 'Không tìm thấy cửa hàng'; end if;
end $$;

create or replace function public.mt_admin_payments(p_store bigint) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.mt_need_admin();
  return (select coalesce(json_agg(json_build_object('store_id', y.store_id, 'slug', s.slug, 'store', s.settings->>'name', 'plan_name', y.plan_name,
      'months', y.months, 'amount', y.amount, 'note', y.note, 'paid_until', y.paid_until, 'created', y.created) order by y.id desc), '[]'::json)
    from mt_payments y join mt_stores s on s.id = y.store_id where p_store is null or y.store_id = p_store);
end $$;

create or replace function public.mt_admin_platform_save(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare out jsonb := '{}'::jsonb; k text;
begin
  perform public.mt_need_admin();
  foreach k in array array['name', 'intro', 'phone', 'zalo', 'email', 'bank_name', 'bank_account', 'bank_owner', 'pay_note'] loop
    out := out || jsonb_build_object(k, left(coalesce(p->>k, ''), case when k in ('intro', 'pay_note') then 5000 else 200 end));
  end loop;
  update mt_platform set data = out where id = 1;
end $$;

-- 12. Phân quyền gọi hàm -------------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'mt\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('mt_public_info', 'mt_slug_free', 'mt_store', 'mt_order', 'mt_coupon', 'mt_track', 'mt_chat_send', 'mt_chat_get') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('mt_my_store', 'mt_is_platform_admin', 'mt_can_upload', 'mt_me', 'mt_create_store', 'mt_choose_plan',
        'mt_settings_get', 'mt_settings_save', 'mt_chat_threads', 'mt_chat_thread', 'mt_chat_reply', 'mt_update_order',
        'mt_category_order', 'mt_customers', 'mt_report', 'mt_admin_stores', 'mt_admin_activate', 'mt_admin_update_store',
        'mt_admin_payments', 'mt_admin_platform_save') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 13. Đặt thầy làm chủ hệ thống: THAY EMAIL_CUA_THAY bằng email đăng nhập của thầy ----------------------
insert into public.mt_admins (user_id)
select id from auth.users where lower(email) = lower('EMAIL_CUA_THAY')
on conflict do nothing;

select case when exists (select 1 from public.mt_admins)
  then 'XONG: hệ thống đã cài, đã có tài khoản chủ hệ thống.'
  else 'ĐÃ CÀI, nhưng chưa có chủ hệ thống: kiểm tra lại email ở mục 13 (phải là email đã có tài khoản đăng nhập) rồi chạy lại.'
end as ket_qua;
