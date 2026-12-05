// P2-C (ordre fondateur 25/08/2026, soir) — « add more than just 2 batteries
// in the web page battery option ; extra batteries might add extra panels
// with extra cost, that is still fine. » Sélecteur de paliers de capacité
// batterie sur la carte « Avec batterie » (section #options) de la page
// publique /proposition/<token>.
//
// `paliersBatterie`/`palierBatterieRetenu` sont les parseurs PURS (même
// discipline « zéro chiffre inventé » que `storageSweepInfo`,
// storageSweepBatt2.test.ts) : liste vide sur une clé absente/malformée,
// chaque champ sanitisé individuellement (`null` plutôt qu'un défaut
// fabriqué). Les tests « Source pin » pincent le câblage réel dans
// [...token].astro (le code, commentaires retirés — un commentaire ne doit
// jamais faire passer un test) : la sélection reste une EXPLORATION qui ne
// touche jamais le prix officiel ni la signature, et réutilise le flux
// existant « Demander une modification » plutôt qu'un canal inventé.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paliersBatterie, palierBatterieRetenu, palierCapaciteAffichee, explicationPanneauxAjoutes } from '../src/lib/proposition';
import { lirePageProposition } from './astroBlocsHelper';
import { onduleurEcretage, textesOnduleurEcretage } from '../src/lib/onduleurEcretage';
import { comparaisonPose, libellePose, textesComparaisonPose } from '../src/lib/comparaisonPose';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const PAGE = lirePageProposition().replace(/\r\n/g, '\n');
const CODE = PAGE
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ')
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/^[ \t]*\/\/.*$/gm, ' ');

describe('paliersBatterie — paliers de capacité batterie, client-safe', () => {
  it('liste vide quand `paliers_batterie` est absent', () => {
    expect(paliersBatterie({})).toEqual([]);
  });

  it('liste vide quand `paliers_batterie` est null ou n’est pas un tableau', () => {
    expect(paliersBatterie({ paliers_batterie: null })).toEqual([]);
    expect(paliersBatterie({ paliers_batterie: 'oups' as unknown as never })).toEqual([]);
  });

  it('lit un palier complet (contrat fondateur du 25/08/2026)', () => {
    const r = paliersBatterie({
      paliers_batterie: [
        {
          capacite_kwh: 15.0,
          nb_batteries_5: 1,
          nb_batteries_10: 1,
          nb_panneaux: 26,
          puissance_kwc: 18.46,
          prix_ttc: 148655.0,
          economies_annuelles: 28088.0,
          payback_annees: 5.5,
          remplissage_ok: true,
          retenu: true,
        },
      ],
    });
    expect(r).toEqual([
      {
        capaciteKwh: 15,
        nbBatteries5: 1,
        nbBatteries10: 1,
        nbModules: null,
        panneauxAjoutes: null,
        toitAccueille: null,
        onduleurConserve: null,
        onduleurPropose: null,
        nbPanneaux: 26,
        puissanceKwc: 18.46,
        prixTtc: 148655,
        economiesAnnuelles: 28088,
        paybackAnnees: 5.5,
        remplissageOk: true,
        retenu: true,
      },
    ]);
  });

  it('un palier sans capacite_kwh lisible est omis (rien à nommer sur sa pilule)', () => {
    const r = paliersBatterie({
      paliers_batterie: [
        { capacite_kwh: 15, nb_panneaux: 26 },
        { nb_panneaux: 30 },
        { capacite_kwh: null, nb_panneaux: 32 },
        { capacite_kwh: Number.NaN, nb_panneaux: 34 },
      ],
    });
    expect(r).toHaveLength(1);
    expect(r[0].capaciteKwh).toBe(15);
  });

  it('un nombre non fini (NaN, chaîne) devient null plutôt qu’un chiffre inventé', () => {
    const r = paliersBatterie({
      paliers_batterie: [
        { capacite_kwh: 15, nb_panneaux: 'trente' as unknown as number, prix_ttc: Number.NaN },
      ],
    });
    expect(r[0].nbPanneaux).toBeNull();
    expect(r[0].prixTtc).toBeNull();
  });

  it('remplissage_ok absent ou vrai ⇒ palier servable ; seul `false` explicite désactive', () => {
    const r = paliersBatterie({
      paliers_batterie: [
        { capacite_kwh: 15 },
        { capacite_kwh: 20, remplissage_ok: true },
        { capacite_kwh: 25, remplissage_ok: false },
      ],
    });
    expect(r.map((t) => t.remplissageOk)).toEqual([true, true, false]);
  });

  it('retenu absent ou faux ⇒ palier non retenu ; seul `true` explicite le marque', () => {
    const r = paliersBatterie({
      paliers_batterie: [
        { capacite_kwh: 15 },
        { capacite_kwh: 20, retenu: false },
        { capacite_kwh: 25, retenu: true },
      ],
    });
    expect(r.map((t) => t.retenu)).toEqual([false, false, true]);
  });

  it('une entrée illisible (pas un objet) est ignorée sans planter le tableau entier', () => {
    const r = paliersBatterie({
      paliers_batterie: [null, 'oups', { capacite_kwh: 15 }] as unknown as never,
    });
    expect(r).toHaveLength(1);
    expect(r[0].capaciteKwh).toBe(15);
  });
});

