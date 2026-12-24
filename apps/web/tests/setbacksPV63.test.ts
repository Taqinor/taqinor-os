// PV63 — RETRAITS DE RIVE CONFIGURABLES. Un seul chiffre (PERIMETER_SETBACK_M) + un
// bouton binaire devient trois retraits saisis : latéral (côtés des rangées), extrémité
// (bout de rangée) et acrotère (distance minimale à toute rive). Règle de saisie : on
// n'arrondit ni ne rejette jamais une frappe — on AVERTIT.
import { describe, expect, it } from 'vitest';
import { packConfig } from '../src/lib/estimatorBrainV2';
import { packFlushPlane } from '../src/lib/estimatorBrainV3';
import { solveLive } from '../src/lib/estimatorBrainV7';
import {
  PERIMETER_SETBACK_M,
  SETBACK_UNUSUAL_M,
  resolveSetbacks,
  readSetbackInput,
  uniformSetbacks,
  lateralTotalM,
  extremityTotalM,
} from '../src/lib/roofPro2';
import { type LngLat } from '../src/lib/roof';

const DEG2RAD = Math.PI / 180;
const DEG2M = DEG2RAD * 6378137;
const LNG0 = -7.62;
const LAT0 = 33.59;
const at = (x: number, y: number): LngLat => [LNG0 + x / (DEG2M * Math.cos(LAT0 * DEG2RAD)), LAT0 + y / DEG2M];
const rect = (w: number, h: number): LngLat[] => [at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)];
const RING = rect(20, 14);
const countWith = (setbacksM?: Parameters<typeof packConfig>[2]['setbacksM']) =>
  packConfig(RING, LAT0, { family: 'south', tiltDeg: 13, setbacksM }).best.count;

describe('PV63 — résolution des trois retraits', () => {
  it('objet absent → les trois valent le retrait de design (comportement historique), joint à 0', () => {
    expect(resolveSetbacks(undefined)).toEqual(uniformSetbacks(PERIMETER_SETBACK_M));
    expect(uniformSetbacks()).toEqual({
      lateralM: PERIMETER_SETBACK_M,
      extremityM: PERIMETER_SETBACK_M,
      parapetM: PERIMETER_SETBACK_M,
      jointM: 0,
    });
  });

  it('champ absent/non fini → repli ; négatif → 0 (pleine rive) ; valeur saisie NON arrondie', () => {
    expect(resolveSetbacks({ lateralM: -1, extremityM: Number.NaN, parapetM: 0.37 })).toEqual({
      lateralM: 0,
      extremityM: PERIMETER_SETBACK_M,
      parapetM: 0.37, // ni arrondi ni « snappé »
      jointM: 0,
    });
    expect(resolveSetbacks({}, 0.8)).toEqual(uniformSetbacks(0.8));
  });
});

// ═══════════ CAL76 — 4ᵉ rive « joint » (extrémité+joint), totaux affichés ═══════════
describe('CAL76 — le joint, 4ᵉ rive, s’ajoute au retrait d’extrémité', () => {
  it('jointM absent d’un document/objet existant → 0, comportement inchangé', () => {
    const s = resolveSetbacks({ lateralM: 0.5, extremityM: 0.5, parapetM: 0.5 });
    expect(s.jointM).toBe(0);
    expect(extremityTotalM(s)).toBe(0.5);
    expect(lateralTotalM(s)).toBe(1.0); // lateralM + parapetM
  });

  it('jointM saisi négatif → 0 (même règle que les trois autres retraits)', () => {
    expect(resolveSetbacks({ jointM: -1 }).jointM).toBe(0);
  });

  it('lateralTotalM/extremityTotalM sont les sommes brutes, jamais recalculées à la main', () => {
    const s = { lateralM: 0.4, extremityM: 0.6, parapetM: 0.3, jointM: 0.2 };
    expect(lateralTotalM(s)).toBeCloseTo(0.7, 10);
    expect(extremityTotalM(s)).toBeCloseTo(0.8, 10);
  });

  it('à joint=0 (défaut), le calepinage est identique au comportement d’avant CAL76 (toit plat)', () => {
    const withoutJoint = packConfig(RING, LAT0, {
      family: 'south',
      tiltDeg: 13,
      setbacksM: uniformSetbacks(PERIMETER_SETBACK_M),
    }).best;
    const withJointZero = packConfig(RING, LAT0, {
      family: 'south',
      tiltDeg: 13,
      setbacksM: { ...uniformSetbacks(PERIMETER_SETBACK_M), jointM: 0 },
    }).best;
    expect(withJointZero.count).toBe(withoutJoint.count);
    expect(withJointZero.panels).toEqual(withoutJoint.panels);
  });

  it('un joint POSITIF réduit (ou laisse égal) le nombre de panneaux — même sens que le retrait d’extrémité', () => {
    const base = countWith();
    const withJoint = countWith({ lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 1.5 });
    expect(withJoint).toBeLessThanOrEqual(base);
  });
});

