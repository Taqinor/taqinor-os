// QJR632 — parité contrat ↔ page : toute colonne que le serveur dit « écrite »
// (colonnes_ecrites du contrat QJR512) doit avoir un contrôle sur la page,
// c'est-à-dire figurer dans collectSectionRaw de [token].astro.
import { describe, expect, it } from 'vitest';
import { lireSourceQuestionnaire } from './astroBlocsHelper';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EQUIPEMENT_KEYS } from '../src/lib/questionnaire';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
const contrat = JSON.parse(
  read('../../../backend/django_core/apps/crm/contract_samples/questionnaire_lead.json'),
) as { colonnes_ecrites: Record<string, string[]> };
const src = lireSourceQuestionnaire();
// L5 (W2-PRO, 08/12/2026) — le parcours pro : balisage, textes FR/EN/AR (données) et écrans.
const balisagePro = ['ParcoursPro', 'ProChamp', 'ProPastilles', 'ProReleve']
  .map((f) => read(`../src/components/questionnaire/${f}.astro`)).join('\n');
const textesPro = read('../src/lib/questionnaireTextesPro.ts');
const debut = src.indexOf('function collectSectionRaw');
const fin = src.indexOf('function ', debut + 10);
const collect = src.slice(debut, fin);

// Sections posées par le SERVEUR (contrat d'abord, PACT10) AVANT la page qui les
// dessine. Une entrée = un identifiant de tâche, jamais « plus tard ». La tâche
// nommée RETIRE l'entrée : le test « encore en attente » ci-dessous rougit dès que
// la page porte toutes les colonnes, pour que l'exemption ne survive pas au code.
const SECTIONS_POSEES_AVANT_LA_PAGE: Readonly<Record<string, string>> = {
  // Vide : CQSTW1 a retiré l'exemption `pompage` (la page dessine toutes ses colonnes).
};

// Colonnes que le serveur sait écrire mais que la page ne DESSINE plus, nommées une à une
// avec la décision qui les retire (jamais une section entière).
const COLONNES_NON_DESSINEES: Readonly<Record<string, string>> = {
  'toiture.surface_toiture_m2': 'décision de Reda du 08/12/2026 (L5) — le toit se dessine au calepinage',
  'toiture.roof_age': 'décision de Reda du 08/12/2026 (L5) — aucun calcul ne lit l’âge du toit',
  'toiture.ownership': 'décision de Reda du 08/12/2026 soir (L5) — propriétaire ou locataire retiré du tout',
  // « La facture donne la quantité » : les cases d'équipements ne disent plus que l'heure (08/12/2026 soir).
  'equipements.equip_piscine_pompe_kw': 'décision de Reda du 08/12/2026 soir (L5) — la facture donne la quantité',
  'equipements.equip_ve_km_semaine': 'décision de Reda du 08/12/2026 soir (L5) — la facture donne la quantité',
  'equipements.equip_clim_pieces': 'décision de Reda du 08/12/2026 soir (L5) — la facture donne la quantité',
  'equipements.equip_chauffe_eau_creneau': 'décision de Reda du 08/12/2026 soir (L5) — la facture donne la quantité',
};

