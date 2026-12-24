'use strict';
// Khung chat với cửa hàng (góc phải dưới). Tin nhắn lưu trong bảng mt_messages, xem setup.sql.
(() => {
  const ID = `mt:${SLUG}:chatId`, SEEN = `mt:${SLUG}:chatSeen`;
  let vid = localStorage.getItem(ID) || '';
  let msgs = [], last = 0, open = false, timer = null, off = false;
  const hm = t => new Date(t).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'});
  const day = t => new Date(t).toLocaleDateString('vi-VN');
  const seen = () => Number(localStorage.getItem(SEEN) || 0);
  const me = () => { try { return JSON.parse(localStorage.getItem('mtCustomer')) || {}; } catch { return {}; } };
  const shopName = () => (typeof store !== 'undefined' && store?.name) || 'Cửa hàng';

  document.body.insertAdjacentHTML('beforeend', `
    <button class="chatbtn" id="chatbtn" aria-label="Chat với shop"><span aria-hidden="true">💬</span><span class="lbl">Chat với shop</span><span class="badge" id="chatcount" hidden>0</span></button>
    <section class="chat" id="chat" hidden aria-label="Chat với shop">
      <div class="chead"><span class="logo" id="chatlogo"></span><div><b id="chatname"></b><small>Thường trả lời trong vài phút</small></div><button class="x" id="chatx" aria-label="Đóng chat">✕</button></div>
      <div class="clist" id="clist"></div>
      <form class="cform" id="cform">
        <div class="who" id="who"><input name="name" maxlength="100" placeholder="Tên của bạn" autocomplete="name"><input name="phone" maxlength="20" inputmode="tel" placeholder="SĐT (để shop gọi lại)" autocomplete="tel"></div>
        <p class="err" id="cerr" role="alert"></p>
        <div class="crow"><textarea name="body" rows="1" maxlength="1000" placeholder="Nhập tin nhắn…" aria-label="Tin nhắn"></textarea><button class="csend" aria-label="Gửi">➤</button></div>
      </form>
    </section>`);
  const form = $('#cform');

  function draw() {
    const name = shopName();
    $('#chatname').textContent = name;
    const w = name.trim().split(/\s+/);
    $('#chatlogo').textContent = (w.length > 1 ? w.slice(-2) : w).map(x => x[0]).join('').toUpperCase();
    const tel = typeof store !== 'undefined' && store?.phone ? store.phone : '';
    let lastDay = '';
    $('#clist').innerHTML = `<div class="bub shop">Chào bạn 👋 Bạn cần tư vấn sản phẩm nào? Shop sẽ trả lời sớm nhất có thể.${tel ? `<br>Cần gấp, gọi ngay <a href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">${esc(tel)}</a>.` : ''}</div>`
      + msgs.map(m => { const d = day(m.created), sep = d !== lastDay ? `<p class="cday">${d}</p>` : ''; lastDay = d;
        return `${sep}<div class="bub ${m.sender === 'shop' ? 'shop' : 'me'}${m.pending ? ' pending' : ''}"><span class="pre">${esc(m.body)}</span><small>${m.pending ? 'Đang gửi…' : hm(m.created)}</small></div>`; }).join('');
    $('#clist').scrollTop = $('#clist').scrollHeight;
    $('#who').hidden = msgs.some(m => m.sender === 'customer');
    const unread = msgs.filter(m => m.sender === 'shop' && m.id > seen()).length;
    $('#chatcount').hidden = !unread || open;
    $('#chatcount').textContent = unread;
  }

  function add(list) {
    if (!Array.isArray(list) || !list.length) return;
    list.forEach(m => { if (!msgs.some(x => x.id === m.id)) msgs.push(m); });
    msgs.sort((a, b) => a.id - b.id);
    last = Math.max(last, ...msgs.map(m => m.id || 0));
    if (open) localStorage.setItem(SEEN, last);
    draw();
  }

  async function poll() {
    clearTimeout(timer);
    if (vid && !off && document.visibilityState !== 'hidden') {
      try { add(await api('chat-get', 'POST', {p_visitor: vid, p_after: last})); }
      catch (e) { if (e.status === 404) off = true; }
    }
    timer = setTimeout(poll, open ? 4000 : 30000);
  }

  function show(on) {
    open = on;
    $('#chat').hidden = !on;
    $('#chatbtn').hidden = on;
    if (on) {
      const c = me();
      if (!form.name.value) form.name.value = c.name || '';
      if (!form.phone.value) form.phone.value = c.phone || '';
      if (last) localStorage.setItem(SEEN, last);
      draw();
      setTimeout(() => form.body.focus(), 50);
    }
    poll();
  }

  $('#chatbtn').onclick = () => show(true);
  $('#chatx').onclick = () => show(false);
  form.body.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.body.addEventListener('input', () => { form.body.style.height = 'auto'; form.body.style.height = Math.min(110, form.body.scrollHeight) + 'px'; });
  form.onsubmit = async e => {
    e.preventDefault();
    const body = form.body.value.trim();
    $('#cerr').textContent = '';
    if (!body) return;
    if (!vid) { vid = crypto.randomUUID(); localStorage.setItem(ID, vid); }
    const temp = {id: Infinity, sender: 'customer', body, created: new Date().toISOString(), pending: true};
    msgs.push(temp);
    form.body.value = '';
    form.body.style.height = 'auto';
    draw();
    try {
      const m = await api('chat-send', 'POST', {p_visitor: vid, p_body: body, p_name: form.name.value.trim(), p_phone: form.phone.value.trim()});
      msgs = msgs.filter(x => x !== temp);
      add([m]);
      off = false;
    } catch (err) {
      msgs = msgs.filter(x => x !== temp);
      form.body.value = body;
      draw();
      const zalo = typeof store !== 'undefined' && store?.zalo ? store.zalo.replace(/\D/g, '') : '';
      $('#cerr').innerHTML = err.status === 404
        ? `Khung chat đang được cài đặt.${zalo ? ` Bạn <a href="https://zalo.me/${zalo}" target="_blank" rel="noopener">nhắn Zalo shop</a> giúp nhé.` : ''}`
        : esc(err.message);
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
  draw();
  poll();
})();
