// L94 (Q6) — sur un grand toit, comparer toutes les poses prend plusieurs secondes : d'un seul tenant, l'écran ne répondait plus.
// Les pavages se font ici un par un, la main rendue au navigateur entre deux tranches ; le tableau se calcule ensuite d'un coup, sur
// les MÊMES comptes (`estimatorBrainV6::comptesParToit`), donc avec les mêmes chiffres.
import { geodesicAreaM2, type LngLat } from '../../lib/roof';
import { pavagesRestants } from '../../lib/estimatorBrainV6';

/** Au-dessous, le balayage reste immédiat (environ un tiers de seconde à 400 m²). */
const SURFACE_PAR_TRANCHES_M2 = 1000;
/** Durée d'une tranche (ms) : une image sur deux reste libre pour les gestes. */
const TRANCHE_MS = 16;

type Args = Parameters<typeof pavagesRestants>;
const enGrand = (ring: LngLat[]) => geodesicAreaM2(ring) > SURFACE_PAR_TRANCHES_M2;

/** Reste-t-il assez de pavages à faire pour figer l'écran ? */
export const balayageLong = (...args: Args): boolean => enGrand(args[0]) && pavagesRestants(...args).length > 0;

/** Fait les pavages restants par tranches. Rend `false` si `encore()` dit que le toit a changé entre deux tranches, ou si l'atelier
 *  a été fermé : un ancien balayage ne peint jamais dans l'atelier suivant. */
export async function balayerParTranches(encore: () => boolean, ...args: Args): Promise<boolean> {
  if (!enGrand(args[0])) return true;
  const tableau = document.getElementById('rp9-compare');
  let debut = performance.now();
  for (const paver of pavagesRestants(...args)) {
    paver();
    if (performance.now() - debut < TRANCHE_MS) continue;
    await new Promise((suite) => { setTimeout(suite); });
    if (tableau?.isConnected === false || !encore()) return false;
    debut = performance.now();
  }
  return true;
}
