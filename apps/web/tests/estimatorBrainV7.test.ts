// Cerveau V7 — src/lib/estimatorBrainV7.ts (preview privé pro-10). L'OPTIMISEUR
// CONTRAINT VIVANT pour toit plat : re-résout à chaque changement d'option, les
// verrous s'accumulent, et chaque axe affiche sa valeur « Recommandé » (axe libéré,
// autres verrous tenus). Ces tests ancrent : le vrai maximum sur tout le balayage,
// le verrou tenu pendant que le reste se re-résout, l'accumulation des verrous +
// la réinitialisation, le recommandé-par-axe = optimum de l'axe libéré, le mapping
// de signe d'azimut PVGIS (S=0 / E=−90 / O=+90 / N=180), génération = posé × kWc ×
// rendement PVGIS avec posé = min(besoin, ce qui tient) et le plafond jamais dépassé,
// et le repli gracieux PVGIS.
import { describe, expect, it } from 'vitest';
import {
  betterLive,
  solveLive,
  type AxisLocks,
  type LiveConfigEval,
  type YieldFn,
} from '../src/lib/estimatorBrainV7';
import { PANEL2_WATT, aspectForAzimuth, optimalSouthTiltDeg } from '../src/lib/estimatorBrainV2';
import { EW_TILTS, matrixTiltGrid } from '../src/lib/estimatorBrainV6';
import { type LngLat } from '../src/lib/roof';

const LAT = 33.59;
const BILL = 1500;

function squareRing(side: number, lng0 = -7.62, lat0 = 33.59): LngLat[] {
  const dLat = side / 111320;
  const dLng = side / (111320 * Math.cos((lat0 * Math.PI) / 180));
  return [
    [lng0 - dLng / 2, lat0 - dLat / 2],
    [lng0 + dLng / 2, lat0 - dLat / 2],
    [lng0 + dLng / 2, lat0 + dLat / 2],
    [lng0 - dLng / 2, lat0 + dLat / 2],
  ];
}

/** Rectangle TOURNÉ de `rotDeg` (sens horaire), pour fabriquer un toit « aligné toit »
 *  distinct du plein sud (longueur le long de l'axe tourné). */
function rotatedRect(lenM: number, widM: number, rotDeg: number, lng0 = -7.62, lat0 = 33.59): LngLat[] {
  const r = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const corners: [number, number][] = [
    [-lenM / 2, -widM / 2],
    [lenM / 2, -widM / 2],
    [lenM / 2, widM / 2],
    [-lenM / 2, widM / 2],
  ];
  return corners.map(([x, y]) => {
    const xr = x * cos - y * sin;
    const yr = x * sin + y * cos;
    return [lng0 + xr / mPerLng, lat0 + yr / mPerLat] as LngLat;
  });
}

// Pic PVGIS injecté : rendement maximal à (peakTilt, peakAspect), décroît linéairement.
function peakYield(peakTilt: number, peakAspect: number, base = 1700): YieldFn {
  return (tilt, aspect) => Math.max(150, base - Math.abs(tilt - peakTilt) * 14 - Math.abs(aspect - peakAspect) * 10);
}

describe('V7 — comparateur déterministe', () => {
  it('betterLive préfère plus d\'énergie posée, puis rendement, puis moins de matériel', () => {
    const base: LiveConfigEval = {
      orientation: 'south', family: 'south', azimuthDeg: 180, aspect: 0, tiltDeg: 29,
      layout: 'portrait', margin: 'keep', fitCount: 10, placedCount: 10, kwc: 7.2,
      annualKwh: 12000, pctOfTarget: 100, savingsLow: 1, savingsHigh: 2, perPanelYield: 1666,
      yieldSource: 'pvgis', orientationLabel: 'plein sud', layoutLabel: 'portrait', label: 'x',
    };
    const more = { ...base, annualKwh: 12500 };
    expect(betterLive(more, base)).toBe(true);
    expect(betterLive(base, more)).toBe(false);
    // énergie égale → moins de panneaux (moins de matériel) gagne
    const fewer = { ...base, placedCount: 8 };
    expect(betterLive(fewer, base)).toBe(true);
  });
});

