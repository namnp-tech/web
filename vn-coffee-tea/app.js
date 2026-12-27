// Dây đèn lồng: bấm để đổi quán ban ngày / buổi tối
const mau = ['#4fd36b', '#ff7a2f', '#ff6fb5', '#6d7bff', '#ff4141', '#ffd046', '#b07bff', '#4fd36b', '#ff7a2f'];
const y = x => 14 + 34 * Math.abs(Math.sin((x / 1200) * Math.PI * 3)); // dây võng 3 nhịp
let d = '';
for (let x = 0; x <= 1200; x += 10) d += `${x ? 'L' : 'M'}${x} ${y(x).toFixed(1)}`;
document.getElementById('string').innerHTML =
  `<path class="wire" d="${d}"/>` +
  mau.map((m, i) => {
    const x = 66 + i * 133.5, t = y(x);
    return `<g transform="translate(${x} ${t})"><circle class="glow" cy="42" r="42" fill="${m}" style="filter:blur(12px)"/>
      <path class="wire" d="M0 0v14"/><path class="cap" d="M-19 26L0 13l19 13z"/>
      <path class="pane" d="M-15 26h30l-4 32h-22z" fill="${m}"/><path class="wire" d="M0 27v31M-13 42h26"/></g>`;
  }).join('');

const day = document.getElementById('lights'), nut = document.getElementById('toggle');
function dat(dem) {
  document.body.classList.toggle('dem', dem);
  const chu = dem ? 'Tắt đèn xem quán buổi sáng' : 'Bật đèn xem quán buổi tối';
  nut.textContent = chu;
  day.setAttribute('aria-label', chu);
  document.querySelector('.stage .day').setAttribute('aria-hidden', dem);
  document.querySelector('.stage .night').setAttribute('aria-hidden', !dem);
  document.querySelector('meta[name=theme-color]').content = dem ? '#14172f' : '#cfe5d8';
}
// aria-label đã nói rõ hành động nên không cần aria-pressed
[day, nut].forEach(b => { b.removeAttribute('aria-pressed'); b.addEventListener('click', () => dat(!document.body.classList.contains('dem'))); });
// Khách mở trang buổi tối (giờ Việt Nam) thì đèn bật sẵn
const gio = (new Date().getUTCHours() + 7) % 24;
dat(gio >= 18 || gio < 5);

const clip = document.getElementById('clip'), play = document.getElementById('play');
const capNhat = () => { play.textContent = clip.paused ? 'Phát video' : 'Dừng video'; };
clip.addEventListener('play', capNhat); clip.addEventListener('pause', capNhat);
let tuDung = false;
play.addEventListener('click', () => { if (clip.paused) { tuDung = false; clip.play(); } else { tuDung = true; clip.pause(); } });
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window)
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!tuDung) clip.play().catch(() => {}); } else clip.pause(); }, { threshold: .4 }).observe(clip);
