/**
 * POST /api/proposition-decliner — proxy SAME-ORIGIN de « Décliner / demander un délai » (ADEV98).
 *
 * Le navigateur poste ici `{ token, motif, texte? }` ; ce handler relaie `{ motif, texte }`
 * (motif FERMÉ, contrôlé par `corpsDeclin`) vers
 * `{API_BASE}/api/django/ventes/proposal/<token>/decliner/` : l'ERP consigne le motif au
 * chatter du devis et du lead et prévient le conseiller — AUCUN statut ne change. Même
 * convention que `proposition-virement.ts` : garde same-origin, rate-limit dédié, IP du
 * client ; un amont injoignable ne devient JAMAIS `ok: true` (502).
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { corpsDeclin, declinerEndpoint } from '../../lib/propositionSignaux';
import { crossSiteRejection, isSameOriginRequest } from '../../lib/lead';
import { corpsAvecToken, jsonResponse as json, relaisSignalClient, resolveApiBase } from './_proxy';

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOriginRequest(request)) return crossSiteRejection();

  const garde = await corpsAvecToken(request, 'proposition-decliner', 10);
  if (garde instanceof Response) return garde;
  const { body, token } = garde;

  const corps = corpsDeclin(body.motif, body.texte);
  if (!corps) return json({ ok: false, status: 400, detail: 'Choisissez un motif.' }, 400);

  return relaisSignalClient(request, declinerEndpoint(resolveApiBase(), token), corps);
};
