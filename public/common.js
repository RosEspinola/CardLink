// ============================================================
// common.js - helper functions shared by all CardLink pages
// ============================================================

// ---------- Short helpers ----------
const $ = selector => document.querySelector(selector);

// Make text safe before putting it inside HTML
const esc = text => String(text || '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

// ---------- Talking to the server ----------
async function api(method, url, body) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

// ---------- Link badges ----------
// Real logo for known sites (files are in /icons). Other sites get a short text badge.
const ICONS = { facebook: 'facebook', instagram: 'instagram', tiktok: 'tiktok', threads: 'threads', nwssu: 'nwssu' };

function badge(url) {
  url = url.toLowerCase();
  for (const key in ICONS) {
    if (url.includes(key)) return `<img src="/icons/${ICONS[key]}.png" alt="">`;
  }
  if (url.includes('github'))   return 'GH';
  if (url.includes('linkedin')) return 'IN';
  return '↗';
}

// ---------- Link names ----------
// When a link has no name, build one from the address:
// instagram.com/itsmeeemoi -> "Instagram · @itsmeeemoi"
function autoLabel(url) {
  let u;
  try { u = new URL(url); } catch { return 'Link'; }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const handle = u.pathname.split('/').filter(Boolean)[0] || '';
  const at = handle.startsWith('@') ? handle : '@' + handle;

  if (host.includes('instagram')) return handle ? 'Instagram · ' + at : 'Instagram';
  if (host.includes('threads'))   return handle ? 'Threads · ' + at : 'Threads';
  if (host.includes('tiktok'))    return handle ? 'TikTok · ' + at : 'TikTok';
  if (host.includes('github'))    return handle ? 'GitHub · ' + handle : 'GitHub';
  if (host.includes('facebook'))  return 'Facebook';
  if (host.includes('linkedin'))  return 'LinkedIn';
  if (host.includes('youtube'))   return 'YouTube';
  if (host.includes('nwssu'))     return 'NWSSU Student Portal';
  return host;
}

// ---------- Photos ----------
function shrink(file, max = 800, type = 'image/jpeg') {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL(type, 0.8));
    };
    img.src = URL.createObjectURL(file);
  });
}

// ---------- QR card ----------
function makeCard(name, url) {
  const box = document.createElement('div');
  new QRCode(box, { text: url, width: 360, height: 360, correctLevel: QRCode.CorrectLevel.H });

  const canvas = document.createElement('canvas');
  canvas.width = 900; canvas.height = 560;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#14213d'; ctx.fillRect(0, 0, 900, 560);
  ctx.fillStyle = '#2f5bff'; ctx.fillRect(0, 0, 16, 560);

  ctx.fillStyle = '#fff'; ctx.font = 'bold 48px system-ui,sans-serif';
  ctx.fillText(name.slice(0, 18), 60, 220);

  ctx.fillStyle = '#aab6d6'; ctx.font = '28px system-ui,sans-serif';
  ctx.fillText('Scan to open my', 60, 290);
  ctx.fillText('digital profile', 60, 328);

  ctx.fillStyle = '#fff'; ctx.fillRect(460, 80, 400, 400);
  ctx.drawImage(box.querySelector('canvas'), 480, 100, 360, 360);
  return canvas;
}

// ============================================================
// Themes: a round button (bottom right) lets anyone pick a theme.
// The choice is remembered in this browser for every CardLink page.
// ============================================================
(function themes() {
  const THEMES = [
    ['ocean',    'Ocean',    '#2f5bff', '#00b4d8'],
    ['midnight', 'Midnight', '#6c8cff', '#22d3ee'],
    ['sunset',   'Sunset',   '#e8433f', '#ff9966'],
    ['forest',   'Forest',   '#13805a', '#8bd17c'],
    ['grape',    'Grape',    '#7c3aed', '#ec4899']
  ];

  let current = 'ocean';
  try { current = localStorage.getItem('cl-theme') || 'ocean'; } catch {}
  document.documentElement.dataset.theme = current;

  const btn = document.createElement('button');
  btn.id = 'tbtn'; btn.type = 'button';
  btn.setAttribute('aria-label', 'Change theme'); btn.textContent = '🎨';

  const panel = document.createElement('div');
  panel.id = 'tpanel';
  panel.innerHTML = THEMES.map(([id, name, a, b]) =>
    `<button type="button" data-id="${id}" aria-pressed="${id === current}">
       <i style="background:linear-gradient(135deg,${a},${b})"></i>${name}</button>`).join('');

  btn.onclick = () => panel.classList.toggle('open');
  panel.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    current = b.dataset.id;
    document.documentElement.dataset.theme = current;
    try { localStorage.setItem('cl-theme', current); } catch {}
    panel.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.id === current));
  };
  document.addEventListener('click', e => {
    if (!panel.contains(e.target) && e.target !== btn) panel.classList.remove('open');
  });
  document.body.append(panel, btn);
})();

// ============================================================
// Page transition: fade the page out, then open the next one
// ============================================================
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a || a.target === '_blank' || a.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;      // skip mailto:, tel: and other sites
  e.preventDefault();
  document.body.classList.add('leaving');
  setTimeout(() => { location.href = a.href; }, 220);
});
window.addEventListener('pageshow', () => document.body.classList.remove('leaving'));