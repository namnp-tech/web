'use strict';
const PROVINCES = ['An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội', 'Hà Tĩnh', 'Hải Phòng', 'Huế', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'TP. Hồ Chí Minh', 'Tuyên Quang', 'Vĩnh Long'];
let store, categories, products, category = 0;
let cart = [];
try { cart = JSON.parse(localStorage.shopCart || '[]'); } catch { cart = []; }

const find = id => products.find(p => p.id === id);
const priceOf = l => find(l.id).variants[l.variant].price;
const cartTotal = () => cart.reduce((s, l) => s + priceOf(l) * l.qty, 0);
const cartCount = () => cart.reduce((s, l) => s + l.qty, 0);
const clamp = n => Math.min(999, Math.max(1, Math.floor(Number(n)) || 1));

function saveCart() {
  localStorage.shopCart = JSON.stringify(cart);
  drawCart();
  drawProducts();
}

function add(id, variant, qty) {
  const line = cart.find(l => l.id === id && l.variant === variant);
  if (line) line.qty = clamp(line.qty + qty);
  else cart.push({id, variant, qty, note: ''});
  saveCart();
  toast('Đã thêm vào giỏ hàng');
}

function drawStore() {
  document.title = store.name + ' | Đặt hàng trực tuyến';
  const zalo = store.zalo.replace(/\D/g, '');
  const contact = [
    store.phone && `<a href="tel:${esc(store.phone.replace(/[^\d+]/g, ''))}">Gọi ${esc(store.phone)}</a>`,
    zalo && `<a href="https://zalo.me/${zalo}" target="_blank" rel="noopener">Nhắn Zalo</a>`,
    store.messenger && `<a href="https://m.me/${encodeURIComponent(store.messenger)}" target="_blank" rel="noopener">Nhắn Messenger</a>`,
  ].filter(Boolean).join('');
  $('#hero').innerHTML = `<div class="in ${store.banner ? '' : 'plain'}"><div><h1>${esc(store.name)}</h1>
    <p class="pre" style="margin-top:10px">${esc(store.description)}</p>
    ${store.address ? `<p style="margin-top:10px">${esc(store.address)}</p>` : ''}
    <div class="row contact">${contact}</div>
    ${store.notice ? `<p class="notice pre">${esc(store.notice)}</p>` : ''}
    ${store.open ? '' : '<p class="notice"><b>Cửa hàng đang tạm ngưng nhận đơn.</b></p>'}</div>
    ${store.banner ? `<div class="pics"><img src="${esc(store.banner)}" alt="Ảnh ${esc(store.name)}"></div>` : ''}</div>`;
  const pages = [['about', 'Giới thiệu', store.about], ['pay_note', 'Quy định thanh toán', store.pay_note],
    ['privacy_text', 'Bảo mật thông tin', store.privacy_text], ['terms_text', 'Điều kiện giao dịch', store.terms_text],
    ['delivery_text', 'Vận chuyển và giao nhận', store.delivery_text]].filter(p => p[2]);
  $('#foot').innerHTML = `<div class="row between"><b>${esc(store.name)}</b><button class="link" id="track">Tra cứu đơn hàng</button></div>
    <div class="row">${pages.map(p => `<button class="link" data-page="${p[0]}" data-title="${p[1]}">${p[1]}</button>`).join('')}</div>`;
}

