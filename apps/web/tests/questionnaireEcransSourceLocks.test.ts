// @vitest-environment jsdom
//
// Ordre fondateur 25/08/2026 — « you are adding the address while the client
// already have given its GPS position ??? … search well on the questions we
// should ask, and also on the right order, and finally the number of pages
// those questions should be in ».
//
// Verrous de SOURCE sur /questionnaire/<token>.astro : la logique pure vit
// dans lib/questionnaire.ts (couverte par questionnaire.test.ts), mais le
// CÂBLAGE — chaque question gatée sur `demande()`, la pagination par ÉCRAN,
// la barre de progression qui compte les écrans — vit dans des expressions
// Astro et un <script> qu'aucun test comportemental n'exécute. Sans ces
// verrous, la question d'adresse pourrait revenir sans que rien ne rougisse.
// Même discipline « lecture de la source brute » que visiteSourceLocksTWEB.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lireSourceQuestionnaire } from './astroBlocsHelper';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ecranVisible } from '../src/lib/questionnaireParcours';
import { ecransAgricoles, etatAgricole } from '../src/lib/questionnaireParcoursAgricole';
import { DELAI_AVANCE_MS, brancherControles } from '../src/scripts/questionnaire/controles';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8');
const src = lireSourceQuestionnaire();

describe('questionnaire/[token].astro — on ne redemande JAMAIS une donnée connue', () => {
  it("le champ Adresse est gaté sur demande('contact', 'adresse')", () => {
    expect(src).toContain("{demande('contact', 'adresse') && (");
    // …et le gate précède bien l'input (jamais un champ dessiné hors du gate).
    const gate = src.indexOf("{demande('contact', 'adresse') && (");
    const input = src.indexOf('id="q-adresse"');
    expect(gate).toBeGreaterThan(-1);
    expect(input).toBeGreaterThan(gate);
  });

  it('AUCUN input adresse ne subsiste hors du gate', () => {
    expect(src.match(/id="q-adresse"/g)).toHaveLength(1);
  });

  it('`demande` dérive de `champs` servi par le serveur, jamais d’une devinette locale', () => {
    expect(src).toContain('const champs = data?.champs ?? {};');
    expect(src).toContain('champDemande(champs, section, cle)');
  });

  it('chaque question à valeur des sections mixtes est gatée', () => {
    for (const cle of ['email', 'ville', 'adresse']) {
      expect(src).toContain(`demande('contact', '${cle}')`);
    }
    for (const cle of ['facture_hiver', 'ete_differente', 'raccordement']) {
      expect(src).toContain(`demande('energie', '${cle}')`);
    }
    for (const cle of ['type_toiture']) {
      expect(src).toContain(`demande('toiture', '${cle}')`);
    }
    expect(src).toContain("demande('energie', 'batterie_souhaitee')");
    expect(src).toContain("demande('equipements', 'equip_ve_statut')");
    // L5 (décisions de Reda du 08/12/2026) : surface et âge du toit, puis propriétaire / locataire,
    // ne sont plus DESSINÉS au particulier — ni gate, ni champ.
    for (const cle of ['surface_toiture_m2', 'roof_age', 'ownership']) {
      expect(src).not.toContain(`demande('toiture', '${cle}')`);
    }
    expect(src).not.toContain('id="q-roof-age"');
    expect(src).not.toContain('id="q-surface-toiture"');
    expect(src).not.toContain('champ="ownership"');
    // « La facture donne la quantité » (08/12/2026 soir) : plus aucune précision d'équipement dessinée.
    for (const id of ['q-equip-clim-pieces', 'q-equip-piscine-kw', 'q-equip-ve-km']) expect(src).not.toContain(`id="${id}"`);
    expect(src).not.toContain('champ="equip_chauffe_eau_creneau"');
    expect(src).toContain("demande('equipements', eq.key)");
  });

  it('le GPS déjà connu est ANNONCÉ au client, avec ses vraies coordonnées', () => {
    expect(src).toContain('const gpsDejaConnu =');
    expect(src).toContain('Position déjà enregistrée');
    // Les coordonnées affichées viennent du prefill — jamais une valeur écrite en dur.
    expect(src).toContain("prefillStr('gps_lat')");
  });
});

