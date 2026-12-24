'use strict';
// Cầu nối giữa giao diện và Supabase cho hệ thống nhiều cửa hàng (bảng mt_*, xem setup.sql).
const SB = window.SHOP_CONFIG;
const SESSION_KEY = 'mt-session';
const problem = (message, status = 400) => Object.assign(new Error(message), {status});
// Đường dẫn riêng của cửa hàng trên trang bán hàng: shop.html?s=ten-cua-hang
const SLUG = (new URLSearchParams(location.search).get('s') || '').trim().toLowerCase();
const shopUrl = slug => new URL('shop.html?s=' + encodeURIComponent(slug), document.baseURI).href;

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
  if (r.status === 404 && /mt_|function|relation/i.test(out?.message || '')) throw problem('Hệ thống đang được cài đặt, vui lòng quay lại sau ít phút.', 404);
  const known = {P0001: out?.message, 23505: 'Mã này đã tồn tại', 23514: 'Dữ liệu chưa hợp lệ', 42501: out?.message?.startsWith('new row') ? 'Tài khoản không có quyền' : (out?.message || 'Tài khoản không có quyền')};
  throw problem(known[out?.code] || out?.msg || out?.error_description || 'Máy chủ gặp lỗi. Vui lòng thử lại.', r.status);
}
const rpc = (name, data = {}, token) => request('/rest/v1/rpc/' + name, {method: 'POST', data, token});

// ---------- đăng nhập ----------
const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const keepSession = s => localStorage.setItem(SESSION_KEY, JSON.stringify({access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000}));
// Sau khi bấm liên kết xác nhận trong email, Supabase đưa mã đăng nhập về trên địa chỉ (#access_token=...)
(() => {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('access_token') && h.get('refresh_token')) {
    sessionStorage.setItem('mt-hash', h.get('type') || '');
    keepSession({access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')) || 3600});
    history.replaceState(null, '', location.pathname + location.search);
  }
  if (h.get('error_description')) sessionStorage.setItem('mt-error', h.get('error_description'));
})();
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

const auth = {
  async login(email, password) {
    try { keepSession(await request('/auth/v1/token?grant_type=password', {method: 'POST', data: {email, password}})); }
    catch (e) {
      if (/confirm/i.test(e.message)) throw problem('Email chưa được xác nhận. Vui lòng mở hộp thư và bấm liên kết xác nhận.');
      throw e.status === 400 ? problem('Email hoặc mật khẩu không đúng') : e;
    }
  },
  async logout() {
    const s = readSession();
    if (s) await request('/auth/v1/logout?scope=local', {method: 'POST', token: s.access}).catch(() => {});
    localStorage.removeItem(SESSION_KEY);
  },
  // Kết quả: 'in' (đã đăng nhập luôn), 'confirm' (cần bấm liên kết trong email), 'exists' (email đã có tài khoản)
  async signup(email, password, shop) {
    const back = new URL('quan-tri.html', document.baseURI).href;
    let r;
    try {
      r = await request('/auth/v1/signup?redirect_to=' + encodeURIComponent(back), {method: 'POST', data: {email, password,
        data: {mt_signup: '1', mt_name: shop.name, mt_slug: shop.slug, mt_phone: shop.phone, mt_plan: String(shop.plan || '')}}});
    } catch (e) {
      if (/already|registered|exists/i.test(e.message)) return 'exists';
      if (/password/i.test(e.message)) throw problem('Mật khẩu chưa đủ mạnh: dùng ít nhất 8 ký tự, có cả chữ và số.');
      if (/rate|limit|seconds/i.test(e.message)) throw problem('Hệ thống đang nhận nhiều đăng ký, vui lòng thử lại sau ít phút.');
      if (/email/i.test(e.message)) throw problem('Email chưa đúng hoặc không nhận đăng ký.');
      throw e;
    }
    if (r?.access_token) { keepSession(r); return 'in'; }
    if (r && Array.isArray(r.identities) && !r.identities.length) return 'exists';
    return 'confirm';
  },
  signedIn: () => Boolean(readSession()),
};

// ---------- quản trị của người bán ----------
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
  products: '/rest/v1/mt_products?select=*&order=id.desc',
  categories: '/rest/v1/mt_categories?select=*&order=pinned.desc,position,id',
  coupons: '/rest/v1/mt_coupons?select=*&order=id.desc',
  orders: '/rest/v1/mt_orders?select=*&order=id.desc&limit=1000',
};
let ME = null; // thông tin tài khoản đang đăng nhập (mt_me)

