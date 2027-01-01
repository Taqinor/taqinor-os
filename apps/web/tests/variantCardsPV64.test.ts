// @vitest-environment jsdom
// PV64 — TROIS VARIANTES LISIBLES du balayage V6 déjà calculé (densité max plein sud /
// Est-Ouest / aligné toit). Couche d'AFFICHAGE + SÉLECTION uniquement : `pickVariantCards`
// est pure, ne pave rien, ne résout rien, et ne fait que refléter des lignes existantes.
import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest';
import { fineGridMatrixV6, type MatrixEvalV6, type MatrixV6Result } from '../src/lib/estimatorBrainV6';
import { createOptimizer, phraseCouvertureMax, pickVariantCards } from '../src/scripts/roofPro11/optimizer';
import { sousLaMarge } from '../src/scripts/roofPro11/poseAnnoncee';
import { texteTotalProduction } from '../src/scripts/roofPro11/affichageErp';
import { fmt, fmtKwc } from '../src/scripts/roofPro11/dom';
import { montagePlat } from '../src/scripts/roofPro11/montageOptimiseur.testutil'; // lot 17 — le clic sur la carte
import { type LngLat } from '../src/lib/roof';

// L'affinage d'une inclinaison choisie part 280 ms après le clic (`ensurePvgisForLockedTilt`) : sur une machine chargée il tombait après la fin
// du fichier (« document is not defined », suite entière rouge). Ces cas lisent l'écran juste après le clic : la minuterie ne part pas.
beforeAll(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterAll(() => { vi.clearAllTimers(); vi.useRealTimers(); });

const DEG = Math.PI / 180;
/** Rectangle `wEW` × `hNS` m TOURNÉ de `rotDeg` (ouvre l'axe « aligné toit »). */
function rotatedRect(wEW: number, hNS: number, rotDeg: number, lng0 = -7.62, lat0 = 33.59): LngLat[] {
  const cosLat = Math.cos(lat0 * DEG);
  const c = Math.cos(rotDeg * DEG);
  const s = Math.sin(rotDeg * DEG);
  const corners: [number, number][] = [
    [-wEW / 2, -hNS / 2],
    [wEW / 2, -hNS / 2],
    [wEW / 2, hNS / 2],
    [-wEW / 2, hNS / 2],
  ];
  return corners.map(([x, y]) => {
    const xr = x * c - y * s;
    const yr = x * s + y * c;
    return [lng0 + xr / (111320 * cosLat), lat0 + yr / 111320] as LngLat;
  });
}

const MATRIX = fineGridMatrixV6(rotatedRect(22, 15, 20), 33.59, 2500, []);

describe('PV64 — extraction des trois variantes', () => {
  it('un toit TOURNÉ donne quatre cartes (ACAL547 : « Couvre le besoin » s’ajoute), identifiants distincts', () => {
    const cards = pickVariantCards(MATRIX);
    expect(cards.length).toBe(4);
    expect(new Set(cards.map((c) => c.id)).size).toBe(4);
    expect(cards.map((c) => c.id).sort()).toEqual(['aligned', 'couvre-besoin', 'eastwest', 'south-max']);
    for (const c of cards) {
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.reason.length).toBeGreaterThan(0);
    }
  });

  it('chaque carte REFLÈTE sa ligne de balayage (« Couvre le besoin » : son nombre ; les autres : ce qui tient, au rendement de la ligne)', () => {
    for (const c of pickVariantCards(MATRIX)) {
      if (c.id === 'couvre-besoin') { expect(c.annualKwh).toBeCloseTo((c.row.annualKwh * c.count) / c.row.placedCount, 6); continue; }
      const k = c.row.fitCount / c.row.placedCount; // lot 66 (Densité), lot 69 (Est-Ouest, Alignée) : ce qui TIENT, au rendement de la ligne
      expect(c.count).toBeCloseTo(c.row.fitCount, 9);
      expect([c.kwc, c.annualKwh]).toEqual([c.row.kwc * k, c.row.annualKwh * k]);
      expect(MATRIX.rows).toContain(c.row); // la MÊME ligne, pas une copie
    }
  });

  it('« densité maximale plein sud » = la config SUD qui loge le plus de panneaux', () => {
    const card = pickVariantCards(MATRIX).find((c) => c.id === 'south-max')!;
    expect(card.row.family).toBe('south');
    const maxFit = Math.max(...MATRIX.rows.filter((r) => r.family === 'south').map((r) => r.fitCount));
    expect(card.row.fitCount).toBe(maxFit);
  });

  it('« Est-Ouest » = la meilleure tente E-O ; « aligné toit » suit les arêtes', () => {
    const cards = pickVariantCards(MATRIX);
    const ew = cards.find((c) => c.id === 'eastwest')!;
    expect(ew.row.family).toBe('eastwest');
    const bestEw = Math.max(...MATRIX.rows.filter((r) => r.family === 'eastwest').map((r) => r.annualKwh));
    expect(ew.row.annualKwh).toBeCloseTo(bestEw, 6);
    const aligned = cards.find((c) => c.id === 'aligned')!;
    expect(aligned.row.azimuthAxis).toBe('aligned');
  });

  it('un toit DÉJÀ plein sud n’invente pas de carte « aligné toit »', () => {
    const cards = pickVariantCards(fineGridMatrixV6(rotatedRect(22, 15, 0), 33.59, 2500, []));
    expect(cards.length).toBeLessThanOrEqual(3);
    expect(cards.some((c) => c.id === 'aligned')).toBe(false);
    expect(cards.some((c) => c.id === 'south-max')).toBe(true);
  });

  it('deux catégories qui pointent la MÊME config ne donnent qu’une carte', () => {
    const row = {
      family: 'south',
      tiltDeg: 15,
      azimuthDeg: 165,
      aspect: -15,
      orientation: 'portrait',
      margin: 'keep',
      azimuthAxis: 'aligned',
      fitCount: 20,
      placedCount: 18,
      kwc: 12.96,
      annualKwh: 20000,
      pctOfTarget: 100,
      savingsLow: 1,
      savingsHigh: 2,
      perPanelYield: 1600,
      yieldSource: 'estimate',
      orientationLabel: 'aligné toit',
      layoutLabel: 'portrait',
      label: 'x',
    } as unknown as MatrixEvalV6;
    const cards = pickVariantCards({ rows: [row] } as unknown as MatrixV6Result);
    expect(cards.length).toBe(1);
    expect(cards[0].row).toBe(row);
  });

  it('balayage absent/vide → aucune carte (jamais une carte de remplissage)', () => {
    expect(pickVariantCards(null)).toEqual([]);
    expect(pickVariantCards(undefined)).toEqual([]);
    expect(pickVariantCards({ rows: [] } as unknown as MatrixV6Result)).toEqual([]);
  });

  it('purement lecture : le balayage n’est pas modifié', () => {
    const before = MATRIX.rows.length;
    const snapshot = MATRIX.rows[0];
    pickVariantCards(MATRIX);
    expect(MATRIX.rows.length).toBe(before);
    expect(MATRIX.rows[0]).toBe(snapshot);
  });
});

