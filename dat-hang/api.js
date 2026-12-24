'use strict';
// Cầu nối giữa giao diện và Supabase. Giao diện chỉ gọi api(đường dẫn, phương thức, dữ liệu).
const SB = window.SHOP_CONFIG;
const SESSION_KEY = 'shop-session';
const problem = (message, status = 400) => Object.assign(new Error(message), {status});

async function request(path, {method = 'GET', data, token, raw, headers = {}} = {}) {
  if (!SB.url || !SB.key) throw problem('Website chưa được nối với Supabase (xem config.js).');
  let r;
  try {
    r = await fetch(SB.url.replace(/\/$/, '') + path, {
      method,
      headers: {apikey: SB.key, ...(token && {Authorization: 'Bearer ' + token}), ...(data && {'Content-Type': 'application/json'}), ...headers},
      body: raw || (data && JSON.stringify(data)),
    });
  } catch { throw problem('Không kết nối được máy chủ. Vui lòng kiểm tra mạng.', 0); }
  const body = await r.text();
  let out = null;
  try { out = body ? JSON.parse(body) : null; } catch { /* phản hồi không phải JSON */ }
  if (r.ok) return out;
  if (r.status === 401) throw problem('Vui lòng đăng nhập lại', 401);
  // P0001 là thông báo tiếng Việt do cơ sở dữ liệu chủ động gửi
  const known = {P0001: out?.message, 23505: 'Mã này đã tồn tại', 23514: 'Dữ liệu chưa hợp lệ', 42501: 'Tài khoản không có quyền'};
  throw problem(known[out?.code] || 'Máy chủ gặp lỗi. Vui lòng thử lại.', r.status);
}
const rpc = (name, data = {}, token) => request('/rest/v1/rpc/' + name, {method: 'POST', data, token});

// ---------- đăng nhập quản trị ----------
const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const keepSession = s => localStorage.setItem(SESSION_KEY, JSON.stringify({access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000}));
let refreshing;
async function accessToken() {
  const s = readSession();
  if (!s) throw problem('Vui lòng đăng nhập', 401);
  if (s.until - Date.now() > 60000) return s.access;
  refreshing ||= request('/auth/v1/token?grant_type=refresh_token', {method: 'POST', data: {refresh_token: s.refresh}})
    .then(keepSession)
    .catch(e => { if (e.status) { localStorage.removeItem(SESSION_KEY); throw problem('Vui lòng đăng nhập lại', 401); } throw e; })
    .finally(() => { refreshing = null; });
  await refreshing;
  return readSession().access;
}

function checkSettings(s) {
  if (!s.name.trim()) throw problem('Vui lòng nhập tên cửa hàng');
  if (!s.pay_cod && !s.pay_transfer) throw problem('Chọn ít nhất một phương thức thanh toán');
  if (s.pay_transfer && !(s.bank_name.trim() && s.bank_account.trim() && s.bank_owner.trim())) throw problem('Nhập đủ ngân hàng, số tài khoản và chủ tài khoản');
  if (s.ship_services.some(x => !x.name.trim() || x.fee === null)) throw problem('Mỗi mức phí giao hàng cần có tên và số tiền');
  return s;
}
const CLEAN = {
  products: ({name, sku, description, images, variants, categories, visible, available}) => {
    if (variants.some(v => v.price === null)) throw problem('Giá bán phải là số nguyên');
    return {name: name.trim(), sku: sku.trim(), description, images, categories, visible, available, variants: variants.map(v => ({name: v.name.trim() || 'Mặc định', price: v.price}))};
  },
  categories: ({name, visible, pinned}) => ({name: name.trim(), visible, pinned}),
  coupons: ({code, kind, value, min_total, max_uses, active}) => {
    if ([value, min_total, max_uses].includes(null)) throw problem('Mức giảm, đơn tối thiểu và số lượt phải là số nguyên');
    if (!/^[A-Za-z0-9_-]+$/.test(code.trim())) throw problem('Mã chỉ gồm chữ không dấu, số, dấu - và _');
    return {code: code.trim().toUpperCase(), kind, value, min_total, max_uses, active};
  },
};
const LISTS = {
  products: '/rest/v1/shop_products?select=*&order=id.desc',
  categories: '/rest/v1/shop_categories?select=*&order=pinned.desc,position,id',
  coupons: '/rest/v1/shop_coupons?select=*&order=id.desc',
  orders: '/rest/v1/shop_orders?select=*&order=id.desc&limit=1000',
};

