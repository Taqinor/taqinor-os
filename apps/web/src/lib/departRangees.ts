/**
 * O106-3 — D'OÙ PEUT PARTIR LA PREMIÈRE RANGÉE.
 *
 * Les rangées partaient toujours du retrait d'extrémité : réduire ce retrait décalait toute la grille,
 * qui retombait plus mal sur l'acrotère, la rive d'en face ou un obstacle. Les départs essayés sont
 * ici fixes par rapport au TOIT, tous les 5 cm : ceux d'une grande marge restent essayés avec une plus
 * petite, qui loge donc au moins autant de panneaux.
 */
import type { ToitEnBandes } from './bandesLibres';

/** Écart entre deux départs essayés (m) : la finesse à laquelle la propriété est tenue. */
export const PAS_DEPART_M = 0.05;

/** Départs possibles : un par position dans l'entraxe `pas`, le plus tôt permis par `vDebut`. */
export function departsDeRangee(vMin: number, vDebut: number, pas: number): number[] {
  const out: number[] = [];
  if (!(pas > 0)) return out;
  for (let k = 0; k * PAS_DEPART_M < pas; k++) {
    const v = vMin + k * PAS_DEPART_M;
    out.push(v + Math.ceil((vDebut - v) / pas) * pas);
  }
  return out;
}

/** Colonnes au plus dans la rangée [v0, v1] : la corde du toit, retraits latéraux compris, sans les obstacles. */
export function plafondDeRangee(t: ToitEnBandes, v0: number, v1: number, largeurM: number, pasColonne: number): number {
  const debord = Math.max(0, -t.margeM);
  let gauche = t.gauche;
  let droite = t.droite;
  for (const v of [v0, v1]) {
    let a = Infinity;
    let b = -Infinity;
    t.ring.forEach((p, i) => {
      const q = t.ring[(i + 1) % t.ring.length];
      // Bande d'altitude élargie du débord : un coin toléré hors du toit reste compté.
      const [bas, haut] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
      if (bas > v + debord || haut < v - debord) return;
      for (const y of [Math.max(bas, v - debord), Math.min(haut, v + debord)]) {
        const f = haut > bas ? (y - p[1]) / (q[1] - p[1]) : 0;
        const xs = haut > bas ? [p[0] + f * (q[0] - p[0])] : [p[0], q[0]];
        a = Math.min(a, ...xs);
        b = Math.max(b, ...xs);
      }
    });
    gauche = Math.max(gauche, a + t.margeM);
    droite = Math.min(droite, b - t.margeM);
  }
  return droite - gauche < largeurM - 1e-6 ? 0 : Math.floor((droite - gauche - largeurM) / pasColonne + 1e-6) + 1;
}