describe('ACAL547 — la carte « Couvre le besoin »', () => {
  const ligne = (placedCount: number, pctOfTarget: number, annualKwh = 1000, over: Record<string, unknown> = {}) =>
    ({
      family: 'south', tiltDeg: 15, azimuthDeg: 180, aspect: 0, orientation: 'portrait', margin: 'keep',
      azimuthAxis: 'south', fitCount: placedCount, placedCount, kwc: placedCount * 0.72, annualKwh, pctOfTarget,
      layoutLabel: 'portrait', ...over,
    }) as unknown as MatrixEvalV6;
  const balayage = (...rows: MatrixEvalV6[]) => ({ rows }) as unknown as MatrixV6Result;

  it('elle est la première : le plus petit nombre de panneaux à ≥ 100 %, avec le mot « estimation »', () => {
    const r = balayage(ligne(30, 140, 5000, { tiltDeg: 10 }), ligne(18, 101, 3000, { tiltDeg: 20 }), ligne(12, 80, 2000, { tiltDeg: 25 }));
    const [premiere] = pickVariantCards(r);
    expect(premiere.id).toBe('couvre-besoin');
    expect(premiere.title).toBe('Couvre le besoin');
    expect(premiere.count).toBe(18);
    expect(premiere.reason).toBe('18 panneaux suffisent (estimation : 101 % du besoin) à 20°, portrait.');
  });

  it('lignes plafonnées au nombre posé (24 à 735 %) : la carte pose ⌈besoin ÷ kWh par panneau⌉, borné par ce qui tient', () => {
    const r = balayage(ligne(24, 735, 24000, { fitCount: 30, tiltDeg: 10 }), ligne(24, 600, 19600, { fitCount: 24, tiltDeg: 30 }));
    const [premiere] = pickVariantCards(r);
    expect(premiere.count).toBe(4); // ⌈24 × 100 ÷ 735⌉ = 4, jamais les 24 posés
    expect(premiere.annualKwh).toBe(4000);
    expect(premiere.reason).toBe('4 panneaux suffisent (estimation : 123 % du besoin) à 10°, portrait.');
    expect(pickVariantCards(balayage(ligne(10, 60, 6000, { fitCount: 12 }))).some((c) => c.id === 'couvre-besoin')).toBe(false); // 17 > 12 qui tiennent
    expect(phraseCouvertureMax(balayage(ligne(10, 60, 6000, { fitCount: 30 })))).toBeNull(); // le toit plein couvre : pas de « aucune pose »
    expect(phraseCouvertureMax(balayage(ligne(10, 60, 6000, { fitCount: 12 })))).toBe('Aucune pose ne couvre le besoin (estimation) : le toit donne au plus 72 % (12 panneaux).');
  });

  it('à égalité de panneaux, la plus productive gagne ; jamais doublée avec une autre carte', () => {
    const a = ligne(18, 110, 3000, { tiltDeg: 10 });
    const b = ligne(18, 120, 4000, { tiltDeg: 15 });
    const cards = pickVariantCards(balayage(a, b));
    expect(cards[0].row).toBe(b);
    expect(cards.filter((c) => c.row === b)).toHaveLength(1); // la première (couvre-besoin) l’emporte
  });

  it('aucune ligne à 100 % : pas de carte, mais le maximum mesuré est nommé', () => {
    const r = balayage(ligne(20, 70), ligne(26, 92), ligne(10, 40));
    expect(pickVariantCards(r).some((c) => c.id === 'couvre-besoin')).toBe(false);
    expect(phraseCouvertureMax(r)).toBe('Aucune pose ne couvre le besoin (estimation) : le toit donne au plus 92 % (26 panneaux).');
    expect(phraseCouvertureMax(balayage(ligne(20, 100)))).toBeNull();
    expect(phraseCouvertureMax(null)).toBeNull();
  });

  it('R2-16 — sans cible positive (facture inconnue, pctOfTarget à 0) : aucune phrase « au plus 0 % »', () => {
    expect(phraseCouvertureMax(balayage(ligne(20, 0), ligne(26, 0)))).toBeNull();
    expect(phraseCouvertureMax(balayage(ligne(20, -5)))).toBeNull(); // un maximum ≤ 0 ne dit rien non plus
  });

  it('R3-04 — jamais « aucune pose ne couvre » à côté d’une tuile qui couvre (≥ 100 %) ; en dessous ou sans tuile : la phrase reste', () => {
    const r = balayage(ligne(20, 70), ligne(26, 92));
    expect(phraseCouvertureMax(r, 318)).toBeNull();
    expect(phraseCouvertureMax(r, 100)).toBeNull();
    expect(phraseCouvertureMax(r, 99)).toBe('Aucune pose ne couvre le besoin (estimation) : le toit donne au plus 92 % (26 panneaux).');
    expect(phraseCouvertureMax(r)).toContain('au plus 92 %'); // appel d’avant (site public) : inchangé
  });

  it('lot 14 — en ERP, un seul chiffre par valeur : la couverture SERVIE de la pose, jamais l’estimation à côté', () => {
    const r = balayage(ligne(20, 70), ligne(26, 92));
    expect(phraseCouvertureMax(r, 0, { pct: 68.1, panneaux: 26 })).toBe('Aucune pose ne couvre le besoin : le toit donne au plus 68 % (26 panneaux).');
    const sansServie = phraseCouvertureMax(r, 0, { pct: null, panneaux: 26 });
    expect(sansServie).toBe('Aucune pose ne couvre le besoin, même au maximum du toit (26 panneaux).');
    expect(phraseCouvertureMax(r, 0, { pct: 68.1, panneaux: 20 })).not.toMatch(/%/); // la servie d’une autre pose : aucun pourcentage
    expect(phraseCouvertureMax(r, 0, { pct: 104, panneaux: 26 })).toBeNull(); // la servie couvre : pas de « aucune pose »
  });
});