function drawProducts() {
  const q = plain($('#search').value.trim());
  const list = products.filter(p => (!category || p.categories.includes(category)) && plain(p.name).includes(q));
  $('#cats').innerHTML = [{id: 0, name: 'Tất cả'}, ...categories].map(c =>
    `<button data-cat="${c.id}" aria-pressed="${c.id === category}">${esc(c.name)}</button>`).join('');
  $('#heading').textContent = `${category ? categories.find(c => c.id === category).name : 'Tất cả sản phẩm'} (${list.length})`;
  $('#products').innerHTML = list.map(p => {
    const low = Math.min(...p.variants.map(v => v.price));
    const inCart = cart.filter(l => l.id === p.id).reduce((s, l) => s + l.qty, 0);
    return `<article class="card item"><button class="pic" data-view="${p.id}" aria-label="Xem ${esc(p.name)}">${pic(p)}</button>
      <div class="txt"><h3>${esc(p.name)}</h3><span class="price num">${p.variants.length > 1 ? 'Từ ' : ''}${money(low)}</span>
      ${inCart ? `<span class="mute">Trong giỏ: ${inCart}</span>` : ''}
      <div class="row between"><button class="link" data-view="${p.id}">Chi tiết</button>
      <button class="primary" data-add="${p.id}" ${p.available && store.open ? '' : 'disabled'}>${p.available ? 'Thêm' : 'Tạm hết'}</button></div></div></article>`;
  }).join('') || '<p>Không có sản phẩm phù hợp.</p>';
}

const cartHtml = () => `<div class="row between"><h2>Giỏ hàng (${cartCount()})</h2>${cart.length ? '<button class="link danger" data-clear>Xóa giỏ</button>' : ''}</div>
  ${cart.map((l, i) => { const p = find(l.id); return `<div class="line"><div class="row between"><b>${esc(p.name)}${p.variants.length > 1 ? ' (' + esc(p.variants[l.variant].name) + ')' : ''}</b>
    <button class="link danger" data-del="${i}">Bỏ</button></div>
    <div class="row between"><span class="qty"><button data-step="${i},-1" aria-label="Bớt">−</button><input data-qty="${i}" inputmode="numeric" value="${l.qty}" aria-label="Số lượng">
    <button data-step="${i},1" aria-label="Thêm">+</button></span><span class="num">${money(priceOf(l) * l.qty)}</span></div>
    <input data-note="${i}" maxlength="300" placeholder="Ghi chú cho món này" aria-label="Ghi chú" value="${esc(l.note)}"></div>`; }).join('') || '<p class="mute" style="padding:18px 0">Chưa có sản phẩm nào. Bấm “Thêm” để bắt đầu.</p>'}
  <div class="sum stack"><div class="row between total"><span>Tạm tính</span><span class="num">${money(cartTotal())}</span></div>
  <button class="primary" data-checkout ${cart.length && store.open ? '' : 'disabled'}>Đặt đơn</button></div>`;

function drawCart() {
  $('#cart').innerHTML = cartHtml();
  $('#bar').innerHTML = `<button data-opencart>Giỏ hàng (${cartCount()})</button><b class="num">${money(cartTotal())}</b>
    <button class="primary" data-checkout ${cart.length && store.open ? '' : 'disabled'}>Đặt đơn</button>`;
  if ($('#dialog').open && $('#dialog [data-cartview]')) showCart();
}
const showCart = () => openDialog(`<div data-cartview>${cartHtml()}</div><button data-close>Tiếp tục chọn</button>`);