describe('PV63 — lecture d’un champ de saisie (avertir, jamais rejeter ni arrondir)', () => {
  it('une décimale saisie est gardée TELLE QUELLE (point ou virgule française)', () => {
    expect(readSetbackInput('0.37', 0.5)).toEqual({ valueM: 0.37, warning: null });
    expect(readSetbackInput('1,25', 0.5)).toEqual({ valueM: 1.25, warning: null });
    expect(readSetbackInput(' 0,05 ', 0.5)).toEqual({ valueM: 0.05, warning: null });
    expect(readSetbackInput('0', 0.5)).toEqual({ valueM: 0, warning: null });
  });

  it('champ vide ou illisible → le retrait précédent est CONSERVÉ, avec avertissement', () => {
    const empty = readSetbackInput('', 0.5);
    expect(empty.valueM).toBe(0.5);
    expect(empty.warning).toBeTruthy();
    const junk = readSetbackInput('abc', 0.42);
    expect(junk.valueM).toBe(0.42);
    expect(junk.warning).toBeTruthy();
  });

  it('valeur négative → 0 m avec avertissement (jamais un rejet de la frappe)', () => {
    const neg = readSetbackInput('-2', 0.5);
    expect(neg.valueM).toBe(0);
    expect(neg.warning).toBeTruthy();
  });

  it('valeur inhabituelle mais valide → APPLIQUÉE telle quelle, seulement avertie', () => {
    const big = readSetbackInput(String(SETBACK_UNUSUAL_M + 1.5), 0.5);
    expect(big.valueM).toBe(SETBACK_UNUSUAL_M + 1.5);
    expect(big.warning).toBeTruthy();
  });
});

describe('PV63 — effet des trois retraits sur le calepinage (toit plat)', () => {
  it('trois retraits ÉGAUX au retrait de design = calepinage identique au retrait unique', () => {
    const base = packConfig(RING, LAT0, { family: 'south', tiltDeg: 13 }).best;
    const three = packConfig(RING, LAT0, {
      family: 'south',
      tiltDeg: 13,
      setbacksM: uniformSetbacks(PERIMETER_SETBACK_M),
    }).best;
    expect(three.count).toBe(base.count);
    expect(three.panels).toEqual(base.panels);
  });

  it('chaque retrait agit dans SA direction : plus grand ⇒ moins de panneaux', () => {
    const base = countWith();
    const lateral = countWith({ lateralM: 2, extremityM: 0.5, parapetM: 0.5 });
    const extremity = countWith({ lateralM: 0.5, extremityM: 2, parapetM: 0.5 });
    const parapet = countWith({ lateralM: 0.5, extremityM: 0.5, parapetM: 2 });
    expect(base).toBeGreaterThan(0);
    expect(lateral).toBeLessThan(base);
    expect(extremity).toBeLessThan(base);
    // L'acrotère contraint TOUTES les rives : il mord au moins autant que chacun des deux.
    expect(parapet).toBeLessThanOrEqual(Math.min(lateral, extremity));
  });

  it('retraits à zéro (pleine rive) ⇒ plus de panneaux que la marge de design', () => {
    expect(countWith(uniformSetbacks(0))).toBeGreaterThan(countWith());
  });

  it('un seul champ fourni : les autres gardent le retrait de design', () => {
    expect(countWith({ lateralM: 2 })).toBe(countWith({ lateralM: 2, extremityM: PERIMETER_SETBACK_M, parapetM: PERIMETER_SETBACK_M }));
  });

  it('toit en PENTE : les retraits passent par le pan ou par les options', () => {
    const plane = { ring: RING, pitchDeg: 25, facingAzimuthDeg: 180 };
    const base = packFlushPlane(plane).best.count;
    expect(packFlushPlane({ ...plane, setbacksM: { lateralM: 2 } }).best.count).toBeLessThan(base);
    expect(packFlushPlane(plane, { setbacksM: uniformSetbacks(0) }).best.count).toBeGreaterThan(base);
  });
});