describe('palierBatterieRetenu', () => {
  it('renvoie le palier marqué retenu', () => {
    const paliers = paliersBatterie({
      paliers_batterie: [
        { capacite_kwh: 15, retenu: false },
        { capacite_kwh: 20, retenu: true },
      ],
    });
    expect(palierBatterieRetenu(paliers)?.capaciteKwh).toBe(20);
  });

  it('renvoie null quand aucun palier n’est marqué retenu', () => {
    const paliers = paliersBatterie({
      paliers_batterie: [{ capacite_kwh: 15 }, { capacite_kwh: 20 }],
    });
    expect(palierBatterieRetenu(paliers)).toBeNull();
  });

  it('renvoie null sur une liste vide', () => {
    expect(palierBatterieRetenu([])).toBeNull();
  });
});

describe('[...token].astro — le sélecteur de paliers vit sur la carte « Avec batterie »', () => {
  it('lit le contrat via les parseurs purs, jamais un second calcul dans la page', () => {
    expect(CODE).toContain("const battTiers: PalierBatterie[] = ok ? paliersBatterie(data!) : [];");
    expect(CODE).toContain('const battTierRetenu = palierBatterieRetenu(battTiers);');
  });

  it('le sélecteur ne rend rien hors de la carte « avec_batterie », et seulement si des paliers existent', () => {
    expect(CODE).toContain("{opt === 'avec_batterie' && battTiers.length > 0 && (");
  });

  it('le palier retenu affiche les chiffres du devis réel, jamais une seconde source de vérité', () => {
    expect(CODE).toContain('const battTierRealPanneaux = dimAvec?.nbPanneaux ?? nbPanneaux;');
    expect(CODE).toContain('const battTierRealPrix = ok && hasRealPrice(data!, \'avec_batterie\') ? optionTtc(data!, \'avec_batterie\') : null;');
    expect(CODE).toContain('panneaux: t.retenu ? battTierRealPanneaux : t.nbPanneaux,');
  });

  it('un palier désactivé (remplissage_ok=false) porte l’attribut disabled — jamais sélectionnable', () => {
    expect(CODE).toContain('disabled={!t.remplissageOk}');
  });
});

describe('[...token].astro — l’exploration ne touche jamais le prix officiel ni la signature', () => {
  it('le script de sélection ne fait que du formatage (formatMAD/formatNumber), aucune arithmétique', () => {
    expect(CODE).toContain('function setupBatteryTierSelector(): void {');
    expect(CODE).toContain("const wrap = document.querySelector<HTMLElement>('[data-batt-tiers]');");
  });

  it('« Cette configuration vous intéresse ? » réutilise le flux EXISTANT « Demander une modification »', () => {
    // Jamais un second endpoint : le bouton déclenche le vrai clic du bouton
    // de type « batterie » déjà câblé par setupRevisionForm (WJ54), au lieu
    // de dupliquer sa logique ou d'inventer un nouveau canal.
    expect(CODE).toContain('const battKindBtn = revisionSection?.querySelector<HTMLButtonElement>(\'[data-revision-kind="batterie"]\');');
    expect(CODE).toContain('battKindBtn?.click();');
    expect(CODE).not.toContain('/api/proposition-batterie');
  });

  it('le message pré-rempli mentionne la capacité et le nombre de panneaux, jamais un chiffre inventé', () => {
    // 04/12/2026 (fondateur) — la capacité écrite est celle affichée sur la pilule (nominale payée).
    expect(CODE).toContain("detailEl.value = `Je souhaite l'option avec ${tier?.libelleKwh ?? formatNumber(kwh, 1)} kWh de batterie${panneauxTxt}`;");
  });
});