describe('questionnaire/[token].astro — pagination par ÉCRAN', () => {
  it('trois parcours « une question par écran », plus aucun écran regroupé', () => {
    // L5 : l'agriculteur (W2-AGRI), le pro (W2-PRO) et le particulier ont chacun leur parcours ;
    // les écrans regroupés d'avant (ecransActifs / fieldset par section) ont disparu de la page.
    expect(src).toContain('const pro = ok && !agricole && estParcoursPro(sections);');
    expect(src).toContain('const residentiel = ok && !agricole && !pro;');
    expect(src).toContain('const parcours = !ok ? [] : agricole ? ecransAgricoles(sections, champs) : pro ? ecransPro(sections, champs) : ecransResidentiels(sections, champs);');
    expect(src).toContain('pro ? indexReprisePro(parcours, prefill, repondu, coches) : indexReprise(parcours, prefill, repondu, coches)');
    expect(src).not.toContain('ecransActifs(sections)');
    expect(src).not.toContain('fieldset[data-section]');
  });

  it('la barre de progression compte les ÉCRANS de question, jamais les sections', () => {
    // L5 : la barre est construite par le script à partir du parcours (`compteEtape`, testé
    // dans questionnaireParcours.test.ts), plus par un `ecrans.map` du balisage.
    expect(src).toContain('compteEtape(ecrans, currentIndex, c, init.interne)');
    expect(src).toContain('const totalQuestions = compteEtape(parcours, -1, coches).total;');
    // La pastille de section (`sections.map`) ne pilote plus la progression.
    expect(src).not.toContain('{sections.map((_, i) => (');
  });

  it('chaque écran porte son index dans le parcours et la visibilité en dépend', () => {
    expect(src).toContain('data-ecran={i}');
    expect(src).toContain('const idx = Number(fs.dataset.ecran);');
  });

  it('« Continuer » POSTe chaque section de l’écran séparément (contrat POST intact)', () => {
    expect(src).toContain('const sectionsDeLEcran = activeSectionIds();');
    expect(src).toContain('for (const section of sectionsDeLEcran) {');
    // T-WEB : appareil_id reste joint au corps, à l'identique.
    expect(src).toContain('buildQuestionnairePostBody(section, raw, photo, appareilId(), init.prefill);');
  });

  it('une section n’est marquée répondue que si quelque chose est PARTI', () => {
    expect(src).toContain('if (result.envoye) repondu[section] = true;');
  });

  it('plus aucun bouton « Passer cette étape » par photo (il sautait les 3)', () => {
    expect(src).not.toContain('-skip`');
  });
});

