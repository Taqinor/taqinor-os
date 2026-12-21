// ACAL1966 — la pastille d'un pan trop petit pour une rangée dit la CAUSE MESURÉE (`causeDuPanVide`), pas un
// constat générique. Même chaîne que `optimizer.ts::paveDuGagnant` : anneau posable (retraits d'arête compris)
// → pavage → mesures → cause ; la cause est aussi NOTÉE pour le document (tableau par pan, planche).
import { packConfig } from '../../lib/estimatorBrainV2';
import { anneauPosableParArete } from '../../lib/estimatorBrainV7';
import { cotesDePavage } from '../../lib/roofPro2';
import { supplementsParArete } from '../../lib/roofSetbackEdge';
import type { LngLat } from '../../lib/roof';
import { causeDuPanVide, contourPanENU, estTraceTropGrand, mesurerPanVide, motifMontre, noterMotifPanVide, retraitApplique } from './motifPanVide';

export const STATUT_PAN_TROP_PETIT = 'Surface trop petite pour une rangée — élargissez le tracé.';

/** La phrase de la pastille : la cause mesurée du pan (« Aucun module : le retrait de rive … ne laisse aucune surface posable … »), suivie de
 *  l'invitation à élargir le tracé ; la phrase générique seule si la mesure est impossible (aucune cause inventée). */
export function statutSurfaceTropPetite(panId: string | null | undefined, sommets: readonly LngLat[], latDeg: number,
  retraitM: number, aretes?: Parameters<typeof supplementsParArete>[0]): string {
  if (sommets.length < 3) return STATUT_PAN_TROP_PETIT;
  // Lot 64 — la note du besoin a déjà montré (et rangé) la cause de ce pan, mesurée avec les retraits saisis : la pastille
  // dit CELLE-LÀ (une seule source) ; le calcul au retrait unique ne sert que si la note n'en montre aucune.
  const phrase = (m: ReturnType<typeof motifMontre>): string => (estTraceTropGrand(m) ? `${m!.message}.` : m && m.code !== 'inconnue' ? `${m.message}. Élargissez le tracé.` : STATUT_PAN_TROP_PETIT);
  const montre = motifMontre(panId);
  if (montre) return phrase(montre);
  const retraitsParArete = supplementsParArete(aretes, retraitM);
  const anneau = anneauPosableParArete([...sommets], retraitsParArete);
  const pack = packConfig(anneau, latDeg, { family: 'south', tiltDeg: 13, setbackM: retraitM });
  const motif = causeDuPanVide(mesurerPanVide(pack, pack.best, retraitApplique(undefined, retraitM),
    cotesDePavage(undefined), null, contourPanENU(sommets), retraitsParArete));
  noterMotifPanVide(panId, estTraceTropGrand(motif) ? null : motif); // ACAL2167 : un tracé refusé n'est jamais rangé
  return phrase(motif);
}
