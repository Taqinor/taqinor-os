// Lot 69 (N1, N2) — un seul module par dossier : l'atelier lit celui que le document déclare.
import { describe, expect, it } from 'vitest';
import { panDeTest } from './harnaisAtelier';
import type { AreaRecord } from './types';
import { poserModuleDeDepart } from './zones';

const m710 = { id: 'produit-7', produitId: 7, libelle: 'Module 710 W', longueurMm: 2384, largeurMm: 1303, epaisseurMm: 33, poidsKg: 38, pmaxWc: 710, source: 'fiche' as const };

describe('poserModuleDeDepart — le module déclaré au document', () => {
  it('le module que le DOCUMENT déclare vaut pour tous ses pans non choisis : un seul watt', () => {
    const m715 = { ...m710, id: 'produit-8', pmaxWc: 715 };
    const poser = (pans: AreaRecord[], zones: unknown[], modules: (typeof m710)[]) =>
      poserModuleDeDepart(pans, zones as never, m715, { modules, panelWatt: modules[0].pmaxWc });
    // 853 : un pan posé sans module, à côté d'un pan au 715 W déclaré (il comptait 720 Wc : 8,61 pour 8,58).
    const mixte = [panDeTest('area-2', { moduleId: 'produit-8' }), panDeTest('area-3')];
    poser(mixte, [{ id: 'area-2', geometry: { moduleId: 'produit-8', count: 7 } }, { id: 'area-3', geometry: { count: 5 } }], [m715]);
    expect(mixte.map((p) => p.moduleId)).toEqual(['produit-8', 'produit-8']);
    // 780 : le pan désigne le 715 W jamais choisi, le document déclare le 710 W.
    const contredit = [panDeTest('area-2', { moduleId: 'produit-8' })];
    poser(contredit, [{ id: 'area-2', geometry: { moduleId: 'produit-8', count: 16 } }], [m710]);
    expect(contredit[0].moduleId).toBe('produit-7');
    // Aucun moduleId au pan : le document passe avant le départ de la société ; un module CHOISI reste.
    const nu = [panDeTest('area-1'), panDeTest('area-2', { moduleId: 'produit-9', ...{ moduleChoisi: true } } as Partial<AreaRecord>)];
    poser(nu, [{ id: 'area-1' }, { id: 'area-2' }], [m710]);
    expect(nu.map((p) => p.moduleId)).toEqual(['produit-7', 'produit-9']);
  });
});