describe('ACAL547 — cliquer « Couvre le besoin » pose SON nombre', () => {
  it('24 posés, besoin bien plus petit : le clic pose le nombre de la carte (besoin non automatique), pas les 24', () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(20, 15, 0);
    const { ctx, deps } = montagePlat(vertices, {}, 24);
    createOptimizer(ctx, deps).buildMatrix(vertices as never, 300);
    const carte = document.querySelector<HTMLButtonElement>('button[data-variant="couvre-besoin"]')!;
    const n = Number(/^(\d+) panneaux suffisent/.exec(carte.querySelector('.rp9-variant-why')!.textContent ?? '')![1]);
    expect(n).toBeLessThan(24);
    carte.click();
    expect([ctx.neededPanels, ctx.neededAuto]).toEqual([n, false]);
    expect(vi.mocked(deps.renderScene).mock.calls.at(-1)![4]).toBe(n); // la scène pose n panneaux
  });
});

describe('lot 66 (ACAL547) — chaque carte dit SES chiffres, quelle que soit la carte appliquée', () => {
  it('besoin 7, toit qui en tient bien plus : « Densité maximale » lit ce qui tient et SA puissance, « Couvre » garde son nombre, dans les deux sens', () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(20, 10, 0);
    const { ctx, deps } = montagePlat(vertices, {}, 7);
    createOptimizer(ctx, deps).buildMatrix(vertices as never, 900);
    const dense = pickVariantCards(sousLaMarge(ctx.matrixResult, ctx.sel.margin)).find((c) => c.id === 'south-max')!.row; // R2 — sous la marge de l'écran
    const carte = (id: string) => document.querySelector<HTMLButtonElement>(`button[data-variant="${id}"]`)!;
    const lire = (id: string) => [carte(id).getAttribute('aria-pressed'), carte(id).querySelector('.rp9-variant-figures')!.textContent];
    const n = Number(/^(\d+) panneaux suffisent/.exec(carte('couvre-besoin').title)![1]);
    const sienne = `${fmt(dense.fitCount)} panneaux · ${fmtKwc((dense.kwc * dense.fitCount) / dense.placedCount)} kWc · ${fmt(Math.round((dense.annualKwh * dense.fitCount) / dense.placedCount))} kWh/an`;
    expect([dense.placedCount, dense.fitCount > 7]).toEqual([7, true]); // la ligne du balayage est plafonnée au besoin
    carte('couvre-besoin').click();
    expect([lire('couvre-besoin')[0], lire('south-max')]).toEqual(['true', ['false', `Estimation : ${sienne}`]]);
    carte('south-max').click(); // l'autre sens : la carte pose SON nombre, « Couvre » garde le sien
    expect([ctx.neededPanels, lire('south-max')[0], lire('couvre-besoin')]).toEqual([dense.fitCount, 'true', ['false', expect.stringMatching(new RegExp(`^Estimation : ${n} panneaux · `))]]);
    expect(lire('south-max')[1]).toMatch(new RegExp(`^${fmt(dense.fitCount)} panneaux · `));
  });
});