describe('V7 — le gagnant est le VRAI maximum sur tout le balayage', () => {
  const ring = squareRing(20);

  it('aucune autre config (axes libres) ne bat le gagnant', () => {
    const res = solveLive(ring, LAT, BILL, [], {});
    const w = res.winner;
    // re-balayer toutes les combinaisons possibles et vérifier qu'aucune ne dépasse le gagnant
    const orientations: AxisLocks['orientation'][] = res.hasAlignedChoice
      ? ['south', 'aligned', 'eastwest']
      : ['south', 'eastwest'];
    for (const orientation of orientations) {
      // ACAL928 — l'Est-Ouest libre balaie les inclinaisons constructibles de V6, pas la grille complète.
      for (const tiltDeg of orientation === 'eastwest' ? [...EW_TILTS] : matrixTiltGrid(LAT)) {
        for (const layout of ['portrait', 'landscape'] as const) {
          for (const margin of ['keep', 'remove'] as const) {
            const locked = solveLive(ring, LAT, BILL, [], { orientation, tiltDeg, layout, margin } as AxisLocks).winner;
            expect(locked.annualKwh).toBeLessThanOrEqual(w.annualKwh + 1e-6);
          }
        }
      }
    }
  });

  it('PVGIS = source de vérité : un pic injecté DÉPLACE le gagnant (inclinaison)', () => {
    const res = solveLive(ring, LAT, BILL, [], {}, { yieldFn: peakYield(10, 0) });
    expect(res.winner.yieldSource).toBe('pvgis');
    expect(res.winner.tiltDeg).toBe(10); // cale sur le pic, pas l'inclinaison de table
    expect(res.winner.orientation).toBe('south');
    expect(Math.round(res.winner.aspect)).toBe(0); // plein sud
  });

  it('sans pic, le gagnant plein-sud cale près de l\'inclinaison optimale de table', () => {
    const res = solveLive(ring, LAT, BILL, [], {});
    expect(res.winner.orientation === 'south' || res.winner.orientation === 'eastwest').toBe(true);
    // l'inclinaison du gagnant fait partie de la grille fine
    expect(matrixTiltGrid(LAT)).toContain(res.winner.tiltDeg);
  });
});

describe('V7 — un verrou est TENU pendant que le reste se re-résout', () => {
  const ring = squareRing(20);

  it('verrouiller l\'inclinaison la tient ; les autres axes restent optimaux sous contrainte', () => {
    const res = solveLive(ring, LAT, BILL, [], { tiltDeg: 12 });
    expect(res.winner.tiltDeg).toBe(12); // verrou tenu
    // le reste = le meilleur à 12° : re-balayer orientation/layout/margin à 12°
    for (const orientation of (res.hasAlignedChoice ? ['south', 'aligned', 'eastwest'] : ['south', 'eastwest']) as AxisLocks['orientation'][]) {
      for (const layout of ['portrait', 'landscape'] as const) {
        for (const margin of ['keep', 'remove'] as const) {
          const probe = solveLive(ring, LAT, BILL, [], { tiltDeg: 12, orientation, layout, margin } as AxisLocks).winner;
          expect(probe.annualKwh).toBeLessThanOrEqual(res.winner.annualKwh + 1e-6);
        }
      }
    }
  });

  it('verrouiller une orientation sous-optimale la tient (Est-Ouest forcé)', () => {
    const res = solveLive(ring, LAT, BILL, [], { orientation: 'eastwest' });
    expect(res.winner.orientation).toBe('eastwest');
    expect(res.winner.family).toBe('eastwest');
  });
});

describe('V7 — les verrous s\'ACCUMULENT, Réinitialiser efface tout', () => {
  const ring = squareRing(20);

  it('un 2ᵉ verrou ne laisse flotter que les axes encore AUTO en tenant les DEUX', () => {
    const res = solveLive(ring, LAT, BILL, [], { orientation: 'eastwest', tiltDeg: 15 });
    expect(res.winner.orientation).toBe('eastwest');
    expect(res.winner.tiltDeg).toBe(15);
    // layout & margin re-résolus : meilleurs à (E-O, 15°)
    for (const layout of ['portrait', 'landscape'] as const) {
      for (const margin of ['keep', 'remove'] as const) {
        const probe = solveLive(ring, LAT, BILL, [], { orientation: 'eastwest', tiltDeg: 15, layout, margin }).winner;
        expect(probe.annualKwh).toBeLessThanOrEqual(res.winner.annualKwh + 1e-6);
      }
    }
  });

  it('globalWinner = l\'optimum tous-axes-libres (la cible de « Réinitialiser »)', () => {
    const constrained = solveLive(ring, LAT, BILL, [], { orientation: 'eastwest', tiltDeg: 15, layout: 'landscape' });
    const reset = solveLive(ring, LAT, BILL, [], {});
    // le globalWinner d'un état verrouillé == le gagnant d'un état SANS verrou
    expect(constrained.globalWinner.label).toBe(reset.winner.label);
    expect(constrained.globalWinner.annualKwh).toBeCloseTo(reset.winner.annualKwh, 6);
  });
});