// CQSTW8 / CQSTW9 — « Pour affiner » (pro) et pompe actuelle masquée (agricole).
describe('questionnaire — CQSTW8 questions facultatives, CQSTW9 pompe actuelle', () => {
  const chmp = read('../src/lib/questionnaireChamps.ts');

  it('CQSTW8 : les questions facultatives en FIN de parcours, sautées d’un toucher, libellé FR/EN/AR, rien de supprimé', async () => {
    // L5 (W2-PRO, 08/12/2026) : le repli <details> devient un groupe d'écrans facultatifs en fin de
    // parcours, avec « Passer ». Tour 1 (lane PRO) : UN seul dernier écran facultatif, « pour gagner
    // du temps à la visite », replié par groupe (groupe électrogène, PV existant, cos φ, ICE…).
    const { ECRANS_PRO } = await import('../src/lib/questionnaireParcoursPro');
    const { TEXTES_PRO } = await import('../src/lib/questionnaireTextesPro');
    const fin = ECRANS_PRO.at(-1)!;
    expect(fin.id).toBe('visite');
    expect(fin.facultatif).toBe('visite');
    for (const c of ['groupe_electrogene', 'groupe_kva', 'pv_existant_kwc', 'cos_phi']) expect(fin.parts.some((p) => p.champs.includes(c)), c).toBe(true);
    expect(TEXTES_PRO.visite.titre).toEqual({ fr: 'Pour gagner du temps à la visite', en: 'To save time at the visit', ar: 'لربح الوقت عند الزيارة' });
    for (const id of ['q-groupe-kva', 'q-groupe-litres', 'q-groupe-depense', 'q-pv-existant', 'q-cos-phi']) expect(src).toContain(`id="${id}"`);
    // C-17 (tour 1) : plus de lien « Passer » en double — le bouton du pied dit « Passer cette question ».
    expect(src).not.toContain('data-passer');
    // Tour 1 : plus d'écran « un seul mois » — le mois unique est la saisie de l'écran des kWh.
    expect(ECRANS_PRO.find((e) => e.id === 'conso_un_mois')).toBeUndefined();
    expect(src).toContain('id="q-conso-kwh-reseau"');
    expect(src).toContain('id="q-facture-reseau"');
    expect(src).toContain('id="q-releve-rows"');
  });

  it('CQSTW9 : les questions de la pompe actuelle sont masquées quand l’alimentation vaut « aucune »', () => {
    // L5 (W2-AGRI) : ce sont des ÉCRANS du parcours agricole, conditionnés par l'alimentation
    // actuelle (drapeau `actuelle` du registre) ; l'état est relu à chaque toucher (page.ts).
    for (const cle of ['pompe_actuelle_debit_m3h', 'pompage_heures_jour', 'mode_pompe']) {
      expect(chmp).toMatch(new RegExp(`cle: '${cle}'[^\n]*actuelle: true`));
    }
    const ecrans = ecransAgricoles(['pompage'], {});
    const aucune = new Set(etatAgricole((c) => (c === 'pompe_alim_actuelle' ? 'aucune' : '')));
    const diesel = new Set(etatAgricole((c) => (c === 'pompe_alim_actuelle' ? 'diesel' : '')));
    // Raccourci du 08/12 : le débit de la pompe est sur l'écran des heures, la plaque sous le mode de pompe.
    for (const id of ['agri_heures', 'agri_mode', 'agri_carburant', 'agri_electricite']) {
      expect(ecranVisible(ecrans.find((e) => e.id === id)!, aucune), id).toBe(false);
    }
    for (const id of ['agri_heures', 'agri_mode']) expect(ecranVisible(ecrans.find((e) => e.id === id)!, diesel), id).toBe(true);
    for (const id of ['agri_debit_pompe', 'agri_plaque', 'agri_plaque_tension']) expect(ecrans.find((e) => e.id === id), id).toBeUndefined();
    expect(src).toContain('...etatAgricole(reponseAgricole),');
  });

  it('CQSTW9 : le texte GPS parle de terrain/forage à un agriculteur, de toit ailleurs', () => {
    expect(src).toContain("sections.includes('pompage') ? GPS_AGRI : GPS_TOIT");
    expect(chmp).toMatch(/GPS_AGRI[^\n]*terrain[^\n]*forage/);
    expect(chmp).toMatch(/GPS_TOIT[^\n]*toit/);
    expect(chmp).toMatch(/GPS_AGRI[^\n]*land[^\n]*borehole/);
    expect(chmp).toMatch(/GPS_AGRI[^\n]*أرضكم/);
  });
});

// CQSTW10 — résidentiel : options traduites, « facture d'été différente » jamais pré-cochée sans donnée.
describe('questionnaire — CQSTW10 résidentiel', () => {
  it('raccordement et type de toiture portent data-fr/data-en/data-ar', async () => {
    // L5 : les <select> sont devenus des cartes ; leurs libellés FR/EN/AR vivent dans
    // OPTIONS.compteur / OPTIONS.toit (questionnaireTextes.ts) au lieu de *_RES_LABELS.
    expect(src).toContain('options={OPTIONS.compteur}');
    expect(src).toContain('options={OPTIONS.toit}');
    const { OPTIONS } = await import('../src/lib/questionnaireTextes');
    for (const o of [...OPTIONS.compteur, ...OPTIONS.toit]) expect(o.l.fr && o.l.en && o.l.ar, o.valeur).toBeTruthy();
    // R0-1 : *_RES_LABELS (vocabulaire mono/tri, villa… refusé par le serveur) sont supprimés.
    expect(read('../src/lib/questionnaireChamps.ts')).not.toMatch(/RACCORDEMENT_RES_LABELS|TOITURE_RES_LABELS/);
    expect(src).not.toContain('— Je ne sais pas</option>');
  });
  it('CQSTW19 — « facture d’été différente » pré-cochée par eteDifferentePrefill (comportement testé dans questionnaire.test.ts)', () => {
    expect(src).toContain('const eteRadio = eteDifferentePrefill(prefill, repondu);');
    expect(src).not.toContain("prefillBoolRadio('ete_differente') ===");
  });
});