describe('PV63 — le solveur vivant honore les retraits saisis', () => {
  it('des retraits plus larges logent moins de panneaux', () => {
    const base = solveLive(RING, LAT0, 3000, [], {});
    const wide = solveLive(RING, LAT0, 3000, [], {}, { setbacksM: uniformSetbacks(1.5) });
    expect(wide.winner.fitCount).toBeLessThan(base.winner.fitCount);
  });

  it('« pleine rive » (marge retirée) IGNORE les retraits saisis : zéro partout', () => {
    const withInputs = solveLive(RING, LAT0, 3000, [], { margin: 'remove' }, { setbacksM: uniformSetbacks(1.5) });
    const without = solveLive(RING, LAT0, 3000, [], { margin: 'remove' }, {});
    expect(withInputs.winner.fitCount).toBe(without.winner.fitCount);
  });
});

// ═══════════ O106-3 — une marge plus petite ne fait jamais perdre de panneaux ═══════════
const tourne = (pts: [number, number][], deg: number): LngLat[] => {
  const [c, s] = [Math.cos(deg * DEG2RAD), Math.sin(deg * DEG2RAD)];
  return pts.map(([x, y]) => at(x * c - y * s, x * s + y * c));
};
const boite = (w: number, h: number, x = 0, y = 0): [number, number][] => [
  [x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2],
];
const EN_L: [number, number][] = [[-7, -5], [7, -5], [7, 1], [1, 1], [1, 6], [-7, 6]];
const TOITS_O106: { nom: string; ring: LngLat[]; obstacles: LngLat[][] }[] = [
  { nom: 'rectangle', ring: rect(8.3, 7), obstacles: [] },
  { nom: 'rectangle tourné de 4°', ring: tourne(boite(9.4, 7), 4), obstacles: [] },
  { nom: 'rectangle tourné de 17°', ring: tourne(boite(12, 9), 17), obstacles: [] },
  { nom: 'trapèze', ring: tourne([[-7, -4], [7, -4], [3.2, 4], [-4.5, 4]], 0), obstacles: [] },
  { nom: 'toit en L', ring: tourne(EN_L, 0), obstacles: [] },
  { nom: 'toit en L tourné', ring: tourne(EN_L, 9), obstacles: [] },
  { nom: 'rectangle avec cheminée', ring: rect(11, 8), obstacles: [tourne(boite(0.8, 0.8, 1.1, 0.4), 0)] },
  { nom: 'rectangle tourné, deux obstacles', ring: tourne(boite(13, 10), 6), obstacles: [tourne(boite(1, 0.6, -2, 1), 20), tourne(boite(0.4, 0.4, 3, -2), 0)] },
];
const LATERAUX_O106 = [1.5, 1.2, 1.0, 0.75, 0.5, 0.4, 0.3, 0.15, 0];
type PoseO106 = { count: number; panels: { cx: number; cy: number }[] };
const posesPlat = (t: (typeof TOITS_O106)[number], lateralM: number, family: 'south' | 'eastwest' = 'south') =>
  packConfig(t.ring, LAT0, { family, tiltDeg: 13, obstructions: t.obstacles, setbacksM: { lateralM } });