/* Fondateur 04/12/2026 — la pilule affiche la capacité NOMINALE payée (3 × 5,12 = 15,36 kWh), plus l'utile. */
describe('palierCapaciteAffichee — nominal sur la pilule', () => {
  const info = { capaciteUtilePackKwh: 4.6, capaciteNominalePackKwh: 5.12 };
  it('même pack que le devis : N × nominal', () => {
    expect(palierCapaciteAffichee({ capaciteKwh: 13.8, nbModules: 3 }, info)).toEqual({ kwh: 15.36, digits: 2 });
  });
  it('pack différent, nombre absent ou nominal absent : l’utile servi, tel quel', () => {
    expect(palierCapaciteAffichee({ capaciteKwh: 20, nbModules: 2 }, info)).toEqual({ kwh: 20, digits: 1 });
    expect(palierCapaciteAffichee({ capaciteKwh: 13.8, nbModules: null }, info)).toEqual({ kwh: 13.8, digits: 1 });
    expect(palierCapaciteAffichee({ capaciteKwh: 13.8, nbModules: 3 }, { capaciteUtilePackKwh: 4.6, capaciteNominalePackKwh: null }))
      .toEqual({ kwh: 13.8, digits: 1 });
  });
});

/* Fondateur 04/12/2026 — des panneaux ajoutés pour remplir une plus grande batterie s'expliquent au client. */
describe('explicationPanneauxAjoutes', () => {
  it('aucun panneau ajouté : rien à expliquer', () => {
    expect(explicationPanneauxAjoutes({ panneauxAjoutes: 0, toitAccueille: true, onduleurConserve: true, onduleurPropose: null })).toBeNull();
    expect(explicationPanneauxAjoutes({ panneauxAjoutes: null, toitAccueille: null, onduleurConserve: null, onduleurPropose: null })).toBeNull();
  });
  it('+1 panneau, toit mesuré qui l’accueille, onduleur gardé', () => {
    const e = explicationPanneauxAjoutes({ panneauxAjoutes: 1, toitAccueille: true, onduleurConserve: true, onduleurPropose: null });
    expect(e?.fr).toBe('1 panneau en plus pour que cette batterie se remplisse chaque jour. Votre toit les accueille (calepinage). Votre onduleur reste le même.');
    expect(e?.en).toContain('1 more panel so');
  });
  it('toit non mesuré : rien n’est affirmé sur le toit ; onduleur plus grand nommé', () => {
    const e = explicationPanneauxAjoutes({ panneauxAjoutes: 5, toitAccueille: null, onduleurConserve: false, onduleurPropose: 'Onduleur hybride Deye 16kW' });
    expect(e?.fr).not.toMatch(/toit/i);
    expect(e?.fr).toContain('5 panneaux en plus');
    expect(e?.fr).toContain('Onduleur hybride Deye 16kW (inclus dans le prix)');
  });
});

// Fondateur 04/12/2026 (D1, D3) — bloc « Votre onduleur » des cartes d'option, lu depuis la clé
// `onduleur_ecretage` (contrat src/contract_samples/onduleur_ecretage.json).
const EXEMPLE_ONDULEUR = JSON.parse(read('../src/contract_samples/onduleur_ecretage.json')).exemple;

describe('onduleurEcretage — lecture stricte du contrat', () => {
  it('lit les deux options de l’exemple partagé', () => {
    const avec = onduleurEcretage(EXEMPLE_ONDULEUR, 'avec');
    expect(avec).toMatchObject({ afficher: true, pertePct: 3.4, perteKwhAn: 680, recommande: false,
      vendu: { kw: 10, quantite: 1 }, superieur: { kw: 12, surcoutTtc: 4200 }, gainMadAn: 310,
      paybackSurcoutAnnees: 13.9, paybackInstallationAnnees: 6.2 });
    expect(onduleurEcretage(EXEMPLE_ONDULEUR, 'sans')).toMatchObject({ afficher: false, superieur: null, gainMadAn: null });
  });

  it('clé absente, option omise ou forme illisible → null', () => {
    expect(onduleurEcretage({}, 'avec')).toBeNull();
    expect(onduleurEcretage({ onduleur_ecretage: { sans: EXEMPLE_ONDULEUR.onduleur_ecretage.sans } }, 'avec')).toBeNull();
    expect(onduleurEcretage({ onduleur_ecretage: { avec: { afficher: true } } }, 'avec')).toBeNull();
    expect(onduleurEcretage(null, 'avec')).toBeNull();
  });
});