// CQSTW11 — aides en mots simples (contrat, ICE) et titre photos pro.
describe('questionnaire — CQSTW11 mots simples', () => {
  const chmp = read('../src/lib/questionnaireChamps.ts');
  const lib = read('../src/lib/questionnaire.ts');
  it('contrat et ICE ont une aide FR/EN/AR sous le libellé', async () => {
    // L5 (W2-PRO) : l'aide est la phrase sous le titre de l'écran (EnTeteQuestion, `q-why`).
    // Tour 1 : l'ICE est une question de l'écran facultatif — son aide sous SON libellé.
    const { QUESTIONS_PRO, TEXTES_PRO } = await import('../src/lib/questionnaireTextesPro');
    const { AIDES_FACTURE } = await import('../src/lib/questionnaireChamps');
    expect(TEXTES_PRO.contrat.pourquoi).toBe(AIDES_FACTURE.contrat);
    expect(QUESTIONS_PRO.identifiants.aide).toBe(AIDES_FACTURE.ice);
    expect(src).toContain('QUESTIONS_PRO.identifiants.aide');
    expect(src).toContain('<EnTeteQuestion texte={texte} id={h} />');
    expect(chmp).toContain('patenté » = le compteur d\'un commerce');
    expect(chmp).toContain('force motrice » = le compteur des machines');
    expect(chmp).toContain('15 chiffres, en bas de vos factures');
  });
  it('le titre des photos de factures ne dit plus « 12 dernières »', () => {
    expect(lib).toContain("Vos factures d'électricité (une suffit, 12 c'est mieux)");
    expect(lib).not.toContain('Les 12 dernières factures');
  });
});

// R0-8 — en arabe, la police arabe du site (Noto Sans Arabic, auto-hébergée, global.css) passe EN TÊTE
// de la pile du questionnaire, pour les titres (`--font-display`), les cartes et les nombres
// (`--font-sans`) : sans cela Archivo, sans glyphe arabe, prenait chaque espace et chaque « … »
// du titre, mélangeant deux polices dans une même ligne arabe.
describe('questionnaire — R0-8 police arabe en tête', () => {
  const css = read('../src/components/questionnaire/QStyles.astro');
  const regle = css.slice(css.indexOf(":root[lang='ar'] .q-app"));
  it("la règle :root[lang='ar'] .q-app met Noto Sans Arabic avant Archivo et Hanken, pour les deux piles", () => {
    expect(css).toContain(":root[lang='ar'] .q-app");
    expect(regle).toMatch(/--font-sans:\s*'Noto Sans Arabic',\s*'Hanken Grotesk'/);
    expect(regle).toMatch(/--font-display:\s*'Noto Sans Arabic',\s*'Archivo'/);
  });
  it('la police est celle que le site embarque déjà (aucun nouveau fichier ni service externe)', () => {
    const global = read('../src/styles/global.css');
    expect(global).toContain("font-family: 'Noto Sans Arabic';");
    expect(global).toContain('/fonts/noto-sans-arabic-700.woff2');
    expect(regle).not.toMatch(/https?:|@import|@font-face/);
  });
});