describe('V7 — « Recommandé » par axe = l\'optimum de l\'axe LIBÉRÉ (autres verrous tenus)', () => {
  const ring = squareRing(20);

  it('quand on verrouille une valeur sous-optimale, le recommandé montre la meilleure', () => {
    // forcer Est-Ouest sur un toit où plein sud est meilleur → recommandé orientation = sud
    const res = solveLive(ring, LAT, BILL, [], { orientation: 'eastwest' });
    const freedBest = solveLive(ring, LAT, BILL, [], {}).winner; // orientation libérée, rien d'autre verrouillé
    expect(res.recommended.orientation).toBe(freedBest.orientation);
    // l'utilisateur voit qu'il a choisi E-O mais que « sud » est recommandé
    expect(res.winner.orientation).toBe('eastwest');
  });

  it('le recommandé d\'un axe tient compte des AUTRES verrous courants', () => {
    // verrou inclinaison = 5° ; le layout recommandé = le meilleur layout À 5°
    const res = solveLive(ring, LAT, BILL, [], { tiltDeg: 5 });
    const freedLayout = solveLive(ring, LAT, BILL, [], { tiltDeg: 5 }); // layout libre, tilt tenu
    expect(res.recommended.layout).toBe(freedLayout.winner.layout);
  });

  it('le besoin recommandé est toujours la cible dérivée de la facture', () => {
    const res = solveLive(ring, LAT, BILL, [], { need: 4 });
    expect(res.recommended.need).toBe(res.neededPanels);
    expect(res.effectiveNeed).toBe(4); // verrou besoin respecté
  });
});

describe('V7 — mapping de signe d\'azimut PVGIS (S=0 / E=−90 / O=+90 / N=180)', () => {
  it('aspectForAzimuth respecte la convention PVGIS pour le sud', () => {
    expect(aspectForAzimuth('south', 180)).toBe(0); // plein sud → 0
    expect(aspectForAzimuth('south', 90)).toBe(-90); // est → −90
    expect(aspectForAzimuth('south', 270)).toBe(90); // ouest → +90
    expect(aspectForAzimuth('south', 360)).toBe(180); // nord → 180
  });

  it('le gagnant plein sud interroge bien l\'aspect 0 (yieldFn enregistreur)', () => {
    const ring = squareRing(20);
    const seen: { tilt: number; aspect: number }[] = [];
    const recFn: YieldFn = (tilt, aspect) => {
      seen.push({ tilt, aspect });
      return aspect === 0 ? 1700 : 1200; // récompense le plein sud
    };
    const res = solveLive(ring, LAT, BILL, [], {}, { yieldFn: recFn });
    expect(res.winner.orientation).toBe('south');
    expect(Math.round(res.winner.aspect)).toBe(0);
    expect(seen.some((s) => s.aspect === 0)).toBe(true);
    // l'Est-Ouest interroge bien −90 et +90
    expect(seen.some((s) => s.aspect === -90)).toBe(true);
    expect(seen.some((s) => s.aspect === 90)).toBe(true);
  });
});

