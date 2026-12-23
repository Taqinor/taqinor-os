// P97-14 — « Demander un rappel » envoie VRAIMENT une demande à l'équipe. Le bouton était un lien `tel:` : il
// ouvrait le téléphone du client au lieu de demander qu'on le rappelle, et affichait « Merci — nous vous
// rappelons » avant de savoir si la demande était passée. Le message vient maintenant du résultat de l'envoi.
import { buildContactBody, normalizeContactResponse, type ContactChannel } from '../proposition';

/**
 * Poste le contact vers le proxy same-origin et rend la phrase à montrer. Les canaux WhatsApp ont déjà ouvert leur
 * lien : leur échec reste muet (`null`). Le rappel n'a que cet envoi : son échec est dit, avec WhatsApp en secours.
 */
export async function prevenirEquipe(
  token: string, channel: ContactChannel, envoyer: typeof fetch = fetch,
): Promise<{ ok: boolean; message: string | null }> {
  try {
    const res = await envoyer('/api/proposition-contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, ...buildContactBody({ channel }) }),
    });
    const data = (await res.json()) as { ok?: boolean; detail?: string };
    const ok = res.ok && data.ok !== false;
    return { ok, message: data.detail || (channel === 'rappel' ? normalizeContactResponse(ok ? 200 : 502).detail : null) };
  } catch {
    return { ok: false, message: channel === 'rappel' ? normalizeContactResponse(0, true).detail : null };
  }
}