// T1B-1 (tour 1, S2) — une carte à choix unique ne fait JAMAIS avancer deux fois : « Continuer » est
// caché pendant l'attente de l'avance automatique, une seule avance programmée à la fois, liée à
// l'écran touché, et la page sérialise la navigation (un seul « aller » en vol, garde d'arrivée).
describe('questionnaire — T1B-1 une carte à choix unique avance UNE fois', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });
  const monter = (occupe = () => false) => {
    document.body.innerHTML = `<section data-ecran="3"><div class="q-cartes" data-mode="unique" data-champ="mode_pompe">
      <button class="q-carte" data-valeur="existante" aria-pressed="false"></button>
      <button class="q-carte" data-valeur="neuve" aria-pressed="false"></button></div></section>`;
    const ordre: string[] = [];
    const avancer = vi.fn((el: HTMLElement) => ordre.push(`avancer:${el.closest<HTMLElement>('[data-ecran]')?.dataset.ecran}`));
    const programme = vi.fn((el: HTMLElement | null) => ordre.push(el ? 'programme' : 'programme:null'));
    const change = vi.fn(() => ordre.push('change'));
    const c = brancherControles({ interne: false, avancer, programme, change, occupe });
    const cartes = Array.from(document.querySelectorAll<HTMLButtonElement>('.q-carte'));
    return { c, cartes, avancer, programme, ordre };
  };

  it("l'avance est programmée AVANT le changement d'état (la page cache « Continuer » d'abord), puis part une fois depuis l'écran touché", () => {
    vi.useFakeTimers();
    const { cartes, avancer, ordre } = monter();
    cartes[0].click();
    expect(ordre).toEqual(['programme', 'change']);
    vi.advanceTimersByTime(DELAI_AVANCE_MS);
    expect(avancer).toHaveBeenCalledTimes(1);
    expect(ordre.at(-1)).toBe('avancer:3');
  });

  it('deux touchers rapides sur les cartes = une seule avance', () => {
    vi.useFakeTimers();
    const { cartes, avancer } = monter();
    cartes[0].click();
    vi.advanceTimersByTime(100);
    cartes[1].click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(avancer).toHaveBeenCalledTimes(1);
  });

  it("annuler() (arrivée sur un autre écran) éteint l'avance programmée", () => {
    vi.useFakeTimers();
    const { c, cartes, avancer } = monter();
    cartes[0].click();
    c.annuler();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(avancer).not.toHaveBeenCalled();
  });

  it("pendant qu'un écran s'enregistre et s'en va, un toucher de carte est ignoré", () => {
    vi.useFakeTimers();
    const { cartes, avancer, programme } = monter(() => true);
    cartes[1].click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(cartes[1].getAttribute('aria-pressed')).toBe('false');
    expect(programme).not.toHaveBeenCalled();
    expect(avancer).not.toHaveBeenCalled();
  });

  it('la page : « Continuer » caché pendant l’attente, un seul aller en vol, avance liée à son écran, garde d’arrivée', () => {
    expect(src).toContain('nextBtn.hidden = init.interne || fini || avanceEnAttente === currentIndex ||');
    expect(src).toContain('if (!nextBtn || navEnVol || fini || depuis !== currentIndex) return;');
    expect(src).toContain('avancer: (depuis) => void continuer(ecranDe(depuis)),');
    expect(src).toContain('if (performance.now() < gardeJusqua) return;');
    expect(src).toContain("nextBtn?.setAttribute('aria-disabled', 'true');");
    // Plus aucun « nextBtn.click() » programmatique : il doublait l'avance d'un toucher réflexe.
    expect(src).not.toContain('nextBtn?.click()');
  });
});

