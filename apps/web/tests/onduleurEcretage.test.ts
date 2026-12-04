// Fondateur 04/12/2026 (D1, D3) — bloc « onduleur supérieur » de la page client, lu depuis la clé
// `onduleur_ecretage` (contrat src/contract_samples/onduleur_ecretage.json).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { onduleurEcretage, textesOnduleurEcretage } from '../src/lib/onduleurEcretage';
import { lirePageProposition } from './astroBlocsHelper';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const EXEMPLE = JSON.parse(read('../src/contract_samples/onduleur_ecretage.json')).exemple;

describe('onduleurEcretage — lecture stricte du contrat', () => {
  it('lit les deux options de l’exemple partagé', () => {
    const avec = onduleurEcretage(EXEMPLE, 'avec');
    expect(avec).toMatchObject({ afficher: true, pertePct: 3.4, perteKwhAn: 680, recommande: false,
      vendu: { kw: 10, quantite: 1 }, superieur: { kw: 12, surcoutTtc: 4200 }, gainMadAn: 310,
      paybackSurcoutAnnees: 13.9, paybackInstallationAnnees: 6.2 });
    expect(onduleurEcretage(EXEMPLE, 'sans')).toMatchObject({ afficher: false, superieur: null, gainMadAn: null });
  });

  it('clé absente, option omise ou forme illisible → null', () => {
    expect(onduleurEcretage({}, 'avec')).toBeNull();
    expect(onduleurEcretage({ onduleur_ecretage: { sans: EXEMPLE.onduleur_ecretage.sans } }, 'avec')).toBeNull();
    expect(onduleurEcretage({ onduleur_ecretage: { avec: { afficher: true } } }, 'avec')).toBeNull();
    expect(onduleurEcretage(null, 'avec')).toBeNull();
  });
});

describe('textesOnduleurEcretage — ce que le client lit', () => {
  it('perte, surcoût, gain, deux délais et la recommandation', () => {
    const lignes = textesOnduleurEcretage(onduleurEcretage(EXEMPLE, 'avec'));
    expect(lignes).toHaveLength(4);
    expect(lignes[0].fr).toContain('3,4 %');
    expect(lignes[0].fr).toContain('680 kWh par an');
    expect(lignes[1].fr).toContain('4 200 DH TTC de plus');
    expect(lignes[1].fr).toContain('310 DH');
    expect(lignes[2].fr).toBe('Ce supplément se rembourse en 13,9 ans ; votre installation, en 6,2 ans.');
    expect(lignes[3].fr).toContain('garder l’onduleur prévu');
    for (const l of lignes) expect(l.en && l.ar).toBeTruthy();
  });

  it('recommande le modèle au-dessus quand le serveur le dit', () => {
    const e = onduleurEcretage(EXEMPLE, 'avec')!;
    expect(textesOnduleurEcretage({ ...e, recommande: true })[3].fr).toContain('passer au modèle au-dessus');
  });

  it('rien sous 1 % ; aucune recommandation sans les deux délais ; sans modèle supérieur, la perte seule', () => {
    expect(textesOnduleurEcretage(onduleurEcretage(EXEMPLE, 'sans'))).toEqual([]);
    const e = onduleurEcretage(EXEMPLE, 'avec')!;
    expect(textesOnduleurEcretage({ ...e, paybackSurcoutAnnees: null })).toHaveLength(2);
    expect(textesOnduleurEcretage({ ...e, superieur: null })).toHaveLength(1);
  });

  it('la page le rend sur la carte de chaque option', () => {
    expect(lirePageProposition()).toContain('<OnduleurEcretage data={data} option={figOption(opt)} />');
  });
});
