'use strict';
// Trang giới thiệu: tên hệ thống, lời giới thiệu, bảng giá, liên hệ (do chủ hệ thống điền ở trang chu.html).
const price = n => n ? Number(n).toLocaleString('vi-VN') + ' đ' : 'Liên hệ';
api('info').then(({platform: p, plans}) => {
  if (p.name) { $('#brand').textContent = p.name; document.title = p.name + ' | Mở cửa hàng online'; }
  if (p.intro) $('#intro').textContent = p.intro;
  $('#plans').innerHTML = plans.map(x => `<div class="plan"><h3>${esc(x.name)}</h3><div class="price">${price(x.price)}</div>
    <span class="mute">cho ${x.months} tháng</span><ul><li>${x.max_products ? `Tối đa ${x.max_products} sản phẩm` : 'Không giới hạn số sản phẩm'}</li>
    ${x.note ? x.note.split('\n').filter(Boolean).map(l => `<li>${esc(l)}</li>`).join('') : ''}</ul>
    <a class="btn primary" href="dang-ky.html?goi=${x.id}">Chọn gói này</a></div>`).join('')
    || '<p class="mute">Bảng giá đang được cập nhật. Vui lòng liên hệ để được báo giá.</p>';
  const tel = (p.phone || '').replace(/[^\d+]/g, ''), zalo = (p.zalo || '').replace(/\D/g, '');
  $('#foot').innerHTML = [p.name && `<b>${esc(p.name)}</b>`, tel && `Điện thoại: <a href="tel:${esc(tel)}">${esc(p.phone)}</a>`,
    zalo && `<a href="https://zalo.me/${esc(zalo)}" target="_blank" rel="noopener">Nhắn Zalo</a>`, p.email && `Email: ${esc(p.email)}`].filter(Boolean).join(' · ');
}).catch(e => { $('#plans').innerHTML = `<p class="err">${esc(e.message)}</p>`; });