describe('lot 69 (ACAL547) — la carte Est-Ouest dit ce qui tient, et son clic le pose', () => {
  it('besoin 7, toit qui en tient bien plus : la carte affiche fitCount et son kWc, et le clic pose exactement ce nombre', () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(20, 10, 0);
    const { ctx, deps } = montagePlat(vertices, {}, 7);
    createOptimizer(ctx, deps).buildMatrix(vertices as never, 900);
    const ew = pickVariantCards(ctx.matrixResult).find((c) => c.id === 'eastwest')!;
    const carte = document.querySelector<HTMLButtonElement>('button[data-variant="eastwest"]')!;
    expect([ew.count > 7, ew.count]).toEqual([true, ew.row.fitCount]); // plus que le besoin : c'est ce qui TIENT, dit tel quel
    expect(carte.querySelector('.rp9-variant-figures')!.textContent).toMatch(new RegExp(`^(Estimation : )?${fmt(ew.row.fitCount)} panneaux · ${fmtKwc(ew.kwc)} kWc`));
    carte.click();
    expect([ctx.neededPanels, ctx.neededAuto]).toEqual([ew.row.fitCount, false]);
  });
});

describe('lot 64 (ACAL547) — la production SERVIE n’est jamais celle d’une autre pose', () => {
  it('clic sur une carte d’une autre inclinaison (son propre nombre, donc son propre kWc) : la carte et le Total ne gardent pas le chiffre servi ; retour à la pose servie : il revient', () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div><dl><dd id="rp9-reco-kwc"></dd><dd id="rp9-reco-prod"></dd></dl></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(20, 10, 0);
    const { ctx, deps } = montagePlat(vertices, { chiffrage: null }, 7);
    const opt = createOptimizer(ctx, deps);
    opt.buildMatrix(vertices as never, 900);
    const lire = (id: string) => document.getElementById(id)!.textContent ?? '';
    const kwc = lire('rp9-reco-kwc');
    const servi = { kwc: { valeur: Number(kwc.replace(/[^\d,]/g, '').replace(',', '.')), etat: 'servi' }, production_annuelle_kwh: { valeur: 12345, etat: 'servi' } };
    opt.majChiffrage(servi as never); // le bloc relu après « Enregistrer » : celui de la pose affichée
    const posee = () => document.querySelector<HTMLButtonElement>('button[data-variant][aria-pressed="true"]')!;
    const depart = posee().dataset.variant!;
    expect(lire('rp9-reco-prod')).toBe(`${fmt(12345)} kWh/an · estimation`);
    const autre = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-variant]')).find((b) => ![depart, 'south-max'].includes(b.dataset.variant!) && b.title.match(/à (\d+)°/)?.[1] !== posee().title.match(/à (\d+)°/)?.[1])!;
    autre.click();
    const sienneKwc = `${fmtKwc(pickVariantCards(ctx.matrixResult).find((c) => c.id === autre.dataset.variant)!.kwc)} kWc`; // lot 69 : la carte Est-Ouest pose ce qui TIENT, donc son propre kWc (plus celui de « Couvre »)
    expect([posee().dataset.variant, lire('rp9-reco-kwc')]).toEqual([autre.dataset.variant, sienneKwc]);
    expect(sienneKwc).not.toBe(kwc);
    expect(lire('rp9-reco-prod')).toBe('—'); // taille posée ≠ taille servie : la case dit « — » (T4-X9-007), jamais le chiffre servi d'une autre pose
    expect(posee().textContent).not.toMatch(/12\s345/);
    expect(texteTotalProduction(1, Number(servi.kwc.valeur), true, ctx.opts.chiffrage)).toBe('production au prochain enregistrement'); // le Total (zones.ts) lit ce bloc
    document.querySelector<HTMLButtonElement>(`button[data-variant="${depart}"]`)!.click();
    expect(lire('rp9-reco-prod')).toBe(`${fmt(12345)} kWh/an · estimation`);
  });
  it('point 3 — toit plat du geste rapide : « Pleine rive » posée (aucun retrait appliqué) est DITE à côté des retraits ; un retrait saisi garde la marge, dit aussi', () => {
    document.body.innerHTML = '<div class="rp9-setbacks"><input id="rp9-setback-lateral" value="0.5"></div>';
    const vertices = rotatedRect(10, 6, 0); // le toit créé « 10 × 6 m » de la capture ACAL547-sansfacture-1
    const retraits = { lateralM: 0.5, extremityM: 0.5, parapetM: 0.5, jointM: 0 };
    const { ctx, deps } = montagePlat(vertices, { chiffrage: null }, 0);
    const opt = createOptimizer(ctx, { ...deps, setbacksOf: () => retraits } as never);
    const vu = () => [ctx.sel.margin, document.querySelector<HTMLElement>('.rp9-setbacks')!.dataset.margeRetiree, document.getElementById('rp9-setback-marge')?.textContent];
    opt.liveResolveFlat();
    expect(vu()).toEqual(['remove', 'oui', expect.stringContaining('Pleine rive : aucun retrait n’est appliqué')]); // le pavage pose au bord, les champs ne s'appliquent pas
    retraits.lateralM = 0.3; // l'utilisateur tape un retrait (ACAL1902 : un retrait saisi est un minimum)
    opt.liveResolveFlat();
    expect(vu()).toEqual(['keep', 'non', expect.stringContaining('la marge est gardée')]);
  });
});

