/**
 * POST /api/proposition-visite — proxy SAME-ORIGIN de « Demander ma visite gratuite » (CADV135).
 *
 * Le navigateur poste ici `{ token, creneaux, texte? }` ; ce handler relaie `{ creneaux, texte? }`
 * (1 à 3 créneaux souhaités, contrôlés par `corpsDemandeVisite`) vers
 * `{API_BASE}/api/django/ventes/proposal/<token>/visite/` : l'ERP note la demande et prévient le
 * conseiller, qui confirme la date — rien n'est réservé, rien n'est envoyé au client. Même socle
 * que `proposition-decliner.ts` (`corpsAvecToken`, `relaisSignalClient`) : garde same-origin,
 * 10 requêtes/min par IP, IP du client ; un amont injoignable ne devient JAMAIS `ok: true` (502).
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { corpsDemandeVisite, visiteEndpoint } from '../../lib/proposition/visite';
import { crossSiteRejection, isSameOriginRequest } from '../../lib/lead';
import { corpsAvecToken, jsonResponse as json, relaisSignalClient, resolveApiBase } from './_proxy';

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOriginRequest(request)) return crossSiteRejection();

  const garde = await corpsAvecToken(request, 'proposition-visite', 10);
  if (garde instanceof Response) return garde;
  const { body, token } = garde;

  const corps = corpsDemandeVisite(body.creneaux, body.texte);
  if (!corps) {
    return json({ ok: false, status: 400, detail: 'Choisissez entre un et trois créneaux.', champ: 'creneaux' }, 400);
  }

  return relaisSignalClient(request, visiteEndpoint(resolveApiBase(), token), corps);
};
