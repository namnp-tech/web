'use strict';
// Trang của chủ hệ thống: duyệt, kích hoạt, gia hạn, khóa người bán; đặt gói và giá; thông tin nhận tiền.
const TABS = {stores: 'Người bán', payments: 'Đã thu tiền', plans: 'Gói dịch vụ', platform: 'Thông tin hệ thống'};
let tab = 'stores', q = '', st = '';
const own = (path, method, data) => api('owner/' + path, method, data);
const fail = e => { if (e.status === 401) start(); else toast(e.message); };
const run = fn => async e => { e?.preventDefault?.(); try { await fn(e); } catch (err) { fail(err); } };
const tick = (name, label, on) => `<label class="tick"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${label}</label>`;
const field = (name, label, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${extra}></label>`;
const area = (name, label, value) => `<label>${label}<textarea name="${name}">${esc(value ?? '')}</textarea></label>`;
const int = v => { const s = String(v).replace(/[.,\s]/g, ''); return /^\d+$/.test(s) ? Number(s) : null; };
const dmy = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('vi-VN') : '';
const iso = d => d.toISOString().slice(0, 10);
let me = null, plans = [];

const STATE = s => s.status === 'locked' ? ['Đã khóa', 'cancelled'] : s.active ? ['Đang hoạt động', 'done'] : s.status === 'pending' ? ['Chờ kích hoạt', 'new'] : ['Hết hạn', 'shipping'];
const daysLeft = s => s.paid_until ? Math.round((new Date(s.paid_until + 'T00:00:00') - new Date(me.today + 'T00:00:00')) / 864e5) : null;

async function start() {
  if ($('#dialog').open) $('#dialog').close();
  if (!auth.signedIn()) return login();
  try { me = await api('admin/me'); }
  catch (e) { if (e.status === 401) return login(); if (e.status === 404) return setup(); throw e; }
  if (!me.is_admin) {
    $('#app').innerHTML = `<div class="card stack login" style="max-width:640px"><h1>Chưa có quyền chủ hệ thống</h1>
      <p>Tài khoản <b>${esc(me.email)}</b> chưa là chủ hệ thống. Nếu đây là tài khoản của thầy, mở Supabase, SQL Editor, dán dòng dưới rồi bấm Run, sau đó tải lại trang này:</p>
      <textarea readonly id="line" rows="3">insert into public.mt_admins (user_id) select id from auth.users where lower(email) = lower('${esc(me.email)}') on conflict do nothing;</textarea>
      <div class="row"><button id="cp">Sao chép lệnh</button><button id="out">Đăng xuất</button></div></div>`;
    $('#cp').onclick = run(async () => { await navigator.clipboard.writeText($('#line').value); toast('Đã sao chép'); });
    $('#out').onclick = run(async () => { await auth.logout(); start(); });
    return;
  }
  shell();
}

// Chưa chạy setup.sql: hướng dẫn cài, lệnh đã điền sẵn email đang đăng nhập
function setup() {
  let email = '';
  try { email = JSON.parse(atob(readSession().access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch { /* không đọc được */ }
  $('#app').innerHTML = `<div class="card stack login" style="max-width:640px"><h1>Cài đặt hệ thống (làm 1 lần)</h1>
    <p>Hệ thống chưa được cài trong Supabase. Tài khoản <b>${esc(email)}</b> sẽ là chủ hệ thống.</p>
    <ol class="stack" style="margin:0;padding-left:20px"><li>Bấm <b>Sao chép lệnh cài đặt</b> bên dưới.</li>
      <li>Mở Supabase của cửa hàng, vào <b>SQL Editor</b>, bấm <b>New query</b>, dán vào rồi bấm <b>Run</b>.</li>
      <li>Kết quả cuối cùng hiện dòng bắt đầu bằng <b>XONG</b>. Quay lại đây, bấm <b>Kiểm tra lại</b>.</li></ol>
    <p class="err" id="error" role="alert"></p>
    <div class="row"><button class="primary" id="copysql">Sao chép lệnh cài đặt</button><button id="again">Kiểm tra lại</button><button id="out">Đăng xuất</button></div></div>`;
  $('#copysql').onclick = run(async () => {
    if (!email) { $('#error').textContent = 'Không đọc được email đăng nhập, vui lòng đăng xuất rồi đăng nhập lại.'; return; }
    const sql = await (await fetch('setup.sql', {cache: 'no-store'})).text();
    await navigator.clipboard.writeText(sql.replace(/EMAIL_CUA_THAY/g, email.replace(/'/g, "''")));
    toast('Đã sao chép lệnh cài đặt');
  });
  $('#again').onclick = run(() => start());
  $('#out').onclick = run(async () => { await auth.logout(); start(); });
}

function login() {
  $('#app').innerHTML = `<form class="card stack login" id="login"><h1>Chủ hệ thống</h1>
    <label>Email<input type="email" name="email" required autocomplete="username"></label>
    <label>Mật khẩu<input type="password" name="password" required autocomplete="current-password"></label>
    <p class="err" id="error" role="alert"></p><button class="primary">Đăng nhập</button>
    <p class="mute">Đăng nhập bằng tài khoản chủ hệ thống.</p></form>`;
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    try { await auth.login(f.email.value.trim(), f.password.value); await start(); }
    catch (err) { $('#error').textContent = err.message; }
  };
}

function shell() {
  $('#app').innerHTML = `<div class="admin"><nav class="side"><b>Chủ hệ thống</b>
    ${Object.entries(TABS).map(([k, v]) => `<button data-tab="${k}">${v}</button>`).join('')}
    <a href="./" target="_blank" rel="noopener">Xem trang giới thiệu</a><a href="quan-tri.html" target="_blank" rel="noopener">Trang quản trị người bán</a><button id="logout">Đăng xuất</button></nav>
    <main class="main" id="main"></main></div>`;
  $$('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; show(); }; });
  $('#logout').onclick = run(async () => { await auth.logout(); start(); });
  show();
}

const show = run(async () => {
  $$('[data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  plans = await own('plans');
  await VIEWS[tab]($('#main'));
});

const planText = p => `${p.name} · ${p.price ? money(p.price) : 'chưa đặt giá'} / ${p.months} tháng${p.active ? '' : ' (đang ẩn)'}`;

const VIEWS = {
  async stores(el) {
    const all = await own('stores');
    const soon = all.filter(s => s.active && daysLeft(s) <= 7).length;
    el.innerHTML = `<h1>Người bán</h1>
      <div class="stats">${[['Tổng số cửa hàng', all.length], ['Chờ kích hoạt', all.filter(s => s.status === 'pending').length], ['Đang hoạt động', all.filter(s => s.active).length],
        ['Hết hạn trong 7 ngày', soon], ['Tổng đã thu', money(all.reduce((t, s) => t + Number(s.collected), 0))]].map(([k, v]) => `<div class="card"><span class="mute">${k}</span><strong class="num">${v}</strong></div>`).join('')}</div>
      ${plans.length ? '' : '<p class="card">Chưa có gói dịch vụ nào. Vào mục <b>Gói dịch vụ</b> để đặt tên gói, giá và số tháng, rồi vào <b>Thông tin hệ thống</b> để điền tài khoản nhận tiền.</p>'}
      <div class="row"><input id="q" type="search" placeholder="Tên, đường dẫn, email hoặc SĐT" aria-label="Tìm người bán" value="${esc(q)}" style="flex:1;width:auto">
      <select id="st" style="width:auto" aria-label="Trạng thái"><option value="">Mọi trạng thái</option>${['Chờ kích hoạt', 'Đang hoạt động', 'Hết hạn', 'Đã khóa'].map(v => `<option ${st === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="card scroll" id="list"></div>`;
    const draw = () => {
      q = $('#q').value.trim(); st = $('#st').value;
      const k = plain(q);
      const list = all.filter(s => (!st || STATE(s)[0] === st) && plain(`${s.name} ${s.slug} ${s.email} ${s.phone}`).includes(k));
      $('#list').innerHTML = `<table><tr><th>Cửa hàng</th><th>Liên hệ</th><th>Gói</th><th>Trạng thái</th><th>Hạn dùng</th><th class="num">Đã thu</th><th>Việc</th></tr>${list.map(s => {
        const [label, cls] = STATE(s), left = daysLeft(s);
        return `<tr><td><b>${esc(s.name)}</b><br><a href="${esc(shopUrl(s.slug))}" target="_blank" rel="noopener">${esc(s.slug)}</a><br><span class="mute">${s.products} SP · ${s.orders} đơn · ĐK ${when(s.created)}</span>${s.owner_note ? `<br><span class="mute pre">${esc(s.owner_note)}</span>` : ''}</td>
          <td>${esc(s.email)}<br><span class="mute">${esc(s.phone)}</span></td><td>${esc(s.plan || 'Chưa chọn')}</td><td><span class="tag ${cls}">${label}</span></td>
          <td>${s.paid_until ? dmy(s.paid_until) + (left !== null && left >= 0 ? `<br><span class="mute">còn ${left} ngày</span>` : '') : '—'}</td><td class="num">${money(s.collected)}</td>
          <td><button class="primary" data-act="${s.id}">${s.paid_until ? 'Gia hạn' : 'Kích hoạt'}</button> <button data-edit="${s.id}">Sửa</button></td></tr>`;
      }).join('') || '<tr><td colspan="7">Chưa có người bán nào.</td></tr>'}</table>`;
      $$('[data-act]').forEach(b => { b.onclick = () => activate(all.find(s => s.id === Number(b.dataset.act))); });
      $$('[data-edit]').forEach(b => { b.onclick = () => editStore(all.find(s => s.id === Number(b.dataset.edit))); });
    };
    $('#q').oninput = $('#st').onchange = draw;
    draw();
  },

  async payments(el) {
    const list = await own('payments', 'POST', {p_store: null});
    el.innerHTML = `<div class="row between"><h1>Đã thu tiền</h1><strong class="num">${money(list.reduce((t, p) => t + Number(p.amount), 0))}</strong></div>
      <div class="card scroll"><table><tr><th>Ngày ghi</th><th>Cửa hàng</th><th>Gói</th><th>Số tháng</th><th class="num">Số tiền</th><th>Hạn mới</th><th>Ghi chú</th></tr>${list.map(p => `<tr><td>${when(p.created)}</td><td>${esc(p.store)}<br><span class="mute">${esc(p.slug)}</span></td><td>${esc(p.plan_name)}</td><td>${p.months}</td><td class="num">${money(p.amount)}</td><td>${dmy(p.paid_until)}</td><td class="pre">${esc(p.note)}</td></tr>`).join('') || '<tr><td colspan="7">Chưa có khoản thu nào.</td></tr>'}</table></div>`;
  },

  async plans(el) {
    el.innerHTML = `<div class="row between"><h1>Gói dịch vụ</h1><button class="primary" id="new">Thêm gói</button></div>
      <p class="mute">Thầy tự đặt tên gói, giá và số tháng. Gói đang hiện sẽ có trên trang giới thiệu và trang đăng ký. Số sản phẩm tối đa để 0 là không giới hạn.</p>
      <div class="card scroll"><table><tr><th>Tên gói</th><th class="num">Giá</th><th>Số tháng</th><th>Sản phẩm tối đa</th><th>Hiện</th></tr>${plans.map((p, i) => `<tr><td><button class="link" data-p="${i}">${esc(p.name)}</button>${p.note ? `<br><span class="mute pre">${esc(p.note)}</span>` : ''}</td><td class="num">${money(p.price)}</td><td>${p.months}</td><td>${p.max_products || 'Không giới hạn'}</td><td>${p.active ? 'Đang hiện' : 'Đang ẩn'}</td></tr>`).join('') || '<tr><td colspan="5">Chưa có gói nào.</td></tr>'}</table></div>`;
    const edit = p => {
      openDialog(`<h2>${p ? 'Sửa gói' : 'Thêm gói'}</h2><form id="f" class="stack">${field('name', 'Tên gói *', p?.name, 'required maxlength="80"')}
        <div class="two">${field('price', 'Giá (đồng) *', p?.price, 'required inputmode="numeric"')}${field('months', 'Số tháng *', p?.months ?? 1, 'required inputmode="numeric"')}
        ${field('max_products', 'Sản phẩm tối đa (0 = không giới hạn)', p?.max_products ?? 0, 'inputmode="numeric"')}${field('position', 'Thứ tự hiển thị', p?.position ?? 0, 'inputmode="numeric"')}</div>
        ${area('note', 'Quyền lợi (mỗi dòng một ý)', p?.note)}${tick('active', 'Hiện trên trang giới thiệu và đăng ký', p ? p.active : true)}
        <p class="err" id="ferr" role="alert"></p><div class="row"><button class="primary">Lưu</button><button type="button" data-close>Hủy</button>${p ? '<button type="button" class="danger" id="del">Xóa</button>' : ''}</div></form>`);
      $('#f').onsubmit = run(async e => {
        const f = e.target.elements;
        const data = {name: f.name.value.trim(), price: int(f.price.value), months: int(f.months.value), max_products: int(f.max_products.value) ?? 0, position: int(f.position.value) ?? 0, note: f.note.value.trim(), active: f.active.checked};
        if (!data.name || data.price === null || !data.months) { $('#ferr').textContent = 'Nhập tên gói, giá và số tháng (số nguyên)'; return; }
        await own('plans' + (p ? '/' + p.id : ''), p ? 'PUT' : 'POST', data);
        $('#dialog').close(); toast('Đã lưu gói'); show();
      });
      if (p) $('#del').onclick = run(async () => {
        if (!confirm('Xóa gói này? Cửa hàng đang dùng gói sẽ thành "Chưa chọn". Muốn ngừng bán gói thì nên bỏ chọn "Hiện" thay vì xóa.')) return;
        await own('plans/' + p.id, 'DELETE'); $('#dialog').close(); show();
      });
    };
    $('#new').onclick = () => edit();
    $$('[data-p]').forEach(b => { b.onclick = () => edit(plans[b.dataset.p]); });
  },

  async platform(el) {
    me = await api('admin/me');
    const p = me.platform || {};
    el.innerHTML = `<form id="pf" class="stack"><h1>Thông tin hệ thống</h1>
      <section class="card stack"><h2>Trang giới thiệu</h2>${field('name', 'Tên hệ thống', p.name, 'maxlength="200" placeholder="Ví dụ: Cửa hàng online"')}${area('intro', 'Lời giới thiệu', p.intro)}
        <div class="two">${field('phone', 'Số điện thoại hỗ trợ', p.phone)}${field('zalo', 'Số Zalo', p.zalo)}${field('email', 'Email liên hệ', p.email)}</div></section>
      <section class="card stack"><h2>Tài khoản nhận phí dịch vụ</h2><p class="mute">Người bán chưa kích hoạt hoặc sắp hết hạn sẽ thấy thông tin này, kèm nội dung chuyển khoản "CH" và đường dẫn cửa hàng của họ.</p>
        <div class="two">${field('bank_name', 'Ngân hàng', p.bank_name)}${field('bank_account', 'Số tài khoản', p.bank_account)}${field('bank_owner', 'Chủ tài khoản', p.bank_owner)}</div>
        ${area('pay_note', 'Ghi chú thanh toán cho người bán', p.pay_note)}</section>
      <div><button class="primary">Lưu</button></div></form>`;
    $('#pf').onsubmit = run(async e => {
      const out = {};
      $$('[name]', e.target).forEach(i => { out[i.name] = i.value.trim(); });
      await own('platform', 'POST', out);
      toast('Đã lưu thông tin hệ thống');
    });
  },
};

function activate(s) {
  const opts = plans.map(p => `<option value="${p.id}" ${p.id === s.plan_id ? 'selected' : ''}>${esc(planText(p))}</option>`).join('');
  openDialog(`<h2>${s.paid_until ? 'Gia hạn' : 'Kích hoạt'}: ${esc(s.name)}</h2>
    <p class="mute">${esc(s.email)} · ${esc(s.phone)} · đường dẫn ${esc(s.slug)}${s.paid_until ? ` · hạn hiện tại ${dmy(s.paid_until)}` : ''}</p>
    <form id="f" class="stack">${plans.length ? `<label>Gói<select name="plan">${opts}</select></label>` : '<p class="mute">Chưa có gói nào; thầy vẫn kích hoạt được theo số tháng.</p>'}
    <div class="two">${field('months', 'Số tháng *', '', 'required inputmode="numeric"')}${field('amount', 'Số tiền đã thu (đồng) *', '', 'required inputmode="numeric"')}</div>
    ${field('note', 'Ghi chú (ví dụ: CK Vietcombank ngày …)', '', 'maxlength="500"')}
    <p id="until" class="mute"></p><p class="err" id="ferr" role="alert"></p>
    <div class="row"><button class="primary">Xác nhận đã thu tiền và kích hoạt</button><button type="button" data-close>Hủy</button></div></form>`);
  const f = $('#f').elements;
  const fill = () => { const p = plans.find(x => x.id === Number(f.plan?.value)); if (p) { f.months.value = p.months; f.amount.value = p.price; } preview(); };
  const preview = () => {
    const m = int(f.months.value);
    if (!m) { $('#until').textContent = ''; return; }
    const base = new Date(Math.max(new Date((s.paid_until || me.today) + 'T00:00:00'), new Date(me.today + 'T00:00:00')));
    base.setMonth(base.getMonth() + m);
    $('#until').textContent = 'Hạn dùng mới: ' + base.toLocaleDateString('vi-VN');
  };
  if (f.plan) f.plan.onchange = fill;
  f.months.oninput = preview;
  fill();
  $('#f').onsubmit = run(async () => {
    const months = int(f.months.value), amount = int(f.amount.value);
    if (!months || months > 120) { $('#ferr').textContent = 'Số tháng từ 1 đến 120'; return; }
    if (amount === null) { $('#ferr').textContent = 'Nhập số tiền đã thu (số nguyên, 0 nếu tặng)'; return; }
    const r = await own('activate', 'POST', {p_store: s.id, p_plan: f.plan ? Number(f.plan.value) : null, p_months: months, p_amount: amount, p_note: f.note.value.trim()});
    $('#dialog').close(); toast('Đã kích hoạt đến ngày ' + dmy(r.paid_until)); show();
  });
}

function editStore(s) {
  openDialog(`<h2>Sửa: ${esc(s.name)}</h2><form id="f" class="stack">
    <div class="two"><label>Trạng thái<select name="status"><option value="pending" ${s.status === 'pending' ? 'selected' : ''}>Chờ kích hoạt</option><option value="active" ${s.status === 'active' ? 'selected' : ''}>Hoạt động (theo hạn dùng)</option><option value="locked" ${s.status === 'locked' ? 'selected' : ''}>Khóa</option></select></label>
    <label>Hạn dùng<input type="date" name="until" value="${esc(s.paid_until || '')}"></label></div>
    <label>Gói<select name="plan"><option value="">Chưa chọn</option>${plans.map(p => `<option value="${p.id}" ${p.id === s.plan_id ? 'selected' : ''}>${esc(planText(p))}</option>`).join('')}</select></label>
    ${area('owner_note', 'Ghi chú riêng của thầy (người bán không thấy)', s.owner_note)}
    <p class="mute">Khóa: trang bán hàng ngừng ngay, người bán vẫn đăng nhập xem được dữ liệu. Muốn ghi nhận tiền thu, dùng nút Kích hoạt hoặc Gia hạn.</p>
    <div class="row"><button class="primary">Lưu</button><button type="button" data-close>Hủy</button></div></form>`);
  $('#f').onsubmit = run(async e => {
    const f = e.target.elements;
    await own('update-store', 'POST', {p_store: s.id, p: {status: f.status.value, paid_until: f.until.value, plan_id: f.plan.value, owner_note: f.owner_note.value}});
    $('#dialog').close(); toast('Đã lưu'); show();
  });
}

start().catch(fail);
