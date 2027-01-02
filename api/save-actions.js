const URL_ = 'https://api.github.com/repos/ludus-world/donghua/contents/public/assets/inventory.json';
const headers = () => ({ Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' });

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { password, actions, assignments } = req.body ?? {};
  if (!process.env.UPLOAD_PASSWORD || password !== process.env.UPLOAD_PASSWORD)
    return res.status(401).json({ error: 'Wrong password' });
  if (!Array.isArray(actions) || !assignments) return res.status(400).json({ error: 'Invalid data' });

  const current = await (await fetch(URL_, { headers: headers() })).json();
  const manifest = JSON.parse(Buffer.from(current.content, 'base64').toString());
  manifest.actions = actions;
  for (const model of manifest.models) if (assignments[model.id]) model.actions = assignments[model.id];
  const content = Buffer.from(JSON.stringify(manifest, null, 2)).toString('base64');
  const r = await fetch(URL_, {
    method: 'PUT', headers: headers(),
    body: JSON.stringify({ message: 'Update actions', content, sha: current.sha })
  });
  res.status(r.ok ? 200 : 500).json(r.ok ? {} : { error: 'GitHub save failed' });
}