describe('V7 — génération = posé × kWc × rendement, plafond besoin jamais dépassé', () => {
  it('formule de génération exacte (sud : kWh = kWc × rendement/panneau)', () => {
    const ring = squareRing(20);
    const flat: YieldFn = () => 1600; // rendement constant
    const res = solveLive(ring, LAT, BILL, [], { orientation: 'south', tiltDeg: 20, layout: 'portrait', margin: 'keep' }, { yieldFn: flat });
    const w = res.winner;
    expect(w.kwc).toBeCloseTo((w.placedCount * PANEL2_WATT) / 1000, 9);
    expect(w.annualKwh).toBeCloseTo(w.kwc * 1600, 6);
  });

  it('posé = min(besoin, ce qui tient) — plafond jamais dépassé', () => {
    const ring = squareRing(30); // grand toit, tient bien plus que le besoin
    const res = solveLive(ring, LAT, BILL, [], {});
    expect(res.winner.placedCount).toBeLessThanOrEqual(res.effectiveNeed);
    expect(res.winner.placedCount).toBeLessThanOrEqual(res.winner.fitCount);
  });

  it('toit limité : posé = ce qui tient (< besoin) → roofLimited', () => {
    const ring = squareRing(7); // petit toit
    const res = solveLive(ring, LAT, 3000, [], {}); // grosse facture → besoin élevé
    expect(res.winner.placedCount).toBe(res.winner.fitCount);
    expect(res.winner.placedCount).toBeLessThan(res.effectiveNeed);
    expect(res.roofLimited).toBe(true);
  });

  it('verrouiller un besoin PLUS BAS réduit le posé et l\'énergie', () => {
    const ring = squareRing(20);
    const full = solveLive(ring, LAT, BILL, [], {});
    const capped = solveLive(ring, LAT, BILL, [], { need: 3 });
    expect(capped.effectiveNeed).toBe(3);
    expect(capped.winner.placedCount).toBeLessThanOrEqual(3);
    expect(capped.winner.annualKwh).toBeLessThan(full.winner.annualKwh);
  });
});

describe('V7 — repli gracieux PVGIS', () => {
  const ring = squareRing(20);

  it('yieldFn=null → table committée, source « estimate », chiffres = table seule', () => {
    const withNull = solveLive(ring, LAT, BILL, [], {}, { yieldFn: () => null });
    const tableOnly = solveLive(ring, LAT, BILL, [], {});
    expect(withNull.winner.yieldSource).toBe('estimate');
    expect(Math.round(withNull.winner.annualKwh)).toBe(Math.round(tableOnly.winner.annualKwh));
  });

  it('sans pic PVGIS, l\'optimum sud cale sur l\'inclinaison optimale de table', () => {
    const res = solveLive(ring, LAT, BILL, [], {});
    if (res.winner.orientation === 'south' && Math.round(res.winner.aspect) === 0) {
      expect(Math.abs(res.winner.tiltDeg - optimalSouthTiltDeg(LAT))).toBeLessThanOrEqual(5);
    }
    expect(res.winner.yieldSource).toBe('estimate');
  });
});

// W72 — UNE seule source de rendement pour le cap besoin ET la production : le PVGIS du
// gagnant pilote neededPanels, donc la couverture affichée ~110 % se calcule au MÊME
// rendement que la production (plus de dérive table↔PVGIS).
describe('W72 — le PVGIS du gagnant pilote le cap « besoin »', () => {
  const ring = squareRing(40); // grand toit : non limité, le cap besoin domine

  it('un PVGIS plus BAS que la table augmente neededPanels (cap recalé)', () => {
    const tableOnly = solveLive(ring, LAT, BILL, [], {});
    const lowYield = solveLive(ring, LAT, BILL, [], {}, { yieldFn: () => 900 });
    // rendement < table (~1700) → il faut plus de panneaux pour la même cible.
    expect(lowYield.winner.yieldSource).toBe('pvgis');
    expect(lowYield.neededPanels).toBeGreaterThan(tableOnly.neededPanels);
  });

  it('la couverture du gagnant est ~110 % au MÊME rendement PVGIS que la production', () => {
    const res = solveLive(ring, LAT, BILL, [], {}, { yieldFn: () => 1300 });
    // toit spacieux → posé = besoin (cap atteint), pctOfTarget ≈ marge de couverture 110 %.
    expect(res.roofLimited).toBe(false);
    expect(res.winner.placedCount).toBe(res.neededPanels);
    expect(res.winner.pctOfTarget).toBeGreaterThan(100);
    expect(res.winner.pctOfTarget).toBeLessThan(125);
  });
});

