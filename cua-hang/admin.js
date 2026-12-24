'use strict';
const TABS = {plan: 'Gói dịch vụ', report: 'Tổng quan', orders: 'Đơn hàng', chat: 'Tin nhắn', products: 'Sản phẩm', categories: 'Danh mục', coupons: 'Mã giảm giá', customers: 'Khách hàng', settings: 'Cấu hình'};
let tab = 'report', days = 7, filter = '', known = null, chatWith = null, chatTimer = null, unreadKnown = null;
const adm = (path, method, data) => api('admin/' + path, method, data);
const fail = e => { if (e.status === 401) start(); else toast(e.message); };
const run = fn => async e => { e?.preventDefault?.(); try { await fn(e); } catch (err) { fail(err); } };
const tick = (name, label, on) => `<label class="tick"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${label}</label>`;
const field = (name, label, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const area = (name, label, value) => `<label>${label}<textarea name="${name}">${esc(value)}</textarea></label>`;
const int = v => { const s = String(v).replace(/[.,\s]/g, ''); return /^\d+$/.test(s) ? Number(s) : null; };

async function upload(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Ảnh tối đa 5 MB');
  return (await adm('upload', 'POST', {file})).url;
}

const loginForm = () => `<form class="card stack login" id="login"><h1>Quản trị cửa hàng</h1>
    <label>Email<input type="email" name="email" required autocomplete="username"></label>
    <label>Mật khẩu<input type="password" name="password" required autocomplete="current-password"></label>
    <p class="err" id="error" role="alert"></p><button class="primary">Đăng nhập</button>
    <p class="mute">Chưa có cửa hàng? <a href="dang-ky.html">Đăng ký mở cửa hàng</a> · <button type="button" class="link" id="forgot">Quên mật khẩu</button></p></form>`;

async function start() {
  if ($('#dialog').open) $('#dialog').close();
  if (RECOVERY) return newPassword();
  if (!auth.signedIn()) return showLogin();
  let me;
  try { me = await adm('me'); }
  catch (e) {
    if (e.status === 401) return showLogin();
    if (e.status === 404) { $('#app').innerHTML = `<p class="card login">${esc(e.message)}</p>`; return; }
    throw e;
  }
  if (!me.store) return createStore(me);
  shell();
}

function showLogin() {
  $('#app').innerHTML = loginForm();
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    $('#error').textContent = '';
    try { await auth.login(f.email.value.trim(), f.password.value); await start(); }
    catch (err) { $('#error').textContent = err.message; }
  };
  $('#forgot').onclick = run(async () => {
    const email = $('#login').elements.email.value.trim();
    if (!email) { $('#error').textContent = 'Nhập email vào ô Email trước, rồi bấm Quên mật khẩu.'; return; }
    await request('/auth/v1/recover?redirect_to=' + encodeURIComponent(new URL('quan-tri.html', document.baseURI).href), {method: 'POST', data: {email}});
    $('#error').textContent = 'Nếu email này có tài khoản, hệ thống đã gửi liên kết đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (cả mục Spam).';
  });
}

function newPassword() {
  $('#app').innerHTML = `<form class="card stack login" id="np"><h1>Đặt mật khẩu mới</h1>
    <label>Mật khẩu mới (ít nhất 8 ký tự)<input type="password" name="pw" required minlength="8" autocomplete="new-password"></label>
    <p class="err" id="error" role="alert"></p><button class="primary">Lưu mật khẩu</button></form>`;
  $('#np').onsubmit = async e => {
    e.preventDefault();
    try {
      await request('/auth/v1/user', {method: 'PUT', data: {password: e.target.elements.pw.value}, token: await accessToken()});
      RECOVERY = false; toast('Đã đổi mật khẩu'); start();
    } catch (err) { $('#error').textContent = err.status === 422 ? 'Mật khẩu chưa đủ mạnh hoặc trùng mật khẩu cũ.' : err.message; }
  };
}

function createStore(me) {
  $('#app').innerHTML = `<form class="card stack login" id="cs" style="max-width:520px"><h1>Tạo cửa hàng</h1>
    <p class="mute">Tài khoản ${esc(me.email)} chưa có cửa hàng. Điền vài thông tin để bắt đầu.</p>
    ${field('name', 'Tên cửa hàng *', '', 'required maxlength="100"')}
    <label>Đường dẫn riêng *<input name="slug" required maxlength="40" placeholder="vi-du-tiem-banh"></label><p class="mute" id="slugmsg"></p>
    ${field('phone', 'Số điện thoại liên hệ *', '', 'required maxlength="20" inputmode="tel"')}
    ${me.plans.length ? `<label>Gói dịch vụ<select name="plan">${me.plans.map(p => `<option value="${p.id}">${esc(planLine(p))}</option>`).join('')}</select></label>` : ''}
    <p class="err" id="error" role="alert"></p><div class="row"><button class="primary">Tạo cửa hàng</button><button type="button" id="out">Đăng xuất</button></div></form>`;
  const f = $('#cs').elements;
  f.name.oninput = () => { if (!f.slug.dataset.touched) f.slug.value = slugify(f.name.value); };
  f.slug.oninput = () => { f.slug.dataset.touched = 1; };
  f.slug.onblur = f.slug.onchange = async () => { f.slug.value = slugify(f.slug.value); const r = await api('slug-free', 'POST', {slug: f.slug.value}).catch(() => null); $('#slugmsg').textContent = r ? r.message : ''; };
  $('#out').onclick = run(async () => { await auth.logout(); start(); });
  $('#cs').onsubmit = async e => {
    e.preventDefault();
    $('#error').textContent = '';
    try { await adm('create-store', 'POST', {p_name: f.name.value.trim(), p_slug: slugify(f.slug.value), p_phone: f.phone.value.trim(), p_plan: f.plan?.value || ''}); await start(); }
    catch (err) { $('#error').textContent = err.message; }
  };
}