describe('V1 — toit passé en pente : aucune carte de variante du toit plat ne reste', () => {
  const monter = () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(20, 15, 0);
    const { ctx, deps } = montagePlat(vertices, {}, 30);
    const opt = createOptimizer(ctx, deps);
    opt.buildMatrix(vertices as never, 900);
    return { ctx, deps, opt };
  };
  it('la pose en pente repeinte vide et cache les cartes (chiffres calculés à 0°, sur un toit qui n’est plus plat)', () => {
    const { ctx, opt } = monter();
    const hote = document.getElementById('rp9-variants')!;
    expect(hote.querySelectorAll('button[data-variant]').length).toBeGreaterThan(0);
    Object.assign(ctx, { roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 180, pitchedLocks: {}, pitchedYieldCache: new Map() });
    opt.liveResolvePitched();
    expect([hote.hidden, hote.querySelectorAll('button[data-variant]').length]).toEqual([true, 0]);
  });
});

describe('R2 — les cartes annoncent le compte sous la marge choisie, et un clic ne change jamais la marge', () => {
  it('« Garder » choisie : chaque carte compte sa ligne « Garder », et son clic pose ce nombre sans toucher à la marge', () => {
    document.body.innerHTML = '<div id="rp9-results"><div id="rp9-variants"></div></div><p id="rp9-need-note"></p>';
    const vertices = rotatedRect(10, 7, 0);
    const { ctx, deps } = montagePlat(vertices, { chiffrage: null }, 6);
    ctx.pinned.add('margin'); // la puce « Garder la marge » cliquée
    createOptimizer(ctx, deps).buildMatrix(vertices as never, 900);
    const carte = (id: string) => document.querySelector<HTMLButtonElement>(`button[data-variant="${id}"]`)!;
    const sousGarder = ctx.matrixResult!.rows.filter((r) => r.margin === 'keep');
    const max = (famille: string) => Math.max(...sousGarder.filter((r) => r.family === famille).map((r) => r.fitCount));
    expect(Math.max(...ctx.matrixResult!.rows.map((r) => r.fitCount))).toBeGreaterThan(Math.max(...sousGarder.map((r) => r.fitCount))); // « Pleine rive » en tiendrait plus
    const attendues = pickVariantCards({ ...ctx.matrixResult!, rows: sousGarder });
    for (const id of ['south-max', 'eastwest']) {
      const n = attendues.find((c) => c.id === id)!.row.fitCount;
      if (id === 'south-max') expect(n).toBe(max('south'));
      expect(carte(id).querySelector('.rp9-variant-figures')!.textContent).toMatch(new RegExp(`(^|: )${n} panneaux · `));
      carte(id).click();
      expect([ctx.sel.margin, ctx.neededPanels, vi.mocked(deps.renderScene).mock.calls.at(-1)![4]]).toEqual(['keep', n, n]);
    }
  });
});