// Particulier, six écrans (décision de Reda du 08/12/2026 soir) : deux questions courtes par écran
// (facture + été, présence + équipements, compteur + batterie). Jamais d'avance seule tant que
// l'écran n'est pas complet, « Continuer » toujours là (data-multi), la voiture électrique
// « déjà là / prévue » sous les cases ne bloque rien.
describe('particulier — écrans à deux questions (data-multi)', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });
  const monter = () => {
    document.body.innerHTML = `<section data-ecran="2" data-multi="oui">
      <div data-recap-ligne="presence"><div class="q-cartes" data-mode="unique" data-champ="occupation_jour">
        <button class="q-carte" data-valeur="present" aria-pressed="false"></button></div></div>
      <div data-recap-ligne="equipements"><div class="q-cartes" data-mode="multiple" data-champ="equipements" data-repondu="non">
        <button class="q-carte" data-valeur="equip_voiture_electrique" aria-pressed="false"></button></div>
        <button class="q-lien" data-aucun="equipements"></button>
        <div id="q-ve-statut-wrap" class="hidden"><div class="q-cartes" data-mode="unique" data-champ="equip_ve_statut">
          <button class="q-carte" data-valeur="prevu" data-avance="non" aria-pressed="false"></button></div></div></div>
    </section>`;
    const avancer = vi.fn();
    brancherControles({ interne: false, avancer, change: () => {} });
    return { avancer, q: (s: string) => document.querySelector<HTMLButtonElement>(s)! };
  };

  it('« Aucun de ceux-là » avant la présence : pas d’avance (la question du dessus n’est pas sautée)', () => {
    vi.useFakeTimers();
    const { avancer, q } = monter();
    q('[data-aucun]').click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(avancer).not.toHaveBeenCalled();
    expect(q('[data-champ="equipements"]').dataset.repondu).toBe('oui');
    // La présence touchée ensuite complète l'écran : il avance, une fois.
    q('[data-valeur="present"]').click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS);
    expect(avancer).toHaveBeenCalledTimes(1);
  });

  it('la présence seule ne fait pas avancer tant que les cases n’ont pas de réponse', () => {
    vi.useFakeTimers();
    const { avancer, q } = monter();
    q('[data-valeur="present"]').click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(avancer).not.toHaveBeenCalled();
  });

  it('la carte « déjà là / prévue » n’avance jamais seule ; elle n’impose rien', async () => {
    vi.useFakeTimers();
    const { avancer, q } = monter();
    q('[data-valeur="present"]').click();
    q('[data-valeur="equip_voiture_electrique"]').click();
    q('#q-ve-statut-wrap').classList.remove('hidden');
    q('[data-valeur="prevu"]').click();
    vi.advanceTimersByTime(DELAI_AVANCE_MS * 3);
    expect(avancer).not.toHaveBeenCalled();
    const { choixUniqueManquant } = await import('../src/scripts/questionnaire/controles');
    q('[data-valeur="prevu"]').setAttribute('aria-pressed', 'false');
    expect(choixUniqueManquant(q('section'))).toBe(false); // « Continuer » reste là
  });

  it('balisage : les trois écrans regroupés sont data-multi, une ligne de récapitulatif par question', async () => {
    const res = read('../src/components/questionnaire/ParcoursResidentiel.astro');
    const { ECRANS_MULTI_PARTICULIER } = await import('../src/lib/questionnaireParcours');
    const { RECAP } = await import('../src/lib/questionnaireTextes');
    expect([...ECRANS_MULTI_PARTICULIER]).toEqual(['facture', 'presence', 'compteur']);
    expect(res).toContain("data-multi={e.genre === 'question' && multi(e.id) ? 'oui' : undefined}");
    const lignes = [...res.matchAll(/data-recap-ligne="([a-z_]+)"/g)].map((m) => m[1]);
    expect(lignes).toEqual(['facture', 'ete', 'presence', 'equipements', 'compteur', 'batterie']);
    for (const cle of lignes) expect(RECAP[cle]?.ar, cle).toBeTruthy();
    // Le libellé d'une question du particulier vient de RECAP (la page le lit avant l'agricole).
    expect(src).toContain('(!init.pro && RECAP[cle]?.[currentLang]) ||');
    // L'été : contrôle segmenté qui compte comme une réponse ; la voiture montrée seulement cochée.
    expect(res).toContain('<Segmente champ="ete"');
    expect(src).toContain("const v = choixSegment('ete');");
    expect(src).toContain("const cochee = init.interne || c.has('equip_voiture_electrique');");
  });
});

// T1A-1 / T1B-8 — la page branche le retour au récapitulatif (logique : indexApresModification,
// testée dans questionnaireParcours.test.ts) et dit « Revenir au récapitulatif » sur le bouton.
describe('questionnaire — T1A-1 corriger depuis le récapitulatif y ramène', () => {
  it('une ligne du récapitulatif photographie les écrans visibles ; « Continuer » suit indexApresModification', () => {
    expect(src).toContain('vusAuRecap = ecransVisibles(ecrans, coches(), init.interne);');
    expect(src).toContain('return indexApresModification(ecrans, currentIndex, c, vusAuRecap,');
    expect(src).toContain("if (ecrans[k]?.genre === 'recap') vusAuRecap = null;");
    expect(src).toContain('COQUE.revenirRecap[currentLang]');
  });
});

// T1A-2 — « Aucun de ceux-là » envoyé au serveur : le récapitulatif ne dit plus « Pas encore répondu ».
describe('questionnaire — T1A-2 « Aucun de ceux-là » au récapitulatif', () => {
  it('un choix multiple RÉPONDU sans case cochée se résume « Aucun » (FR/EN/AR)', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    expect(COQUE.recapAucun).toEqual({ fr: 'Aucun', en: 'None', ar: 'لا شيء' });
    expect(src).toContain(`el.querySelectorAll('.q-cartes[data-mode="multiple"][data-repondu="oui"]')`);
    expect(src).toContain('morceaux.push(COQUE.recapAucun[currentLang])');
  });
});

