import { rpc, anonIp, geo, visiteurId, appareil } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  try {
    const b = req.body || {};
    const g = geo(req);
    await rpc('sud_ev', {
      p_type: String(b.type || '').slice(0, 40),
      p_chemin: String(b.chemin || '').slice(0, 300),
      p_visiteur: visiteurId(req),
      p_ville: g.ville,
      p_pays: g.pays,
      p_appareil: appareil(req.headers['user-agent']),
      p_ip_anon: anonIp(req)
    });
  } catch { /* la mesure ne doit jamais gener la navigation */ }
  res.status(204).end();
}