const posesPente = (t: (typeof TOITS_O106)[number], lateralM: number) =>
  packFlushPlane({ ring: t.ring, pitchDeg: 25, facingAzimuthDeg: 180, obstructions: t.obstacles, setbacksM: { lateralM } });
const SENS_O106: { nom: string; pose: (t: (typeof TOITS_O106)[number], l: number) => PoseO106 }[] = [
  { nom: 'toit en pente, portrait', pose: (t, l) => posesPente(t, l).portrait },
  { nom: 'toit en pente, paysage', pose: (t, l) => posesPente(t, l).landscape },
  { nom: 'toit plat, portrait', pose: (t, l) => posesPlat(t, l).portrait },
  { nom: 'toit plat, paysage', pose: (t, l) => posesPlat(t, l).landscape },
  { nom: 'toit plat est-ouest, portrait', pose: (t, l) => posesPlat(t, l, 'eastwest').portrait },
  { nom: 'toit plat est-ouest, paysage', pose: (t, l) => posesPlat(t, l, 'eastwest').landscape },
];
const largeurO106 = (sens: string) => (sens.endsWith('portrait') ? 1.303 : 2.384);

describe('O106-3 — réduire le retrait latéral ne fait jamais perdre de panneaux', () => {
  it('le cas du relecteur (pan de 7,30 × 7 m, portrait) : 8 panneaux à 1,5 m donnaient 6 à 0,3 m', () => {
    const pan = { nom: 'pan du relecteur', ring: rect(7.3, 7), obstacles: [] };
    expect(posesPente(pan, 1.5).portrait.count).toBeGreaterThan(0);
    expect(posesPente(pan, 0.3).portrait.count).toBe(8);
  });

  it('quand la grille est déjà pleine, la première colonne reste posée sur la marge demandée', () => {
    const { ringENU, portrait } = posesPlat({ nom: 'grand rectangle', ring: rect(20, 14), obstacles: [] }, 0.5);
    const bords = [portrait.panels.map((p) => p.cx), ringENU.map((p) => p[0])];
    const [gauche, droite] = [Math.min(...bords[0]) - Math.min(...bords[1]), Math.max(...bords[1]) - Math.max(...bords[0])];
    expect(Math.min(gauche, droite) - 1.303 / 2).toBeCloseTo(0.5, 3);
  });

  it('toit plat, pose mixte : le compte ne baisse jamais, et chaque panneau respecte la marge', () => {
    const fautes: string[] = [];
    for (const t of [...TOITS_O106, { nom: 'biais 14 × 9', ring: tourne([[-7, -4.5], [7, -4.5], [5.1, 4.5], [-6.3, 4.5]], 13), obstacles: [tourne(boite(0.7, 1.1, -1.5, 0.8), 30)] }]) {
      const poses = LATERAUX_O106.map((l) => posesPlat(t, l));
      const comptes = poses.map((p) => p.mixed!.count);
      if (comptes.some((n, i) => i > 0 && n < comptes[i - 1])) fautes.push(`${t.nom} : ${comptes.join(' ')}`);
      const xs = poses[0].ringENU.map((p) => p[0]);
      poses.forEach((pose, i) => {
        const mixed = pose.mixed!;
        for (const p of mixed.panels) {
          const demi = ((p.orient ?? mixed.panelOrientation) === 'portrait' ? 1.303 : 2.384) / 2;
          if (p.cx - demi < Math.min(...xs) + LATERAUX_O106[i] - 0.002 || p.cx + demi > Math.max(...xs) - LATERAUX_O106[i] + 0.002) fautes.push(`${t.nom} à ${LATERAUX_O106[i]} m`);
        }
      });
    }
    expect(fautes).toEqual([]);
  });

  it.each(SENS_O106)('$nom : le compte ne baisse jamais quand la marge diminue', ({ pose }) => {
    const baisses: string[] = [];
    for (const t of TOITS_O106) {
      const comptes = LATERAUX_O106.map((l) => pose(t, l).count);
      if (comptes.some((n, i) => i > 0 && n < comptes[i - 1])) baisses.push(`${t.nom} : ${comptes.join(' ')}`);
    }
    expect(baisses).toEqual([]);
  });

  it.each(SENS_O106)('$nom : chaque panneau respecte la marge latérale demandée, à gauche comme à droite', ({ nom, pose }) => {
    const demi = largeurO106(nom) / 2;
    const fautes: string[] = [];
    for (const t of TOITS_O106) {
      const xs = packConfig(t.ring, LAT0, { family: 'south', tiltDeg: 13 }).ringENU.map((p) => p[0]);
      const ys = packConfig(t.ring, LAT0, { family: 'south', tiltDeg: 13 }).ringENU.map((p) => p[1]);
      const axe = nom.includes('est-ouest') ? ys : xs;
      for (const l of LATERAUX_O106) {
        for (const p of pose(t, l).panels) {
          const c = nom.includes('est-ouest') ? p.cy : p.cx;
          if (c - demi < Math.min(...axe) + l - 0.002 || c + demi > Math.max(...axe) - l + 0.002) fautes.push(`${t.nom} à ${l} m`);
        }
      }
    }
    expect([...new Set(fautes)]).toEqual([]);
  });
});