describe('textesOnduleurEcretage — ce que le client lit', () => {
  it('perte, surcoût, gain, deux délais et la recommandation', () => {
    const lignes = textesOnduleurEcretage(onduleurEcretage(EXEMPLE_ONDULEUR, 'avec'));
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
    const e = onduleurEcretage(EXEMPLE_ONDULEUR, 'avec')!;
    expect(textesOnduleurEcretage({ ...e, recommande: true })[3].fr).toContain('passer au modèle au-dessus');
  });

  it('rien sous 1 % ; aucune recommandation sans les deux délais ; sans modèle supérieur, la perte seule', () => {
    expect(textesOnduleurEcretage(onduleurEcretage(EXEMPLE_ONDULEUR, 'sans'))).toEqual([]);
    const e = onduleurEcretage(EXEMPLE_ONDULEUR, 'avec')!;
    expect(textesOnduleurEcretage({ ...e, paybackSurcoutAnnees: null })).toHaveLength(2);
    expect(textesOnduleurEcretage({ ...e, superieur: null })).toHaveLength(1);
  });

  it('la page le rend sur la carte de chaque option', () => {
    expect(lirePageProposition()).toContain('<OnduleurEcretage data={data} option={figOption(opt)} />');
  });
});

// Fondateur 05/12/2026 — tableau « Pourquoi ce nombre de panneaux et cette inclinaison », lu depuis la clé
// `comparaison_pose` (contrat src/contract_samples/comparaison_pose.json).
const EXEMPLE_POSE = JSON.parse(read('../src/contract_samples/comparaison_pose.json')).exemple;

describe('comparaisonPose — lecture stricte du contrat', () => {
  it('lit l’exemple partagé : la ligne du devis d’abord, une seule retenue', () => {
    const c = comparaisonPose(EXEMPLE_POSE);
    expect(c?.lignes).toHaveLength(3);
    expect(c?.lignes[0]).toMatchObject({ panneaux: 17, inclinaisonDeg: 15, prixTtc: 141300, retourAnnees: 6.2, retenu: true });
    expect(c?.lignes[2]).toMatchObject({ panneaux: 15, inclinaisonDeg: 20, retenu: false });
    expect(c).toMatchObject({ valeurKwh: 0.72, retenuMeilleur: true });
  });

  it('clé absente, ligne illisible, une seule ligne ou zéro/deux retenues → null', () => {
    const lignes = EXEMPLE_POSE.comparaison_pose.lignes;
    expect(comparaisonPose({})).toBeNull();
    expect(comparaisonPose(null)).toBeNull();
    expect(comparaisonPose({ comparaison_pose: { ...EXEMPLE_POSE.comparaison_pose, lignes: [lignes[0]] } })).toBeNull();
    expect(comparaisonPose({ comparaison_pose: { ...EXEMPLE_POSE.comparaison_pose, lignes: [lignes[0], { panneaux: 16 }] } })).toBeNull();
    expect(comparaisonPose({ comparaison_pose: { ...EXEMPLE_POSE.comparaison_pose, lignes: [lignes[1], lignes[2]] } })).toBeNull();
    expect(comparaisonPose({ comparaison_pose: { ...EXEMPLE_POSE.comparaison_pose, lignes: [lignes[0], lignes[0]] } })).toBeNull();
  });

  it('textes : explication, valeur du kWh, recommandation seulement si le devis rembourse le plus vite', () => {
    const c = comparaisonPose(EXEMPLE_POSE);
    expect(libellePose(c!.lignes[0]).fr).toBe('17 panneaux à 15°');
    const t = textesComparaisonPose(c);
    expect(t).toHaveLength(3);
    expect(t[1].fr).toContain('0,72 DH par kWh');
    expect(t[2].fr).toContain('17 panneaux à 15°');
    expect(textesComparaisonPose({ ...c!, retenuMeilleur: false })).toHaveLength(2);
    expect(textesComparaisonPose(null)).toEqual([]);
  });

  it('Source pin : la page rend le composant dans le bloc d’économies', () => {
    const page = lirePageProposition();
    expect(page).toContain('<ComparaisonPose data={data} />');
  });
});