// W74 — état honnête « aucune config viable » : un toit trop petit pour loger un seul
// panneau pose 0/0 ; le « gagnant » n'est qu'un repli de départage, pas un vrai choix.
// On le signale via `noViableConfig` (et `roofLimited` n'est PLUS vrai dans ce cas).
describe('W74 — « configuration non viable » sur un toit minuscule', () => {
  it('toit minuscule (0/0) → noViableConfig=true, roofLimited=false', () => {
    const res = solveLive(squareRing(1), LAT, BILL, [], {});
    expect(res.winner.fitCount).toBe(0);
    expect(res.winner.placedCount).toBe(0);
    expect(res.winner.annualKwh).toBe(0);
    expect(res.noViableConfig).toBe(true);
    // contradiction levée : un toit non viable n'est pas « limité » (faux 0-panneau gagnant).
    expect(res.roofLimited).toBe(false);
  });

  it('toit spacieux → noViableConfig=false (config réelle)', () => {
    const res = solveLive(squareRing(40), LAT, BILL, [], {});
    expect(res.winner.placedCount).toBeGreaterThan(0);
    expect(res.noViableConfig).toBe(false);
  });
});

// L2 — incident PROUVÉ DEV-202608-0016 (devis onduleur+batterie SANS ligne panneau ouvert
// dans « Concevoir en 3D » → le toit se remplissait tout seul, 25 panneaux inventés). Sans
// `need` verrouillé (`effectiveNeed` retombe à 0, aucune facture en mode devis), le repli
// HISTORIQUE (mode lead/estimateur, `needImposedZero` absent) remplit tout ce qui tient —
// `needImposedZero` bascule ce même cas en « cible imposée à zéro » : pose RIEN.
describe('L2 — needImposedZero : un devis sans ligne panneau ne remplit jamais le toit', () => {
  const ring = squareRing(30); // grand toit (même taille que « posé = min(besoin, ce qui tient) » ci-dessus) : tient largement, pour tout tie-break sur perPanelYield

  it('absent (par défaut) : comportement historique inchangé — remplit ce qui tient', () => {
    const res = solveLive(ring, LAT, 0, [], {}); // bill=0 → target=0 → aucun besoin dérivé
    expect(res.effectiveNeed).toBe(0);
    expect(res.winner.fitCount).toBeGreaterThan(0);
    expect(res.winner.placedCount).toBe(res.winner.fitCount); // repli « remplir ce qui tient »
  });

  it('needImposedZero=true : pose 0, jamais un remplissage inventé', () => {
    const res = solveLive(ring, LAT, 0, [], { needImposedZero: true });
    expect(res.effectiveNeed).toBe(0);
    expect(res.winner.fitCount).toBeGreaterThan(0); // le toit tient bel et bien des panneaux
    expect(res.winner.placedCount).toBe(0); // ... mais RIEN n'est posé (cible vendue = 0)
    expect(res.winner.kwc).toBe(0);
    expect(res.winner.annualKwh).toBe(0);
  });

  it('needImposedZero=true SANS toit trop petit : noViableConfig reste false (pas un faux « toit trop petit »)', () => {
    const res = solveLive(ring, LAT, 0, [], { needImposedZero: true });
    // Le toit est PARFAITEMENT viable — annualKwh=0 vient de la cible imposée, pas d'un
    // pan trop petit : le message « configuration non viable » serait FAUX ici.
    expect(res.noViableConfig).toBe(false);
  });

  it('un toit GENUINEMENT trop petit reste noViableConfig=true même avec needImposedZero', () => {
    const res = solveLive(squareRing(1), LAT, 0, [], { needImposedZero: true });
    expect(res.winner.fitCount).toBe(0); // fait géométrique réel, jamais suppressible
    expect(res.noViableConfig).toBe(true);
  });

  it('un besoin RÉEL (`need` verrouillé) l\'emporte toujours sur needImposedZero', () => {
    // Cas d'un devis dont la cible vendue N'EST PAS zéro : `need` est posé, l'ancien
    // chemin `effectiveNeed > 0` s'applique — needImposedZero (jamais posé dans ce cas
    // par l'appelant) n'a aucune incidence.
    const res = solveLive(ring, LAT, 0, [], { need: 6 });
    expect(res.effectiveNeed).toBe(6);
    expect(res.winner.placedCount).toBeLessThanOrEqual(6);
    expect(res.winner.placedCount).toBeGreaterThan(0);
  });
});