describe('questionnaire — parité colonnes_ecrites ↔ collectSectionRaw', () => {
  it('collectSectionRaw est bien localisé', () => {
    expect(debut).toBeGreaterThan(0);
    expect(collect.length).toBeGreaterThan(200);
  });

  it('chaque section en attente existe dans le contrat (aucune exemption périmée)', () => {
    for (const section of Object.keys(SECTIONS_POSEES_AVANT_LA_PAGE)) {
      expect(contrat.colonnes_ecrites[section], section).toBeDefined();
    }
  });

  for (const [section, colonnes] of Object.entries(contrat.colonnes_ecrites)) {
    if (SECTIONS_POSEES_AVANT_LA_PAGE[section] !== undefined) {
      it(`${section} est encore en attente de sa page (${SECTIONS_POSEES_AVANT_LA_PAGE[section]})`, () => {
        expect(colonnes.length).toBeGreaterThan(0);
        expect(colonnes.every((col) => collect.includes(col))).toBe(false);
      });
      continue;
    }
    for (const col of colonnes) {
      if (COLONNES_NON_DESSINEES[`${section}.${col}`] !== undefined) {
        it(`${section}.${col} n'est plus dessinée (${COLONNES_NON_DESSINEES[`${section}.${col}`]})`, () => {
          // L'exemption meurt avec la colonne : si le contrat la retire, ce test rougit.
          expect(colonnes).toContain(col);
          expect(src).not.toContain(`demande('${section}', '${col}')`);
        });
        continue;
      }
      it(`${section}.${col} a un contrôle sur la page`, () => {
        // Les équipements oui/non sont posés via la boucle EQUIPEMENT_KEYS.
        const viaBoucle = collect.includes('EQUIPEMENT_KEYS') && (EQUIPEMENT_KEYS as readonly string[]).includes(col);
        expect(collect.includes(col) || viaBoucle).toBe(true);
      });
    }
  }
});

// AGW408 — choix fermés du bloc pompage IDENTIQUES au contrat lead_pompage.json.
describe('questionnaire — pompage : choix fermés = contrat', () => {
  const lp = JSON.parse(
    read('../../../backend/django_core/apps/crm/contract_samples/lead_pompage.json'),
  ) as { colonnes: Array<{ nom: string; choix?: string[] }> };
  const choix = (nom: string) => lp.colonnes.find((c) => c.nom === nom)?.choix;

  it('source_eau / irrigation_methode / pompe_alim_actuelle', async () => {
    const lib = await import('../src/lib/questionnaire');
    expect([...lib.SOURCE_EAU_VALUES]).toEqual(choix('source_eau'));
    expect([...lib.IRRIGATION_METHODE_VALUES]).toEqual(choix('irrigation_methode'));
    expect([...lib.POMPE_ALIM_VALUES]).toEqual(choix('pompe_alim_actuelle'));
  });

  // L5 (W2-AGRI, 08/12/2026) — la garantie « step="any" » devient : aucun type="number" (la page ne
  // refuse ni ne corrige un nombre tapé), saisie `inputmode="decimal"`, tout <form> en novalidate ;
  // les 12 mois restent des boutons (cartes à choix multiple).
  it('parcours agricole : aucun type="number", inputmode decimal, novalidate, 12 mois en cartes', () => {
    const agri = read('../src/components/questionnaire/ParcoursAgricole.astro');
    const saisie = read('../src/components/questionnaire/SaisieMontant.astro');
    expect(agri).toContain('data-champ="mois_irrigation"');
    expect(agri).toContain('MOIS_IRRIGATION_VALUES.map((m)');
    expect(agri).toContain('<SaisieMontant');
    for (const f of [agri, saisie]) {
      expect(f).not.toMatch(/<input\b[^>]*type="number"/);
      expect(f).not.toMatch(/<input\b[^>]*\bstep=/);
    }
    expect(saisie).toContain('type="text" inputmode="decimal"');
    for (const form of src.match(/<form\b[^>]*>/g) ?? []) expect(form).toMatch(/novalidate/i);
  });
});

