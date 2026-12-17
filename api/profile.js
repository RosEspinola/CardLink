const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const BUCKET = 'profile-images';

const hash = (pin, salt = crypto.randomBytes(8).toString('hex')) =>
  salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');
const check = (pin, h) => {
  const a = Buffer.from(hash(pin, h.split(':')[0])), b = Buffer.from(h);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
async function upload(dataUrl, slug) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  const { error } = await db.storage.from(BUCKET).upload(path, Buffer.from(m[2], 'base64'), { contentType: 'image/' + m[1] });
  if (error) throw error;
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
const s = (v, n) => String(v || '').trim().slice(0, n);
const clean = b => ({
  full_name: s(b.full_name, 80), tagline: s(b.tagline, 120), bio: s(b.bio, 600),
  email: s(b.email, 120), phone: s(b.phone, 40),
  links: (b.links || []).filter(l => /^https?:\/\//i.test(l.url)).slice(0, 10)
    .map(l => ({ label: s(l.label, 40) || 'Link', url: s(l.url, 300), icon: l.icon, iconData: l.iconData }))
});

// Upload each link's new icon, or keep the old one if it is already in our storage
const OURS = '/storage/v1/object/public/' + BUCKET + '/';
async function withIcons(links, slug) {
  const out = [];
  for (const l of links) {
    const icon = (await upload(l.iconData, slug)) || (String(l.icon || '').includes(OURS) ? s(l.icon, 400) : undefined);
    out.push({ label: l.label, url: l.url, ...(icon && { icon }) });
  }
  return out;
}

module.exports = async (req, res) => {
  try {
    const q = req.query, b = req.body || {};
    if (req.method === 'GET') {
      if (q.list) {
        const { data, error } = await db.from('profiles').select('slug,full_name,avatar_url').order('created_at', { ascending: false }).limit(50);
        if (error) throw error;
        return res.json(data);
      }
      const { data: p, error } = await db.from('profiles').select('*').eq('slug', String(q.slug || '')).maybeSingle();
      if (error) throw error;
      if (!p) return res.status(404).json({ error: 'Profile not found. This QR code is not registered.' });
      if (q.view) {
        await db.from('profiles').update({ scan_count: p.scan_count + 1 }).eq('id', p.id);
        await db.from('scan_logs').insert({ profile_id: p.id });
        p.scan_count++;
      }
      delete p.edit_pin_hash;
      return res.json(p);
    }
    const f = clean(b);
    if (!f.full_name) return res.status(400).json({ error: 'Name is required.' });
    if (String(b.pin || '').length < 4) return res.status(400).json({ error: 'PIN must be at least 4 characters.' });

    if (req.method === 'POST') {
      const slug = (f.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'user') + '-' + crypto.randomBytes(2).toString('hex');
      const avatar_url = await upload(b.avatar, slug);
      const gallery = [];
      for (const g of (b.gallery || []).slice(0, 6)) { const u = await upload(g, slug); if (u) gallery.push(u); }
      const { error } = await db.from('profiles').insert({ ...f, links: await withIcons(f.links, slug), slug, avatar_url, gallery, edit_pin_hash: hash(b.pin) });
      if (error) throw error;
      return res.json({ slug });
    }
    if (req.method === 'PUT') {
      const { data: p } = await db.from('profiles').select('*').eq('slug', String(b.slug || '')).maybeSingle();
      if (!p) return res.status(404).json({ error: 'Profile not found.' });
      if (!check(b.pin, p.edit_pin_hash)) return res.status(403).json({ error: 'Wrong edit PIN.' });
      const gallery = (b.keep || []).filter(u => p.gallery.includes(u));
      for (const g of b.gallery || []) { if (gallery.length >= 6) break; const u = await upload(g, p.slug); if (u) gallery.push(u); }
      const avatar_url = (await upload(b.avatar, p.slug)) || p.avatar_url;
      const { error } = await db.from('profiles').update({ ...f, links: await withIcons(f.links, p.slug), gallery, avatar_url, updated_at: new Date().toISOString() }).eq('id', p.id);
      if (error) throw error;
      return res.json({ slug: p.slug });
    }
    res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) { res.status(500).json({ error: e.message }); }
};