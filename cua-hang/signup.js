'use strict';
// Đăng ký người bán: tạo tài khoản + cửa hàng (chờ kích hoạt). Cửa hàng được tạo ở máy chủ khi tài khoản ra đời.
const f = $('#su').elements;
const slugify = v => plain(String(v)).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
const price = n => n ? Number(n).toLocaleString('vi-VN') + ' đ' : 'Liên hệ';
let slugOk = false;

api('info').then(({platform: p, plans}) => {
  if (p.name) $('#brand').textContent = p.name;
  if (!plans.length) return;
  const want = new URLSearchParams(location.search).get('goi');
  f.plan.innerHTML = plans.map(x => `<option value="${x.id}" ${String(x.id) === want ? 'selected' : ''}>${esc(x.name)} · ${price(x.price)} / ${x.months} tháng</option>`).join('');
  $('#planbox').hidden = false;
}).catch(() => {});

async function checkSlug() {
  f.slug.value = slugify(f.slug.value);
  $('#slugmsg').className = 'mute';
  if (!f.slug.value) { $('#slugmsg').textContent = 'Chỉ gồm chữ thường không dấu, số và dấu gạch ngang.'; slugOk = false; return; }
  try {
    const r = await api('slug-free', 'POST', {slug: f.slug.value});
    slugOk = r.ok;
    $('#slugmsg').className = r.ok ? 'ok' : 'err';
    $('#slugmsg').textContent = r.ok ? 'Trang bán hàng của bạn sẽ là: ' + shopUrl(f.slug.value) : r.message;
  } catch (e) { $('#slugmsg').className = 'err'; $('#slugmsg').textContent = e.message; slugOk = false; }
}
let timer;
f.name.oninput = () => { if (!f.slug.dataset.touched) { f.slug.value = slugify(f.name.value); clearTimeout(timer); timer = setTimeout(checkSlug, 500); } };
f.slug.oninput = () => { f.slug.dataset.touched = 1; clearTimeout(timer); timer = setTimeout(checkSlug, 700); };
f.slug.onblur = checkSlug;

$('#su').onsubmit = async e => {
  e.preventDefault();
  $('#error').textContent = '';
  const bad = $$('[required]', e.target).find(i => !i.value.trim());
  if (bad) { $('#error').textContent = 'Vui lòng nhập ' + bad.closest('label').firstChild.textContent.replace(/\*.*$/, '').trim().toLowerCase(); bad.focus(); return; }
  if (!/^[+\d][\d\s.-]{7,}$/.test(f.phone.value.trim())) { $('#error').textContent = 'Số điện thoại chưa đúng'; f.phone.focus(); return; }
  if (!/^\S+@\S+\.\S+$/.test(f.email.value.trim())) { $('#error').textContent = 'Email chưa đúng'; f.email.focus(); return; }
  if (f.password.value.length < 8) { $('#error').textContent = 'Mật khẩu cần ít nhất 8 ký tự'; f.password.focus(); return; }
  await checkSlug();
  if (!slugOk) { $('#error').textContent = $('#slugmsg').textContent; f.slug.focus(); return; }
  $('#go').disabled = true; $('#go').textContent = 'Đang tạo…';
  try {
    const email = f.email.value.trim();
    const r = await auth.signup(email, f.password.value, {name: f.name.value.trim(), slug: f.slug.value, phone: f.phone.value.trim(), plan: f.plan.value});
    if (r === 'in') { location.href = 'quan-tri.html'; return; }
    $('#su').hidden = true; $('#done').hidden = false;
    $('#done').innerHTML = r === 'exists'
      ? `<h1>Email này đã có tài khoản</h1><p>Vui lòng <a href="quan-tri.html">đăng nhập trang quản trị</a> bằng email ${esc(email)}. Nếu tài khoản chưa có cửa hàng, trang quản trị sẽ cho bạn tạo cửa hàng.</p>`
      : `<h1>Kiểm tra email để xác nhận</h1><p>Hệ thống đã gửi email xác nhận tới <b>${esc(email)}</b>. Bấm liên kết trong email (xem cả mục Spam), sau đó <a href="quan-tri.html">đăng nhập trang quản trị</a>.</p><p class="mute">Cửa hàng ${esc(f.name.value.trim())} đã được giữ chỗ với đường dẫn ${esc(f.slug.value)}.</p>`;
  } catch (err) {
    $('#error').textContent = err.message;
  } finally { $('#go').disabled = false; $('#go').textContent = 'Tạo cửa hàng'; }
};
