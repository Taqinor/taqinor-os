// WJ114 — Proposition : premier écran « décider en 10 secondes » + note
// personnelle du vendeur. Recherche Storydoc (1,3 M sessions) : 31 % de
// rebond en 10 s ; 82 % de ceux qui atteignent la section 4 vont au bout ;
// le prix est la section la plus regardée ; la personnalisation complète
// relève l'engagement de +47 %.
//
// Deux volets, même convention que le reste de ce dossier :
//  (1) `sellerNote` est une fonction PURE (lib/proposition.ts) testée
//      directement — lecture défensive, dégrade à `null` si le backend ne
//      fournit encore rien (aucune intégration ERP livrée aujourd'hui).
//  (2) le bloc « au-dessus du pli » de la page Astro est vérifié par lecture
//      SOURCE en texte (même convention que propositionNeverBlankWJ81.test.ts :
//      un montage DOM complet d'un fichier .astro n'est pas praticable ici) —
//      on confirme que les 4 chiffres CANONIQUES + le nom + le CTA sont bien
//      dans le bloc mobile-first, et que la note vendeur est conditionnée à
//      `seller` (donc absente sans donnée backend).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { sellerNote, type ProposalResponse } from '../src/lib/proposition';
import { lirePageProposition } from './astroBlocsHelper';

vi.mock('cloudflare:workers', () => ({ env: {} }));

import Page from '../src/pages/proposition/[...token].astro';
import VisiteTechnique from '../src/components/proposition/VisiteTechnique.astro';

const root = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const read = (rel: string) => readFileSync(root(rel), 'utf-8');
const PROPOSITION = lirePageProposition();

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

describe('WJ114 — sellerNote (lecture défensive, backend pas encore livré)', () => {
  it('absent → null (rien à rendre, jamais un placeholder)', () => {
    expect(sellerNote(makeProposal())).toBeNull();
    expect(sellerNote(makeProposal({ seller: null }))).toBeNull();
    expect(sellerNote(makeProposal({ seller: {} }))).toBeNull();
  });

  it('note + nom + photo fournis → renvoyés tels quels', () => {
    const p = makeProposal({
      seller: { note: 'Ravi de vous accompagner sur ce projet !', name: 'Yassine El Amrani', photo_url: 'https://cdn.taqinor.ma/team/yassine.jpg' },
    });
    expect(sellerNote(p)).toEqual({
      note: 'Ravi de vous accompagner sur ce projet !',
      name: 'Yassine El Amrani',
      photoUrl: 'https://cdn.taqinor.ma/team/yassine.jpg',
    });
  });

  it('un seul champ fourni (ex. juste un nom) → toujours renvoyé, jamais rejeté', () => {
    expect(sellerNote(makeProposal({ seller: { name: 'Sami' } }))).toEqual({
      note: null,
      name: 'Sami',
      photoUrl: null,
    });
  });

  it('chaînes vides/espaces → traitées comme absentes (jamais une bulle vide)', () => {
    expect(sellerNote(makeProposal({ seller: { note: '   ', name: '', photo_url: undefined } }))).toBeNull();
  });

  it('ne fabrique jamais un champ non fourni', () => {
    const result = sellerNote(makeProposal({ seller: { note: 'Bonjour !' } }));
    expect(result?.name).toBeNull();
    expect(result?.photoUrl).toBeNull();
  });
});

