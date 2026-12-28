/**
 * L94 (Q6) — ce qui se calcule une fois par toit ne se recalcule pas : une petite mémoire rangée par géométrie.
 * La clé est la géométrie ENTIÈRE (contour, latitude, obstacles, dégagements, module…) : un sommet déplacé donne une mémoire neuve,
 * jamais un ancien compte. Seuls les derniers toits sont gardés.
 */
const toutes: { clear(): void }[] = [];

export function memoireDuToit<T>(toitsGardes = 4): (...geometrie: unknown[]) => Map<string, T> {
  const toits = new Map<string, Map<string, T>>();
  toutes.push(toits);
  return (...geometrie) => {
    const cle = JSON.stringify(geometrie);
    const memoire = toits.get(cle) ?? new Map<string, T>();
    toits.delete(cle);
    toits.set(cle, memoire); // le plus récent en dernier
    if (toits.size > toitsGardes) toits.delete(toits.keys().next().value as string);
    return memoire;
  };
}

/** Oublie tout : un test qui mesure le coût d'un vrai pavage part d'une mémoire vide. */
export const oublierLesToits = (): void => toutes.forEach((m) => m.clear());