function view(id) {
  const p = find(id);
  const d = openDialog(`<div class="row between"><h2>${esc(p.name)}</h2><button data-close>Đóng</button></div>
    <div class="pic" id="big">${pic(p)}</div>
    ${p.images.length > 1 ? `<div class="thumbs">${p.images.map((s, i) => `<button data-img="${i}" aria-label="Ảnh ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : ''}
    <p class="pre">${esc(p.description)}</p>
    ${p.variants.length > 1 ? `<label>Phiên bản<select id="variant">${p.variants.map((v, i) => `<option value="${i}">${esc(v.name)} – ${money(v.price)}</option>`).join('')}</select></label>` : ''}
    <div class="row between"><span class="qty"><button id="less" aria-label="Bớt">−</button><input id="amount" inputmode="numeric" value="1" aria-label="Số lượng"><button id="more" aria-label="Thêm">+</button></span>
    <span class="price total num" id="cost"></span></div>
    <button class="primary" id="put" ${p.available && store.open ? '' : 'disabled'}>${p.available ? 'Thêm vào giỏ hàng' : 'Tạm hết'}</button>`);
  const variant = () => Number($('#variant')?.value || 0);
  const draw = n => { if (n !== undefined) $('#amount').value = clamp(n); $('#cost').textContent = money(p.variants[variant()].price * clamp($('#amount').value)); };
  $('#less').onclick = () => draw(clamp($('#amount').value) - 1);
  $('#more').onclick = () => draw(clamp($('#amount').value) + 1);
  $('#amount').onchange = () => draw($('#amount').value);
  if ($('#variant')) $('#variant').onchange = () => draw();
  $$('[data-img]', d).forEach(b => { b.onclick = () => { $('#big').innerHTML = pic(p, Number(b.dataset.img)); }; });
  $('#put').onclick = () => { add(id, variant(), clamp($('#amount').value)); d.close(); };
  draw();
}

function checkout() {
  let discount = 0, code = '';
  const services = store.ship_on ? store.ship_services : [];
  openDialog(`<div class="row between"><h2>Thông tin đặt đơn</h2><button data-close>Quay lại</button></div>
  <form id="form" class="stack">
    <div class="two"><label>Họ và tên *<input name="name" required maxlength="100" autocomplete="name"></label>
    <label>Số điện thoại *<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel"></label></div>
    <div class="row"><label class="tick"><input type="radio" name="method" value="delivery" checked>Giao hàng tận nơi</label>
    <label class="tick"><input type="radio" name="method" value="pickup">Tự lấy hàng</label></div>
    <div id="place" class="stack"><div class="two"><label>Tỉnh/Thành phố *<input name="province" list="provinces" maxlength="100" required></label>
    <label>Phường/Xã *<input name="ward" maxlength="100" required></label></div>
    <label>Địa chỉ cụ thể *<input name="street" maxlength="200" required autocomplete="street-address"></label>
    ${services.length ? `<label>Dịch vụ giao hàng<select name="ship">${services.map((s, i) => `<option value="${i}">${esc(s.name)} – ${money(s.fee)}</option>`).join('')}</select></label>` : '<p class="mute">Cửa hàng có thể báo thêm phí giao sau khi xác nhận đơn.</p>'}</div>
    <datalist id="provinces">${PROVINCES.map(p => `<option value="${p}">`).join('')}</datalist>
    <label>Ghi chú đơn hàng<textarea name="note" maxlength="1000"></textarea></label>
    <label>Phương thức thanh toán<select name="payment">${['cod', 'transfer'].filter(k => store['pay_' + k]).map(k => `<option value="${k}">${PAY[k]}</option>`).join('')}</select></label>
    ${store.coupon_on ? '<div class="row"><input id="code" maxlength="40" placeholder="Mã giảm giá" aria-label="Mã giảm giá" style="flex:1;width:auto"><button type="button" id="apply">Áp dụng</button></div>' : ''}
    <div id="review"></div><p class="err" id="error" role="alert"></p>
    <button class="primary" id="send">Đặt đơn</button></form>`);
  const form = $('#form');
  const items = cart.map(l => ({...l}));
  const draw = () => {
    const delivery = form.method.value === 'delivery';
    $('#place').hidden = !delivery;
    $$('#place input').forEach(i => { i.disabled = !delivery; });
    const service = delivery && services[Number(form.ship?.value || 0)];
    const subtotal = cartTotal(), fee = service ? service.fee : 0;
    $('#review').innerHTML = itemRows(cart.map(l => { const p = find(l.id); return {name: p.name, variant: p.variants.length > 1 ? p.variants[l.variant].name : '', price: priceOf(l), qty: l.qty, note: l.note}; }))
      + totals({subtotal, discount, coupon: code, ship_fee: fee, ship_name: service ? service.name : '', total: subtotal - discount + fee});
  };
  form.onchange = draw;
  draw();
  if ($('#apply')) $('#apply').onclick = async () => {
    $('#error').textContent = '';
    try { ({code, discount} = await api('coupon', 'POST', {code: $('#code').value, items})); toast('Đã áp dụng mã'); }
    catch (e) { code = ''; discount = 0; $('#error').textContent = e.message; }
    draw();
  };
  form.onsubmit = async e => {
    e.preventDefault();
    $('#error').textContent = '';
    if ($('#code')?.value.trim() && $('#code').value.trim().toUpperCase() !== code) {
      $('#error').textContent = 'Bấm “Áp dụng” để dùng mã giảm giá, hoặc xóa mã.';
      return;
    }
    $('#send').disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      const order = await api('orders', 'POST', {...data, ship: Number(data.ship || 0), coupon: code, items});
      cart = [];
      saveCart();
      receipt(order, true);
    } catch (err) {
      $('#error').textContent = err.message;
      $('#send').disabled = false;
    }
  };
}

function receipt(o, fresh) {
  openDialog(`<h2>${fresh ? 'Đặt đơn thành công' : 'Thông tin đơn hàng'}</h2>
    <p>Mã đơn: <b>${esc(o.code)}</b> <span class="tag ${o.status}">${STATUS[o.status]}</span></p>
    <p class="mute">${when(o.created)} · ${esc(o.name)} · ${esc(o.phone)}<br>${o.method === 'pickup' ? 'Tự lấy hàng' : 'Giao tới: ' + esc(o.address)}<br>${PAY[o.payment]}${o.paid ? ' (đã thanh toán)' : ''}</p>
    ${o.bank && !o.paid && o.status !== 'cancelled' ? `<div class="card"><b>Thông tin chuyển khoản</b><p>${esc(o.bank.name)}<br>Số tài khoản: <b>${esc(o.bank.account)}</b><br>Chủ tài khoản: ${esc(o.bank.owner)}<br>Nội dung: <b>${esc(o.code)}</b></p></div>` : ''}
    <div>${itemRows(o.items)}${totals(o)}</div>
    <div class="row noprint"><button id="print">Lưu / in đơn hàng</button><button class="primary" data-close>Đóng</button></div>`);
  $('#print').onclick = () => print();
}

function track() {
  openDialog(`<div class="row between"><h2>Tra cứu đơn hàng</h2><button data-close>Đóng</button></div>
    <form id="find" class="stack"><label>Mã đơn<input name="code" required></label><label>Số điện thoại đã đặt<input name="phone" required inputmode="tel"></label>
    <p class="err" id="error" role="alert"></p><button class="primary">Tra cứu</button></form>`);
  $('#find').onsubmit = async e => {
    e.preventDefault();
    try { receipt(await api('track', 'POST', Object.fromEntries(new FormData(e.target)))); }
    catch (err) { $('#error').textContent = err.message; }
  };
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.cat !== undefined) { category = Number(d.cat); drawProducts(); }
  else if (d.view) view(Number(d.view));
  else if (d.add) { const p = find(Number(d.add)); p.variants.length > 1 ? view(p.id) : add(p.id, 0, 1); }
  else if (d.step) { const [i, n] = d.step.split(',').map(Number); if (cart[i].qty + n < 1) cart.splice(i, 1); else cart[i].qty = clamp(cart[i].qty + n); saveCart(); }
  else if (d.del) { cart.splice(Number(d.del), 1); saveCart(); }
  else if (d.clear !== undefined) { if (confirm('Xóa toàn bộ giỏ hàng?')) { cart = []; saveCart(); } }
  else if (d.opencart !== undefined) showCart();
  else if (d.checkout !== undefined) checkout();
  else if (d.page) openDialog(`<div class="row between"><h2>${d.title}</h2><button data-close>Đóng</button></div><p class="pre">${esc(store[d.page])}</p>`);
  else if (b.id === 'track') track();
});
document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.qty) { cart[d.qty].qty = clamp(e.target.value); saveCart(); }
  if (d.note) { cart[d.note].note = e.target.value.trim(); localStorage.shopCart = JSON.stringify(cart); }
});
$('#search').oninput = () => drawProducts();

api('store').then(data => {
  ({store, categories, products} = data);
  cart = cart.filter(l => { const p = find(l.id); return p && p.available && p.variants[l.variant]; });
  drawStore();
  drawProducts();
  drawCart();
}).catch(e => { $('#products').innerHTML = `<p class="err">${esc(e.message)}</p>`; });
