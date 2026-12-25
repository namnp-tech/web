'use strict';
// Trang bán hàng: bố cục kiểu "deal" (thanh xanh, danh mục, ô deal, thẻ sản phẩm có giá gạch, giỏ hàng 3 bước).
const PROVINCES = ['An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội', 'Hà Tĩnh', 'Hải Phòng', 'Huế', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'TP. Hồ Chí Minh', 'Tuyên Quang', 'Vĩnh Long'];
const vnd = n => Number(n).toLocaleString('vi-VN') + 'đ';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let store, categories, products, category = 0, sortKey = '', stage = 'cart', discount = 0, code = '';
if (!SLUG) location.replace('./');
const KEY = k => `mt:${SLUG}:${k}`;
let cart = load(KEY('cart'), []);

const find = id => products.find(p => p.id === id);
const priceOf = l => find(l.id).variants[l.variant].price;
const cartTotal = () => cart.reduce((s, l) => s + priceOf(l) * l.qty, 0);
const cartCount = () => cart.reduce((s, l) => s + l.qty, 0);
const qtyIn = (id, v) => cart.filter(l => l.id === id && (v === undefined || l.variant === v)).reduce((s, l) => s + l.qty, 0);
const clamp = n => Math.min(999, Math.max(0, Math.floor(Number(n)) || 0));
const oldOf = (p, i) => (p.meta.old[i] || 0) > p.variants[i].price ? p.meta.old[i] : 0;
const pctOf = (p, i) => { const o = oldOf(p, i); return o ? Math.round((1 - p.variants[i].price / o) * 100) : 0; };
const offOf = p => Math.max(0, ...p.variants.map((v, i) => pctOf(p, i)));
const lowOf = p => Math.min(...p.variants.map(v => v.price));
const unitOf = (p, i) => { const n = p.variants[i].name.trim(); return n && n !== 'Mặc định' ? n : ''; };
const canBuy = p => p.available && store.open;
const picOf = (p, i = 0) => `<span class="pic ${p.images[i] ? '' : 'empty'}">${pic(p, i)}</span>`;

