const REPO = 'ludus-world/donghua';

async function gh(path, options = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' }
  });
  const body = await r.json();
  if (!r.ok) throw new Error(body.message);
  return body;
}

const put = (path, message, content, sha) =>
  gh(path, { method: 'PUT', body: JSON.stringify({ message, content, sha }) });

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, id, data, hips } = req.body ?? {};
  if (!process.env.UPLOAD_PASSWORD || password !== process.env.UPLOAD_PASSWORD)
    return res.status(401).json({ error: 'Wrong password' });
  if (!/^[a-z0-9-]{1,40}$/.test(id ?? '') || typeof data !== 'string' || data.length > 4_000_000 ||
      !data.startsWith('Z2xURg') || !(hips >= 0))
    return res.status(400).json({ error: 'Invalid file or name' });

  try {
    const path = 'public/assets/inventory.json';
    const current = await gh(path);
    const manifest = JSON.parse(Buffer.from(current.content, 'base64').toString());
    if (manifest.animations.some((a) => a.id === id)) throw new Error('Name already used');

    const file = `animations/${id}.glb`;
    await put(`public/assets/${file}`, `Add animation ${id}`, data);
    const entry = { id, file, hips };
    manifest.animations.push(entry);
    const json = Buffer.from(JSON.stringify(manifest, null, 2)).toString('base64');
    await put(path, `Register animation ${id}`, json, current.sha);
    res.status(200).json(entry);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}