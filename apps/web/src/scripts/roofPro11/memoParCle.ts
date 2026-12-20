// Lot 59 — un calcul coûteux (une résolution du solveur en pente ≈ 30 ms sur un grand pan) mémorisé sur la CLÉ de ses
// entrées : il ne tourne qu'au premier appel et quand une entrée qui change sa réponse change ; à clé égale, la valeur
// gardée. La clé est comparée par sa forme JSON (des données, jamais des fonctions).

/** `calcul` mémorisé sur `cle()` : recalculé seulement quand la forme JSON de la clé change. */
export function memoParCle<T>(cle: () => unknown, calcul: () => T): () => T {
  let derniere: string | null = null;
  let valeur: T;
  return () => {
    const k = JSON.stringify(cle()) ?? '';
    if (k !== derniere) {
      valeur = calcul();
      derniere = k;
    }
    return valeur;
  };
}