describe('WJ114 — bloc « décider en 10 secondes » (au-dessus du pli, mobile-first)', () => {
  const heroSection = PROPOSITION.slice(
    PROPOSITION.indexOf('id="prop-fold-figures"') - 800,
    PROPOSITION.indexOf('<dl class="cine-in cine-in-3 mt-7'),
  );

  it('le bloc figures existe et précède la grille référence/date existante', () => {
    expect(PROPOSITION.indexOf('id="prop-fold-figures"')).toBeGreaterThan(0);
    expect(PROPOSITION.indexOf('id="prop-fold-figures"')).toBeLessThan(
      PROPOSITION.indexOf('<dl class="cine-in cine-in-3 mt-7'),
    );
  });

  // PV81 — le bloc portait QUATRE chiffres (kWc, production, TTC, économie).
  // Au-dessus du pli, quatre valeurs d'importance égale ne se retiennent pas :
  // il n'en garde plus que DEUX — ce que ça coûte, ce que ça rapporte. La
  // puissance et la production n'ont pas disparu de la page, elles sont
  // remontées à leur chapitre (« Votre installation » / « Votre production »),
  // en pleine taille. L'esprit du test est inchangé : ces chiffres restent
  // CANONIQUES (jamais recalculés ici).
  it('affiche les DEUX chiffres CANONIQUES qui décident (TTC, économie/payback) — jamais recalculés', () => {
    expect(heroSection).toContain('formatMAD(heroTtc)');
    expect(heroSection).toContain('ecoHero ? formatMAD(ecoHero) : paybackHero');
    // Le cadrage mensuel réutilise savingsHeadline, jamais une division locale.
    expect(heroSection).toContain('headline.monthly');
  });

  // PREVIEW v2 — RECALIBRÉ sur la décision fondateur (Reda, 2026-09-16) :
  // « I don't have any rule, I just want to be the best and for Morocco. »
  // kWc et kWh REVIENNENT dans le pli — en LÉGENDE, sous les deux cartes, pas
  // en cartes concurrentes : la décision doit être complète à l'écran 1.
  it('kWc et kWh sont une LÉGENDE du pli, jamais une troisième carte', () => {
    // Les commentaires du bloc citent « kWc »/« kWh » : la garde doit lire le
    // RENDU, pas la documentation.
    const rendu = heroSection
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ');
    // Les deux CARTES (#prop-fold-figures) ne portent toujours que le prix et
    // l'économie ; la légende (#prop-fold-specs) porte taille et production.
    const cartes = rendu.slice(rendu.indexOf('id="prop-fold-figures"'), rendu.indexOf('id="prop-fold-specs"'));
    expect(cartes.length).toBeGreaterThan(0);
    expect(cartes).not.toContain('formatNumber(heroKwc, 2)');
    expect(cartes).not.toContain('kWc');
    expect(cartes).not.toContain('kWh');
    // Et la légende ne fait que RÉAFFICHER des variables déjà calculées.
    const specs = rendu.slice(rendu.indexOf('id="prop-fold-specs"'), rendu.indexOf('id="prop-fold-cta"'));
    expect(specs).toContain('formatNumber(heroKwc, 2)');
    expect(specs).toContain('formatNumber(prodKwh)');
    expect(PROPOSITION).toContain('id="installation"');
    expect(PROPOSITION).toContain('id="production"');
    // Les deux valeurs restent RENDUES ailleurs sur la page.
    // L-DEUXOPT (25/08) — le héro affiche `heroKwc` (= `puissance` hors
    // divergence des deux options, le kWc de l'option recommandée sinon) :
    // le verrou suit la nouvelle vérité du source, l'intention est identique.
    expect(PROPOSITION).toContain('formatNumber(heroKwc, 2)');
    expect(PROPOSITION).toContain('formatNumber(prodKwh)');
  });

  it('heroTtc réutilise le MÊME calcul que le CTA collant (optionTtc + hasRealPrice), jamais un nouveau calcul', () => {
    expect(PROPOSITION).toContain("const heroTtc = ok && heroHasRealPrice ? optionTtc(data!, reco ?? 'sans_batterie') : null;");
  });

  it('le nom du client est déjà affiché juste au-dessus (h1 "Bonjour {clientName}") — dans le même écran que le bloc figures', () => {
    const heroBlock = PROPOSITION.slice(PROPOSITION.indexOf('Bonjour ${clientName}'), PROPOSITION.indexOf('id="prop-fold-figures"'));
    expect(heroBlock.length).toBeGreaterThan(0);
    expect(heroBlock).toContain('clientName');
  });

  it('UN CTA principal (#prop-fold-cta), pointant vers la signature si un prix réel existe, sinon le conseiller', () => {
    const ctaSection = PROPOSITION.slice(
      PROPOSITION.indexOf('id="prop-fold-figures"'),
      PROPOSITION.indexOf('id="prop-seller-note"'),
    );
    const ctaMatches = ctaSection.match(/id="prop-fold-cta"/g) ?? [];
    // Deux branches JSX (heroHasRealPrice ? … : …) portent le même id — un seul est rendu à l'exécution.
    expect(ctaMatches.length).toBe(2);
    expect(ctaSection).toContain('href="#signer"');
    expect(ctaSection).toContain('href={waLink}');
  });
});

describe('WJ114 — note personnelle du vendeur (dégrade à rien si absente)', () => {
  it('le bloc est conditionné à `seller` (rendu uniquement quand sellerNote() a renvoyé quelque chose)', () => {
    const sellerSection = PROPOSITION.slice(
      PROPOSITION.indexOf('note personnelle du vendeur : dégrade'),
      PROPOSITION.indexOf('<dl class="cine-in cine-in-3 mt-7'),
    );
    expect(sellerSection).toContain('{seller ? (');
    expect(sellerSection).toContain('id="prop-seller-note"');
    expect(sellerSection).toContain(') : null}');
  });

  it('const seller est calculé via sellerNote(data!) — jamais une note fabriquée', () => {
    expect(PROPOSITION).toContain('const seller = ok ? sellerNote(data!) : null;');
  });

  it('le rendu affiche note, nom et photo indépendamment (chacun optionnel dans le JSX)', () => {
    const sellerSection = PROPOSITION.slice(
      PROPOSITION.indexOf('id="prop-seller-note"'),
      PROPOSITION.indexOf('<dl class="cine-in cine-in-3 mt-7'),
    );
    expect(sellerSection).toContain('seller.photoUrl ?');
    expect(sellerSection).toContain('seller.note ?');
    expect(sellerSection).toContain('seller.name ?');
  });
});

