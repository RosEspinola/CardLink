// ============================================================
// /api/profile - one server function for all card actions
//   GET  ?list=1          list of cards
//   GET  ?slug=..         one card (&view=1 counts a scan)
//   POST                  create a card
//   PUT                   edit a card (needs the edit PIN)
// ============================================================

const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

// ---------- Setup ----------

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const BUCKET = 'profile-images';
const OURS = '/storage/v1/object/public/' + BUCKET + '/';   // part of every image address we store

// ---------- Edit PIN (stored as a salted hash, never as plain text) ----------

const hash = (pin, salt = crypto.randomBytes(8).toString('hex')) =>
  salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');

const check = (pin, stored) => {
  const a = Buffer.from(hash(pin, stored.split(':')[0]));
  const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// ---------- Images (saved in Supabase Storage) ----------

// Upload one picture (sent as a data URL) and return its public address
async function upload(dataUrl, slug) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;

  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await db.storage.from(BUCKET).upload(path, Buffer.from(m[2], 'base64'), { contentType: 'image/' + m[1] });
  if (error) throw error;
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// ---------- Clean up what the browser sends ----------

const s = (value, max) => String(value || '').trim().slice(0, max);   // trimmed text, limited length

const clean = b => ({
  full_name: s(b.full_name, 80),
  tagline: s(b.tagline, 120),
  bio: s(b.bio, 600),
  email: s(b.email, 120),
  phone: s(b.phone, 40),
  links: (b.links || [])
    .filter(l => /^https?:\/\//i.test(l.url))          // only real web addresses
    .slice(0, 10)
    .map(l => ({
      label: s(l.label, 40) || 'Link',
      url: s(l.url, 300),
      icon: l.icon, iconData: l.iconData,
      direct: l.direct === true
    }))
});

// Upload each link's new icon, or keep the old one if it is already in our storage.
// Only the first link marked "direct" keeps that mark.
async function withIcons(links, slug) {
  const out = [];
  for (const l of links) {
    const icon = (await upload(l.iconData, slug)) ||
                 (String(l.icon || '').includes(OURS) ? s(l.icon, 400) : undefined);
    out.push({
      label: l.label,
      url: l.url,
      ...(icon && { icon }),
      ...(l.direct && !out.some(x => x.direct) && { direct: true })
    });
  }
  return out;
}

// ---------- Actions ----------

async function listCards(res) {
  const { data, error } = await db.from('profiles')
    .select('slug,full_name,avatar_url')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return res.json(data);
}

async function getCard(q, res) {
  const { data: p, error } = await db.from('profiles').select('*').eq('slug', String(q.slug || '')).maybeSingle();
  if (error) throw error;
  if (!p) return res.status(404).json({ error: 'Profile not found. This QR code is not registered.' });

  // A scan: add 1 to the counter and save the time in scan_logs
  if (q.view) {
    await db.from('profiles').update({ scan_count: p.scan_count + 1 }).eq('id', p.id);
    await db.from('scan_logs').insert({ profile_id: p.id });
    p.scan_count++;
  }

  delete p.edit_pin_hash;        // never send the PIN hash to the browser
  return res.json(p);
}

async function createCard(b, f, res) {
  // Web address name, like ros-espinola-0ed8
  const base = f.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'user';
  const slug = base + '-' + crypto.randomBytes(2).toString('hex');

  const avatar_url = await upload(b.avatar, slug);
  const gallery = [];
  for (const g of (b.gallery || []).slice(0, 6)) {
    const url = await upload(g, slug);
    if (url) gallery.push(url);
  }

  const { error } = await db.from('profiles').insert({
    ...f, links: await withIcons(f.links, slug), slug, avatar_url, gallery, edit_pin_hash: hash(b.pin)
  });
  if (error) throw error;
  return res.json({ slug });
}

async function updateCard(b, f, res) {
  const { data: p } = await db.from('profiles').select('*').eq('slug', String(b.slug || '')).maybeSingle();
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  if (!check(b.pin, p.edit_pin_hash)) return res.status(403).json({ error: 'Wrong edit PIN.' });

  // Keep the photos the owner did not remove, then add new ones (6 in total)
  const gallery = (b.keep || []).filter(u => p.gallery.includes(u));
  for (const g of b.gallery || []) {
    if (gallery.length >= 6) break;
    const url = await upload(g, p.slug);
    if (url) gallery.push(url);
  }

  const avatar_url = (await upload(b.avatar, p.slug)) || p.avatar_url;

  const { error } = await db.from('profiles').update({
    ...f, links: await withIcons(f.links, p.slug), gallery, avatar_url, updated_at: new Date().toISOString()
  }).eq('id', p.id);
  if (error) throw error;
  return res.json({ slug: p.slug });
}

// ---------- Entry point: pick the action ----------

module.exports = async (req, res) => {
  try {
    const q = req.query, b = req.body || {};

    if (req.method === 'GET') return q.list ? listCards(res) : getCard(q, res);

    // Creating and editing need a name and a PIN
    const f = clean(b);
    if (!f.full_name) return res.status(400).json({ error: 'Name is required.' });
    if (String(b.pin || '').length < 4) return res.status(400).json({ error: 'PIN must be at least 4 characters.' });

    if (req.method === 'POST') return createCard(b, f, res);
    if (req.method === 'PUT') return updateCard(b, f, res);

    res.status(405).json({ error: 'Method not allowed.' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};