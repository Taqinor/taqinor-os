// PV80 — Garde d'ARCHITECTURE de /proposition/<...token>.astro (lecture source).
//
// La page est le document commercial le plus critique du site. Cette garde fixe
// ce que la refonte a décidé, pour qu'une édition future ne le défasse pas par
// inadvertance : l'ordre des 8 chapitres, l'absence TOTALE de crédit, l'unicité
// du bloc graphique, et les ancres dont dépendent la télémétrie et les liens
// internes.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lirePageProposition } from './astroBlocsHelper';
import { ctaEstUnStatut, libellesVersSigner } from '../src/lib/proposition/visite';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const PROPOSITION = lirePageProposition();

/**
 * Source PRIVÉE DE SES COMMENTAIRES. La garde anti-crédit ci-dessous doit
 * scanner ce que le CLIENT lit, jamais ce que le code raconte : les
 * commentaires de la refonte expliquent précisément ce qui a été supprimé
 * (« mensualité », « éco-prêt »…) et feraient échouer une recherche naïve —
 * pire, ils pousseraient une session future à censurer la documentation au
 * lieu de garder le rendu propre.
 */
const CODE = PROPOSITION
  .replace(/<!--[\s\S]*?-->/g, ' ')      // commentaires HTML/Astro
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ') // commentaires JSX
  .replace(/\/\*[\s\S]*?\*\//g, ' ')     // blocs /* … */
  .replace(/^[ \t]*\/\/.*$/gm, ' ');     // lignes // …

/** Position de la PREMIÈRE occurrence (−1 si absente). */
const at = (needle: string) => PROPOSITION.indexOf(needle);

describe('PV80 — route catch-all', () => {
  it('la page est bien la route catch-all (le fichier existe et lit le dernier segment)', () => {
    expect(PROPOSITION).toContain('tokenFromSegments(');
    // Le token n'est plus lu naïvement comme un paramètre simple.
    expect(CODE).not.toContain('const { token } = Astro.params');
  });

  it('tous les sous-appels partagent la MÊME variable token extraite', () => {
    expect(PROPOSITION).toContain('proposalEndpoint(API_BASE, token)');
    expect(PROPOSITION).toContain('relaisPdfProposition(token)');
    expect(PROPOSITION).toContain('data-contact-token={token}');
    expect(PROPOSITION).toContain('data-revision-token={token}');
  });
});

describe('PV80 — plus AUCUN crédit / financement / échelonnement', () => {
  // Formulations réellement affichées au client (jamais des sous-chaînes nues :
  // « taux d'autoconsommation » et « taux de couverture » sont légitimes).
  const BANNED = [
    'Comptant ou échelonné',
    'Paiement échelonné',
    'Comment financer',
    'éco-prêt',
    'À crédit',
    'avec votre banque',
    'offre bancaire',
    'Mensualités calculées',
    'mensualité',
    'taux annuel',
    'taux indicatif',
  ];
  for (const phrase of BANNED) {
    it(`ne contient plus « ${phrase} »`, () => {
      expect(CODE.toLowerCase()).not.toContain(phrase.toLowerCase());
    });
  }

  it('n’importe plus les fonctions de financement/échéancier dans la page', () => {
    expect(CODE).not.toContain('financingComparison,');
    expect(CODE).not.toContain('backendFinancing,');
    expect(CODE).not.toContain('installmentSplit,');
    expect(CODE).not.toContain('INSTALLMENT_MONTH_OPTIONS');
    expect(CODE).not.toContain('data-installment-ttc');
  });

  it('les KPI d’étude légitimes qui contiennent « taux » sont préservés', () => {
    expect(CODE).toContain("Taux d'autoconsommation");
    expect(CODE).toContain('Taux de couverture');
  });
});

describe('PV81 — LA PREUVE AVANT LE STYLO : l’ordre des chapitres', () => {
  // PREVIEW v2 — RECALIBRÉ sur la décision fondateur (Reda, 2026-09-16) :
  // « I don't have any rule, I just want to be the best and for Morocco. »
  // L'ordre « la preuve avant le stylo » est remplacé par l'ordre « Maroc
  // d'abord » : ce que le client reçoit et qui vend, avant l'analyse.
  it('« Votre choix » est groupé : le prix, puis les tailles, puis les gammes', () => {
    const prix = at('id="options"');
    const tailles = at('id="tailles"');
    const gammes = at('id="gammes"');
    expect(tailles, 'ancre #tailles absente').toBeGreaterThan(0);
    expect(prix).toBeLessThan(tailles);
    expect(tailles).toBeLessThan(gammes);
  });

  it('héros → ce que vous recevez → toit 3D → économies → choix → Taqinor → signature', () => {
    const hero = at('id="prop-fold-figures"');
    const install = at('id="installation"');
    const roof3d = at('id="roof3d"');
    const economies = at('id="financing-headline"');
    const production = at('id="production"');
    const prix = at('id="options"');
    const confiance = at('id="confiance"');
    const signer = at('id="signer"');
    const sld = at('id="sld"');
    const suite = at('id="etapes-suivantes"');
    const faq = at('id="faq"');
    for (const [name, idx] of Object.entries({ hero, install, roof3d, economies, production, prix, confiance, signer, sld, suite, faq })) {
      expect(idx, `ancre ${name} absente`).toBeGreaterThan(0);
    }
    expect(hero).toBeLessThan(install);
    expect(install).toBeLessThan(roof3d);
    expect(roof3d).toBeLessThan(economies);
    // Le chapitre « Votre production » vit DANS le repli de méthode des
    // économies : il garde son ancre et son data-track-section.
    expect(economies).toBeLessThan(production);
    expect(production).toBeLessThan(prix);
    expect(prix).toBeLessThan(confiance);
    expect(confiance).toBeLessThan(signer);
    // La documentation de référence ferme la page, après l'engagement.
    expect(signer).toBeLessThan(sld);
    expect(sld).toBeLessThan(suite);
    expect(suite).toBeLessThan(faq);
  });

  it('les objections sont traitées AVANT la demande d’engagement, jamais après', () => {
    // C'était le défaut central du premier jet : garanties, FAQ et « demander
    // une modification » vivaient tous APRÈS le formulaire de signature.
    // PREVIEW v2 — les GARANTIES remontent plus haut encore (avec le matériel,
    // dans « Ce que vous recevez »), l'identité légale précède la signature, et
    // la FAQ rejoint la documentation de référence en fin de page.
    expect(at('id="installation"')).toBeLessThan(at('id="signer"'));
    expect(at('id="confiance"')).toBeLessThan(at('id="signer"'));
    expect(at('data-revision-token')).toBeLessThan(at('id="signer"'));
  });

  it('« Demander une modification » est REPLIÉ (<details>) et précède la signature', () => {
    const bloc = PROPOSITION.slice(at('data-revision-token'), at('id="signer"'));
    expect(bloc).toContain('<details');
    expect(bloc).toContain('<summary');
    expect(bloc).toContain('id="revision-form"');
    // Le formulaire n'a pas changé d'endpoint ni d'ids : seul l'emballage bouge.
    expect(bloc).toContain('id="revision-submit"');
  });

  it('l’ancre lisible #economies double l’id historique observé par la télémétrie', () => {
    expect(PROPOSITION).toContain('id="economies"');
    // WJ55 observe la SECTION (seuil 40 % de surface) : l'id doit rester là.
    expect(PROPOSITION).toContain('<section id="financing-headline"');
    expect(PROPOSITION).toContain("document.getElementById('financing-headline')");
  });
});

describe('PV80 — chapitre 4 : UN SEUL bloc graphique', () => {
  it('les trois dessins sont des CALQUES du même bloc', () => {
    expect(PROPOSITION).toContain('data-prod-layer="monthly"');
    expect(PROPOSITION).toContain('data-prod-layer="daily"');
    expect(PROPOSITION).toContain('data-prod-layer="battery"');
    // ... tous à l'intérieur de la même <section id="production">.
    const start = at('<section id="production"');
    const end = PROPOSITION.indexOf('</section>', at('data-prod-battery-control'));
    for (const layer of ['monthly', 'daily', 'battery']) {
      const idx = at(`data-prod-layer="${layer}"`);
      expect(idx).toBeGreaterThan(start);
      expect(idx).toBeLessThan(end);
    }
  });

  it('la batterie est une CASE À COCHER, plus une section à part entière', () => {
    expect(PROPOSITION).toContain('id="prod-battery-toggle"');
    expect(CODE).not.toContain('<section class="mx-auto max-w-4xl px-5 pt-14 sm:px-8" id="battery-sim"');
    // Le moteur horaire garde ses ids : le script client est inchangé.
    expect(PROPOSITION).toContain('id="battery-sim"');
    expect(PROPOSITION).toContain('id="battery-sim-slider"');
    expect(PROPOSITION).toContain('data-battery-sim-config={batterySimConfig}');
  });

  it('les onglets Standard/Été/Ramadan sont conservés', () => {
    for (const v of ['normal', 'ete', 'ramadan']) {
      expect(PROPOSITION).toContain(`data-curve-variant-btn="${v}"`);
    }
  });

  it('le rendu serveur et le clic client partagent la même fonction pure', () => {
    expect(PROPOSITION).toContain("from '../../lib/propositionPage'");
    expect(PROPOSITION).toContain('productionLayers(prodState0, productionAvailability)');
    expect(PROPOSITION).toContain('productionLayers(state, availability)');
  });

  // PACT-battery (2026-08-15) — fondateur : « quand on active le bouton avec
  // batterie on peut encore voir l'effet le ramadan et l'été ». Les onglets
  // vivaient AVANT dans le calque « daily » (masqués dès que la batterie le
  // remplaçait) ; ils sont désormais un frère commun aux deux calques.
  it('les onglets de profil sont un frère COMMUN aux deux calques, plus un enfant du calque « daily »', () => {
    const dailyStart = at('data-prod-layer="daily"');
    const dailyEnd = PROPOSITION.indexOf('data-prod-layer="battery"', dailyStart);
    const dailyBlock = PROPOSITION.slice(dailyStart, dailyEnd);
    expect(dailyBlock).not.toContain('data-curve-variant-btn');
    expect(PROPOSITION).toContain('data-prod-variant-control');
    expect(PROPOSITION).toContain('hidden={!prodLayers.showVariantTabs}');
  });

  it('changer d’onglet pendant que la batterie est active recalcule le simulateur (même chemin que le curseur)', () => {
    expect(PROPOSITION).toContain('setCurveVariant');
    expect(PROPOSITION).toContain('__propSetBatteryVariant');
    // Le pont n'est actionné QUE quand le calque batterie est affiché.
    expect(CODE).toMatch(/if \(layers\.battery\) \{\s*\(window as unknown as \{ __propSetBatteryVariant/);
    // Côté simulateur : la MÊME fonction pure que le rendu serveur initial
    // (consumptionShapeHours) recalcule la silhouette, jamais un second moteur.
    expect(PROPOSITION).toContain('consumptionShapeHours');
    expect(PROPOSITION).toContain("from '../../lib/proposalCurve'");
  });

  it('la classe .chart-svg (sonde du gate Lighthouse) survit à la fusion', () => {
    expect(PROPOSITION).toContain('class="chart-svg"');
  });
});

describe('PV80 — chapitre 3 : l’équipement est un tableau, jamais une facture', () => {
  it('le tableau structuré existe et vit AVANT la carte de prix', () => {
    expect(at('id="equipement"')).toBeGreaterThan(0);
    expect(at('id="equipement"')).toBeLessThan(at('id="options"'));
    expect(PROPOSITION).toContain('equipmentGroups.map((group)');
    expect(PROPOSITION).toContain('EQUIPMENT_GROUP_LABELS[group.id]');
  });

  it('aucun prix par ligne d’équipement (prix_unit_* jamais rendu)', () => {
    expect(CODE).not.toContain('prix_unit_ht');
    expect(CODE).not.toContain('prix_unit_ttc');
    // Discipline permanente : aucun prix d'achat / marge côté client.
    expect(CODE).not.toContain('prix_achat');
  });

  it('la carte de prix ne re-liste plus le matériel : elle y renvoie', () => {
    expect(PROPOSITION).toContain('href="#equipement"');
  });
});

describe('PV81 — polish : rien de vide, rien qui se contredit', () => {
  it('la carte « Avis clients » ne rend plus un cadre vide (enveloppe conditionnée)', () => {
    const idx = at('data-fr="Avis clients"');
    expect(idx).toBeGreaterThan(0);
    // La condition précède immédiatement la carte qui porte le titre.
    const avant = PROPOSITION.slice(idx - 400, idx);
    expect(avant).toContain('hasTestimonials()');
    expect(PROPOSITION).toContain("import { hasTestimonials } from '../../lib/testimonials'");
  });

  it('le manifesto ne promet plus un chiffre « mesuré » que la page dit estimé', () => {
    expect(CODE).not.toContain('Chaque chiffre de cette proposition est mesuré');
    expect(PROPOSITION).toContain('data-fr="Chaque chiffre est étudié sur votre facture, pas promis."');
    // La page continue d'assumer l'estimation ailleurs — les deux se rejoignent.
    expect(PROPOSITION).toContain('jamais un chiffre mesuré');
  });

  // PREVIEW v2 — RECALIBRÉ sur la décision fondateur (Reda, 2026-09-16) :
  // « I don't have any rule, I just want to be the best and for Morocco. »
  // PV81 sortait kWc/kWh du pli ; la décision est maintenant « la décision est
  // complète à l'écran 1 » (Aurora/OpenSolar ouvrent sur 3-4 chiffres, la
  // divulgation californienne exige le total sur la couverture). Les DEUX
  // cartes restent la hiérarchie — le reste est une ligne de légende.
  it('le pli porte DEUX cartes (prix + économie) et une ligne de légende', () => {
    const cartes = PROPOSITION.slice(at('id="prop-fold-figures"'), at('id="prop-fold-specs"'));
    expect(cartes).toContain('formatMAD(heroTtc)');
    expect(cartes).toContain('ecoHero ? formatMAD(ecoHero) : paybackHero');
    // Les deux CARTES ne portent toujours que le prix et l'économie.
    expect(cartes).not.toContain('kWc');
    expect(cartes).not.toContain('kWh');
    // Le cadrage mensuel réutilise le chiffre DÉJÀ calculé, jamais un nouveau.
    expect(cartes).toContain('headline.monthly');
    // La légende réutilise les variables DÉJÀ calculées pour les chapitres.
    const specs = PROPOSITION.slice(at('id="prop-fold-specs"'), at('id="prop-fold-cta"'));
    expect(specs).toContain('formatNumber(heroKwc, 2)');
    expect(specs).toContain('formatNumber(prodKwh)');
    expect(at('id="installation"')).toBeGreaterThan(0);
    expect(at('id="production"')).toBeGreaterThan(0);
  });

  it('les garanties racontent UNE histoire, chiffrée par la SOURCE UNIQUE warranty.ts', () => {
    expect(CODE).not.toContain('20 à 25 ans');
    // PREVIEW v2 — RECALIBRÉ (Reda, 2026-09-16) : la carte des garanties vit
    // DANS « Ce que vous recevez », collée aux lignes qu'elle couvre ; le
    // chapitre « Qui est Taqinor ? » n'en porte plus qu'un renvoi.
    const bloc = PROPOSITION.slice(at('id="installation"'), at('id="roof3d"'));
    // (fondateur 2026-08-17) plus AUCUN chiffre de garantie codé en dur dans le
    // bloc : les trois durées sont importées de src/lib/warranty.ts — la même
    // source que le PDF (backend residential/theme.py WARRANTIES). Corriger une
    // durée se fait donc à un seul endroit, et le papier ne peut plus diverger
    // de l'écran.
    expect(PROPOSITION).toContain("from '../../lib/warranty'");
    // TAILLES · QUICK WIN (fondateur, 26/08/2026) — DEUX GARANTIES PANNEAU, PAS
    // UNE : « 30 ans de performance » se lisait comme LA garantie du panneau,
    // alors que la garantie PRODUIT (le panneau lui-même) et la garantie
    // RENDEMENT (la puissance encore délivrée) sont deux engagements distincts,
    // et que le client a droit aux deux.
    expect(bloc).toContain('PANEL_PRODUCT_WARRANTY_YEARS');
    expect(bloc).toContain('PANEL_PERFORMANCE_WARRANTY_YEARS');
    // RWEB2 (fondateur 27/10) — onduleur/batterie par MARQUE posée (Deye 5, Huawei 10, Dyness DL5.0C 10).
    expect(bloc).toContain('garantieOnduleurAns(garantieLignes)');
    // RWEB19 — 12/30 ans panneaux seulement pour Canadian Solar / Jinko (PDF theme.py).
    expect(bloc).toContain('equipPresence.panneaux && garantiesPanneauxAns(garantieLignes)');
    expect(bloc).toContain('garantieBatterieAns(garantieLignes)');
    expect(bloc).toContain('data-fr="de garantie produit panneaux"');
    expect(bloc).toContain('data-fr="de garantie rendement panneaux"');
    // LA POSE EST AFFICHÉE AVEC SA DURÉE (2 ans), comme sur le PDF — l'ancien
    // « pose garantie Taqinor » sans durée ne dit pas la même chose. (Assertion
    // INVERSÉE PAR ERREUR le 26/08 puis RÉTABLIE : la durée EST adjugée en tête
    // de `lib/warranty.ts`, la retirer était un recul, pas une prudence.)
    expect(bloc).toContain('INSTALL_WARRANTY_YEARS');
    expect(bloc).toContain('data-fr="de pose Taqinor"');
    expect(bloc).not.toContain('data-fr="pose garantie Taqinor"');
    // …Y COMPRIS EN ARABE. Une durée écrite en dur (« سنتان ») laissait le
    // client arabophone lire un chiffre figé pendant que FR/EN suivaient la
    // constante. Toutes les durées passent par `anneesAr`, qui applique le DUEL
    // arabe (1 → سنة واحدة, 2 → سنتان, 3-10 → N سنوات, au-delà → N سنة).
    expect(bloc).toContain('data-ar={anneesAr(INSTALL_WARRANTY_YEARS)}');
    expect(bloc).toContain('data-ar={anneesAr(PANEL_PRODUCT_WARRANTY_YEARS)}');
    expect(bloc).toContain('data-ar={anneesAr(PANEL_PERFORMANCE_WARRANTY_YEARS)}');
    expect(bloc).toContain('data-ar={anneesAr(ans)}');
    expect(bloc).not.toContain('data-ar="سنتان"');
    // La fonction couvre bien les quatre cas (une seule définition, en tête).
    expect(PROPOSITION).toContain('function anneesAr(n: number): string');
    for (const forme of ['سنة واحدة', 'سنتان', 'سنوات', 'سنة']) {
      expect(PROPOSITION, forme).toContain(forme);
    }
  });

  it('la réassurance « garantie attachée au matériel » est dite en FR/EN/AR', () => {
    // PREVIEW v2 — RECALIBRÉ (Reda, 2026-09-16) : même déménagement que la
    // carte des garanties ci-dessus, vers « Ce que vous recevez ».
    // RECALIBRÉ à NOUVEAU — décision fondateur du 16/09/2026 (PREVIEW-V3) :
    // les DEUX paragraphes garanties (41 mots) ont fusionné en une ligne. Le
    // FAIT verrouillé ne change pas — la garantie porte sur le MATÉRIEL,
    // transférable, quel que soit l'installateur — seule la tournure a
    // maigri, et elle reste dite en FR/EN/AR.
    const bloc = PROPOSITION.slice(at('id="installation"'), at('id="roof3d"'));
    expect(bloc).toContain('portent sur le matériel — transférables avec le bien, valables quel que soit l’installateur');
    expect(bloc).toContain('cover the equipment — transferable with the property, valid whoever the installer is');
    expect(bloc).toContain('ينتقلان مع الملك');
  });

  it('le cumul mesuré porte sa DATE DE RELEVÉ, lue dans les données (jamais écrite en dur)', () => {
    const bloc = PROPOSITION.slice(at('id="confiance"'), at('id="faq"'));
    // La date vient de realisations.ts (relevés datés) : absente des données,
    // la mention entière disparaît — jamais de date inventée ni de « — ».
    expect(bloc).toContain('MEASURED_FLEET_READ_AT_FR');
    expect(bloc).toContain('relevé au ');
    expect(PROPOSITION).toContain("from '../../lib/realisations'");
  });

  it('ni étoiles, ni avis Google, ni assurance dans le bloc confiance', () => {
    const bloc = PROPOSITION.slice(at('id="confiance"'), at('id="faq"'));
    // (fondateur 2026-08-17) <StarRating/> était un no-op (GOOGLE_RATING null) :
    // l'invocation morte est démontée, et rien ne la remplace.
    expect(bloc).not.toContain('<StarRating');
    expect(bloc).not.toContain('avis Google');
    // L'assurance n'est pas souscrite : elle ne s'annonce nulle part ici.
    expect(bloc).not.toContain('assurance habitation');
  });

  it('la page demande le pied de page réduit, et Layout le sert sans changer les autres pages', () => {
    expect(PROPOSITION).toContain('footerMinimal={true}');
    const LAYOUT = read('../src/layouts/Layout.astro');
    expect(LAYOUT).toContain('footerMinimal?: boolean;');
    expect(LAYOUT).toContain('footerMinimal = false,');
    expect(LAYOUT).toContain('{footerMinimal ? (');
    // Le méga-footer reste la branche par défaut de toutes les autres pages.
    expect(LAYOUT).toContain('<Footer />');
  });
});

describe('PV80 — i18n : tout nouveau texte porte ses trois langues', () => {
  const NEW_LABELS: Array<[string, string, string]> = [
    // PREVIEW v2 — RECALIBRÉ (Reda, 2026-09-16) : « Votre installation » nommait
    // le sujet ; « Ce que vous recevez » répond à la question du client marocain.
    ['Ce que vous recevez', 'What you receive', 'ما ستحصلون عليه'],
    ['Votre production', 'Your production', 'إنتاجكم'],
    ['Vos économies', 'Your savings', 'توفيراتكم'],
    ['Avec batterie', 'With a battery', 'مع بطارية'],
    ['Sur l’année', 'Over the year', 'على مدار السنة'],
    ['Sur une journée', 'Over a day', 'خلال يوم'],
    ['Ce qui sera posé chez vous', 'What will be installed', 'ما سيتم تركيبه عندكم'],
  ];
  for (const [fr, en, ar] of NEW_LABELS) {
    it(`« ${fr} » est traduit en EN et AR`, () => {
      expect(PROPOSITION).toContain(`data-fr="${fr}"`);
      expect(PROPOSITION).toContain(`data-en="${en}"`);
      expect(PROPOSITION).toContain(`data-ar="${ar}"`);
    });
  }

  it('les apostrophes des nouveaux libellés sont typographiques', () => {
    expect(CODE).not.toContain("data-fr=\"Sur l'année\"");
    expect(CODE).not.toContain("Ce qui sera pose");
    // Les libellés livrés portent bien l'apostrophe typographique.
    expect(PROPOSITION).toContain('data-fr="Sur l’année"');
  });
});

// CADV137 — « visite d'abord » : le chapitre `#signer` et les autres entrées disent « Ma visite »
// quand la signature est fermée ; ouverte, les libellés d'hier au mot près.
describe('CADV137 — libellés des entrées vers #signer', () => {
  it('ouverte : les libellés d’hier ; fermée : la visite', () => {
    const ouverte = libellesVersSigner(false);
    expect(ouverte.nav).toEqual({ fr: 'Signer', en: 'Sign', ar: 'التوقيع' });
    expect(ouverte.cta.fr).toBe('Signer en ligne');
    expect(ouverte.taille.fr).toBe('C’est mon devis — aller à la signature');
    const fermee = libellesVersSigner(true);
    expect(fermee.nav).toEqual({ fr: 'Ma visite', en: 'My visit', ar: 'زيارتي' });
    expect(fermee.collant.fr).toBe('Ma visite');
    // R1-04 — jamais « Réserver » (rien n'est réservé) : le client demande.
    expect(fermee.cta).toEqual({ fr: 'Demander ma visite gratuite', en: 'Request my free visit', ar: 'طلب زيارتي المجانية' });
    expect(fermee.taille.fr).toBe('C’est mon devis — demander la visite');
    expect(fermee.hero.fr).toContain('la signature se fera sur le devis final, après la visite');
    expect(ouverte.question.fr).toContain('avant de signer');
    expect(fermee.question.fr).toContain('avant votre visite');
  });

  it('R1-04 / R1-08 — le libellé suit l’état de la visite, en trois langues, sans « Réserver »', () => {
    expect(libellesVersSigner(true, 'demandee').cta).toEqual({ fr: 'Ma demande de visite', en: 'My visit request', ar: 'طلب زيارتي' });
    expect(libellesVersSigner(true, 'planifiee').cta).toEqual({ fr: 'Ma visite', en: 'My visit', ar: 'زيارتي' });
    const faite = libellesVersSigner(true, 'faite');
    expect(faite.cta).toEqual({ fr: 'Votre devis final arrive', en: 'Your final quote is on its way', ar: 'عرضكم النهائي في الطريق' }); // T2-06 : un état, pas une action
    expect(ctaEstUnStatut(true, 'faite')).toBe(true);
    expect(ctaEstUnStatut(true, 'planifiee')).toBe(false);
    expect(ctaEstUnStatut(false, 'faite')).toBe(false);
    expect(faite.hero.fr).not.toContain('après la visite');
    expect(faite.hero.fr).toContain('votre devis final est en préparation');
    expect(faite.question.fr).not.toContain('signer');
    for (const etat of ['a_demander', 'demandee', 'planifiee', 'faite'] as const) {
      const l = libellesVersSigner(true, etat);
      for (const t of [l.cta, l.taille, l.hero, l.nav, l.collant, l.question]) {
        expect(t.fr).not.toMatch(/Réserver|réserv/);
        expect(t.en).not.toMatch(/Book/);
        expect(t.ar).not.toContain('حجز');
        expect(t.fr && t.en && t.ar).toBeTruthy();
      }
      expect(l.question.fr).not.toContain('avant de signer');
    }
  });

  it('le chapitre « signer » et la carte de taille lisent ces libellés, l’ancre reste #signer', () => {
    expect(PROPOSITION).toContain("{ href: '#signer', ...versSigner.nav },");
    expect(PROPOSITION).toContain('data-fr={versSigner.taille.fr}');
    expect(PROPOSITION).toContain('data-fr={versSigner.collant.fr}');
    expect(PROPOSITION).toContain("visite_avant_signature === true || visiteFermee)");
  });
});