const csvCell = v => { const s = String(v ?? ''); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
function exportCsv(orders) {
  const rows = [['Mã đơn', 'Thời gian', 'Khách', 'Điện thoại', 'Nhận hàng', 'Địa chỉ', 'Sản phẩm', 'Tạm tính', 'Giảm giá', 'Phí giao', 'Tổng', 'Thanh toán', 'Đã thu', 'Trạng thái', 'Ghi chú'],
    ...orders.map(o => [o.code, when(o.created), o.name, o.phone, o.method === 'pickup' ? 'Tự lấy' : 'Giao hàng', o.address,
      o.items.map(i => `${i.name} ${i.variant} x${i.qty}`).join('; '), o.subtotal, o.discount, o.ship_fee, o.total, PAY[o.payment], o.paid ? 'Có' : 'Chưa', STATUS[o.status], o.note])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], {type: 'text/csv'}));
  a.download = 'don-hang.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function shell() {
  if (!ME.store.active && tab === 'report' && !shell.once) tab = 'plan';
  shell.once = true;
  $('#app').innerHTML = `<div class="admin"><nav class="side"><b>${esc(ME.store.name)}</b>
    ${Object.entries(TABS).map(([k, v]) => `<button data-tab="${k}">${v}</button>`).join('')}
    <a href="${esc(shopUrl(ME.store.slug))}" target="_blank" rel="noopener">Xem trang bán hàng</a><button id="logout">Đăng xuất</button></nav><main class="main"><div id="state" hidden></div><div id="main" style="display:grid;gap:18px;align-content:start;min-width:0"></div></main></div>`;
  drawState();
  $$('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; show(); }; });
  $('#logout').onclick = run(async () => { await auth.logout(); start(); });
  show();
}

