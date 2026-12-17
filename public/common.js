const $ = s => document.querySelector(s);
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
}
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function badge(u) {
  u = u.toLowerCase();
  return u.includes('github') ? 'GH' : u.includes('facebook') ? 'FB' : u.includes('instagram') ? 'IG' : u.includes('threads') ? '@' : u.includes('linkedin') ? 'IN' : u.includes('tiktok') ? 'TT' : '↗';
}
function shrink(file, max = 800) { // resize photos in the browser so uploads stay small
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', .8));
    };
    img.src = URL.createObjectURL(file);
  });
}
function makeCard(name, url) { // draws the printable QR card and returns a canvas
  const box = document.createElement('div');
  new QRCode(box, { text: url, width: 360, height: 360, correctLevel: QRCode.CorrectLevel.H });
  const c = document.createElement('canvas'); c.width = 900; c.height = 560;
  const x = c.getContext('2d');
  x.fillStyle = '#14213d'; x.fillRect(0, 0, 900, 560);
  x.fillStyle = '#2f5bff'; x.fillRect(0, 0, 16, 560);
  x.fillStyle = '#fff'; x.font = 'bold 48px system-ui,sans-serif'; x.fillText(name.slice(0, 18), 60, 220);
  x.fillStyle = '#aab6d6'; x.font = '28px system-ui,sans-serif';
  x.fillText('Scan to open my', 60, 290); x.fillText('digital profile', 60, 328);
  x.fillStyle = '#fff'; x.fillRect(460, 80, 400, 400);
  x.drawImage(box.querySelector('canvas'), 480, 100, 360, 360);
  return c;
}
