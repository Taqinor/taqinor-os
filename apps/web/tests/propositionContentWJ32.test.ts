// WJ32 — Complétude du contenu de la proposition : logique PURE (aucun DOM).
// Contrat central : chaque bloc dégrade proprement (null / tableau vide)
// quand sa donnée backend est absente — jamais un chiffre inventé.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ETAPES_AGRICOLES } from '../src/lib/propositionAgricole';
import {
  proposalVariants,
  proposalGammes,
  gammeEcartLabel,
  gammeComparatif,
  nextSteps,
  proposalAssumptions,
  monitoringPoints,
  objectionFaq,
  SAVINGS_HORIZON_YEARS,
  type ProposalResponse,
  type ProposalGammes,
} from '../src/lib/proposition';

function makeProposal(over: Partial<ProposalResponse> = {}): ProposalResponse {
  const base: ProposalResponse = {
    reference: 'DEV-2026-042',
    date: '22/06/2026',
    client_name: 'Reda Kasri',
    statut: 'envoye',
    quote: {
      ref: 'DEV-2026-042',
      date: '22/06/2026',
      client_name: 'Reda Kasri',
      inst_type: 'residentiel',
      puissance_kwc: 6.48,
      nb_panneaux: 9,
      watt_par_panneau: 720,
      prod_kwh: 10000,
      eco_s_ann: 12000,
      eco_a_ann: 15000,
      recommended: 'avec_batterie',
      totaux_sans: { ht_brut: 50000, remise: 0, ht_net: 50000, tva: 10000, ttc: 60000 },
      totaux_avec: { ht_brut: 80000, remise: 0, ht_net: 80000, tva: 16000, ttc: 96000 },
      nb_options: 2,
    },
    roof_image_url: null,
    option_totals: { sans_batterie: 60000, avec_batterie: 96000, display_total: 96000, nb_options: 2 },
    accepted: false,
  };
  return { ...base, ...over, quote: { ...base.quote, ...(over.quote ?? {}) } };
}

// QJR634 — un ancien payload publié peut encore porter `financing` : la page
// ne doit JAMAIS en tirer de ligne de crédit ni de taux.
const LEGACY_FINANCING = {
  indicatif: true,
  cash: { montant_ttc: 96000, label: 'Paiement comptant (TTC)' },
  credit: {
    mensualite: 1450,
    duree_mois: 84,
    taux_annuel_pct: 6.5,
    programme_nom: 'tatwir',
    programme_label: 'Tatwir Croissance Verte',
  },
};

describe('WJ32 — proposalVariants (strip « autres tailles »)', () => {
  it('tableau backend présent → renvoyé tel quel', () => {
    const variants = [{ id: 2, reference: 'DEV-2026-043', version: 2, note: '', total_ttc: 110000 }];
    expect(proposalVariants({ variants })).toEqual(variants);
  });

  it('absent/non-tableau → tableau vide (devis isolé, jamais de crash)', () => {
    expect(proposalVariants({ variants: undefined })).toEqual([]);
    // @ts-expect-error
    expect(proposalVariants({ variants: 'x' })).toEqual([]);
  });
});

// ── GAMMES (fondateur 2026-08-18) — offre à DEUX GAMMES, envoi à la carte.
const GAMMES_LES_DEUX: ProposalGammes = {
  envoi: 'les_deux',
  courante: { nom: 'Essentielle', recommandee: true, reference: 'DEV-2026-042', total_ttc: 96000 },
  soeur: {
    nom: 'Premium',
    recommandee: false,
    reference: 'DEV-2026-043',
    total_ttc: 104500,
    proposition_path: '/proposition/reda-kasri/tok-soeur',
    ecart_ttc: 8500,
  },
  comparatif: [
    { designation: 'Panneau 550W', quantite: 10, quantite_soeur: 14 },
    { designation: 'Batterie 5 kWh', quantite_soeur: 1 },
  ],
};

