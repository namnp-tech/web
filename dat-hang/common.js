'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const money = n => Number(n).toLocaleString('vi-VN') + ' đ';
const when = t => new Date(t).toLocaleString('vi-VN', {dateStyle: 'short', timeStyle: 'short'});
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const STATUS = {new: 'Đặt hàng', confirmed: 'Đã xác nhận', shipping: 'Đang giao', done: 'Hoàn thành', cancelled: 'Đã hủy'};
const PAY = {cod: 'Thanh toán khi nhận hàng', transfer: 'Chuyển khoản'};
const pic = (p, i = 0) => p.images[i] ? `<img src="${esc(p.images[i])}" alt="${esc(p.name)}" loading="lazy">` : esc(p.name.trim()[0] || '?');

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function openDialog(html) {
  const d = $('#dialog');
  d.innerHTML = `<div class="dlg stack">${html}</div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-close]') || e.target.id === 'dialog') $('#dialog').close();
});

const itemRows = items => items.map(i => `<div class="line"><div class="row between">
  <span>${esc(i.name)}${i.variant ? ' (' + esc(i.variant) + ')' : ''} × ${i.qty}</span>
  <span class="num">${money(i.price * i.qty)}</span></div>${i.note ? `<p class="mute">${esc(i.note)}</p>` : ''}</div>`).join('');

const totals = o => `<div class="sum stack">
  <div class="row between"><span>Tạm tính</span><span class="num">${money(o.subtotal)}</span></div>
  ${o.discount ? `<div class="row between"><span>Giảm giá ${esc(o.coupon)}</span><span class="num">−${money(o.discount)}</span></div>` : ''}
  ${o.ship_fee ? `<div class="row between"><span>Phí giao ${esc(o.ship_name)}</span><span class="num">${money(o.ship_fee)}</span></div>` : ''}
  <div class="row between total"><span>Tổng cộng</span><span class="num">${money(o.total)}</span></div></div>`;