// CADV136 — « visite d'abord, signature après » : le bloc « Visite technique gratuite »
// remplace `#sign-form` quand le serveur ferme la signature ; clé absente = page d'avant.
const contrat = JSON.parse(read('../src/contract_samples/proposal_data.json'));
const VISITE = contrat.ajout_cadv127_visite_client;
const JETON = 'Zx8kq2Lm9Pq4Rt6Vw1Yb3Nc5Df7Gh0Jk';
const sansScripts = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/gi, '');

async function rendrePage(payload: unknown): Promise<string> {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), {
    status: 200, headers: { 'content-type': 'application/json' },
  })));
  const container = await AstroContainer.create({ astroConfig: { site: 'https://taqinor.ma' } } as never);
  return sansScripts(await container.renderToString(Page, {
    params: { token: JETON },
    request: new Request(`https://taqinor.ma/proposition/${JETON}`),
  }));
}

async function rendreBloc(visite: unknown, apercuInterne = false): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(VisiteTechnique, {
    props: { visite, waLink: 'https://wa.me/212600000000', apercuInterne, aujourdhui: '2026-12-12' },
  });
}

describe('CADV136 — la page : signature ouverte sans `visite_client`, visite à sa place sinon', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('`visite_client` ABSENT (ERP pas encore déployé) → `#sign-form` rendu, aucun bloc visite', async () => {
    const { visite_client: _absente, ...sansVisite } = contrat.exemple; // l'exemple du contrat la porte
    const html = await rendrePage(sansVisite);
    expect(html).toContain('id="sign-form"');
    expect(html).not.toContain('data-visite-technique');
  });

  it('`signature_ouverte = true` → rendu identique à aujourd’hui', async () => {
    const html = await rendrePage({ ...contrat.exemple, visite_client: VISITE.exemple_signature_ouverte });
    expect(html).toContain('id="sign-form"');
    expect(html).not.toContain('data-visite-technique');
  });

  it('`signature_ouverte = false` → `#signer` porte le bloc visite, `#sign-form` absent', async () => {
    const html = await rendrePage({ ...contrat.exemple, visite_client: VISITE.exemple_a_demander });
    const signer = html.slice(html.indexOf('id="signer"'));
    expect(signer).toContain('data-visite-technique="a_demander"');
    expect(signer).toContain('Demander ma visite gratuite');
    expect(html).not.toContain('id="sign-form"');
  });
});