describe('GAMMES — proposalGammes (bloc de choix de gamme)', () => {
  it('mode « les_deux » complet → renvoyé tel quel', () => {
    expect(proposalGammes({ gammes: GAMMES_LES_DEUX })).toEqual(GAMMES_LES_DEUX);
  });

  it('absent (mode d’envoi « seule ») → null : rien de l’autre gamme', () => {
    expect(proposalGammes({ gammes: undefined })).toBeNull();
    expect(proposalGammes({ gammes: null })).toBeNull();
  });

  it('bloc incomplet (sans lien de la sœur) → null, jamais de carte morte', () => {
    const casse = {
      ...GAMMES_LES_DEUX,
      soeur: { ...GAMMES_LES_DEUX.soeur, proposition_path: '' },
    };
    expect(proposalGammes({ gammes: casse })).toBeNull();
  });

  it('mode inattendu → null (seul « les_deux » ouvre le choix)', () => {
    // @ts-expect-error — entrée volontairement hors-contrat
    expect(proposalGammes({ gammes: { ...GAMMES_LES_DEUX, envoi: 'seule' } })).toBeNull();
  });
});

describe('GAMMES — gammeEcartLabel (écart en MAD ABSOLUS, jamais un %)', () => {
  it('sœur plus chère → « + 8 500 MAD »', () => {
    expect(gammeEcartLabel(8500)).toBe('+ 8 500 MAD');
  });

  it('sœur moins chère → « − 8 500 MAD » (tiret cadratin, jamais un mot dénigrant)', () => {
    expect(gammeEcartLabel(-8500)).toBe('− 8 500 MAD');
  });

  it('écart nul/inconnu → null (rien n’est affiché, jamais un « 0 »)', () => {
    expect(gammeEcartLabel(0)).toBeNull();
    expect(gammeEcartLabel(null)).toBeNull();
    expect(gammeEcartLabel(undefined)).toBeNull();
  });
});

describe('GAMMES — gammeComparatif (lignes qui diffèrent)', () => {
  it('renvoie les lignes du backend, valeur absente laissée absente', () => {
    const rows = gammeComparatif(GAMMES_LES_DEUX);
    expect(rows.map((r) => r.designation)).toEqual(['Panneau 550W', 'Batterie 5 kWh']);
    expect(rows[1].quantite).toBeUndefined();
    expect(rows[1].quantite_soeur).toBe(1);
  });

  it('aucun bloc gammes → tableau vide', () => {
    expect(gammeComparatif(null)).toEqual([]);
  });
});

describe('WJ32 — nextSteps (« Et après ? »)', () => {
  it('toujours 4 étapes, dans l’ordre signature → mise en service', () => {
    const steps = nextSteps();
    expect(steps.map((s) => s.id)).toEqual(['signature', 'visite', 'installation', 'mise-en-service']);
    for (const s of steps) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.titleAr.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
    }
  });

  it('délais annoncés comme indicatifs (jamais un engagement daté ferme)', () => {
    const visite = nextSteps().find((s) => s.id === 'visite')!;
    expect(visite.body).toMatch(/indicatif/i);
  });

  // Fondateur 03/12/2026 — drapeau des nouveaux rendus `quote.visite_avant_signature`.
  it('drapeau posé : la visite gratuite d’abord, puis la signature ; pose et mise en service inchangées', () => {
    const base = nextSteps();
    for (const mode of ['residentiel', 'commercial', 'industriel', null, undefined]) {
      const steps = nextSteps(mode, null, true);
      expect(steps.map((s) => s.id)).toEqual(['visite', 'signature', 'installation', 'mise-en-service']);
      const [visite, signature] = steps;
      expect([visite.title, visite.titleEn, visite.titleAr]).toEqual(['Visite technique', 'Technical visit', 'الزيارة التقنية']);
      expect(visite.body).toMatch(/gratuitement et sans engagement/);
      expect(visite.body).toMatch(/délai indicatif/);
      expect(visite.bodyEn).toMatch(/free and with no commitment/);
      expect(visite.bodyAr).toMatch(/مجاناً ودون التزام/);
      expect(signature.body).toMatch(/une fois que la visite a confirmé le devis/);
      expect(signature.bodyEn).toMatch(/once the visit has confirmed the quote/);
      expect(signature.bodyAr.length).toBeGreaterThan(0);
      expect(steps.slice(2)).toEqual(base.slice(2));
    }
  });

  it('drapeau absent : la frise d’hier au bit près ; l’agricole garde ses étapes servies', () => {
    expect(nextSteps(null, null, false)).toEqual(nextSteps());
    expect(nextSteps('residentiel', undefined)).toEqual(nextSteps());
    expect(nextSteps('agricole', null, true)).toEqual(nextSteps('agricole', null));
  });
});