function setQty(id, variant, qty) {
  const before = cartCount();
  const line = cart.find(l => l.id === id && l.variant === variant);
  qty = clamp(qty);
  if (line) { if (qty) line.qty = qty; else cart.splice(cart.indexOf(line), 1); }
  else if (qty) cart.push({id, variant, qty, note: ''});
  localStorage.setItem(KEY('cart'), JSON.stringify(cart));
  if (cartCount() > before) { const b = $('#count'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  discount = 0; code = '';
  drawAll();
}
const step = (id, v) => `<div class="step"><button data-set="${id},${v},${qtyIn(id, v) - 1}" aria-label="Bớt">−</button><b>${qtyIn(id, v)}</b><button data-set="${id},${v},${qtyIn(id, v) + 1}" aria-label="Thêm">+</button></div>`;
const stepLite = (id, v) => `<div class="step lite"><button data-set="${id},${v},${qtyIn(id, v) - 1}" aria-label="Bớt">−</button><b>${qtyIn(id, v)}</b><button data-set="${id},${v},${qtyIn(id, v) + 1}" aria-label="Thêm">+</button></div>`;

// ---------- đầu trang, ô deal, chân trang ----------
function drawStore() {
  document.title = store.name + ' | Đặt hàng trực tuyến';
  const words = store.name.trim().split(/\s+/);
  $('#logo').textContent = (words.length > 1 ? words.slice(-2) : words).map(w => w[0]).join('').toUpperCase();
  $('#sname').textContent = store.name;
  $('#stag').textContent = store.address || 'Đặt hàng online, giao tận nhà';
  if (products[0]) $('#search').placeholder = 'Bạn tìm gì hôm nay? Ví dụ: ' + products[0].name.toLowerCase();
  const top = Math.max(0, ...products.map(offOf));
  $('#dealtitle').textContent = top ? 'Deal hôm nay:' : 'Đặt hàng hôm nay:';
  $('#dealtext').innerHTML = esc(store.notice || 'Đặt hàng online, shop gọi xác nhận và giao tận nhà.')
    + (store.description ? `<p class="small pre">${esc(store.description)}</p>` : '');
  $('#off').hidden = !top;
  $('#off').innerHTML = `<b>-${top}%</b><small>giảm đến</small>`;
  $('.deal').classList.toggle('nooff', !top);
  const pay = [store.pay_cod && 'thanh toán khi nhận hàng', store.pay_transfer && 'chuyển khoản'].filter(Boolean).join(' hoặc ');
  $('#trust').innerHTML = ['Gọi xác nhận trước khi giao', 'Giao tận nơi hoặc tự đến lấy', pay && pay[0].toUpperCase() + pay.slice(1), 'Tra cứu đơn bằng số điện thoại']
    .filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('');
  $('#closed').hidden = store.open;
  const tel = store.phone.replace(/[^\d+]/g, ''), zalo = store.zalo.replace(/\D/g, '');
  const pages = [['about', 'Giới thiệu'], ['pay_note', 'Quy định thanh toán'], ['privacy_text', 'Bảo mật thông tin'], ['terms_text', 'Điều kiện giao dịch'], ['delivery_text', 'Vận chuyển và giao nhận']].filter(p => store[p[0]]);
  $('#foot').innerHTML = `<div><b>${esc(store.name)}</b>${store.address ? `<p class="mute">${esc(store.address)}</p>` : ''}</div>
    <div><b>Hotline đặt hàng</b>${tel ? `<a href="tel:${esc(tel)}">${esc(store.phone)}</a>` : ''}
      <div class="links">${zalo ? `<a href="https://zalo.me/${zalo}" target="_blank" rel="noopener">Nhắn Zalo</a>` : ''}${store.messenger ? `<a href="https://m.me/${encodeURIComponent(store.messenger)}" target="_blank" rel="noopener">Nhắn Messenger</a>` : ''}</div></div>
    <div><b>Mua hàng thế nào?</b><p class="mute">Chọn sản phẩm → Giỏ hàng → Nhập địa chỉ → Shop gọi xác nhận và giao hàng. Tra cứu đơn bằng số điện thoại.</p>
      <div class="links"><button class="link" data-track>Tra cứu đơn</button><a href="./">Mở cửa hàng online như thế này</a>${pages.map(p => `<button class="link" data-page="${p[0]}" data-title="${p[1]}">${p[1]}</button>`).join('')}</div></div>`;
}

// ---------- danh mục và sản phẩm ----------
function drawProducts() {
  const q = plain($('#search').value.trim());
  let list = products.filter(p => (!category || p.categories.includes(category)) && plain(p.name + ' ' + p.meta.pack).includes(q));
  if (sortKey === 'off') list = [...list].sort((a, b) => offOf(b) - offOf(a));
  if (sortKey === 'up') list = [...list].sort((a, b) => lowOf(a) - lowOf(b));
  if (sortKey === 'down') list = [...list].sort((a, b) => lowOf(b) - lowOf(a));
  $('#cats').innerHTML = [{id: 0, name: 'Tất cả'}, ...categories].map(c => `<button data-cat="${c.id}" aria-pressed="${c.id === category}">${esc(c.name)}</button>`).join('');
  $('#heading').textContent = q ? `Kết quả cho “${$('#search').value.trim()}”` : category ? categories.find(c => c.id === category).name : 'Tất cả sản phẩm';
  $('#found').textContent = list.length + ' sản phẩm';
  $('#products').innerHTML = list.map(p => {
    const one = p.variants.length === 1, off = offOf(p), unit = one && unitOf(p, 0), old = one && oldOf(p, 0);
    const n = qtyIn(p.id);
    const action = !canBuy(p) ? `<button class="buy out" disabled>${p.available ? 'Tạm ngưng nhận đơn' : 'Tạm hết hàng'}</button>`
      : one ? (n ? step(p.id, 0) : `<button class="buy" data-set="${p.id},0,1">Chọn mua</button>`)
      : `<button class="buy" data-pick="${p.id}">${n ? `Đã chọn ${n} · Sửa` : 'Chọn loại'}</button>`;
    return `<article class="item">${off ? `<span class="tagoff">-${off}%</span>` : ''}
      <button class="pic ${p.images[0] ? '' : 'empty'}" data-view="${p.id}" aria-label="Xem ${esc(p.name)}">${pic(p)}</button>
      <h3>${esc(p.name)}</h3><p class="pack">${esc(p.meta.pack)}</p>
      <p class="price"><b class="num">${one ? '' : 'Từ '}${vnd(lowOf(p))}</b>${unit ? `<span>/${esc(unit)}</span>` : ''}</p>
      <p class="was num">${old ? vnd(old) : ''}</p>${action}</article>`;
  }).join('') || '<p class="none">Không tìm thấy sản phẩm phù hợp.</p>';
}

const variantRows = p => p.variants.map((v, i) => `<div class="vopt"><div><b>${esc(v.name)}</b><br><span class="num" style="font-weight:700">${vnd(v.price)}</span>
  ${oldOf(p, i) ? ` <span class="was num">${vnd(oldOf(p, i))}</span> <span class="tagoff" style="position:static">-${pctOf(p, i)}%</span>` : ''}</div>
  ${canBuy(p) ? (qtyIn(p.id, i) ? stepLite(p.id, i) : `<button class="buy" style="margin:0;width:auto;padding:0 14px" data-set="${p.id},${i},1">Chọn mua</button>`) : ''}</div>`).join('');

function pick(id, full) {
  const p = find(id);
  const d = openDialog(`<div class="dhead"><h2>${esc(p.name)}</h2><button class="x" data-close aria-label="Đóng">✕</button></div>
    ${full ? `<div id="big">${picOf(p)}</div>${p.images.length > 1 ? `<div class="thumbs">${p.images.map((s, i) => `<button data-img="${i}" aria-label="Ảnh ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : ''}` : ''}
    ${p.meta.pack ? `<p class="mute">Quy cách: ${esc(p.meta.pack)}</p>` : ''}
    ${full && p.meta.text ? `<p class="pre">${esc(p.meta.text)}</p>` : ''}
    <div id="vrows">${variantRows(p)}</div>
    ${!p.available ? '<p class="err">Sản phẩm đang tạm hết hàng.</p>' : ''}
    <button class="go" data-close data-opencart>Xem giỏ hàng</button>`);
  d.dataset.pick = id;
  $$('[data-img]', d).forEach(b => { b.onclick = () => { $('#big').innerHTML = picOf(p, Number(b.dataset.img)); }; });
}

// ---------- giỏ hàng 3 bước ----------
function openCart(to = 'cart') {
  if (stage === 'done' && to === 'cart' && !cart.length) stage = 'done'; else stage = to;
  $('#drawer').classList.add('on');
  $('#drawer').setAttribute('aria-hidden', 'false');
  $('#shade').hidden = false;
  document.body.style.overflow = 'hidden';
  drawDrawer();
}
function closeCart() {
  $('#drawer').classList.remove('on');
  $('#drawer').setAttribute('aria-hidden', 'true');
  $('#shade').hidden = true;
  document.body.style.overflow = '';
  if (stage === 'done') stage = 'cart';
  drawBar();
}

function sums(fee) {
  const sub = cartTotal();
  const ship = fee === undefined ? 'Shop báo khi gọi xác nhận' : fee === null ? 'Không tính (tự lấy hàng)' : vnd(fee);
  return `<div class="sumrow"><span>Tạm tính (${cartCount()} sản phẩm)</span><span class="num">${vnd(sub)}</span></div>
    ${discount ? `<div class="sumrow"><span>Giảm giá ${esc(code)}</span><span class="num">−${vnd(discount)}</span></div>` : ''}
    <div class="sumrow"><span>Phí giao hàng</span><span class="num">${ship}</span></div>
    <div class="sumrow total"><span>Tổng tiền hàng</span><span class="num">${vnd(sub - discount + (fee || 0))}</span></div>`;
}

function drawDrawer() {
  if (!$('#drawer').classList.contains('on')) return;
  const n = {cart: 0, info: 1, done: 2}[stage];
  $$('#steps li').forEach((li, i) => li.classList.toggle('on', i <= n));
  $('#dtitle').textContent = ['Giỏ hàng', 'Thông tin nhận hàng', 'Hoàn tất'][n];
  if (stage === 'cart') drawCartStep();
  else if (stage === 'info') { if (!$('#form')) drawInfoStep(); else infoFoot(); }
}

function drawCartStep() {
  $('#dbody').innerHTML = cart.length ? cart.map(l => {
    const p = find(l.id), v = p.variants[l.variant], unit = unitOf(p, l.variant);
    return `<div class="cline">${picOf(p)}<div><div class="nm">${esc(p.name)}</div>
      <span class="mute">${p.variants.length > 1 ? esc(v.name) + ' · ' : ''}${vnd(v.price)}${unit && p.variants.length === 1 ? '/' + esc(unit) : ''}</span>${stepLite(p.id, l.variant)}</div>
      <div class="r"><b class="num">${vnd(v.price * l.qty)}</b><button class="link" data-set="${p.id},${l.variant},0">Xoá</button></div></div>`;
  }).join('') : '<div class="empty"><div class="big">🛒</div><p>Giỏ hàng đang trống.</p><p class="mute">Bấm “Chọn mua” để thêm sản phẩm.</p></div>';
  $('#dfoot').innerHTML = cart.length ? `${sums()}<button class="go" id="next" ${store.open ? '' : 'disabled'}>${store.open ? 'Tiến hành đặt hàng' : 'Cửa hàng tạm ngưng nhận đơn'}</button>`
    : '<button class="go" data-shut>Tiếp tục mua sắm</button>';
}

function drawInfoStep() {
  const me = load('mtCustomer', {});
  const services = store.ship_on ? store.ship_services : [];
  const pays = ['cod', 'transfer'].filter(k => store['pay_' + k]);
  $('#dbody').innerHTML = `<form id="form" class="ship" novalidate>
    <label>Họ và tên *<input name="name" required maxlength="100" autocomplete="name" placeholder="Nhập họ tên" value="${esc(me.name)}"></label>
    <label>Số điện thoại *<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="Ví dụ: 0901234567" value="${esc(me.phone)}"></label>
    <div class="radio"><label><input type="radio" name="method" value="delivery" checked>Giao tận nơi</label><label><input type="radio" name="method" value="pickup">Tự đến lấy</label></div>
    <div id="place" style="display:grid;gap:12px">
      <label>Địa chỉ nhận hàng *<textarea name="street" required maxlength="200" autocomplete="street-address" placeholder="Số nhà, ấp/đường">${esc(me.street)}</textarea></label>
      <div class="two"><label>Phường/Xã *<input name="ward" required maxlength="100" value="${esc(me.ward)}"></label>
      <label>Tỉnh/Thành phố *<input name="province" list="provinces" required maxlength="100" value="${esc(me.province)}"></label></div>
      ${services.length ? `<label>Dịch vụ giao hàng<select name="ship">${services.map((s, i) => `<option value="${i}">${esc(s.name)} – ${vnd(s.fee)}</option>`).join('')}</select></label>` : ''}
    </div>
    <datalist id="provinces">${PROVINCES.map(p => `<option value="${p}">`).join('')}</datalist>
    <label>SĐT người giới thiệu (nếu có)<input name="ref" maxlength="20" inputmode="tel" placeholder="Không bắt buộc" value="${esc(me.ref)}"></label>
    <label>Ghi chú<textarea name="note" maxlength="900" placeholder="Giờ nhận hàng, gọi trước khi giao…"></textarea></label>
    ${pays.length > 1 ? `<label>Thanh toán<select name="payment">${pays.map(k => `<option value="${k}">${PAY[k]}</option>`).join('')}</select></label>` : `<input type="hidden" name="payment" value="${pays[0] || 'cod'}"><p class="mute">Thanh toán: ${PAY[pays[0] || 'cod']}</p>`}
    ${store.coupon_on ? `<label>Mã giảm giá<div class="coupon"><input id="code" maxlength="40" placeholder="Nhập mã nếu có" value="${esc(code)}"><button type="button" id="apply">Áp dụng</button></div></label>` : ''}
    <p class="mute">Thông tin được lưu trên máy này để lần sau bạn đặt nhanh hơn.</p></form>`;
  const form = $('#form');
  form.onchange = () => { $("#error").textContent = ""; infoFoot(); };
  form.onsubmit = send;
  if ($('#apply')) $('#apply').onclick = async () => {
    $('#error').textContent = '';
    try { ({code, discount} = await api('coupon', 'POST', {code: $('#code').value, items: cart.map(l => ({...l}))})); toast('Đã áp dụng mã giảm giá'); }
    catch (e) { code = ''; discount = 0; infoFoot(); $('#error').textContent = e.message; return; }
    infoFoot();
  };
  infoFoot();
}

function infoFoot() {
  const form = $('#form');
  if (!form) return;
  const delivery = form.method.value === 'delivery';
  $('#place').hidden = !delivery;
  $$('#place input, #place textarea, #place select').forEach(i => { i.disabled = !delivery; });
  const services = store.ship_on ? store.ship_services : [];
  const fee = !delivery ? null : services.length ? services[Number(form.ship?.value || 0)].fee : undefined;
  // Chỉ vẽ lại phần tiền: nếu thay cả nút "Đặt hàng" lúc khách vừa rời ô ghi chú, lần bấm đầu tiên sẽ bị mất.
  if (!$('#send')) {
    $('#dfoot').innerHTML = `<div id="sums" style="display:grid;gap:6px"></div><p class="err" id="error" role="alert"></p>
    <button class="go" type="submit" form="form" id="send">Đặt hàng</button><button class="back" data-stage="cart">← Quay lại giỏ hàng</button>`;
  }
  $('#sums').innerHTML = sums(fee);
}

async function send(e) {
  e.preventDefault();
  const form = $('#form');
  $('#error').textContent = '';
  const bad = $$('[required]', form).find(i => !i.disabled && !i.value.trim());
  if (bad) { $('#error').textContent = 'Vui lòng nhập ' + bad.closest('label').firstChild.textContent.replace('*', '').trim().toLowerCase(); bad.focus(); return; }
  if (!/^[+\d][\d\s.-]{7,}$/.test(form.phone.value.trim())) { $('#error').textContent = 'Số điện thoại chưa đúng'; form.phone.focus(); return; }
  if ($('#code')?.value.trim() && $('#code').value.trim().toUpperCase() !== code) { $('#error').textContent = 'Bấm “Áp dụng” để dùng mã giảm giá, hoặc xoá mã.'; return; }
  const data = Object.fromEntries(new FormData(form));
  localStorage.setItem('mtCustomer', JSON.stringify({name: data.name, phone: data.phone, street: data.street ?? '', ward: data.ward ?? '', province: data.province ?? '', ref: data.ref}));
  const note = [data.ref?.trim() && 'SĐT người giới thiệu: ' + data.ref.trim(), data.note?.trim()].filter(Boolean).join('\n');
  delete data.ref;
  $('#send').disabled = true;
  $('#send').textContent = 'Đang gửi đơn…';
  try {
    const order = await api('orders', 'POST', {...data, note, ship: Number(data.ship || 0), coupon: code, items: cart.map(l => ({...l}))});
    const mine = load(KEY('orders'), []).filter(o => o.code !== order.code);
    localStorage.setItem(KEY('orders'), JSON.stringify([{code: order.code, phone: data.phone.trim()}, ...mine].slice(0, 30)));
    cart = []; discount = 0; code = '';
    localStorage.setItem(KEY('cart'), '[]');
    stage = 'done';
    drawAll();
    drawDone(order);
  } catch (err) {
    $('#error').textContent = err.message;
    $('#send').disabled = false;
    $('#send').textContent = 'Đặt hàng';
  }
}

const orderHtml = o => `${o.bank && !o.paid && o.status !== 'cancelled' ? `<div class="box"><b>Thông tin chuyển khoản</b><br>${esc(o.bank.name)}<br>Số tài khoản: <b>${esc(o.bank.account)}</b><br>Chủ tài khoản: ${esc(o.bank.owner)}<br>Nội dung: <b>${esc(o.code)}</b></div>` : ''}
  <div class="box">${o.items.map(i => `<div class="oline"><span>${esc(i.name)}${i.variant ? ' (' + esc(i.variant) + ')' : ''} × ${i.qty}</span><span class="num">${vnd(i.price * i.qty)}</span></div>`).join('')}
  <div class="sumrow" style="margin-top:8px"><span>Tạm tính</span><span class="num">${vnd(o.subtotal)}</span></div>
  ${o.discount ? `<div class="sumrow"><span>Giảm giá ${esc(o.coupon)}</span><span class="num">−${vnd(o.discount)}</span></div>` : ''}
  <div class="sumrow"><span>Phí giao hàng</span><span class="num">${o.ship_fee ? vnd(o.ship_fee) : o.method === 'pickup' ? 'Không tính' : 'Shop báo khi gọi xác nhận'}</span></div>
  <div class="sumrow total"><span>Tổng cộng</span><span class="num">${vnd(o.total)}</span></div></div>`;

function drawDone(o) {
  $$('#steps li').forEach(li => li.classList.add('on'));
  $('#dtitle').textContent = 'Hoàn tất';
  $('#dbody').innerHTML = `<div class="done"><div class="big">✓</div><h3>Đặt hàng thành công!</h3>
    <p class="mute">Mã đơn của bạn</p><p class="code">${esc(o.code)}</p>
    <p class="mute">${esc(o.name)} · ${esc(o.phone)}<br>${o.method === 'pickup' ? 'Tự đến lấy hàng' : 'Giao tới: ' + esc(o.address)}<br>${PAY[o.payment]}</p>
    <p style="margin-top:8px">${o.method === 'pickup' ? 'Shop sẽ gọi xác nhận đơn và hẹn giờ lấy hàng.' : 'Shop sẽ gọi xác nhận đơn và báo phí giao hàng.'}</p></div>${orderHtml(o)}`;
  $('#dfoot').innerHTML = '<button class="go" data-shut>Tiếp tục mua sắm</button><button class="back" id="print">Lưu / in đơn hàng</button>';
  $('#print').onclick = () => print();
}

// ---------- tra cứu đơn ----------
function track() {
  const me = load('mtCustomer', {});
  openDialog(`<div class="dhead"><h2>Tra cứu đơn hàng</h2><button class="x" data-close aria-label="Đóng">✕</button></div>
    <form id="find"><label>Số điện thoại đã dùng khi đặt hàng<input name="phone" required inputmode="tel" placeholder="Ví dụ: 0901234567" value="${esc(me.phone)}"></label>
    <label>Mã đơn <span class="mute" style="font-weight:400">(chỉ cần khi đặt trên máy khác)</span><input name="code" maxlength="40" placeholder="Không bắt buộc"></label>
    <button class="go">Tra cứu</button><p class="err" id="ferr" role="alert"></p></form><div id="found2" style="display:grid;gap:10px"></div>`);
  $('#find').onsubmit = async e => {
    e.preventDefault();
    const phone = e.target.phone.value.trim(), one = e.target.code.value.trim();
    $('#ferr').textContent = '';
    const digits = s => s.replace(/\D/g, '');
    const codes = one ? [one] : load(KEY('orders'), []).filter(o => digits(o.phone) === digits(phone)).map(o => o.code);
    if (!phone) { $('#ferr').textContent = 'Vui lòng nhập số điện thoại'; return; }
    if (!codes.length) { $('#ferr').textContent = 'Máy này chưa có đơn nào với số điện thoại này. Nhập thêm mã đơn để tra cứu.'; $('#found2').innerHTML = ''; return; }
    $('#found2').innerHTML = '<p class="mute">Đang tra cứu…</p>';
    const res = await Promise.allSettled(codes.map(c => api('track', 'POST', {code: c, phone})));
    const ok = res.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!ok.length) { $('#found2').innerHTML = ''; $('#ferr').textContent = res[0].reason?.message || 'Không tìm thấy đơn hàng'; return; }
    $('#found2').innerHTML = `<p class="mute">Tìm thấy ${ok.length} đơn</p>` + ok.map(o => `<div class="ord"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(o.code)}</b><span class="st ${o.status}">${STATUS[o.status]}</span></div>
      <span class="mute">${when(o.created)} · ${o.method === 'pickup' ? 'Tự đến lấy' : esc(o.address)}</span>${orderHtml(o)}</div>`).join('');
  };
}

// ---------- vẽ lại ----------
function drawBar() {
  const n = cartCount();
  $('#count').textContent = n;
  const open = $('#drawer').classList.contains('on');
  $('#bar').hidden = !n || open;
  $('#bar').innerHTML = `<div><small>${n} sản phẩm trong giỏ</small><b class="num">${vnd(cart.length ? cartTotal() : 0)}</b></div><button data-opencart>Xem giỏ hàng</button>`;
}
function drawAll() {
  drawProducts();
  drawBar();
  if (stage !== 'done') drawDrawer();
  const d = $('#dialog');
  if (d.open && d.dataset.pick && $('#vrows')) $('#vrows').innerHTML = variantRows(find(Number(d.dataset.pick)));
}

document.addEventListener('click', e => {
  const b = e.target.closest('button, a#brand');
  if (!b) return;
  const d = b.dataset;
  if (b.id === 'brand') { e.preventDefault(); category = 0; $('#search').value = ''; drawProducts(); scrollTo({top: 0}); return; }
  if (d.set) { const [id, v, n] = d.set.split(',').map(Number); setQty(id, v, n); if (n === 1 && qtyIn(id) === 1) toast('Đã thêm vào giỏ hàng'); }
  else if (d.cat !== undefined) { category = Number(d.cat); drawProducts(); }
  else if (d.pick) pick(Number(d.pick));
  else if (d.view) pick(Number(d.view), true);
  else if (d.page) openDialog(`<div class="dhead"><h2>${esc(d.title)}</h2><button class="x" data-close aria-label="Đóng">✕</button></div><p class="pre">${esc(store[d.page])}</p>`);
  else if (d.track !== undefined || b.id === 'track') track();
  if (d.opencart !== undefined || b.id === 'opencart') { if ($('#dialog').open) $('#dialog').close(); openCart(); }
  else if (b.id === 'next') { stage = 'info'; $('#dbody').innerHTML = ''; drawDrawer(); }
  else if (d.stage) { stage = d.stage; drawDrawer(); }
  else if (d.shut !== undefined || b.id === 'dclose') closeCart();
});
$('#shade').onclick = closeCart;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#drawer').classList.contains('on')) closeCart(); });
$('#search').oninput = () => drawProducts();
$('#sort').onchange = e => { sortKey = e.target.value; drawProducts(); };
$('#dialog').addEventListener('close', () => { delete $('#dialog').dataset.pick; });

api('store').then(data => {
  ({store, categories, products} = data);
  products.forEach(p => { p.meta = readMeta(p.description); });
  cart = cart.filter(l => { const p = find(l.id); return p && p.available && p.variants[l.variant] && l.qty > 0; });
  drawStore();
  drawAll();
}).catch(e => {
  document.title = 'Cửa hàng';
  $('#sname').textContent = 'Cửa hàng';
  $('.promo').hidden = true;
  $('.listhead').hidden = true;
  $('#products').innerHTML = `<div class="none"><p class="err">${esc(e.message)}</p><p><a href="./">Về trang chủ hệ thống</a></p></div>`;
});