// CIW406 — sections PRO (contrat CIQ400 `exemple_pro` + `segment_pro`) : chaque
// colonne ÉCRITE par une section pro a un contrôle, et seulement elle.
describe('questionnaire pro — parité exemple_pro ↔ collectSectionRaw', () => {
  const pro = JSON.parse(
    read('../../../backend/django_core/apps/crm/contract_samples/questionnaire_lead.json'),
  ) as {
    exemple_pro: { sections: string[]; champs: Record<string, string[]> };
    segment_pro: { sections_pro: string[]; refusees_400: string[] };
  };
  const SECTIONS_PRO_ECRITES = ['reseau', 'activite', 'site', 'societe'] as const;

  for (const section of SECTIONS_PRO_ECRITES) {
    const colonnes = pro.exemple_pro.champs[section];
    it(`${section} : le contrat liste des colonnes`, () => {
      expect(colonnes.length).toBeGreaterThan(0);
    });
    for (const col of colonnes) {
      it(`${section}.${col} a un contrôle sur la page`, () => {
        expect(collect.includes(col)).toBe(true);
      });
    }
    it(`${section} : les écrans pro ne posent QUE des colonnes du contrat, et toutes`, async () => {
      // L5 (W2-PRO) : un écran par question ; seuls les écrans dont la colonne est SERVIE
      // (`champDemande`) sont rendus — le gate est `ecransPro`, plus un `demande()` par bloc.
      const { ECRANS_PRO, ecransPro } = await import('../src/lib/questionnaireParcoursPro');
      const posees = ECRANS_PRO.flatMap((e) => e.parts.filter((p) => p.section === section).flatMap((p) => p.champs));
      expect(posees.length).toBeGreaterThan(0);
      expect(new Set(posees)).toEqual(new Set(colonnes));
      const servis = ecransPro(pro.exemple_pro.sections as never, pro.exemple_pro.champs as never)
        .flatMap((e) => e.parts.filter((p) => p.section === section).flatMap((p) => p.champs ?? []));
      expect(new Set(servis)).toEqual(new Set(colonnes));
      // Une colonne non servie n'est jamais dessinée.
      expect(ecransPro(pro.exemple_pro.sections as never, { ...pro.exemple_pro.champs, [section]: [] } as never)
        .some((e) => e.parts.some((p) => p.section === section))).toBe(false);
    });
  }

  it('fondateur 26/10/2026 : kVA jamais « facultatif » (photo de facture acceptée), GPS expliqué au pro', async () => {
    const { TEXTES_PRO, KVA_PHOTO } = await import('../src/lib/questionnaireTextesPro');
    const debut = balisagePro.indexOf("{e.id === 'kva' && (");
    const blocKva = balisagePro.slice(debut, balisagePro.indexOf('\n    )}', debut));
    expect(debut).toBeGreaterThan(-1);
    expect(blocKva).not.toContain('facultatif');
    expect(blocKva).toContain('{KVA_PHOTO.fr}');
    expect(KVA_PHOTO.fr).toContain('une photo de votre facture nous suffit');
    for (const t of Object.values(TEXTES_PRO.kva)) expect(t.fr.toLowerCase()).not.toContain('facultatif');
    expect(TEXTES_PRO.position.pourquoi.fr).toContain('votre position permet un calcul heure par heure de la production');
  });

  // Tour 1 (08/12/2026, relecteur C, corrections-T1.md « Lane PRO » points 1-2) : REMPLACE l'épingle
  // du fondateur du 26/10 « les kWh mois par mois d'abord, un seul mois en repli » — 33 écrans pour un
  // hôtel ; le montant passe d'abord (comme le particulier, jamais en moyenne tension), puis les kWh :
  // un mois suffit, les douze mois restent posables derrière « J'ai mes factures de l'année ».
  // Raccourci du 08/12 soir (fondateur) : montant et kWh sur UN écran « Votre consommation » — le
  // montant d'abord (hors moyenne tension connue à l'ouverture), dessous les kWh « si vous l'avez ».
  it('tour 1 puis 08/12 soir : le montant d’abord (hors MT), les kWh dessous — un mois suffit, l’année derrière un bouton', async () => {
    const { ECRANS_PRO, montantPose } = await import('../src/lib/questionnaireParcoursPro');
    const { TEXTES_PRO, QUESTIONS_PRO, RELEVE_ANNEE } = await import('../src/lib/questionnaireTextesPro');
    const rang = (id: string) => ECRANS_PRO.findIndex((e) => e.id === id);
    expect(rang('conso')).toBe(0);
    expect(ECRANS_PRO[0].parts[0].champs).toEqual(['facture_hiver', 'conso_mensuelle_kwh', 'releve_conso']);
    expect(montantPose({ tension_raccordement: 'mt' })).toBe(false); // moyenne tension connue à l'ouverture : pas de montant (C-10)
    expect(rang('facture_pro')).toBe(-1);
    expect(rang('releve')).toBe(-1);
    expect(rang('conso_un_mois')).toBe(-1);
    expect(QUESTIONS_PRO.kwh_ou.aide?.fr).toContain('Un seul mois suffit');
    expect(TEXTES_PRO.conso_mt.pourquoi.fr).toContain('Un seul mois suffit');
    expect(`${TEXTES_PRO.conso_mt.surtitre.fr} ${TEXTES_PRO.conso_mt.titre.fr} ${QUESTIONS_PRO.kwh_ou.titre.fr}`.toLowerCase()).not.toContain('facultatif');
    expect(RELEVE_ANNEE.fr).toBe("J'ai mes factures de l'année");
    const debut = balisagePro.indexOf("{e.id === 'conso' && (");
    const blocConso = balisagePro.slice(debut, balisagePro.indexOf('\n    )}', debut));
    expect(blocConso).toContain('<ProReleve mode="kwh"');
    expect(blocConso).toContain('{RELEVE_ANNEE.fr}');
  });

  it('les sections pro du contrat sont TOUTES des sections connues de la page', async () => {
    const lib = await import('../src/lib/questionnaire');
    for (const s of pro.segment_pro.sections_pro) {
      expect((lib.QUESTIONNAIRE_SECTIONS as readonly string[]).includes(s), s).toBe(true);
    }
  });

  it('aucune question résidentielle dans les blocs pro (maison, foyer, équipements domestiques)', () => {
    // L5 (W2-PRO) : le parcours pro = son balisage + ses textes (questionnaireTextesPro.ts).
    const blocPro = `${balisagePro}\n${textesPro}`;
    expect(blocPro.length).toBeGreaterThan(1000);
    for (const interdit of [
      'à la maison', 'at home', 'foyer', 'household', 'equip_', 'occupation_jour', 'Chauffe-eau électrique',
      'Véhicule électrique', 'Passez-vous',
    ]) {
      expect(blocPro.includes(interdit), interdit).toBe(false);
    }
  });

  it('Q21 : budget, délai, décideur, concurrents ne sont JAMAIS demandés par écrit', () => {
    for (const interdit of ['budget', 'delai', 'décideur', 'decideur', 'concurrent', 'devis_concurrents']) {
      expect(collect.toLowerCase().includes(interdit), interdit).toBe(false);
    }
  });

  it('les libellés pro existent en FR, EN et AR (textes, cartes, saisies, récapitulatif)', async () => {
    // L5 (W2-PRO) : les libellés sont des DONNÉES (questionnaireTextesPro.ts) ; chaque <label>
    // du balisage pro porte data-i18n / data-en / data-ar.
    const t = await import('../src/lib/questionnaireTextesPro');
    const triples = [
      ...Object.values(t.TEXTES_PRO).flatMap((x) => [x.surtitre, x.titre, x.pourquoi]),
      ...Object.values(t.OPTIONS_PRO).flatMap((os) => os.flatMap((o) => [o.l, ...(o.sous ? [o.sous] : [])])),
      ...Object.values(t.CHAMPS_PRO), ...Object.values(t.RECAP_PRO), ...Object.values(t.RECAP_CATEGORIE),
      ...Object.values(t.PHOTO_CARTES_PRO).flatMap((x) => [x.titre, x.sous]),
    ];
    expect(triples.length).toBeGreaterThan(150);
    for (const l of triples) expect(l.fr && l.en && l.ar, l.fr).toBeTruthy();
    const labels = balisagePro.match(/<label [^>]*for=/g) ?? [];
    const labelsI18n = balisagePro.match(/<label [^>]*for=[^>]*data-i18n data-en=[^>]*data-ar=/g) ?? [];
    expect(labels.length).toBeGreaterThan(1);
    expect(labelsI18n.length).toBe(labels.length);
  });
});

