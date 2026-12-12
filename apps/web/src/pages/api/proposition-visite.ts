/**
 * POST /api/proposition-visite — proxy SAME-ORIGIN de « Demander ma visite gratuite » (CADV135).
 *
 * Le navigateur poste ici `{ token, creneaux, texte? }` ; ce handler relaie `{ creneaux, texte? }`
 * (1 à 3 créneaux souhaités, contrôlés par `corpsDemandeVisite`) vers
 * `{API_BASE}/api/django/ventes/proposal/<token>/visite/` : l'ERP note la demande et prévient le
 * conseiller, qui confirme la date — rien n'est réservé, rien n'est envoyé au client. Copie de
 * `proposition-decliner.ts` : garde same-origin, 10 requêtes/min par IP, IP du client ; un amont
 * injoignable ne devient JAMAIS `ok: true` (502).
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { corpsDemandeVisite, visiteEndpoint } from '../../lib/proposition/visite';
import { crossSiteRejection, isSameOriginRequest } from '../../lib/lead';
import { clientIpFromRequest } from '../../lib/rateLimit';
import { corpsAvecToken, jsonResponse as json, relayJson, resolveApiBase } from './_proxy';
import { entetesIpVisiteur, entetesJsonPreuve } from './_apiBase';

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOriginRequest(request)) return crossSiteRejection();

  const garde = await corpsAvecToken(request, 'proposition-visite', 10);
  if (garde instanceof Response) return garde;
  const { body, token } = garde;

  const corps = corpsDemandeVisite(body.creneaux, body.texte);
  if (!corps) {
    return json({ ok: false, status: 400, detail: 'Choisissez entre un et trois créneaux.', champ: 'creneaux' }, 400);
  }

  const clientIp = clientIpFromRequest(request);
  const ip = clientIp && clientIp !== 'unknown' ? clientIp : '';
  const relais = await relayJson(visiteEndpoint(resolveApiBase(), token), {
    method: 'POST',
    headers: { ...entetesJsonPreuve(request), ...entetesIpVisiteur(ip) }, // ASEC53 — preuve de CE navigateur.
    body: JSON.stringify(corps),
  });
  if (!relais) {
    return json({ ok: false, status: 502, detail: 'Service momentanément indisponible. Veuillez réessayer.' }, 502);
  }
  const status = relais.status >= 200 && relais.status < 600 ? relais.status : 502;
  const payload = (relais.payload ?? {}) as { detail?: unknown; already_sent?: unknown };
  return json(
    {
      ok: status >= 200 && status < 300,
      status,
      detail: typeof payload.detail === 'string' ? payload.detail : '',
      ...(payload.already_sent === true ? { already_sent: true } : {}),
    },
    status,
  );
};
