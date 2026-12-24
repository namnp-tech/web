-- Khung chat giữa khách và cửa hàng (chạy 1 lần trong Supabase > SQL Editor > New query > Run).
-- Chạy lại nhiều lần cũng không sao.

create table if not exists public.shop_messages (
  id bigint generated always as identity primary key,
  visitor uuid not null,
  sender text not null check (sender in ('customer', 'shop')),
  name text not null default '',
  phone text not null default '',
  body text not null check (char_length(body) between 1 and 1000),
  seen boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists shop_messages_visitor_idx on public.shop_messages (visitor, id);
alter table public.shop_messages enable row level security;
revoke all on public.shop_messages from anon, authenticated;

-- Khách gửi tin (mã phiên là chuỗi ngẫu nhiên lưu trên máy khách)
create or replace function public.shop_chat_send(p_visitor uuid, p_body text, p_name text default '', p_phone text default '')
returns json language plpgsql security definer set search_path = public as $$
declare r public.shop_messages;
begin
  if p_visitor is null then raise exception using errcode = 'P0001', message = 'Thiếu mã phiên chat'; end if;
  if coalesce(btrim(p_body), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tin nhắn'; end if;
  if char_length(p_body) > 1000 then raise exception using errcode = 'P0001', message = 'Tin nhắn tối đa 1000 ký tự'; end if;
  if (select count(*) from shop_messages where visitor = p_visitor and sender = 'customer' and created > now() - interval '1 minute') >= 8 then
    raise exception using errcode = 'P0001', message = 'Bạn gửi hơi nhanh, vui lòng chờ một chút';
  end if;
  if (select count(*) from shop_messages where sender = 'customer' and created > now() - interval '1 minute') >= 120 then
    raise exception using errcode = 'P0001', message = 'Hệ thống đang bận, vui lòng thử lại sau ít phút';
  end if;
  insert into shop_messages (visitor, sender, name, phone, body)
  values (p_visitor, 'customer', left(btrim(coalesce(p_name, '')), 100), left(btrim(coalesce(p_phone, '')), 20), btrim(p_body))
  returning * into r;
  return json_build_object('id', r.id, 'sender', r.sender, 'body', r.body, 'created', r.created);
end $$;

-- Khách đọc tin của phiên mình
create or replace function public.shop_chat_get(p_visitor uuid, p_after bigint default 0)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', id, 'sender', sender, 'body', body, 'created', created) order by id), '[]'::json)
  from shop_messages where visitor = p_visitor and id > coalesce(p_after, 0);
$$;

-- Quản trị: danh sách cuộc trò chuyện
create or replace function public.shop_chat_threads()
returns json language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.shop_is_admin(), false) then raise exception using errcode = '42501', message = 'Tài khoản không có quyền'; end if;
  return (select coalesce(json_agg(t order by t.last_id desc), '[]'::json) from (
    select visitor,
      coalesce((array_agg(name order by id desc) filter (where sender = 'customer' and name <> ''))[1], '') as name,
      coalesce((array_agg(phone order by id desc) filter (where sender = 'customer' and phone <> ''))[1], '') as phone,
      max(id) as last_id, max(created) as last,
      (array_agg(body order by id desc))[1] as body,
      (array_agg(sender order by id desc))[1] as sender,
      count(*) filter (where sender = 'customer' and not seen) as unread
    from shop_messages group by visitor) t);
end $$;

-- Quản trị: mở một cuộc trò chuyện (đánh dấu đã đọc)
create or replace function public.shop_chat_thread(p_visitor uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.shop_is_admin(), false) then raise exception using errcode = '42501', message = 'Tài khoản không có quyền'; end if;
  update shop_messages set seen = true where visitor = p_visitor and sender = 'customer' and not seen;
  return (select coalesce(json_agg(json_build_object('id', id, 'sender', sender, 'body', body, 'created', created) order by id), '[]'::json)
    from shop_messages where visitor = p_visitor);
end $$;

-- Quản trị: trả lời khách
create or replace function public.shop_chat_reply(p_visitor uuid, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.shop_messages;
begin
  if not coalesce(public.shop_is_admin(), false) then raise exception using errcode = '42501', message = 'Tài khoản không có quyền'; end if;
  if coalesce(btrim(p_body), '') = '' then raise exception using errcode = 'P0001', message = 'Vui lòng nhập tin nhắn'; end if;
  if char_length(p_body) > 1000 then raise exception using errcode = 'P0001', message = 'Tin nhắn tối đa 1000 ký tự'; end if;
  insert into shop_messages (visitor, sender, body) values (p_visitor, 'shop', btrim(p_body)) returning * into r;
  return json_build_object('id', r.id, 'sender', r.sender, 'body', r.body, 'created', r.created);
end $$;

revoke all on function public.shop_chat_send(uuid, text, text, text), public.shop_chat_get(uuid, bigint),
  public.shop_chat_threads(), public.shop_chat_thread(uuid), public.shop_chat_reply(uuid, text) from public;
grant execute on function public.shop_chat_send(uuid, text, text, text), public.shop_chat_get(uuid, bigint) to anon, authenticated;
grant execute on function public.shop_chat_threads(), public.shop_chat_thread(uuid), public.shop_chat_reply(uuid, text) to authenticated;
notify pgrst, 'reload schema';