// CQSTW7 — zéro jargon sans aide : kVA, option tarifaire, cos φ, BT/MT disent où les lire.
describe('questionnaire pro — aides « où le lire sur votre facture » (CQSTW7)', () => {
  it('kva : aide FR/EN/AR sous le titre de son écran', async () => {
    // L5 (W2-PRO) : l'aide est la phrase sous le titre de SON écran (EnTeteQuestion → `q-why`).
    const { TEXTES_PRO } = await import('../src/lib/questionnaireTextesPro');
    const { AIDES_FACTURE } = await import('../src/lib/questionnaireChamps');
    expect(TEXTES_PRO.kva.pourquoi).toBe(AIDES_FACTURE.kva);
    expect(src).toContain('<p class="q-why" data-i18n data-en={texte.pourquoi.en} data-ar={texte.pourquoi.ar}>{texte.pourquoi.fr}</p>');
  });
  // Tour 1 : tension, option tarifaire et cos φ sont des questions DANS un écran (contrat, visite) :
  // l'aide est sous LEUR libellé (QUESTIONS_PRO.<clé>.aide), rendue par le balisage pro.
  for (const cle of ['tension', 'option_bt', 'cos_phi'] as const) {
    it(`${cle} : aide FR/EN/AR sous le libellé`, async () => {
      const { QUESTIONS_PRO } = await import('../src/lib/questionnaireTextesPro');
      const { AIDES_FACTURE } = await import('../src/lib/questionnaireChamps');
      expect(QUESTIONS_PRO[cle].aide).toBe(AIDES_FACTURE[cle]);
      expect(balisagePro).toContain(`QUESTIONS_PRO.${cle}.aide`);
    });
  }
  it('les aides disent « où le lire » dans les trois langues', async () => {
    const { AIDES_FACTURE } = await import('../src/lib/questionnaireChamps');
    for (const a of [AIDES_FACTURE.tension, AIDES_FACTURE.option_bt, AIDES_FACTURE.kva, AIDES_FACTURE.cos_phi]) {
      expect(a.fr).toMatch(/Où le lire|Où le trouver/);
      expect(a.en).toContain('Where to read');
      expect(a.ar.length).toBeGreaterThan(20);
    }
    expect(AIDES_FACTURE.kva.fr).not.toContain('Facultatif');
  });
  it('chaque AIDES_FACTURE.<clé> lue par la page existe en FR/EN/AR (sinon la page pro plante au rendu)', async () => {
    const { AIDES_FACTURE } = await import('../src/lib/questionnaireChamps');
    const cles = new Set([...textesPro.matchAll(/AIDES_FACTURE\.(\w+)/g)].map((m) => m[1]));
    expect(cles.size).toBeGreaterThan(4);
    for (const cle of cles) {
      const aide = (AIDES_FACTURE as Record<string, { fr: string; en: string; ar: string } | undefined>)[cle];
      expect(aide, cle).toBeDefined();
      expect(aide!.fr && aide!.en && aide!.ar, cle).toBeTruthy();
    }
  });
  it('cos φ et option tarifaire sont marqués facultatifs', async () => {
    // Tour 1 : l'option tarifaire porte « (facultatif) » dans son libellé ; le cos φ est sur le
    // dernier écran, tout entier « Facultatif ».
    const { QUESTIONS_PRO, TEXTES_PRO } = await import('../src/lib/questionnaireTextesPro');
    const { ECRANS_PRO } = await import('../src/lib/questionnaireParcoursPro');
    expect(QUESTIONS_PRO.option_bt.titre.fr).toContain('(facultatif)');
    expect(QUESTIONS_PRO.option_bt.titre.en).toContain('(optional)');
    expect(TEXTES_PRO.visite.surtitre.fr).toBe('Facultatif');
    expect(TEXTES_PRO.visite.surtitre.en).toBe('Optional');
    const visite = ECRANS_PRO.find((e) => e.id === 'visite');
    expect(visite?.facultatif).toBe('visite');
    expect(visite?.parts.some((p) => p.champs.includes('cos_phi'))).toBe(true);
  });
});