// T1A-7 / T1B-9 — « Continuer » sans réponse avançait sans un mot : le bouton le dit, sans bloquer.
describe('questionnaire — T1A-7 « Passer cette question » sur un écran sans réponse', () => {
  it('libellé FR/EN/AR ; recalculé à la frappe ; aucun blocage (le bouton reste actif)', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    expect(COQUE.passerQuestion).toEqual({ fr: 'Passer cette question', en: 'Skip this question', ar: 'تخطي هذا السؤال' });
    expect(src).toContain('question && !ecranARepondu(currentIndex)');
    expect(src).toContain('? COQUE.passerQuestion[currentLang]');
    expect(src).toContain('majLibelleBouton(); // « Passer cette question » ↔ « Continuer » pendant la frappe (T1A-7)');
    // Une réponse = saisie, carte, « Je ne sais pas », choix multiple répondu, segment de récap, photo, position.
    expect(src).toContain('.q-carte[aria-pressed="true"]:not(#q-ville-ouvrir), .q-cartes[data-mode="multiple"][data-repondu="oui"], .q-seg[data-recap] [aria-pressed="true"]');
    expect(src).toContain('(photoDataUrls[p.section]?.length ?? 0) > 0 || repondu[p.section] === true');
  });
});

// T1A-6 — écran de précision : l'en-tête dit « 2 sur 10 · précision k sur N », la barre avance d'une fraction.
describe('questionnaire — T1A-6 compteur des écrans de précision', () => {
  it('la page passe comptePrecision au libellé et remplit une fraction du segment suivant', () => {
    expect(src).toContain('const precision = fini || init.interne ? null : comptePrecision(ecrans, currentIndex, c, init.interne);');
    // Reste du tour 1 : la précision a sa ligne SOUS la barre (à côté, la barre tombait à 138 px).
    expect(src).toContain(': libelleCompte(n, total, currentLang);');
    expect(src).toContain('precisionEl.textContent = libellePrecision(precision, currentLang);');
    const entete = read('../src/components/questionnaire/QEnTete.astro');
    expect(entete).toContain('<p id="q-progress-precision" class="q-count q-count-precision" aria-live="polite" hidden></p>');
    expect(read('../src/components/questionnaire/QStyles.astro')).toContain('.q-count-precision { position: absolute; inset-inline-end: 0; top: calc(100% + 5px);');
    expect(src).toContain('const part = precision && k === faits ? Math.round((precision.n / (precision.total + 1)) * 100) : 0;');
  });
});

// T1B-5 — l'accueil agricole annonçait « 19 étapes » alors que le total suit les embranchements (14 à 20).
describe('questionnaire — T1B-5 accueil agricole sans nombre d’étapes', () => {
  it('l’agriculteur voit la durée seule ; le particulier garde « N questions, environ 1 à 2 minutes »', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    const accueil = read('../src/components/questionnaire/QAccueil.astro');
    // Raccourci du 08/12 au soir : 8 écrans de pompage au plus (21 avant), à peu près les mêmes réponses → 4 minutes.
    expect(COQUE.dureeAgri).toEqual({ fr: 'Environ 4 minutes', en: 'About 4 minutes', ar: 'حوالي 4 دقائق' });
    expect(accueil).toMatch(/\{agricole\s*\?\s*<span data-i18n data-en=\{COQUE\.dureeAgri\.en\}/);
    expect(accueil).toContain('{nb.fr}, {COQUE.dureeRes.fr.toLowerCase()}');
    // Six écrans courts (08/12/2026 soir) : durée recalculée honnêtement.
    expect(COQUE.dureeRes).toEqual({ fr: 'Environ 1 à 2 minutes', en: 'About 1 to 2 minutes', ar: 'من دقيقة إلى دقيقتين تقريباً' });
  });
});