// ACAL928 — T1-F1-023 : « Est-Ouest 35° » recommandé (+17 % de matériel pour +1,4 % d'énergie) et REJEU « Est-Ouest 0° » :
// l'Est-Ouest LIBRE n'essaie que les inclinaisons constructibles de V6 (10, 12, 15°) ; un verrou reste tenu de 0 à 35°.
describe('V7 — ACAL928 : Est-Ouest libre limité aux inclinaisons constructibles', () => {
  const LAT_MARRAKECH = 31.63;
  const toit163 = squareRing(12.8); // ≈ 163 m²
  const permises = (t: number) => (EW_TILTS as readonly number[]).includes(t);

  it('toit plat 163 m² à Marrakech, axes libres : jamais d’Est-Ouest hors {10, 12, 15}, nulle part dans le résultat', () => {
    const res = solveLive(toit163, LAT_MARRAKECH, BILL, [], {});
    for (const c of [res.winner, res.globalWinner]) {
      if (c.orientation === 'eastwest') expect(permises(c.tiltDeg)).toBe(true);
    }
    if (res.recommended.orientation === 'eastwest') expect(permises(res.recommended.tiltDeg)).toBe(true);
    // Est-Ouest tenu, inclinaison libre : l'inclinaison choisie est constructible (ni 0°, ni 35°)
    const ew = solveLive(toit163, LAT_MARRAKECH, BILL, [], { orientation: 'eastwest' }).winner;
    expect(permises(ew.tiltDeg)).toBe(true);
    expect(ew.tiltDeg).toBeGreaterThanOrEqual(10);
  });

  it('une inclinaison VERROUILLÉE reste tenue de 0 à 35° en Est-Ouest ; plein sud garde la grille complète', () => {
    for (const tiltDeg of [0, 35]) {
      expect(solveLive(toit163, LAT_MARRAKECH, BILL, [], { orientation: 'eastwest', tiltDeg }).winner.tiltDeg).toBe(tiltDeg);
    }
    const sud = solveLive(toit163, LAT_MARRAKECH, BILL, [], { orientation: 'south' }).winner;
    expect(matrixTiltGrid(LAT_MARRAKECH)).toContain(sud.tiltDeg);
  });
});

// ACAL1528 — sur un toit tourné l'Est-Ouest a DEUX azimuts (90° et alignement du toit − 90°) : le re-pavage d'une pose
// libre doit pouvoir tenir celui qu'elle a, sinon un obstacle ajouté la fait tourner au profit de l'autre.
describe('V7 — verrou d’azimut Est-Ouest (pose libre rejouée)', () => {
  const M720 = { longM: 2.384, courtM: 1.303, epaisM: 0.03, watt: 720 };
  const k = 111320 * Math.cos((LAT * Math.PI) / 180);
  const enLL = (x: number, y: number): LngLat => [-7.62 + x / k, LAT + y / 111320];
  const tourne = (x: number, y: number) => enLL(x * Math.cos(0.2) - y * Math.sin(0.2), x * Math.sin(0.2) + y * Math.cos(0.2));
  const toit = [tourne(-4.5, -3.5), tourne(4.5, -3.5), tourne(4.5, 3.5), tourne(-4.5, 3.5)];
  const obstacle = [enLL(-1, -1), enLL(1, -1), enLL(1, 1), enLL(-1, 1)];
  const verrous: AxisLocks = { need: 20, layout: 'landscape', tiltDeg: 20, orientation: 'eastwest' };
  const resoudre = (locks: AxisLocks, obstacles: LngLat[][]) => solveLive(toit, LAT, 2500, obstacles, locks, { module: M720 }).winner;

  it('l’azimut tenu survit à un obstacle de 2 m ; sans verrou, l’autre Est-Ouest l’emporterait', () => {
    const pose = resoudre(verrous, []);
    expect(pose.azimuthDeg).toBeCloseTo(78.5, 0);
    expect(resoudre(verrous, [obstacle]).azimuthDeg).toBe(90);
    expect(resoudre({ ...verrous, azimuthDeg: pose.azimuthDeg }, [obstacle]).azimuthDeg).toBeCloseTo(pose.azimuthDeg, 6);
  });
});
