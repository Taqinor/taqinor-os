/**
 * Lot 66 (H813-1) — CE DOCUMENT PORTE-T-IL DÉJÀ UNE POSE ?
 *
 * Un document qui a déjà une surface posée ne reçoit JAMAIS de pose automatique : ni pan semé depuis le tracé client,
 * ni bandeau « Calepinage automatique… ». Avant, seul « a-t-il des pans (`zones`) ? » était demandé : un document qui
 * n'a QUE des surfaces de pose (le modèle « champ au sol », aucun pan) passait pour vide, et l'ouverture posait une
 * « Zone 1 » de toit par-dessus le champ. UNE fonction, lue par les trois entrées : l'hydratation de l'outil
 * (`prefill.ts::hydrateFromDevis`, boots devis/calepinage et lead à document) et le bandeau de l'ERP
 * (`ToitureDesign.jsx`). PURE, sans dépendance : l'ERP l'importe par l'alias `@roofpro`.
 *
 * Une pose = une surface `poseSurfaces[]` dont le moteur a rendu des modules (`engine.modules > 0`), ou un pan
 * (`zones[]`/`areas[]`) dont la pose enregistrée a des panneaux (`geometry.panels` non vide ou `geometry.count > 0`).
 */
const objets = (v: unknown): Array<Record<string, unknown>> =>
  Array.isArray(v) ? v.filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object') : [];

const positif = (n: unknown): boolean => typeof n === 'number' && Number.isFinite(n) && n > 0;

export function documentPorteUnePose(doc: unknown): boolean {
  if (!doc || typeof doc !== 'object') return false;
  const d = doc as Record<string, unknown>;
  const surfacePosee = objets(d.poseSurfaces).some((s) => positif((s.engine as { modules?: unknown } | null)?.modules));
  const panPose = [...objets(d.zones), ...objets(d.areas)].some((z) => {
    const g = z.geometry as { panels?: unknown; count?: unknown } | null | undefined;
    return (Array.isArray(g?.panels) && g.panels.length > 0) || positif(g?.count);
  });
  return surfacePosee || panPose;
}
