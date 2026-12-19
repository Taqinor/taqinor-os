// ACAL1347 — libération DIFFÉRÉE d'une scène 3D reconstruite. `renderScene` purge puis
// recrée des matériaux identiques à chaque image d'aperçu : libérés AVANT le rendu
// suivant, three détruit leurs programmes GPU puis les recompile/relie (≈ 5 par
// reconstruction, mesuré au glissé). Libérés APRÈS, la nouvelle scène a déjà repris
// les mêmes programmes : aucune recompilation. File bornée à deux purges sans rendu.
import type { Object3D } from 'three';

export function creerLiberationDifferee(liberer: (o: Object3D) => void) {
  let courante: Object3D[] = [];
  let precedente: Object3D[] = [];
  const vider = (l: Object3D[]) => { for (const o of l) o.traverse(liberer); };
  return {
    /** Ouvre une purge : la génération déjà en attente (jamais rendue depuis) part. */
    rotation() { vider(precedente); precedente = courante; courante = []; },
    differer(o: Object3D) { courante.push(o); },
    /** Après `renderer.render` (et au retrait de la couche) : tout ce qui attend part. */
    apresRendu() { vider(precedente); vider(courante); precedente = []; courante = []; },
  };
}