describe('O106-3 — réduire le retrait d’extrémité ne fait jamais perdre de panneaux', () => {
  type Retraits = { extremityM?: number; parapetM?: number; jointM?: number };
  const plat = (t: (typeof TOITS_O106)[number], setbacksM: Retraits, family: 'south' | 'eastwest' = 'south') =>
    packConfig(t.ring, LAT0, { family, tiltDeg: 13, obstructions: t.obstacles, setbacksM });
  const pente = (t: (typeof TOITS_O106)[number], setbacksM: Retraits) =>
    packFlushPlane({ ring: t.ring, pitchDeg: 25, facingAzimuthDeg: 180, obstructions: t.obstacles, setbacksM });
  const poses = (t: (typeof TOITS_O106)[number], r: Retraits): Record<string, PoseO106> => ({
    'pente portrait': pente(t, r).portrait, 'pente paysage': pente(t, r).landscape,
    'plat portrait': plat(t, r).portrait, 'plat paysage': plat(t, r).landscape,
    'est-ouest portrait': plat(t, r, 'eastwest').portrait, 'est-ouest paysage': plat(t, r, 'eastwest').landscape,
  });

  it.each(['extremityM', 'parapetM', 'jointM'] as const)('%s : le compte ne baisse jamais quand la marge diminue', (cle) => {
    const baisses: string[] = [];
    for (const t of TOITS_O106) {
      const parMarge = LATERAUX_O106.map((m) => poses(t, { [cle]: m }));
      for (const nom of Object.keys(parMarge[0])) {
        const comptes = parMarge.map((p) => p[nom].count);
        if (comptes.some((n, i) => i > 0 && n < comptes[i - 1])) baisses.push(`${t.nom}, ${nom} : ${comptes.join(' ')}`);
      }
    }
    expect(baisses).toEqual([]);
  });

  it.each(['extremityM', 'parapetM', 'jointM'] as const)('%s, pose mixte : le compte ne baisse jamais, et chaque panneau respecte la marge', (cle) => {
    const fautes: string[] = [];
    for (const t of TOITS_O106) {
      const parMarge = LATERAUX_O106.map((m) => plat(t, { [cle]: m }));
      const comptes = parMarge.map((p) => p.mixed!.count);
      if (comptes.some((n, i) => i > 0 && n < comptes[i - 1])) fautes.push(`${t.nom} : ${comptes.join(' ')}`);
      if (cle === 'parapetM') continue;
      const ys = parMarge[0].ringENU.map((p) => p[1]);
      parMarge.forEach((pose, i) => {
        const marge = LATERAUX_O106[i] + (cle === 'jointM' ? 0.5 : 0);
        for (const p of pose.mixed!.panels) {
          const demi = (((p.orient ?? pose.mixed!.panelOrientation) === 'portrait' ? 2.384 : 1.303) * Math.cos(13 * DEG2RAD)) / 2;
          if (p.cy - demi < Math.min(...ys) + marge - 0.002 || p.cy + demi > Math.max(...ys) - marge + 0.002) fautes.push(`${t.nom} à ${LATERAUX_O106[i]} m`);
        }
      });
    }
    expect([...new Set(fautes)]).toEqual([]);
  });

  it('chaque panneau respecte le retrait d’extrémité et le joint, en haut comme en bas', () => {
    const cos = { pente: Math.cos(25 * DEG2RAD), plat: Math.cos(13 * DEG2RAD) };
    const fautes: string[] = [];
    for (const t of TOITS_O106) {
      const ring = plat(t, {}).ringENU;
      for (const extremityM of LATERAUX_O106) {
        for (const [nom, pose] of Object.entries(poses(t, { extremityM, jointM: 0.1 }))) {
          const axe = nom.startsWith('est-ouest') ? 0 : 1;
          const demi = ((nom.endsWith('portrait') ? 2.384 : 1.303) * (nom.startsWith('pente') ? cos.pente : cos.plat)) / 2;
          const bords = ring.map((p) => p[axe]);
          for (const p of pose.panels) {
            const c = axe ? p.cy : p.cx;
            if (c - demi < Math.min(...bords) + extremityM + 0.1 - 0.002 || c + demi > Math.max(...bords) - extremityM - 0.1 + 0.002) fautes.push(`${t.nom}, ${nom} à ${extremityM} m`);
          }
        }
      }
    }
    expect([...new Set(fautes)]).toEqual([]);
  });

  it('toit plat : la dernière rangée est posée quand sa profondeur tient, sans exiger l’écart qui la suivrait', () => {
    // 2,384 × cos 13° = 2,323 m par rangée : deux rangées et UN écart entre elles suffisent.
    const pas = packConfig(rect(8.3, 12), LAT0, { family: 'south', tiltDeg: 13 }).portrait.rowPitchM;
    const profondeur = pas + 2.384 * Math.cos(13 * DEG2RAD) + 0.02;
    const { portrait } = packConfig(rect(8.3, profondeur), LAT0, { family: 'south', tiltDeg: 13, setbackM: 0 });
    expect(new Set(portrait.panels.map((p) => p.cy.toFixed(3))).size).toBe(2);
  });

  it.each(['portrait', 'landscape'] as const)('toit plat plein sud, %s : à toute marge et toute profondeur, autant de rangées que la profondeur en loge', (sens) => {
    const longueur = sens === 'portrait' ? 2.384 : 1.303;
    const fautes: string[] = [];
    for (const profondeur of [5, 6.4, 7.7, 8.9, 10.1, 12.6, 15.3]) {
      const comptes = LATERAUX_O106.map((extremityM) => {
        const r = packConfig(rect(9, profondeur), LAT0, { family: 'south', tiltDeg: 13, setbacksM: { lateralM: 0.5, parapetM: 0, extremityM } })[sens];
        const rangees = new Set(r.panels.map((p) => p.cy.toFixed(3))).size;
        const libre = profondeur - 2 * extremityM - longueur * Math.cos(13 * DEG2RAD);
        const attendues = libre < 0 ? 0 : Math.floor(libre / r.rowPitchM + 1e-6) + 1;
        if (rangees !== attendues) fautes.push(`${profondeur} m à ${extremityM} m : ${rangees} rangées au lieu de ${attendues}`);
        return r.count;
      });
      if (comptes.some((n, i) => i > 0 && n < comptes[i - 1])) fautes.push(`${profondeur} m : ${comptes.join(' ')}`);
    }
    expect(fautes).toEqual([]);
  });

  it('l’écart entre deux rangées (ombre portée) reste celui de la grille : jamais resserré', () => {
    for (const t of TOITS_O106) {
      for (const extremityM of LATERAUX_O106) {
        const r = plat(t, { extremityM });
        const ys = [...new Set(r.portrait.panels.map((p) => p.cy.toFixed(4)))].map(Number).sort((a, b) => a - b);
        for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThan(r.portrait.rowPitchM - 0.001);
      }
    }
  });
});
