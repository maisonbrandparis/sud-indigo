import { rpc, anonIp, geo } from './_lib.js';

const COLLEGES = {
  employes: 'Employés',
  agents: 'Agents de maîtrise',
  cadres: 'Cadres'
};

function propre(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function echappe(s) {
  return String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

async function prevenir(c) {
  const cle = process.env.RESEND_KEY;
  const vers = process.env.CAND_MAIL;
  if (!cle || !vers) return false;
  const de = process.env.CAND_FROM || 'UNSA Indigo <candidatures@maisonbrandparis.com>';
  const l = (t, v) => `<tr><td style="padding:6px 14px 6px 0;color:#6b6475;font-size:13px">${t}</td><td style="padding:6px 0;color:#141024;font-size:14px;font-weight:600">${echappe(v)}</td></tr>`;
  const html =
    '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px">' +
    '<p style="font-size:17px;font-weight:700;color:#141024;margin:0 0 4px">Nouvelle candidature sur le site</p>' +
    `<p style="font-size:13px;color:#6b6475;margin:0 0 16px">Reçue le ${c.quand}</p>` +
    '<table style="border-collapse:collapse">' +
    l('Nom', c.nom) +
    l('Collège', c.college) +
    l('Lieu ou service', c.site || 'non précisé') +
    l('Contact', c.contact) +
    '</table>' +
    (c.mot ? `<p style="font-size:14px;color:#141024;line-height:1.6;margin:16px 0 0;padding:12px 14px;background:#f5f4f8;border-radius:10px">${echappe(c.mot)}</p>` : '') +
    '<p style="font-size:12px;color:#8a8494;margin:18px 0 0">Elle apparaît aussi dans le tableau de bord, rubrique Candidatures.</p>' +
    '</div>';
  const texte =
    `Nouvelle candidature sur le site\nReçue le ${c.quand}\n\n` +
    `Nom : ${c.nom}\nCollège : ${c.college}\nLieu ou service : ${c.site || 'non précisé'}\nContact : ${c.contact}\n` +
    (c.mot ? `\n${c.mot}\n` : '');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: de,
      to: vers.split(',').map(s => s.trim()).filter(Boolean),
      reply_to: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.contact) ? c.contact : undefined,
      subject: `Candidature ${c.college} · ${c.nom}`,
      html,
      text: texte
    })
  });
  return r.ok;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const body = req.body || {};
  if (body.site_web) return res.status(200).json({ ok: true });        // piège à robots

  const nom = propre(body.nom, 120);
  const college = propre(body.college, 20);
  const contact = propre(body.contact, 180);
  const lieu = propre(body.lieu, 160);
  const mot = propre(body.mot, 1500);

  if (nom.length < 3) return res.status(400).json({ ok: false, erreur: 'Indiquez votre prénom et votre nom.' });
  if (!COLLEGES[college]) return res.status(400).json({ ok: false, erreur: 'Choisissez votre collège.' });
  if (contact.length < 5) return res.status(400).json({ ok: false, erreur: 'Laissez un téléphone ou un email pour être rappelé.' });
  if (body.accord !== true && body.accord !== 'true') {
    return res.status(400).json({ ok: false, erreur: 'Cochez la case pour que nous puissions vous recontacter.' });
  }

  try {
    const g = geo(req);
    const id = await rpc('sud_cand', {
      p_nom: nom,
      p_college: college,
      p_site: lieu,
      p_contact: contact,
      p_mot: mot,
      p_consentement: true,
      p_chemin: propre(body.chemin, 300),
      p_ville: g.ville,
      p_pays: g.pays,
      p_ip_anon: anonIp(req)
    });
    try {
      await prevenir({
        nom,
        college: COLLEGES[college],
        site: lieu,
        contact,
        mot,
        quand: new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
      });
    } catch { /* la candidature est enregistrée, l'alerte peut attendre */ }
    res.status(200).json({ ok: true, id });
  } catch (e) {
    const m = String(e.message || '');
    if (m.includes('trop de candidatures')) {
      return res.status(429).json({ ok: false, erreur: 'Une candidature a déjà été envoyée depuis cet appareil. Réessayez dans un quart d\'heure.' });
    }
    res.status(500).json({ ok: false, erreur: 'Envoi impossible pour le moment. Appelez le 06 14 91 21 05.' });
  }
}
