import { describe, expect, it } from 'vitest';
import { batteryCoverageInfo, batteryReadingAt } from './proposition';

const jour = (pct: number) => ({
  direct_kwh: Array(24).fill(0.5), batterie_kwh: Array(24).fill(0.25), reseau_kwh: Array(24).fill(0.25),
  couverture_pct: pct,
});

function info(cranDevis: Record<string, unknown>) {
  return batteryCoverageInfo({
    couverture_batterie: {
      capacite_utile_pack_kwh: 4.6, nb_packs_max: 3,
      pas: [
        { nb_packs: 1, capacite_kwh: 4.6, couverture_pct: 50, jours_types: { '7': jour(60) } },
        { nb_packs: 2, capacite_kwh: 9.2, ...cranDevis },
      ],
    },
  } as never);
}

describe('D-ACAL-311 — lecture servie du curseur batterie', () => {
  it('cran du calepinage : chiffres de l’année, aucune bande', () => {
    const r = batteryReadingAt(info({
      source: 'calepinage', couverture_pct: 71.3, autoconsommation_pct: 64.2, jours_types: {},
      jour_moyen_kwh: { direct: 6.6, batterie: 4.5, reseau: 4.4 },
    }), 2, '7');
    expect(r).toEqual({
      source: 'calepinage', bands: null, couverturePct: 71.3, autoconsommationPct: 64.2,
      directKwh: 6.6, batteryKwh: 4.5, gridKwh: 4.4,
    });
  });

  it('autre taille : le jour type servi du moteur du devis', () => {
    const r = batteryReadingAt(info({ source: 'calepinage', couverture_pct: 71.3,
      jour_moyen_kwh: { direct: 1, batterie: 1, reseau: 1 } }), 1, '7');
    expect(r?.source).toBe('jour_type');
    expect(r?.couverturePct).toBe(60);
    expect(r?.directKwh).toBeCloseTo(12, 6);
  });

  it('R4 lot 69 — remplissage du cran du calepinage : inconnu reste inconnu', () => {
    const avec = (v: unknown) => info({ source: 'calepinage', couverture_pct: 71.3,
      jour_moyen_kwh: { direct: 1, batterie: 1, reseau: 1 }, se_remplit_tous_les_jours: v })
      ?.pas.find((p) => p.nbPacks === 2)?.seRemplitTousLesJours;
    expect(avec(null)).toBeNull();
    expect(avec(undefined)).toBeNull();
    expect(avec(false)).toBe(false);
    expect(avec(true)).toBe(true);
    // Le jour type garde sa lecture : clé absente ⇒ se remplit.
    expect(info({})?.pas.find((p) => p.nbPacks === 1)?.seRemplitTousLesJours).toBe(true);
  });

  it('rien de servi ⇒ null (jamais le simulateur en repli)', () => {
    const sansJourMoyen = info({ source: 'calepinage', couverture_pct: 71.3 });
    expect(sansJourMoyen?.pas.map((p) => p.nbPacks)).toEqual([1]);
    expect(batteryReadingAt(sansJourMoyen, 2, '7')).toBeNull();
    expect(batteryReadingAt(sansJourMoyen, 1, '1')).toBeNull();
    expect(batteryReadingAt(null, 1, '7')).toBeNull();
  });
});