// T1A-5 — un e-mail invalide était abandonné sans un mot (« Merci » affiché, rien envoyé).
describe('questionnaire — T1A-5 e-mail incomplet dit sous le champ', () => {
  it('message FR/EN/AR sous le champ, on reste sur l’écran ; vide = permis', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    const { cleanEmail } = await import('../src/lib/questionnaire');
    expect(COQUE.emailIncomplet.fr).toBe('Cette adresse e-mail semble incomplète');
    expect(COQUE.emailIncomplet.en).not.toBe(COQUE.emailIncomplet.fr);
    expect(COQUE.emailIncomplet.ar).not.toBe(COQUE.emailIncomplet.fr);
    expect(cleanEmail('pas-un-email')).toBeNull();
    const contact = read('../src/components/questionnaire/ChampsContact.astro');
    expect(contact).toContain('aria-describedby="q-email-err"');
    expect(contact).toContain('<p id="q-email-err" role="alert" class="q-erreur hidden" data-i18n data-en={COQUE.emailIncomplet.en}');
    expect(src).toContain("const faux = ici && !!champ && champ.value.trim() !== '' && !cleanEmail(champ.value);");
    expect(src).toContain('if (emailIncomplet()) return;');
  });
});

// T1A-4 — l'adresse tapée disparaissait au partage de position ; la ligne « Position » répétait le bouton.
describe('questionnaire — T1A-4 position au récapitulatif', () => {
  it('« Position partagée » puis ville + adresse, jamais le texte de la carte GPS ; adresse tapée gardée à l’écran', () => {
    expect(src).toContain(`.q-carte[aria-pressed="true"]:not(#q-ville-ouvrir):not(#q-gps-btn) .q-t1`);
    expect(src).toContain("if (el.querySelector('#q-gps-btn') && fieldVal('q-gps-lat')) morceaux.push(POSITION_PARTAGEE[currentLang]);");
    expect(src).toContain("$('q-adresse-wrap')?.classList.toggle('hidden', !tapee && !!($('q-gps-lat') as HTMLInputElement | null)?.value);");
  });
});

// T1A-8 / T1B-10 — arabe : flèche retour non retournée (deux retournements s'annulaient), « 7.58980- »,
// lien d'évitement en français. La coche des cartes reste non retournée (règle de QStyles, mesurée).
describe('questionnaire — T1A-8 arabe : flèche, coordonnées, lien d’évitement', () => {
  it('la flèche retour n’a plus que le retournement de global.css', () => {
    const entete = read('../src/components/questionnaire/QEnTete.astro');
    expect(entete).toContain('<Picto nom="retour" />');
    expect(entete).not.toContain('rotate-180');
    const global = read('../src/styles/global.css');
    expect(global).toContain('[dir="rtl"] button svg[aria-hidden="true"]:not([fill="currentColor"]) {');
  });
  it('coordonnées dans un dir="ltr", lien d’évitement traduit', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    // Plus aucune coordonnée montrée au client (T1A-11) : le bandeau dit seulement « Position partagée ✓ ».
    expect(src).toContain('el.textContent = messagePositionEnregistree(positionVue.lat, positionVue.lng, currentLang);');
    expect(src).toContain('if (evitement) evitement.textContent = COQUE.allerAuContenu[lang];');
    expect(COQUE.allerAuContenu.fr).toBe('Aller au contenu');
    expect(COQUE.allerAuContenu.ar).not.toBe(COQUE.allerAuContenu.fr);
  });
});

// T1B-12 — récapitulatif : « Facultatif » pour un écran facultatif vide ; « 2 photos ajoutées ».
describe('questionnaire — T1B-12 récapitulatif : facultatif et accord des photos', () => {
  it('textes FR/EN/AR et câblage', async () => {
    const { COQUE } = await import('../src/lib/questionnaireTextes');
    expect(COQUE.recapFacultatif).toEqual({ fr: 'Facultatif', en: 'Optional', ar: 'اختياري' });
    expect(COQUE.photosDeux.fr).toBe('2 photos ajoutées');
    expect(COQUE.photosN.fr.replace('{n}', '3')).toBe('3 photos ajoutées');
    // C-8 : la ligne est construite par ligneRecap ; une réponse non gardée reste « Pas encore répondu ».
    expect(src).toContain('const facultatifVide = vide && !nonEnregistres.has(e.id) && ecranFacultatif(e);');
    expect(src).toContain('photosGardees[section] = (photosGardees[section] ?? 0) + 1;');
    expect(src).toContain('.reduce((t, p) => t + Math.max(1, photosGardees[p.section] ?? 0), 0);');
  });
});