async function adminApi(path, method, data) {
  if (path === 'me') {
    if (!readSession()) return {ok: false};
    try { return {ok: await rpc('shop_is_admin', {}, await accessToken()) === true}; }
    catch (e) { if (e.status === 401) return {ok: false}; throw e; }
  }
  if (path === 'login') {
    try { keepSession(await request('/auth/v1/token?grant_type=password', {method: 'POST', data})); }
    catch (e) { throw e.status === 400 ? problem('Email hoặc mật khẩu không đúng') : e; }
    if ((await adminApi('me')).ok) return {ok: true};
    localStorage.removeItem(SESSION_KEY);
    throw problem('Tài khoản này chưa được cấp quyền quản trị');
  }
  const token = await accessToken();
  if (path === 'logout') {
    await request('/auth/v1/logout?scope=local', {method: 'POST', token}).catch(() => {});
    localStorage.removeItem(SESSION_KEY);
    return {ok: true};
  }
  if (path === 'chat-threads') return rpc('shop_chat_threads', {}, token);
  if (path === 'chat-thread') return rpc('shop_chat_thread', data, token);
  if (path === 'chat-reply') return rpc('shop_chat_reply', data, token);
  const [name, id] = path.split('/');
  if (path === 'settings') {
    if (method === 'GET') return (await request('/rest/v1/shop_settings?select=data&id=eq.1', {token}))[0].data;
    return request('/rest/v1/shop_settings?id=eq.1', {method: 'PATCH', data: {data: checkSettings(data)}, token});
  }
  if (path === 'customers') return rpc('shop_customers', {}, token);
  if (name === 'report') return rpc('shop_report', {p_days: data?.days || 7}, token);
  if (path === 'category-order') return rpc('shop_category_order', {ids: data.ids}, token);
  if (path === 'upload') {
    const file = data.file;
    const ext = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}[file.type];
    if (!ext) throw problem('Chỉ nhận ảnh JPG, PNG hoặc WebP');
    const key = `${crypto.randomUUID()}.${ext}`;
    await request('/storage/v1/object/shop-images/' + key, {method: 'POST', raw: file, token, headers: {'Content-Type': file.type, 'cache-control': 'max-age=31536000'}});
    return {url: `${SB.url.replace(/\/$/, '')}/storage/v1/object/public/shop-images/${key}`};
  }
  if (name === 'orders' && method === 'PUT') return rpc('shop_update_order', {p_id: Number(id), p: data}, token);
  if (LISTS[name]) {
    if (method === 'GET') return request(LISTS[name], {token});
    const table = '/rest/v1/shop_' + name;
    if (method === 'POST') return request(table, {method, data: CLEAN[name](data), token});
    return request(`${table}?id=eq.${Number(id)}`, {method: method === 'PUT' ? 'PATCH' : method, data: data && CLEAN[name](data), token});
  }
  throw problem('Không tìm thấy', 404);
}

const PUBLIC = {coupon: 'shop_coupon', orders: 'shop_order', track: 'shop_track'};
async function api(path, method = 'GET', data) {
  if (path.startsWith('admin/')) return adminApi(path.slice(6), method, data);
  if (path === 'chat-send') return rpc('shop_chat_send', data);
  if (path === 'chat-get') return rpc('shop_chat_get', data);
  return path === 'store' ? rpc('shop_store') : rpc(PUBLIC[path], {p: data});
}