const show = run(async () => {
  $$('[data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  await VIEWS[tab]($('#main'));
});

const vnd0 = n => Number(n || 0).toLocaleString('vi-VN') + ' đ';
const planLine = p => `${p.name} · ${p.price ? vnd0(p.price) : 'Liên hệ'} / ${p.months} tháng${p.max_products ? ` · tối đa ${p.max_products} sản phẩm` : ''}`;
const dmy = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('vi-VN') : '';
const slugify = v => plain(String(v)).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
let RECOVERY = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery' || sessionStorage.getItem('mt-hash') === 'recovery';
sessionStorage.removeItem('mt-hash');
function stateText(s) {
  if (s.status === 'locked') return 'Cửa hàng đang bị tạm khóa. Vui lòng liên hệ quản trị hệ thống.';
  if (s.active) return '';
  if (s.status === 'pending') return 'Cửa hàng chưa được kích hoạt: khách chưa xem được trang bán hàng. Bạn vẫn nhập sản phẩm và cấu hình trước được. Xem mục Gói dịch vụ để thanh toán và kích hoạt.';
  return `Gói dịch vụ đã hết hạn${s.paid_until ? ' ngày ' + dmy(s.paid_until) : ''}: trang bán hàng đang tạm ngưng. Xem mục Gói dịch vụ để gia hạn.`;
}
function drawState() {
  const t = stateText(ME.store);
  $('#state').hidden = !t;
  $('#state').innerHTML = t ? `<p class="card" style="border-left:4px solid #d97706;margin:0">${esc(t)}</p>` : '';
}

const VIEWS = {
  async plan(el) {
    const me = await adm('me');
    drawState();
    const s = me.store, pf = me.platform || {};
    const left = s.paid_until ? Math.round((new Date(s.paid_until + 'T00:00:00') - new Date(me.today + 'T00:00:00')) / 864e5) : null;
    const status = s.status === 'locked' ? 'Đang tạm khóa' : s.active ? 'Đang hoạt động' : s.status === 'pending' ? 'Chờ kích hoạt' : 'Đã hết hạn';
    const bank = pf.bank_account ? `<div class="box card stack"><b>Chuyển khoản phí dịch vụ</b><span>${esc(pf.bank_name)}</span><span>Số tài khoản: <b>${esc(pf.bank_account)}</b></span><span>Chủ tài khoản: ${esc(pf.bank_owner)}</span>
      <span>Nội dung chuyển khoản: <b>CH ${esc(s.slug)}</b></span>${s.plan?.price ? `<span>Số tiền (${esc(s.plan.name)}): <b>${vnd0(s.plan.price)}</b></span>` : ''}</div>` : '<p class="mute">Quản trị hệ thống sẽ liên hệ để báo cách thanh toán.</p>';
    const tel = (pf.phone || '').replace(/[^\d+]/g, ''), zalo = (pf.zalo || '').replace(/\D/g, '');
    el.innerHTML = `<h1>Gói dịch vụ</h1>
      <section class="card stack"><div class="two"><div><span class="mute">Trạng thái</span><br><b>${status}</b></div><div><span class="mute">Hạn sử dụng</span><br><b>${s.paid_until ? dmy(s.paid_until) + (left >= 0 ? ` (còn ${left} ngày)` : '') : 'Chưa có'}</b></div>
        <div><span class="mute">Gói</span><br><b>${s.plan ? esc(s.plan.name) : 'Chưa chọn'}</b></div><div><span class="mute">Sản phẩm</span><br><b>${s.products}${s.plan?.max_products ? ' / ' + s.plan.max_products : ''}</b></div></div>
        <div><span class="mute">Địa chỉ trang bán hàng</span><div class="row"><input readonly value="${esc(shopUrl(s.slug))}" id="mylink" style="flex:1;width:auto" aria-label="Địa chỉ trang bán hàng"><button id="copy2">Sao chép</button></div></div></section>
      ${s.status === 'pending' && me.plans.length ? `<section class="card stack"><h2>Chọn gói</h2><select id="plan" aria-label="Gói dịch vụ">${me.plans.map(p => `<option value="${p.id}" ${s.plan?.id === p.id ? 'selected' : ''}>${esc(planLine(p))}</option>`).join('')}</select>
        ${me.plans.some(p => p.note) ? `<div class="stack">${me.plans.filter(p => p.note).map(p => `<p class="mute pre"><b>${esc(p.name)}:</b> ${esc(p.note)}</p>`).join('')}</div>` : ''}<div><button class="primary" id="saveplan">Lưu gói đã chọn</button></div></section>` : ''}
      <section class="card stack"><h2>${s.active ? 'Gia hạn' : 'Thanh toán để kích hoạt'}</h2>${bank}
        ${pf.pay_note ? `<p class="pre">${esc(pf.pay_note)}</p>` : ''}
        <p class="mute">Sau khi nhận được tiền, quản trị hệ thống sẽ kích hoạt hoặc gia hạn cho cửa hàng của bạn.</p>
        ${tel || zalo ? `<p>Liên hệ: ${tel ? `<a href="tel:${esc(tel)}">${esc(pf.phone)}</a>` : ''}${zalo ? ` · <a href="https://zalo.me/${esc(zalo)}" target="_blank" rel="noopener">Nhắn Zalo</a>` : ''}</p>` : ''}</section>`;
    $('#copy2').onclick = run(async () => { await navigator.clipboard.writeText($('#mylink').value); toast('Đã sao chép'); });
    if ($('#saveplan')) $('#saveplan').onclick = run(async () => { await adm('choose-plan', 'POST', {p_plan: Number($('#plan').value)}); toast('Đã lưu gói'); show(); });
  },

  async report(el) {
    const r = await adm('report', 'POST', {days});
    const max = Math.max(1, ...r.days.map(d => d.total));
    el.innerHTML = `<div class="row between"><h1>Tổng quan</h1><select id="days" style="width:auto" aria-label="Khoảng thời gian">${[7, 30, 90].map(d => `<option value="${d}" ${d === days ? 'selected' : ''}>${d} ngày qua</option>`).join('')}</select></div>
      <div class="stats">${[['Đơn chờ xác nhận', r.pending], ['Số đơn', r.orders], ['Giá trị đơn', money(r.revenue)], ['Đã thu tiền', money(r.paid)], ['Đơn hủy', r.cancelled]].map(([k, v]) => `<div class="card"><span class="mute">${k}</span><strong class="num">${v}</strong></div>`).join('')}</div>
      <section class="card stack"><h2>Giá trị đơn theo ngày</h2><div class="bars">${r.days.map(d => `<i style="height:${d.total / max * 100}%" title="${d.day}: ${money(d.total)}"></i>`).join('')}</div>
      <div class="row between mute"><span>${r.days[0].day}</span><span>Cao nhất ${money(Math.max(...r.days.map(d => d.total)))}</span><span>${r.days.at(-1).day}</span></div></section>
      <section class="card stack"><h2>Sản phẩm bán chạy</h2><div class="scroll"><table><tr><th>Sản phẩm</th><th class="num">Số lượng</th><th class="num">Doanh số</th></tr>${r.top.map(t => `<tr><td>${esc(t.name)}</td><td class="num">${t.qty}</td><td class="num">${money(t.total)}</td></tr>`).join('') || '<tr><td colspan="3">Chưa có dữ liệu.</td></tr>'}</table></div></section>
      <section class="card stack"><h2>Chia sẻ trang đặt hàng</h2><div class="row"><input readonly value="${esc(shopUrl(ME.store.slug))}" id="link" style="flex:1;width:auto" aria-label="Liên kết"><button id="copy">Sao chép</button></div></section>`;
    $('#days').onchange = e => { days = Number(e.target.value); show(); };
    $('#copy').onclick = run(async () => { await navigator.clipboard.writeText($('#link').value); toast('Đã sao chép'); });
  },

  async orders(el) {
    const all = await adm('orders');
    el.innerHTML = `<div class="row between"><h1>Đơn hàng</h1><button id="csv">Xuất CSV</button></div>
      <div class="row"><input id="q" type="search" placeholder="Mã đơn, tên hoặc số điện thoại" aria-label="Tìm đơn" style="flex:1;width:auto">
      <select id="st" style="width:auto" aria-label="Trạng thái"><option value="">Mọi trạng thái</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${filter === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div class="card scroll" id="list"></div>`;
    const draw = () => {
      const q = plain($('#q').value.trim());
      filter = $('#st').value;
      const list = all.filter(o => (!filter || o.status === filter) && plain(`${o.code} ${o.name} ${o.phone}`).includes(q));
      $('#list').innerHTML = `<table><tr><th>Mã đơn</th><th>Thời gian</th><th>Khách hàng</th><th>Trạng thái</th><th>Thanh toán</th><th class="num">Tổng</th></tr>${list.map(o => `<tr><td><button class="link" data-order="${o.id}">${esc(o.code)}</button></td><td>${when(o.created)}</td><td>${esc(o.name)}<br><span class="mute">${esc(o.phone)}</span></td><td><span class="tag ${o.status}">${STATUS[o.status]}</span></td><td>${o.paid ? 'Đã thu' : 'Chưa thu'}</td><td class="num">${money(o.total)}</td></tr>`).join('') || '<tr><td colspan="6">Chưa có đơn nào.</td></tr>'}</table>`;
      $$('[data-order]').forEach(b => { b.onclick = () => orderDialog(all.find(o => o.id === Number(b.dataset.order))); });
    };
    $('#csv').onclick = () => exportCsv(all);
    $('#q').oninput = $('#st').onchange = draw;
    draw();
  },

  async chat(el) {
    let threads;
    try { threads = await adm('chat-threads'); }
    catch (e) { throw e; }
    el.innerHTML = `<div class="row between"><h1>Tin nhắn</h1><span class="mute">Khách nhắn từ nút “Chat với shop” trên trang bán hàng. Trang này tự làm mới mỗi 5 giây.</span></div>
      <div class="chatadm"><div class="card threads" id="threads"></div><div class="card convo" id="convo"><p class="mute">Chọn một cuộc trò chuyện bên trái.</p></div></div>`;
    drawThreads(threads);
    if (chatWith && threads.some(t => t.visitor === chatWith)) await openThread(chatWith);
    clearInterval(chatTimer);
    chatTimer = setInterval(async () => {
      if (tab !== 'chat' || !$('#threads')) { clearInterval(chatTimer); return; }
      try {
        drawThreads(await adm('chat-threads'));
        if (chatWith) drawMessages(await adm('chat-thread', 'POST', {p_visitor: chatWith}));
      } catch { /* thu lai lan sau */ }
    }, 5000);
  },

  async products(el) {
    const [list, cats] = await Promise.all([adm('products'), adm('categories')]);
    const names = Object.fromEntries(cats.map(c => [c.id, c.name]));
    el.innerHTML = `<div class="row between"><h1>Sản phẩm (${list.length})</h1><button class="primary" id="new">Thêm sản phẩm</button></div>
      <input id="q" type="search" placeholder="Tìm theo tên hoặc mã SKU" aria-label="Tìm sản phẩm"><div class="card scroll" id="list"></div>`;
    const draw = () => {
      const q = plain($('#q').value.trim());
      $('#list').innerHTML = `<table><tr><th></th><th>Sản phẩm</th><th>Danh mục</th><th>Hiển thị</th><th class="num">Giá từ</th></tr>${list.filter(p => plain(p.name + ' ' + p.sku).includes(q)).map(p => `<tr><td><div class="pic mini">${pic(p)}</div></td><td><button class="link" data-p="${p.id}">${esc(p.name)}</button><br><span class="mute">${esc(p.sku)}</span></td><td>${p.categories.map(c => esc(names[c])).join(', ')}</td><td>${!p.visible ? 'Đang ẩn' : p.available ? 'Đang bán' : 'Tạm hết'}</td><td class="num">${money(Math.min(...p.variants.map(v => v.price)))}</td></tr>`).join('') || '<tr><td colspan="5">Không có sản phẩm.</td></tr>'}</table>`;
      $$('[data-p]').forEach(b => { b.onclick = () => productDialog(list.find(p => p.id === Number(b.dataset.p)), cats); });
    };
    $('#q').oninput = draw;
    $('#new').onclick = () => productDialog(null, cats);
    draw();
  },

  async categories(el) {
    const list = await adm('categories');
    el.innerHTML = `<div class="row between"><h1>Danh mục</h1><button class="primary" id="new">Tạo danh mục</button></div>
      <p class="mute">Danh mục ghim luôn đứng đầu. Sản phẩm chỉ nằm trong danh mục ẩn sẽ không hiện trên trang bán hàng.</p>
      <div class="card scroll"><table><tr><th>Tên</th><th>Trạng thái</th><th>Thứ tự</th></tr>${list.map((c, i) => `<tr><td><button class="link" data-c="${i}">${esc(c.name)}</button></td><td>${c.visible ? 'Hiển thị' : 'Ẩn'}${c.pinned ? ', đã ghim' : ''}</td><td><button data-move="${i},-1" aria-label="Lên" ${i ? '' : 'disabled'}>↑</button> <button data-move="${i},1" aria-label="Xuống" ${i < list.length - 1 ? '' : 'disabled'}>↓</button></td></tr>`).join('') || '<tr><td colspan="3">Chưa có danh mục.</td></tr>'}</table></div>`;
    const edit = c => formDialog(c ? 'Sửa danh mục' : 'Tạo danh mục', 'categories', c, field('name', 'Tên danh mục *', c?.name, 'required maxlength="100"') + tick('visible', 'Hiển thị trên trang bán hàng', c ? c.visible : true) + tick('pinned', 'Ghim lên đầu', c?.pinned),
      f => ({name: f.name.value, visible: f.visible.checked, pinned: f.pinned.checked}));
    $('#new').onclick = () => edit();
    $$('[data-c]').forEach(b => { b.onclick = () => edit(list[b.dataset.c]); });
    $$('[data-move]').forEach(b => { b.onclick = run(async () => {
      const [i, n] = b.dataset.move.split(',').map(Number), ids = list.map(c => c.id);
      [ids[i], ids[i + n]] = [ids[i + n], ids[i]];
      await adm('category-order', 'PUT', {ids});
      show();
    }); });
  },

  async coupons(el) {
    const list = await adm('coupons');
    el.innerHTML = `<div class="row between"><h1>Mã giảm giá</h1><button class="primary" id="new">Tạo mã</button></div>
      <div class="card scroll"><table><tr><th>Mã</th><th>Mức giảm</th><th>Đơn từ</th><th>Đã dùng</th><th>Trạng thái</th></tr>${list.map((c, i) => `<tr><td><button class="link" data-c="${i}">${esc(c.code)}</button></td><td>${c.kind === 'percent' ? c.value + '%' : money(c.value)}</td><td>${money(c.min_total)}</td><td>${c.used}${c.max_uses ? '/' + c.max_uses : ''}</td><td>${c.active ? 'Đang chạy' : 'Tạm dừng'}</td></tr>`).join('') || '<tr><td colspan="5">Chưa có mã nào.</td></tr>'}</table></div>`;
    const edit = c => formDialog(c ? 'Sửa mã' : 'Tạo mã', 'coupons', c, field('code', 'Mã *', c?.code, 'required maxlength="40"') + `<div class="two"><label>Loại<select name="kind"><option value="percent">Phần trăm</option><option value="amount" ${c?.kind === 'amount' ? 'selected' : ''}>Số tiền</option></select></label>`
      + field('value', 'Mức giảm *', c?.value, 'required inputmode="numeric"') + field('min_total', 'Đơn tối thiểu', c?.min_total ?? 0, 'inputmode="numeric"') + field('max_uses', 'Số lượt tối đa (0 = không giới hạn)', c?.max_uses ?? 0, 'inputmode="numeric"') + '</div>' + tick('active', 'Đang chạy', c ? c.active : true),
      f => ({code: f.code.value, kind: f.kind.value, value: int(f.value.value), min_total: int(f.min_total.value), max_uses: int(f.max_uses.value), active: f.active.checked}));
    $('#new').onclick = () => edit();
    $$('[data-c]').forEach(b => { b.onclick = () => edit(list[b.dataset.c]); });
  },

  async customers(el) {
    const list = await adm('customers');
    el.innerHTML = `<h1>Khách hàng (${list.length})</h1><div class="card scroll"><table><tr><th>Khách</th><th>Địa chỉ gần nhất</th><th>Đơn gần nhất</th><th class="num">Số đơn</th><th class="num">Tổng mua</th></tr>${list.map(c => `<tr><td>${esc(c.name)}<br><span class="mute">${esc(c.phone)}</span></td><td>${esc(c.address)}</td><td>${when(c.last)}</td><td class="num">${c.orders}</td><td class="num">${money(c.total)}</td></tr>`).join('') || '<tr><td colspan="5">Chưa có khách hàng.</td></tr>'}</table></div>`;
  },

  async settings(el) {
    const s = await adm('settings');
    let banner = s.banner;
    const policy = (k, label) => `<div class="stack">${tick(k + '_show', 'Hiện “' + label + '” trên trang bán hàng', s[k + '_show'])}${area(k + '_text', label, s[k + '_text'])}</div>`;
    const ship = x => `<div class="row shiprow"><input class="sn" placeholder="Tên, ví dụ: Nội thành" aria-label="Tên dịch vụ" value="${esc(x.name)}" style="flex:2;width:auto"><input class="sf" placeholder="Phí" aria-label="Phí giao" inputmode="numeric" value="${esc(x.fee)}" style="flex:1;width:auto"><button type="button" class="danger" data-rm>Bỏ</button></div>`;
    el.innerHTML = `<form id="cfg" class="stack"><h1>Cấu hình</h1>
      <section class="card stack"><h2>Thông tin cửa hàng</h2>${field('name', 'Tên cửa hàng *', s.name, 'required')}${area('description', 'Mô tả ngắn', s.description)}
        <div class="two">${field('phone', 'Số điện thoại', s.phone)}${field('address', 'Địa chỉ', s.address)}${field('zalo', 'Số Zalo', s.zalo)}${field('messenger', 'Tên hoặc ID trang Facebook', s.messenger)}</div>
        ${area('notice', 'Lời nhắn cho khách', s.notice)}${area('about', 'Bài giới thiệu', s.about)}
        <label>Ảnh đầu trang (JPG, PNG, WebP, tối đa 5 MB)<input type="file" id="banner" accept="image/png,image/jpeg,image/webp"></label><div class="imgs" id="bn"></div></section>
      <section class="card stack"><h2>Bán hàng</h2>${tick('open', 'Đang nhận đơn', s.open)}${tick('auto_approve', 'Tự động duyệt đơn mới', s.auto_approve)}${tick('coupon_on', 'Cho khách nhập mã giảm giá', s.coupon_on)}${tick('ship_on', 'Tính phí giao hàng theo bảng dưới đây', s.ship_on)}
        <div class="stack" id="ships">${s.ship_services.map(ship).join('')}</div><div><button type="button" id="addship">Thêm mức phí</button></div></section>
      <section class="card stack"><h2>Thanh toán</h2>${tick('pay_cod', 'Thanh toán khi nhận hàng', s.pay_cod)}${tick('pay_transfer', 'Chuyển khoản', s.pay_transfer)}
        <div class="two">${field('bank_name', 'Ngân hàng', s.bank_name)}${field('bank_account', 'Số tài khoản', s.bank_account)}${field('bank_owner', 'Chủ tài khoản', s.bank_owner)}</div>${area('pay_note', 'Quy định thanh toán', s.pay_note)}</section>
      <section class="card stack"><h2>Chính sách</h2>${policy('privacy', 'Bảo mật thông tin')}${policy('terms', 'Điều kiện giao dịch')}${policy('delivery', 'Vận chuyển và giao nhận')}</section>
      <div><button class="primary">Lưu cấu hình</button></div></form>`;
    const drawBanner = () => {
      $('#bn').innerHTML = banner ? `<div><img src="${esc(banner)}" alt="Ảnh đầu trang"><button type="button" id="nobn">Bỏ ảnh</button></div>` : '';
      if (banner) $('#nobn').onclick = () => { banner = ''; drawBanner(); };
    };
    drawBanner();
    $('#banner').onchange = run(async e => { if (e.target.files[0]) { banner = await upload(e.target.files[0]); drawBanner(); } });
    $('#addship').onclick = () => $('#ships').insertAdjacentHTML('beforeend', ship({name: '', fee: ''}));
    $('#ships').onclick = e => { if (e.target.matches('[data-rm]')) e.target.closest('.shiprow').remove(); };
    $('#cfg').onsubmit = run(async e => {
      const out = {banner, ship_services: $$('.shiprow').map(r => ({name: $('.sn', r).value, fee: int($('.sf', r).value)}))};
      $$('[name]', e.target).forEach(i => { out[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
      await adm('settings', 'PUT', out);
      toast('Đã lưu cấu hình');
    });
  },
};

// ---------- tin nhắn ----------
let threadList = [];
const who = t => t.name || (t.phone ? t.phone : 'Khách ' + t.visitor.slice(0, 4).toUpperCase());
function drawThreads(list) {
  threadList = list;
  const unread = list.reduce((s, t) => s + Number(t.unread), 0);
  const b = $('[data-tab="chat"]');
  if (b) b.textContent = 'Tin nhắn' + (unread ? ` (${unread})` : '');
  $('#threads').innerHTML = list.map(t => `<button class="thread ${t.visitor === chatWith ? 'on' : ''}" data-v="${esc(t.visitor)}">
    <span class="row between"><b>${esc(who(t))}</b><span class="mute">${when(t.last)}</span></span>
    <span class="row between"><span class="mute snip">${t.sender === 'shop' ? 'Bạn: ' : ''}${esc(t.body)}</span>${Number(t.unread) ? `<span class="dot">${t.unread}</span>` : ''}</span></button>`).join('')
    || '<p class="mute">Chưa có khách nào nhắn tin.</p>';
  $$('#threads [data-v]').forEach(b => { b.onclick = run(() => openThread(b.dataset.v)); });
}
async function openThread(v) {
  chatWith = v;
  const t = threadList.find(x => x.visitor === v) || {visitor: v, name: '', phone: ''};
  $$('#threads .thread').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  const tel = t.phone.replace(/[^\d+]/g, '');
  $('#convo').innerHTML = `<div class="row between chathead"><div><b>${esc(who(t))}</b>${t.phone ? `<br><a href="tel:${esc(tel)}">${esc(t.phone)}</a> · <a href="https://zalo.me/${esc(tel.replace(/\D/g, ''))}" target="_blank" rel="noopener">Zalo</a>` : '<br><span class="mute">Khách chưa để lại số điện thoại</span>'}</div></div>
    <div class="msgs" id="msgs"></div>
    <form id="rep" class="row reply"><textarea name="body" maxlength="1000" placeholder="Nhập câu trả lời… (Enter để gửi, Shift+Enter xuống dòng)" aria-label="Trả lời" style="flex:1;width:auto;min-height:46px"></textarea><button class="primary">Gửi</button></form>`;
  drawMessages(await adm('chat-thread', 'POST', {p_visitor: v}));
  const f = $('#rep');
  f.body.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };
  f.onsubmit = run(async () => {
    const body = f.body.value.trim();
    if (!body) return;
    f.querySelector('button').disabled = true;
    try {
      await adm('chat-reply', 'POST', {p_visitor: v, p_body: body});
      f.body.value = '';
      drawMessages(await adm('chat-thread', 'POST', {p_visitor: v}));
      drawThreads(await adm('chat-threads'));
    } finally { f.querySelector('button').disabled = false; f.body.focus(); }
  });
  f.body.focus();
  if (Number(t.unread)) drawThreads(await adm('chat-threads'));
}
function drawMessages(list) {
  const el = $('#msgs');
  if (!el) return;
  const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  el.innerHTML = list.map(m => `<div class="bub ${m.sender === 'shop' ? 'me' : 'them'}"><span class="pre">${esc(m.body)}</span><small>${when(m.created)}</small></div>`).join('');
  if (bottom || !el.dataset.once) { el.scrollTop = el.scrollHeight; el.dataset.once = 1; }
}
function formDialog(title, path, row, html, read) {
  openDialog(`<h2>${title}</h2><form id="f" class="stack">${html}<div class="row"><button class="primary">Lưu</button><button type="button" data-close>Hủy</button>${row ? '<button type="button" class="danger" id="del">Xóa</button>' : ''}</div></form>`);
  $('#f').onsubmit = run(async e => {
    await adm(path + (row ? '/' + row.id : ''), row ? 'PUT' : 'POST', read(e.target.elements));
    $('#dialog').close();
    toast('Đã lưu');
    show();
  });
  if (row) $('#del').onclick = run(async () => {
    if (!confirm('Xóa vĩnh viễn mục này?')) return;
    await adm(path + '/' + row.id, 'DELETE');
    $('#dialog').close();
    show();
  });
}

function productDialog(p, cats) {
  const images = [...(p?.images || [])];
  const meta = readMeta(p?.description);
  const variant = (v, i) => `<div class="row vrow"><input class="vn" placeholder="Đơn vị / phiên bản, ví dụ: Thùng" aria-label="Đơn vị hoặc tên phiên bản" value="${esc(v.name)}" style="flex:2;width:auto"><input class="vp" placeholder="Giá bán" aria-label="Giá bán" inputmode="numeric" value="${esc(v.price)}" required style="flex:1;width:auto"><input class="vo" placeholder="Giá gốc (gạch)" aria-label="Giá gốc trước khi giảm" inputmode="numeric" value="${esc(meta.old[i] || '')}" style="flex:1;width:auto"><button type="button" class="danger" data-rm>Bỏ</button></div>`;
  formDialog(p ? 'Sửa sản phẩm' : 'Thêm sản phẩm', 'products', p,
    field('name', 'Tên sản phẩm *', p?.name, 'required maxlength="200"') + field('sku', 'Mã SKU', p?.sku, 'maxlength="60"') + field('pack', 'Quy cách (hiện dưới tên, ví dụ: 24 hộp/thùng)', meta.pack, 'maxlength="80"') + area('description', 'Mô tả', meta.text)
    + `<b>Phiên bản và giá bán</b><p class="mute">Một phiên bản: ô đầu là đơn vị bán (Thùng, Hộp, Gói…), hiện sau giá. Giá gốc lớn hơn giá bán sẽ hiện giá gạch và nhãn giảm %.</p><div class="stack" id="vars">${(p?.variants || [{name: 'Mặc định', price: ''}]).map(variant).join('')}</div><div><button type="button" id="addv">Thêm phiên bản</button></div>
    <b>Danh mục</b><div class="row">${cats.map(c => `<label class="tick"><input type="checkbox" class="pc" value="${c.id}" ${p?.categories.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div>
    <label>Thêm ảnh<input type="file" id="files" multiple accept="image/png,image/jpeg,image/webp"></label><div class="imgs" id="imgs"></div>`
    + tick('visible', 'Hiện trên trang bán hàng', p ? p.visible : true) + tick('available', 'Còn hàng', p ? p.available : true),
    f => ({name: f.name.value, sku: f.sku.value, description: writeMeta(f.pack.value, $$('.vrow').map(r => int($('.vo', r).value) || 0), f.description.value), images, visible: f.visible.checked, available: f.available.checked,
      variants: $$('.vrow').map(r => ({name: $('.vn', r).value, price: int($('.vp', r).value)})), categories: $$('.pc:checked').map(c => Number(c.value))}));
  const draw = () => { $('#imgs').innerHTML = images.map((s, i) => `<div><img src="${esc(s)}" alt="Ảnh ${i + 1}"><button type="button" data-first="${i}" ${i ? '' : 'disabled'}>${i ? 'Làm ảnh chính' : 'Ảnh chính'}</button><button type="button" class="danger" data-drop="${i}">Bỏ</button></div>`).join(''); };
  draw();
  $('#imgs').onclick = e => {
    const d = e.target.dataset;
    if (d.drop) images.splice(d.drop, 1);
    if (d.first) images.unshift(images.splice(d.first, 1)[0]);
    draw();
  };
  $('#files').onchange = run(async e => { for (const file of e.target.files) { images.push(await upload(file)); draw(); } e.target.value = ''; });
  $('#addv').onclick = () => $('#vars').insertAdjacentHTML('beforeend', variant({name: '', price: ''}, -1));
  $('#vars').onclick = e => { if (e.target.matches('[data-rm]') && $$('.vrow').length > 1) e.target.closest('.vrow').remove(); };
}

function orderDialog(o) {
  openDialog(`<div class="row between"><h2>Đơn ${esc(o.code)}</h2><span class="tag ${o.status}">${STATUS[o.status]}</span></div>
    <p>${esc(o.name)} · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a><br>${o.method === 'pickup' ? 'Tự lấy hàng' : 'Giao tới: ' + esc(o.address)}<br>${PAY[o.payment]} · ${when(o.created)}</p>
    ${o.note ? `<p class="card pre">Khách ghi chú: ${esc(o.note)}</p>` : ''}<div>${itemRows(o.items)}${totals(o)}</div>
    <form id="f" class="stack noprint"><div class="two"><label>Trạng thái<select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    ${field('ship_fee', 'Phí giao hàng', o.ship_fee, 'inputmode="numeric"')}</div>${tick('paid', 'Đã thu tiền', o.paid)}${area('admin_note', 'Ghi chú nội bộ', o.admin_note)}
    <div class="row"><button class="primary">Lưu</button><button type="button" id="print">In đơn</button><button type="button" data-close>Đóng</button></div></form>`);
  $('#print').onclick = () => print();
  $('#f').onsubmit = run(async e => {
    const f = e.target.elements;
    await adm('orders/' + o.id, 'PUT', {status: f.status.value, ship_fee: int(f.ship_fee.value), paid: f.paid.checked, admin_note: f.admin_note.value});
    $('#dialog').close();
    toast('Đã cập nhật đơn');
    show();
  });
}

// Bao don moi khi trang quan tri dang mo
setInterval(async () => {
  if (!$('#main')) return;
  try {
    const {pending} = await adm('report', 'POST', {days: 7});
    if (known !== null && pending > known) { toast('Có đơn hàng mới'); if (tab === 'orders' && !$('#dialog').open && !$('#q').value) show(); }
    known = pending;
    if (tab !== 'chat') {
      const unread = (await adm('chat-threads').catch(() => [])).reduce((s, t) => s + Number(t.unread), 0);
      const b = $('[data-tab="chat"]');
      if (b) b.textContent = 'Tin nhắn' + (unread ? ` (${unread})` : '');
      if (unreadKnown !== null && unread > unreadKnown) toast('Có tin nhắn mới của khách');
      unreadKnown = unread;
    }
    document.title = (pending ? `(${pending}) ` : '') + 'Quản trị · ' + ME.store.name;
  } catch { /* thu lai o lan sau */ }
}, 15000);

start().catch(fail);