describe('AGQ33 — nextSteps(agricole) : frise sans délai chiffré (D-AGQ-11)', () => {
  const contrat = JSON.parse(readFileSync(new URL('../src/contract_samples/proposal_data.json', import.meta.url), 'utf8'));
  const servies = contrat.exemple_agricole.synthese_agricole.etapes_suivantes as Array<{ cle: string; textes: { fr: string; en: string; ar: string } }>;
  const DELAI = /\d+\s*(h\b|j\b|jours?|days?|heures?|hours?|semaines?|weeks?)/i;

  it('5 étapes aux clés du contrat (AGQ30), trois voix, aucun jour ni heure promis', () => {
    const steps = nextSteps('agricole', servies);
    expect(steps.map((s) => s.id)).toEqual(['visite_point_eau', 'accord_fda', 'commande', 'pose', 'mise_en_service']);
    for (const s of steps) {
      for (const t of [s.title, s.body, s.titleEn, s.bodyEn, s.titleAr, s.bodyAr]) {
        expect(t.length).toBeGreaterThan(0);
        expect(t).not.toMatch(DELAI);
      }
    }
    expect(steps[0].title).toBe("Visite du point d'eau");
    expect(steps[0].body).toBe('niveau, débit du forage et HMT relevés sur place.');
  });

  it('textes locaux IDENTIQUES aux étapes servies (parité PDF ↔ page) ; sans payload, même frise', () => {
    expect(ETAPES_AGRICOLES.map((e) => ({ cle: e.cle, textes: e.textes }))).toEqual(servies);
    expect(nextSteps('agricole', null)).toEqual(nextSteps('agricole', servies));
    expect(nextSteps('agricole', [])).toEqual(nextSteps('agricole', servies));
  });

  it('les trois autres modes gardent la frise WJ32 au bit près', () => {
    const base = nextSteps();
    expect(base.map((s) => s.id)).toEqual(['signature', 'visite', 'installation', 'mise-en-service']);
    for (const mode of ['residentiel', 'commercial', 'industriel', null, undefined]) {
      expect(nextSteps(mode)).toEqual(base);
    }
  });
});

describe('AGQ33 — objectionFaq(agricole) : les objections du fermier (C-AGQ-031)', () => {
  it('5 objections, ids uniques, question + réponse en trois voix, aucun chiffre promis', () => {
    const faq = objectionFaq('agricole');
    expect(faq.map((f) => f.id)).toEqual(['puits-sec', 'nuages', 'vol', 'entretien-pompage', 'delai-fda']);
    for (const item of faq) {
      for (const t of [item.question, item.questionEn, item.questionAr, item.answer, item.answerEn, item.answerAr]) {
        expect(t.length).toBeGreaterThan(0);
        expect(t).not.toMatch(/\d/);
      }
    }
    expect(objectionFaq('agricole').find((f) => f.id === 'delai-fda')!.answer).toMatch(/avant toute commande/);
  });

  it('les autres modes sont inchangés (résidentiel = défaut ; C&I garde CIW304)', () => {
    expect(objectionFaq('residentiel')).toEqual(objectionFaq());
    expect(objectionFaq('agricole')).not.toEqual(objectionFaq());
  });
});