async function adminApi(path, method, data) {
  const token = await accessToken();
  if (path === 'me') return (ME = await rpc('mt_me', {}, token));
  if (path === 'create-store') return rpc('mt_create_store', data, token);
  if (path === 'choose-plan') return rpc('mt_choose_plan', data, token);
  if (path === 'chat-threads') return rpc('mt_chat_threads', {}, token);
  if (path === 'chat-thread') return rpc('mt_chat_thread', data, token);
  if (path === 'chat-reply') return rpc('mt_chat_reply', data, token);
  const [name, id] = path.split('/');
  if (path === 'settings') {
    if (method === 'GET') return rpc('mt_settings_get', {}, token);
    return rpc('mt_settings_save', {p: checkSettings(data)}, token);
  }
  if (path === 'customers') return rpc('mt_customers', {}, token);
  if (name === 'report') return rpc('mt_report', {p_days: data?.days || 7}, token);
  if (path === 'category-order') return rpc('mt_category_order', {ids: data.ids}, token);
  if (path === 'upload') {
    const file = data.file;
    const ext = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}[file.type];
    if (!ext) throw problem('Chỉ nhận ảnh JPG, PNG hoặc WebP');
    const key = `${ME.store.id}/${crypto.randomUUID()}.${ext}`;
    try {
      await request('/storage/v1/object/mt-images/' + key, {method: 'POST', raw: file, token, headers: {'Content-Type': file.type, 'cache-control': 'max-age=31536000'}});
    } catch (e) { throw e.status === 400 || e.status === 403 ? problem('Không tải được ảnh: ảnh tối đa 5 MB, mỗi cửa hàng tối đa 500 ảnh.') : e; }
    return {url: `${SB.url.replace(/\/$/, '')}/storage/v1/object/public/mt-images/${key}`};
  }
  if (name === 'orders' && method === 'PUT') return rpc('mt_update_order', {p_id: Number(id), p: data}, token);
  if (LISTS[name]) {
    if (method === 'GET') return request(LISTS[name], {token});
    const table = '/rest/v1/mt_' + name;
    if (method === 'POST') return request(table, {method, data: CLEAN[name](data), token});
    return request(`${table}?id=eq.${Number(id)}`, {method: method === 'PUT' ? 'PATCH' : method, data: data && CLEAN[name](data), token});
  }
  throw problem('Không tìm thấy', 404);
}

// ---------- trang của chủ hệ thống ----------
async function ownerApi(path, method, data) {
  const token = await accessToken();
  if (path === 'stores') return rpc('mt_admin_stores', {}, token);
  if (path === 'activate') return rpc('mt_admin_activate', data, token);
  if (path === 'update-store') return rpc('mt_admin_update_store', data, token);
  if (path === 'payments') return rpc('mt_admin_payments', data, token);
  if (path === 'platform') return rpc('mt_admin_platform_save', {p: data}, token);
  const [name, id] = path.split('/');
  if (name === 'plans') {
    if (method === 'GET') return request('/rest/v1/mt_plans?select=*&order=position,price,id', {token});
    if (method === 'POST') return request('/rest/v1/mt_plans', {method, data, token});
    return request(`/rest/v1/mt_plans?id=eq.${Number(id)}`, {method: method === 'PUT' ? 'PATCH' : method, data, token});
  }
  throw problem('Không tìm thấy', 404);
}

// ---------- trang bán hàng (khách) ----------
async function api(path, method = 'GET', data) {
  if (path.startsWith('admin/')) return adminApi(path.slice(6), method, data);
  if (path.startsWith('owner/')) return ownerApi(path.slice(6), method, data);
  if (path === 'info') return rpc('mt_public_info');
  if (path === 'slug-free') return rpc('mt_slug_free', {p_slug: data.slug});
  if (!SLUG) throw problem('Thiếu đường dẫn cửa hàng.');
  if (path === 'chat-send') return rpc('mt_chat_send', {p_slug: SLUG, ...data});
  if (path === 'chat-get') return rpc('mt_chat_get', {p_slug: SLUG, ...data});
  if (path === 'store') return rpc('mt_store', {p_slug: SLUG});
  const PUBLIC = {coupon: 'mt_coupon', orders: 'mt_order', track: 'mt_track'};
  return rpc(PUBLIC[path], {p_slug: SLUG, p: data});
}