describe('CADV136 — le bloc « Visite technique gratuite » (quatre états, FR/EN/AR)', () => {
  it('a_demander : 10 jours ouvrés × matin/après-midi, bouton, WhatsApp, demande cachée prête', async () => {
    const html = await rendreBloc(VISITE.exemple_a_demander);
    expect((html.match(/name="creneau"/g) ?? []).length).toBe(20);
    expect(html).toContain('value="2026-12-14|matin"');
    expect(html).not.toContain('2026-12-19');
    expect(html).toContain('data-ar="الاثنين 14 دجنبر"');
    expect(html).toContain('id="visite-envoyer"');
    expect(html).toMatch(/id="visite-demandee"[^>]*hidden/);
    expect(html).toContain('href="https://wa.me/212600000000"');
    expect(html).toContain('min-h-11');
    // R1-06 — cinq jours d'emblée, les cinq autres repliés derrière « Voir plus de dates » ;
    // le mot facultatif replié derrière « Ajouter un mot ».
    // T2-01 — UNE seule grille : les jours repliés sont des cellules `hidden` (data-suite) de la même.
    expect((html.match(/id="visite-jours"/g) ?? []).length).toBe(1);
    expect(html).not.toContain('visite-jours-suite');
    expect(html).toMatch(/<label[^>]*data-suite[^>]*hidden[^>]*>\s*<input[^>]*value="2026-12-21\|matin"/);
    expect(html).not.toMatch(/<label[^>]*data-suite[^>]*>\s*<input[^>]*value="2026-12-18\|apres_midi"/);
    expect(html).toMatch(/id="visite-plus"[^>]*aria-expanded="false"/);
    // T2-02 — la ligne de la limite est réservée (jamais `hidden`).
    expect(html).toMatch(/id="visite-limite"[^>]*min-h-5/);
    expect(html).not.toMatch(/id="visite-limite"[^>]*\shidden/);
    expect(html).toContain('id="visite-plus"');
    expect(html).toMatch(/<details[\s\S]*Ajouter un mot[\s\S]*id="visite-texte"[\s\S]*<\/details>/);
    // R1-03 — la limite s'annonce près des pastilles (avant la grille), en role="status".
    expect(html.indexOf('id="visite-limite"')).toBeLessThan(html.indexOf('name="creneau"'));
    expect(html).toMatch(/id="visite-limite"[^>]*role="status"/);
    // R1-01 — la pastille ne prend plus `.btn-pill` (son :hover plein masquait l'état coché).
    expect(html).not.toMatch(/<label class="btn-pill[^"]*"[^>]*>\s*<input type="checkbox" name="creneau"/);
    // R1-07 — WhatsApp en contour avec son icône, plus de vert plein.
    expect(html).not.toContain('background: #25d366');
    for (const attr of ['data-fr="Demander ma visite gratuite"', 'data-en="Request my free visit"', 'data-ar="طلب زيارتي المجانية"']) {
      expect(html).toContain(attr);
    }
  });

  it('demandee : « Demande reçue » visible, aucun créneau', async () => {
    const html = await rendreBloc(VISITE.exemple_demandee);
    expect(html).toContain('Demande reçue — votre conseiller vous appelle pour fixer la date.');
    expect(html).not.toMatch(/id="visite-demandee"[^>]*hidden/);
    expect(html).not.toContain('name="creneau"');
  });

  it('planifiee : date et heure dans les trois langues', async () => {
    const html = await rendreBloc(VISITE.exemple_planifiee);
    expect(html).toContain('Visite prévue le mer. 16 déc. à 10 h 00.');
    expect(html).toContain('data-en="Visit scheduled on Wed 16 Dec at 10:00."');
    expect(html).toContain('data-ar="الزيارة مقررة يوم الأربعاء 16 دجنبر على الساعة 10:00."');
  });

  it('faite : devis final en préparation, WhatsApp gardé', async () => {
    const html = await rendreBloc(VISITE.exemple_faite);
    expect(html).toContain('Visite faite — votre devis final est en préparation.');
    expect(html).toContain('Discuter sur WhatsApp');
  });

  it('T2-06 — visite faite, devis final pas prêt : une ligne d’état, aucun bouton primaire', async () => {
    const sansDrapeau = { ...contrat.exemple, quote: { ...contrat.exemple.quote, visite_avant_signature: false } };
    const html = await rendrePage({ ...sansDrapeau, visite_client: VISITE.exemple_faite });
    expect(html).toMatch(/<p id="prop-fold-cta-statut"[^>]*data-fr="Votre devis final arrive"[^>]*data-en="Your final quote is on its way"/);
    expect(html).not.toMatch(/<a[^>]*id="prop-fold-cta"/);
    vi.unstubAllGlobals();
  });

  it('CADV137 — signature fermée : hero, CTA du pli, chapitre, barre collante et étapes mènent à la visite', async () => {
    const sansDrapeau = { ...contrat.exemple, quote: { ...contrat.exemple.quote, visite_avant_signature: false } };
    const premiereEtape = (html: string) => {
      const et = html.indexOf('data-fr="Et après ?"');
      return et < 0 ? undefined : /<li[\s\S]*?>1\.<\/p>[\s\S]*?data-fr="([^"]+)"/.exec(html.slice(et))?.[1];
    };
    const ouverte = await rendrePage(sansDrapeau);
    expect(ouverte).toMatch(/id="prop-fold-cta"[^>]*href="#signer"[^>]*data-fr="Signer en ligne"/);
    expect(ouverte).toContain('vous pouvez la signer en ligne en bas de page.');
    expect(ouverte).not.toContain('Ma visite');
    expect(premiereEtape(ouverte)).toBe('Signature');
    vi.unstubAllGlobals();
    const fermee = await rendrePage({ ...sansDrapeau, visite_client: VISITE.exemple_a_demander });
    expect(fermee).toMatch(/id="prop-fold-cta"[^>]*href="#signer"[^>]*data-fr="Demander ma visite gratuite"/);
    expect(fermee).not.toContain('Réserver ma visite');
    expect(fermee).toContain('data-fr="Une question avant votre visite ? Parlons-en');
    expect(fermee).toContain('la signature se fera sur le devis final, après la visite technique gratuite.');
    expect(fermee).not.toContain('vous pouvez la signer en ligne');
    expect((fermee.match(/data-fr="Ma visite"/g) ?? []).length).toBeGreaterThanOrEqual(2); // chapitre + barre collante
    expect(fermee).toMatch(/id="sticky-cta"[\s\S]*data-fr="Ma visite"/);
    expect(premiereEtape(fermee)).toBe('Visite technique');
    vi.unstubAllGlobals();
  });

  it('aperçu interne : créneaux et bouton désactivés', async () => {
    const html = await rendreBloc(VISITE.exemple_a_demander, true);
    expect(html).toMatch(/id="visite-envoyer"[^>]*disabled/);
  });
});