describe('WJ32 — proposalAssumptions (« Nos hypothèses », jamais de valeur inventée)', () => {
  it('toujours au moins tarif + horizon (constantes du module, jamais absentes)', () => {
    const p = makeProposal({ quote: { inst_type: undefined } });
    const items = proposalAssumptions(p);
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.some((i) => i.value.includes('82-21'))).toBe(true);
    expect(items.some((i) => i.value.includes(String(SAVINGS_HORIZON_YEARS)))).toBe(true);
  });

  it('inst_type présent → hypothèse de type ajoutée', () => {
    const p = makeProposal({ quote: { inst_type: 'agricole' } });
    const items = proposalAssumptions(p);
    expect(items.some((i) => i.label === 'Type d\'installation')).toBe(true);
  });

  it('QJR634 — un `financing` hérité du payload ne produit aucune ligne de crédit ni de taux', () => {
    const p = makeProposal({ financing: LEGACY_FINANCING } as unknown as Partial<ProposalResponse>);
    const items = proposalAssumptions(p);
    expect(items.some((i) => i.label.includes('financement'))).toBe(false);
    expect(JSON.stringify(items)).not.toContain('Tatwir');
    expect(JSON.stringify(items)).not.toMatch(/taux|rate|معدل/);
  });

  it('financement absent → pas d’hypothèse de programme fabriquée', () => {
    const p = makeProposal();
    const items = proposalAssumptions(p);
    expect(items.some((i) => i.label.includes('financement'))).toBe(false);
  });
});

describe('WJ32 — monitoringPoints (accompagnement post-installation)', () => {
  it('toujours au moins 2 points, contenu factuel (pas de dépendance backend)', () => {
    const points = monitoringPoints();
    expect(points.length).toBeGreaterThanOrEqual(2);
    for (const pt of points) {
      expect(pt.label.length).toBeGreaterThan(0);
      expect(pt.labelAr.length).toBeGreaterThan(0);
    }
  });
});

describe('WJ32 — objectionFaq (4–5 objections)', () => {
  it('entre 4 et 5 items, chacun avec question + réponse FR et AR', () => {
    const faq = objectionFaq();
    expect(faq.length).toBeGreaterThanOrEqual(4);
    expect(faq.length).toBeLessThanOrEqual(5);
    for (const item of faq) {
      expect(item.question.length).toBeGreaterThan(0);
      expect(item.questionAr.length).toBeGreaterThan(0);
      expect(item.answer.length).toBeGreaterThan(0);
      expect(item.answerAr.length).toBeGreaterThan(0);
    }
  });

  it('ids uniques (utilisables comme clé d’accordéon)', () => {
    const ids = objectionFaq().map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // La réponse « déménagement » est lue À CÔTÉ de la fiche technique
  // structure-fixation, atteignable depuis la même page : celle-ci dit que sur
  // toiture inclinée les fixations traversent la couverture et sont étanchées
  // point par point. Promettre une pose lestée démontable à TOUS contredisait
  // la fiche du même devis — la réponse distingue donc les deux toitures.
  it('« déménagement » distingue toiture-terrasse et toiture inclinée (FR/EN/AR)', () => {
    const item = objectionFaq().find((f) => f.id === 'demenagement')!;
    expect(item.answer).toContain('toiture-terrasse');
    expect(item.answer).toContain('toiture inclinée');
    expect(item.answerEn.toLowerCase()).toContain('flat roof');
    expect(item.answerEn.toLowerCase()).toContain('pitched roof');
    expect(item.answerAr).toContain('المستوي');
    expect(item.answerAr).toContain('المائل');
  });
});
