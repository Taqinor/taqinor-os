/**
 * Script client de /questionnaire/<token> (L5, 08/12/2026, direction B « Cinéma »).
 *
 * La page rend TOUS les écrans du parcours (`data-ecran` = index dans le parcours ;
 * 0 = l'accueil) ; ce script n'en montre qu'un à la fois, tient la barre d'étapes et
 * le « n sur N », et POSTe chaque part de l'écran (une section à la fois, le contrat
 * POST ne bouge pas). Un écran du particulier n'envoie QUE ses propres colonnes
 * (`restreindre` / `limiterVu`) : le serveur n'écrase jamais par du vide.
 *
 * Aperçu interne : tous les écrans visibles d'un coup, contrôles désactivés, aucun POST.
 */
import {
  EQUIPEMENT_KEYS,
  buildQuestionnairePostBody,
  cleanEmail,
  envoyerSectionQuestionnaire,
  isEmptyPostBody,
  isValidPhotoDataUrl,
  isPhotoSection,
  detectQuestionnaireLang,
  messageErreurQuestionnaire,
  messageGps,
  messagePositionEnregistree,
  libelleAttribut,
  type QuestionnaireLang,
  type QuestionnaireSectionId,
} from '../../lib/questionnaire';
import {
  type EcranParcours,
  champsEnvoyes,
  compteEtape,
  comptePrecision,
  ecranFacultatif,
  ecranRepondu,
  ecranVisible,
  ecransVisibles,
  factureMensuelle,
  indexApresModification,
  indexPrecedent,
  indexSuivant,
  libelleBouton,
  libelleCompte,
  libellePrecision,
  limiterVu,
  lireMontant,
  montantsFacture,
  restreindre,
} from '../../lib/questionnaireParcours';
import { COQUE, RECAP } from '../../lib/questionnaireTextes';
import { champsPosesAgricoles, etatAgricole } from '../../lib/questionnaireParcoursAgricole';
import { RECAP_AGRICOLE } from '../../lib/questionnaireTextesAgricole';
import { avecUnite, recapPro } from '../../lib/questionnaireTextesPro';
// LANE T-WEB (25/08/2026) — empreinte d'appareil anonyme, additive (voir
// lib/visite.ts) : jointe aux POST de réponses, jamais à un aperçu interne
// (postSection le refuse déjà avant d'y arriver, cf. init.interne ci-dessous).
import { appareilId } from '../../lib/visite';
import { brancherControles, choixCarte, choixMultiples, choixSegment, choixUniqueManquant } from './controles';
import { brancherPro, conditionsProDom, lirePro } from './pro';

interface QInit {
  sections: QuestionnaireSectionId[];
  /** Le parcours (lib/questionnaireParcours.ts) — l'unité de LECTURE. */
  ecrans: EcranParcours[];
  prefill: Record<string, unknown>;
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>;
  interne: boolean;
  residentiel: boolean;
  /** Lien commercial / industriel : parcours pro, une question par écran (scripts/questionnaire/pro.ts). */
  pro?: boolean;
  entreprise: string;
  prenom: string;
  token: string;
  apiBase: string;
  startIndex: number;
}

/** R0-3 — une photo qui n'est pas partie après 15 s est abandonnée : le client n'attend jamais dans le vide. */
const DELAI_PHOTO_MS = 15_000;
/** T1B-1 — juste après l'arrivée sur un écran, un toucher « réflexe » resté du choix précédent
 *  ne fait pas avancer une seconde fois (`aria-disabled` : un vrai toucher est ignoré, un robot attend). */
const GARDE_ARRIVEE_MS = 400;

const POSITION_PARTAGEE = { fr: 'Position partagée', en: 'Position shared', ar: 'تمت مشاركة الموقع' } as const;

const init = (window as unknown as { __Q_INIT__?: QInit }).__Q_INIT__;

// ── Lecture du DOM (hors de collectSectionRaw : la garde de parité le découpe) ──
const $ = (id: string) => document.getElementById(id);
function fieldVal(id: string): string {
  const el = $(id) as HTMLInputElement | HTMLSelectElement | null;
  return el ? el.value : '';
}
function numOrUndef(id: string): string | undefined {
  const v = fieldVal(id);
  return v === '' ? undefined : v;
}
function radioValue(name: string): string | undefined {
  const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`);
  return el ? el.value : undefined;
}
/** Montant tapé (espaces, virgule, chiffres arabes acceptés) → nombre, sinon rien. */
function montant(id: string): number | undefined {
  return lireMontant(fieldVal(id)) ?? undefined;
}
/** Décision de Reda (08/12/2026) : une facture de 2 mois part ramenée au mois. */
function montantMensuel(id: string): number | undefined {
  return factureMensuelle(lireMontant(fieldVal(id)), Number(choixSegment('periode')) || 1) ?? undefined;
}
/** Été (contrôle segmenté sous le montant) → `ete_differente` : pareil = non ; plus ou moins cher = oui. */
function eteDifferente(): string | undefined {
  const v = choixSegment('ete');
  return v === 'pareil' ? 'non' : v === 'plus' || v === 'moins' ? 'oui' : undefined;
}
/** Équipement coché → 'oui' / 'non' ; rien tant que le groupe n'a jamais été répondu. */
function equipement(cle: string): string | undefined {
  const choisis = choixMultiples('equipements');
  return choisis === undefined ? undefined : choisis.includes(cle) ? 'oui' : 'non';
}
/** Parcours agricole : la carte choisie, sinon la réponse déjà connue (écran non servi). */
function reponseAgricole(cle: string): string {
  const v = choixCarte(cle) ?? init?.prefill[cle];
  return typeof v === 'string' ? v : '';
}
/** Texte de la langue visible d'un élément `data-i18n` (après prepareI18n). */
function texteVisible(el: Element | null | undefined): string {
  if (!el) return '';
  const visible = Array.from(el.children).find((s) => s instanceof HTMLElement && s.tagName === 'SPAN' && !s.hidden);
  return (visible ?? el).textContent?.trim() ?? '';
}

function boot(init: QInit) {
  const ecrans = init.ecrans;
  const repondu: Partial<Record<QuestionnaireSectionId, boolean>> = { ...init.repondu };
  const touched = new Set<QuestionnaireSectionId>();
  const photoDataUrls: Partial<Record<QuestionnaireSectionId, string[]>> = {}; // CQSTW4 — plusieurs fichiers
  const photosGardees: Partial<Record<QuestionnaireSectionId, number>> = {}; // T1B-12 — fichiers gardés par le serveur
  let currentIndex = Math.min(Math.max(0, init.startIndex), ecrans.length - 1);
  let fini = false;
  let devisPossible = false; // CQSTW2 — dernière réponse serveur
  // R0-2 — écrans dont une réponse n'a PAS été gardée par le serveur : jamais « enregistrée », jamais au récapitulatif.
  const nonEnregistres = new Set<string>();
  // T1B-1 — navigation sérialisée : un seul « aller » en vol ; l'écran dont une carte à choix
  // unique va avancer seule cache « Continuer » jusqu'à l'arrivée ; garde courte après l'arrivée.
  let navEnVol = false;
  let avanceEnAttente = -1;
  let gardeJusqua = 0;
  let minuteurGarde: number | undefined;
  // T1A-1 — écran ouvert depuis le récapitulatif : écrans visibles à ce moment (null = parcours normal).
  let vusAuRecap: Set<number> | null = null;

  const ecranEls = Array.from(document.querySelectorAll<HTMLElement>('[data-ecran]'));
  const progressLabelEl = $('q-progress-label');
  const precisionEl = $('q-progress-precision');
  const stepsEl = $('q-steps');
  const prevBtn = $('q-prev') as HTMLButtonElement | null;
  const nextBtn = $('q-next') as HTMLButtonElement | null;
  const nextLabelEl = $('q-next-label');
  const nextSpinnerEl = $('q-next-spinner');
  const savedEl = $('q-saved')?.firstElementChild as HTMLElement | null;
  const sectionErrEl = $('q-section-err');
  const passerEl = $('q-passer');
  const doneEl = $('q-done');
  const scrollEl = $('q-scroll');

  /** Équipements cochés EN CE MOMENT (les écrans de précision en dépendent), plus l'état
   *  agricole « colonne=valeur » (alimentation actuelle, mode de pompe : écrans conditionnels) ;
   *  au pro, les jetons de condition (`tension:mt`, `cat:hotel`…) lus dans les réponses. */
  const coches = (): Set<string> => init.pro ? conditionsProDom(init.prefill) : new Set([
    ...(choixMultiples('equipements')?.filter((k) => k) ?? []),
    ...etatAgricole(reponseAgricole),
  ]);
  const elsDe = (k: number) => ecranEls.filter((el) => Number(el.dataset.ecran) === k);

  /** Sections de l'écran courant — l'écran est l'unité de LECTURE, la section reste
   *  l'unité d'ENREGISTREMENT (un POST par section). */
  function activeSectionIds(): QuestionnaireSectionId[] {
    return (ecrans[currentIndex]?.parts ?? []).map((p) => p.section);
  }
  /** Colonnes qu'une part de l'écran courant envoie (absent = toute la section) ; agricole : jamais celles
   *  d'un bloc replié de l'écran (plaque d'une pompe neuve, compteur d'une rivière…). */
  function champsDeLaPart(section: QuestionnaireSectionId): readonly string[] | undefined {
    const e = ecrans[currentIndex];
    const part = e?.parts.find((p) => p.section === section);
    return e && part ? champsPosesAgricoles(e.id, champsEnvoyes(e, part), reponseAgricole) : undefined;
  }

  // ── i18n fr/en/ar (même mécanique que /devis/mon-toit, étendue à 3 langues) ──
  let currentLang: QuestionnaireLang = 'fr';
  const i18nTriples: Array<{ fr: HTMLElement; en: HTMLElement; ar: HTMLElement }> = [];
  /** C-18 — typographie française : l'espace avant « : ; ? ! » devient insécable, un signe ne commence
   *  jamais une ligne (« ? » orphelin). Une passe pour tout texte traduit, quel que soit le parcours. */
  function insecablesFr(el: Element) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.textContent = (n.textContent ?? '').replace(/ (?=[:;?!])/g, '\u00a0');
  }
  function prepareI18n() {
    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
      const enText = el.dataset.en;
      const arText = el.dataset.ar;
      if (typeof enText !== 'string' && typeof arText !== 'string') return;
      const frSpan = document.createElement('span');
      frSpan.innerHTML = el.innerHTML;
      insecablesFr(frSpan);
      const enSpan = document.createElement('span');
      enSpan.textContent = enText || frSpan.textContent || '';
      enSpan.hidden = true;
      const arSpan = document.createElement('span');
      arSpan.textContent = arText || frSpan.textContent || '';
      arSpan.hidden = true;
      el.textContent = '';
      el.append(frSpan, enSpan, arSpan);
      i18nTriples.push({ fr: frSpan, en: enSpan, ar: arSpan });
    });
  }
  // CQSTW17 : l'adresse n'est plus demandée une fois la position captée — sauf si le client l'a
  // déjà tapée : elle reste visible (T1A-4, elle ne disparaît plus sous ses yeux).
  function majAdresse() {
    const tapee = fieldVal('q-adresse').trim() !== '';
    $('q-adresse-wrap')?.classList.toggle('hidden', !tapee && !!($('q-gps-lat') as HTMLInputElement | null)?.value);
  }
  /**
   * T1A-8 — aperçu de la position : les coordonnées dans un `dir="ltr"` (en arabe, « -7.58980 » et
   * plus « 7.58980- ») ; redit dans la langue choisie quand le client change de langue.
   */
  let positionVue: { lat: number; lng: number } | null = null;
  function afficherPosition() {
    const el = $('q-gps-preview');
    if (!el || !positionVue) return;
    el.textContent = messagePositionEnregistree(positionVue.lat, positionVue.lng, currentLang);
  }
  function applyLang(lang: QuestionnaireLang) {
    currentLang = lang;
    // T1A-8 — le lien d'évitement de la mise en page (« Aller au contenu ») suit la langue.
    const evitement = document.querySelector('a.skip-link');
    if (evitement) evitement.textContent = COQUE.allerAuContenu[lang];
    afficherPosition();
    try { localStorage.setItem('q-lang', lang); } catch { /* navigation privée : langue non gardée */ }
    const isAr = lang === 'ar';
    i18nTriples.forEach(({ fr, en, ar }) => {
      fr.hidden = lang !== 'fr';
      en.hidden = lang !== 'en';
      ar.hidden = lang !== 'ar';
    });
    // CIW406 — les <option> ne portent que du texte : libellé posé selon la langue.
    document.querySelectorAll<HTMLOptionElement>('option[data-fr]').forEach((o) => {
      o.textContent = (lang === 'en' ? o.dataset.en : lang === 'ar' ? o.dataset.ar : o.dataset.fr) || o.dataset.fr || '';
    });
    document.querySelectorAll<HTMLElement>('[data-attr]').forEach((el) => {
      const [attr, cle] = (el.dataset.attr || '').split(':');
      if (attr && cle) el.setAttribute(attr, libelleAttribut(cle, lang));
    });
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    const root = document.querySelector('section.q-app');
    if (root instanceof HTMLElement) root.dir = isAr ? 'rtl' : 'ltr';
    for (const [id, on] of [
      ['q-lang-fr', lang === 'fr'],
      ['q-lang-en', lang === 'en'],
      ['q-lang-ar', lang === 'ar'],
    ] as const) {
      $(id)?.setAttribute('aria-pressed', String(on));
    }
    majChrome();
  }

  // ── En-tête (barre d'étapes, « n sur N », retour) et pied (bouton principal) ──
  function majChrome() {
    const e = ecrans[currentIndex];
    const c = coches();
    const { n, total } = compteEtape(ecrans, currentIndex, c, init.interne);
    const surRecap = e?.genre === 'recap';
    const faits = fini || surRecap ? total : Math.max(0, n);
    // T1A-6 — sur un écran de précision, la barre avance d'une fraction du segment suivant.
    const precision = fini || init.interne ? null : comptePrecision(ecrans, currentIndex, c, init.interne);
    if (stepsEl) {
      if (stepsEl.childElementCount !== total) stepsEl.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
      Array.from(stepsEl.children).forEach((seg, k) => {
        seg.classList.toggle('on', k < faits);
        const part = precision && k === faits ? Math.round((precision.n / (precision.total + 1)) * 100) : 0;
        (seg as HTMLElement).style.background = part > 0
          ? `linear-gradient(to ${currentLang === 'ar' ? 'left' : 'right'}, var(--q-accent) ${part}%, var(--q-line) ${part}%)`
          : '';
      });
      stepsEl.classList.toggle('invisible', init.interne || currentIndex === 0 || fini);
    }
    // C-10 — l'écran facultatif du pro n'a pas de numéro : « Facultatif » (jamais « 14 sur 13 »).
    if (progressLabelEl) progressLabelEl.textContent = init.interne || fini ? '' : e?.facultatif ? COQUE.recapFacultatif[currentLang] : libelleCompte(n, total, currentLang);
    // « précision 1 sur 4 » sous la barre (à côté, il réduisait la barre à 138 px sur un téléphone).
    if (precisionEl) {
      precisionEl.textContent = libellePrecision(precision, currentLang);
      precisionEl.hidden = !precisionEl.textContent;
    }
    if (prevBtn) prevBtn.hidden = init.interne || fini || indexPrecedent(ecrans, currentIndex, c) === -1;
    majLibelleBouton();
    if (nextBtn) {
      const courant = elsDe(currentIndex);
      nextBtn.hidden = init.interne || fini || avanceEnAttente === currentIndex || courant.some((el) => choixUniqueManquant(el));
      nextBtn.parentElement?.classList.toggle('hidden', init.interne || fini);
    }
    const ete = choixSegment('ete');
    $('q-facture-ete-wrap')?.classList.toggle('hidden', ete !== 'plus' && ete !== 'moins');
    // Voiture électrique : « déjà là / prévue » sous les cases, seulement cochée (jamais bloquant) ;
    // décochée, le choix est retiré (ni envoyé, ni au récapitulatif).
    const voiture = $('q-ve-statut-wrap');
    if (voiture) {
      const cochee = init.interne || c.has('equip_voiture_electrique');
      voiture.classList.toggle('hidden', !cochee);
      if (!cochee) voiture.querySelectorAll('.q-carte').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    }
    pro?.maj();
    if (surRecap) renderRecap();
  }

  /** Bouton principal : « Revenir au récapitulatif » (T1A-1), « Passer cette question » sur un
   *  écran encore sans réponse (T1A-7 — jamais bloquant), sinon Continuer / Terminer / Envoyer. */
  function majLibelleBouton() {
    const e = ecrans[currentIndex];
    if (!nextLabelEl || !e) return;
    const question = e.genre === 'question';
    const versRecap = vusAuRecap !== null && question && ecrans[destination()]?.genre === 'recap';
    nextLabelEl.textContent = versRecap
      ? COQUE.revenirRecap[currentLang]
      : question && !ecranARepondu(currentIndex)
        ? COQUE.passerQuestion[currentLang]
        : libelleBouton(e.genre, indexSuivant(ecrans, currentIndex, coches()) === -1, currentLang);
  }

  /** Un élément replié DANS l'écran (montant d'été sans « plus cher », bloc ville fermé) ne compte pas. */
  const replie = (n: Element, el: Element): boolean => {
    const cache = n.closest('.hidden');
    return !!cache && cache !== el && el.contains(cache);
  };

  /** L'écran `k` porte-t-il une réponse EN CE MOMENT (saisie, carte, « Je ne sais pas », photo, position) ? */
  function ecranARepondu(k: number): boolean {
    // Photo : en file pour cet écran, ou déjà gardée par le serveur.
    const photo = (ecrans[k]?.parts ?? []).some((p) => isPhotoSection(p.section) && ((photoDataUrls[p.section]?.length ?? 0) > 0 || repondu[p.section] === true));
    return photo || elsDe(k).some((el) =>
      Array.from(el.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]')).some((inp) => inp.value.trim() !== '' && !replie(inp, el))
      || Array.from(el.querySelectorAll('.q-carte[aria-pressed="true"]:not(#q-ville-ouvrir), .q-cartes[data-mode="multiple"][data-repondu="oui"], .q-seg[data-recap] [aria-pressed="true"]')).some((n) => !replie(n, el))
      || (!!el.querySelector('#q-gps-btn') && fieldVal('q-gps-lat') !== ''));
  }

  function renderStep(focus = false) {
    sectionErrEl?.classList.add('hidden');
    passerEl?.classList.add('hidden');
    const c = coches();
    ecranEls.forEach((fs) => {
      const idx = Number(fs.dataset.ecran);
      const e = ecrans[idx];
      const visible = !fini && !!e && (init.interne ? ecranVisible(e, c, true) : idx === currentIndex);
      fs.classList.toggle('hidden', !visible);
    });
    majChrome();
    majAdresse();
    if (focus) {
      scrollEl?.scrollTo({ top: 0 });
      elsDe(currentIndex)[0]?.querySelector<HTMLElement>('.q-h1')?.focus({ preventScroll: true });
    }
  }

  // ── Récapitulatif : une ligne par question visible, un toucher pour y revenir ──
  /** Résumé de l'écran `k` — ou, au pro, d'UNE question d'un écran qui en pose plusieurs (`dans`). */
  function resumeEcran(k: number, dans: Element[] = elsDe(k)): string {
    const morceaux: string[] = [];
    // Sections photo dont le bouton est dans ce qui est résumé (une ligne de question ou l'écran).
    const photosDe = (ecrans[k]?.parts ?? []).filter((p) => dans.some((el) => el.querySelector(`[data-photo-input="${p.section}"]`)));
    for (const el of dans) {
      // T1A-4 — la carte GPS ne se résume pas par son texte de bouton : « Position partagée », puis la
      // ville et l'adresse tapées.
      if (el.querySelector('#q-gps-btn') && fieldVal('q-gps-lat')) morceaux.push(POSITION_PARTAGEE[currentLang]);
      el.querySelectorAll('.q-carte[aria-pressed="true"]:not(#q-ville-ouvrir):not(#q-gps-btn) .q-t1').forEach((t) => morceaux.push(texteVisible(t)));
      // T1A-2 — choix multiple répondu sans aucune case (« Aucun de ceux-là ») : « Aucun », pas « Pas encore répondu ».
      el.querySelectorAll('.q-cartes[data-mode="multiple"][data-repondu="oui"]').forEach((g) => {
        if (!replie(g, el) && !g.querySelector('.q-carte[aria-pressed="true"]')) morceaux.push(COQUE.recapAucun[currentLang]);
      });
      el.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]').forEach((inp) => {
        // Une saisie repliée DANS l'écran (montant d'été sans « plus cher ») ne compte pas.
        if (!inp.value || replie(inp, el)) return;
        const unite = texteVisible(inp.parentElement?.querySelector('.q-unite'));
        morceaux.push(unite ? avecUnite(inp.value, unite, currentLang) : inp.value); // C-21 : « 1 chambre », « 40 غرفة », « 22 000 DH »
      });
      el.querySelectorAll(morceaux.length > 0 ? '.q-seg [aria-pressed="true"]' : '.q-seg[data-recap] [aria-pressed="true"]').forEach((t) => morceaux.push(texteVisible(t)));
      // Une photo compte seulement quand le serveur l'a GARDÉE (`repondu`), pas quand elle est choisie —
      // et une seule fois : sur le premier écran visible qui l'offre (pro : montant puis kVA).
      for (const p of photosDe) if (photoIci(k, p.section)) morceaux.push(COQUE.photoChoisie[currentLang]);
    }
    // T1B-12 — le nombre s'accorde : plusieurs photos gardées sur l'écran → « 2 photos ajoutées ».
    const photos = photosDe
      .filter((p) => photoIci(k, p.section))
      .reduce((t, p) => t + Math.max(1, photosGardees[p.section] ?? 0), 0);
    if (photos > 1) {
      const une = COQUE.photoChoisie[currentLang];
      const accord = photos === 2 ? COQUE.photosDeux[currentLang] : COQUE.photosN[currentLang].replace('{n}', String(photos));
      return [...new Set(morceaux.map((m) => (m === une ? accord : m)).filter(Boolean))].join(' · ');
    }
    return [...new Set(morceaux.filter(Boolean))].join(' · ');
  }
  /** Photo gardée par le serveur, résumée sur l'écran `k` seulement s'il est le premier visible à l'offrir. */
  function photoIci(k: number, section: QuestionnaireSectionId): boolean {
    if (!isPhotoSection(section) || repondu[section] !== true) return false;
    const c = coches();
    return ecrans.findIndex((e) => e.genre === 'question' && ecranVisible(e, c) && e.parts.some((p) => p.section === section)) === k;
  }
  /** Une ligne du récapitulatif (un toucher rouvre l'écran `k`). « Pas encore répondu » et
   *  « Facultatif » se lisent autrement qu'une réponse (C-8 : `q-rv-vide`). */
  function ligneRecap(k: number, e: EcranParcours, libelleTexte: string, resumeBrut: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    const libelle = Object.assign(document.createElement('span'), { className: 'q-rl', textContent: libelleTexte });
    const vide = !resumeBrut;
    // T1B-12 — un écran facultatif laissé vide dit « Facultatif », pas « Pas encore répondu » (une
    // réponse non gardée par le serveur reste « Pas encore répondu »).
    const facultatifVide = vide && !nonEnregistres.has(e.id) && ecranFacultatif(e);
    const texte = facultatifVide ? COQUE.recapFacultatif[currentLang] : vide ? COQUE.recapVide[currentLang] : resumeBrut;
    const valeur = Object.assign(document.createElement('span'), { className: vide ? 'q-rv q-rv-vide' : 'q-rv', textContent: texte });
    b.setAttribute('aria-label', `${COQUE.recapModifier[currentLang]} — ${libelle.textContent} : ${valeur.textContent}`);
    b.append(libelle, valeur);
    b.addEventListener('click', () => {
      if (navEnVol) return;
      vusAuRecap = ecransVisibles(ecrans, coches(), init.interne);
      aller(k);
    });
    return b;
  }
  function renderRecap() {
    const box = $('q-recap');
    if (!box) return;
    const c = coches();
    const lignes: HTMLElement[] = [];
    // C-8 — pro : aucune consommation (ni montant, ni kWh, ni photo de facture) → dit en clair, sans bloquer.
    const alerte = pro?.alerteConso(currentLang, repondu.photo_factures === true);
    if (alerte) lignes.push(Object.assign(document.createElement('p'), { className: 'q-recap-alerte', textContent: alerte }));
    ecrans.forEach((e, k) => {
      if (e.genre !== 'question' || !ecranVisible(e, c)) return;
      const gardee = !nonEnregistres.has(e.id);
      // Un écran qui pose plusieurs questions (pro ; culture + surface de l'agriculteur) : une ligne par question visible.
      const el = elsDe(k)[0];
      const questions = el?.hasAttribute('data-multi')
        ? Array.from(el.querySelectorAll<HTMLElement>('[data-recap-ligne]')).filter((w) => !replie(w, el))
        : [];
      if (questions.length > 0) {
        for (const w of questions) {
          const cle = w.dataset.recapLigne ?? '';
          // Particulier (écrans à deux questions, 08/12/2026) : le libellé de la question dans RECAP.
          lignes.push(ligneRecap(k, e, (!init.pro && RECAP[cle]?.[currentLang]) || ((init.pro ? recapPro(cle) : RECAP_AGRICOLE[cle])?.[currentLang] ?? cle), gardee ? (pro?.resume(cle, currentLang) ?? resumeEcran(k, [w])) : ''));
        }
        return;
      }
      const libelle = (RECAP[e.id] ?? RECAP_AGRICOLE[e.id] ?? recapPro(e.id))?.[currentLang] ?? e.id;
      lignes.push(ligneRecap(k, e, libelle, gardee ? (pro?.resume(e.id, currentLang) ?? resumeEcran(k)) : ''));
    });
    box.replaceChildren(...lignes);
  }

  // ── Aperçu interne : tout visible, contrôles désactivés, jamais de POST ──
  if (init.interne) {
    document.querySelector('.q-app')?.classList.add('q-apercu-interne');
    document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('[data-ecran] input, [data-ecran] select, [data-ecran] button').forEach((el) => {
      if (el.classList.contains('q-lang-btn')) return;
      el.disabled = true;
    });
  }

  prepareI18n();
  $('q-lang-fr')?.addEventListener('click', () => applyLang('fr'));
  $('q-lang-en')?.addEventListener('click', () => applyLang('en'));
  $('q-lang-ar')?.addEventListener('click', () => applyLang('ar'));

  // Toute interaction dans un écran marque ses sections « touchées » (re-POST au Continuer).
  const toucher = (el: Element) => {
    const fs = el.closest<HTMLElement>('[data-ecran]');
    if (!fs) return;
    for (const p of ecrans[Number(fs.dataset.ecran)]?.parts ?? []) touched.add(p.section);
  };
  ecranEls.forEach((fs) => {
    fs.addEventListener('input', (ev) => {
      if (ev.target instanceof Element) toucher(ev.target);
      majLibelleBouton(); // « Passer cette question » ↔ « Continuer » pendant la frappe (T1A-7)
    });
    fs.addEventListener('change', (ev) => ev.target instanceof Element && toucher(ev.target));
  });

  const pro = init.pro ? brancherPro({
    interne: init.interne,
    prefill: () => init.prefill,
    change: (el) => {
      toucher(el);
      majChrome();
    },
    avancer: () => void continuer(currentIndex),
  }) : null;

  /** Index de l'écran qui porte `el`. */
  const ecranDe = (el: Element): number => Number(el.closest<HTMLElement>('[data-ecran]')?.dataset.ecran ?? -1);

  const controles = brancherControles({
    interne: init.interne,
    // L'avance automatique ne vaut que pour l'écran où la carte a été touchée (T1B-1).
    avancer: (depuis) => void continuer(ecranDe(depuis)),
    programme: (el) => {
      avanceEnAttente = el ? ecranDe(el) : -1;
    },
    occupe: () => navEnVol,
    change: (el) => {
      toucher(el);
      majChrome();
      if (el.closest('.q-seg[data-seg="ete"]') && !$('q-facture-ete-wrap')?.classList.contains('hidden')) $('q-facture-ete')?.focus();
      // Agricole : les blocs `data-si` de l'écran se replient / s'ouvrent AVANT de chercher la question suivante.
      document.dispatchEvent(new Event('q:etat'));
      montrerQuestionSuivante(el);
    },
  });

  /** Écran à plusieurs questions (tour 2, relecteur E) : une carte touchée amène à l'écran la
   *  question suivante encore sans réponse — sous le pli, elle se sautait d'un « Continuer ». */
  function montrerQuestionSuivante(el: Element) {
    const fs = el.closest<HTMLElement>('[data-ecran][data-multi="oui"]');
    const bloc = el.closest<HTMLElement>('[data-recap-ligne]');
    if (!fs || !bloc || init.interne) return;
    const sansReponse = blocsSansReponse(fs);
    const apres = sansReponse.find((b) => bloc.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (apres) amener(apres);
  }

  /** Questions visibles d'un écran encore sans réponse (ni carte, ni saisie). */
  function blocsSansReponse(fs: HTMLElement): HTMLElement[] {
    return Array.from(fs.querySelectorAll<HTMLElement>('[data-recap-ligne]'))
      .filter((b) => !b.closest('.hidden') && !b.closest('details:not([open])'))
      .filter((b) => !b.querySelector('[aria-pressed="true"], .q-cartes[data-mode="multiple"][data-repondu="oui"]')
        && !Array.from(b.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]')).some((i) => i.value.trim() !== ''));
  }

  const amener = (b: HTMLElement) => {
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    b.scrollIntoView({ block: 'center', behavior: reduit ? 'auto' : 'smooth' });
  };

  /** « Continuer » sur un écran à plusieurs questions dont une, sans réponse, n'est pas à l'écran :
   *  le premier toucher la montre, le second avance (jamais bloquant). Une fois par écran. */
  const questionMontree = new Set<number>();
  function questionCacheeAMontrer(k: number): boolean {
    const fs = elsDe(k).find((el) => el.dataset.multi === 'oui');
    if (!fs || questionMontree.has(k) || !ecranARepondu(k)) return false;
    const cachee = blocsSansReponse(fs).find((b) => {
      const r = b.getBoundingClientRect();
      const pied = nextBtn?.parentElement?.getBoundingClientRect().top ?? window.innerHeight;
      return r.bottom > pied + 4 || r.top < 0;
    });
    if (!cachee) return false;
    questionMontree.add(k);
    amener(cachee);
    return true;
  }


  // ── GPS : partage immédiat + aperçu + POST section (pas d'attente du Continuer) ──
  $('q-gps-btn')?.addEventListener('click', () => {
    if (init.interne) return;
    const previewEl = $('q-gps-preview');
    const errEl = $('q-gps-error');
    errEl?.classList.add('hidden');
    if (!('geolocation' in navigator)) {
      if (errEl) {
        errEl.textContent = messageGps('indisponible', currentLang);
        errEl.classList.remove('hidden');
      }
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const latEl = $('q-gps-lat') as HTMLInputElement | null;
        const lngEl = $('q-gps-lng') as HTMLInputElement | null;
        if (latEl) latEl.value = String(lat);
        if (lngEl) lngEl.value = String(lng);
        if (previewEl) {
          positionVue = { lat, lng };
          afficherPosition();
          previewEl.classList.remove('hidden');
        }
        $('q-gps-btn')?.setAttribute('aria-pressed', 'true');
        touched.add('gps');
        majAdresse();
        majLibelleBouton();
        const result = await postSection('gps', champsDeLaPart('gps'));
        if (result.envoye && !result.manquantes) {
          repondu.gps = true;
          touched.delete('gps'); // déjà parti : « Continuer » ne le renvoie pas une seconde fois
          montrerEnregistre();
        }
      },
      () => {
        if (errEl) {
          errEl.textContent = messageGps('refuse', currentLang);
          errEl.classList.remove('hidden');
        }
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });

  // ── Photos : capture/choix → redimensionnement client → aperçu ──
  async function resizeImage(file: File, maxDim = 1600, quality = 0.82): Promise<string> {
    const dataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  // Une section photo peut être offerte sur deux écrans (pro : la facture sous le montant et sous
  // les kVA) : une seule file par section, la liste et l'aperçu redits sur chaque écran.
  document.querySelectorAll<HTMLInputElement>('input[data-photo-input]').forEach((input) => {
    const section = input.dataset.photoInput as QuestionnaireSectionId;
    const tous = (attr: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-photo-${attr}="${section}"]`));
    input.addEventListener('change', async () => {
      tous('err').forEach((el) => el.classList.add('hidden'));
      // CQSTW4 — plusieurs fichiers (photos ou PDF) ; un POST par fichier à « Continuer ».
      for (const file of Array.from(input.files ?? [])) {
        const estPdf = file.type === 'application/pdf';
        const url = estPdf
          ? await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => resolve('');
              reader.readAsDataURL(file);
            })
          : await resizeImage(file);
        if (!isValidPhotoDataUrl(url)) {
          const errEl = input.closest('[data-ecran]')?.querySelector<HTMLElement>(`[data-photo-err="${section}"]`);
          if (errEl) {
            errEl.textContent = messageErreurQuestionnaire('photo', currentLang);
            errEl.classList.remove('hidden');
          }
          continue;
        }
        // C-22 — le même fichier choisi une seconde fois (nouvelle tentative) : une seule fois dans la file
        // et dans la liste.
        if ((photoDataUrls[section] ?? []).includes(url)) continue;
        (photoDataUrls[section] ??= []).push(url);
        touched.add(section);
        document.querySelectorAll(`[data-photo="${section}"]`).forEach((c) => c.setAttribute('data-ok', 'oui'));
        tous('list').forEach((list) => {
          if (Array.from(list.children).some((li) => li.textContent === file.name)) return;
          list.append(Object.assign(document.createElement('li'), { textContent: file.name }));
        });
        if (!estPdf) {
          tous('preview').forEach((preview) => {
            (preview as HTMLImageElement).src = url;
            preview.classList.remove('hidden');
          });
        }
      }
      input.value = '';
      majChrome();
    });
  });

  // ── Construction des valeurs brutes par section (lecture explicite du DOM) ──
  // Les sections photo (isPhotoSection) n'ont aucun champ : elles tombent dans
  // `default` → {} ; la photo voyage dans le champ `photo` du POST.
  // energie / toiture / occupation / equipements : servies au seul particulier
  // (cartes, montants, compteur — components/questionnaire/ParcoursResidentiel.astro).
  function collectSectionRaw(section: QuestionnaireSectionId): Record<string, unknown> {
    switch (section) {
      case 'contact':
        return { email: fieldVal('q-email'), adresse: fieldVal('q-adresse'), ville: fieldVal('q-ville') };
      case 'gps':
        return { gps_lat: numOrUndef('q-gps-lat'), gps_lng: numOrUndef('q-gps-lng') };
      case 'energie':
        return {
          ...montantsFacture(fieldVal('q-facture-hiver'), fieldVal('q-conso-kwh'), Number(choixSegment('periode')) || 1),
          ete_differente: eteDifferente(),
          facture_ete: montantMensuel('q-facture-ete'),
          raccordement: choixCarte('raccordement') || undefined,
          batterie_souhaitee: choixCarte('batterie_souhaitee') || undefined,
        };
      case 'pompage':
        return {
          source_eau: choixCarte('source_eau') || undefined,
          niveau_statique_m: montant('q-niveau-statique'),
          besoin_eau_m3j: montant('q-besoin-eau'),
          surface_irriguee_ha: montant('q-surface-irriguee'),
          culture: fieldVal('q-culture') || undefined,
          irrigation_methode: choixCarte('irrigation_methode') || undefined,
          pompe_alim_actuelle: reponseAgricole('pompe_alim_actuelle') || undefined,
          butane_bouteilles_jour: montant('q-butane-bouteilles'),
          carburant_prix_unitaire_mad: montant('q-carburant-prix'),
          depense_carburant_mad_mois: montant('q-depense-carburant'),
          mois_irrigation: choixMultiples('mois_irrigation')?.map(Number),
          jours_irrigation_semaine: choixCarte('jours_irrigation_semaine') || undefined,
          compteur_eau: choixCarte('compteur_eau'),
          profondeur_forage_m: montant('q-profondeur-forage'),
          debit_forage_m3h: montant('q-debit-forage'),
          pompe_hmt_m: montant('q-pompe-hmt'),
          pompe_actuelle_debit_m3h: montant('q-pompe-debit'),
          pompage_heures_jour: montant('q-pompage-heures'),
          mode_pompe: reponseAgricole('mode_pompe') || undefined,
          pompe_actuelle_kw: montant('q-pompe-kw'),
          pompe_actuelle_tension_v: choixSegment('pompe_actuelle_tension_v') || undefined,
          pompe_actuelle_phases: choixSegment('pompe_actuelle_phases') || undefined,
          depense_electricite_pompe_mad_mois: montant('q-depense-electricite-pompe'),
        };
      // Pro (cartes, saisies, relevé : components/questionnaire/ParcoursPro.astro) — lectures dans pro.ts.
      case 'reseau': {
        const p = lirePro(init.prefill);
        return {
          tension_raccordement: p.tension(),
          contrat_electricite: p.carte('contrat_electricite'),
          option_tarifaire_bt: p.carte('option_tarifaire_bt'),
          raccordement: p.carte('raccordement'),
          compteur_puissance_kva: p.nombre('q-kva'),
          conso_mensuelle_kwh: p.nombre('q-conso-kwh-reseau'),
          releve_conso: p.releve(),
          facture_hiver: montantMensuel('q-facture-reseau'), // une facture de 2 mois part ramenée au mois
          cos_phi: p.nombre('q-cos-phi'),
        };
      }
      case 'activite': {
        const p = lirePro(init.prefill);
        return {
          categorie_commerciale: p.carte('categorie_commerciale'),
          reponses_categorie: p.reponsesCategorie(),
          secteur_industriel: p.texte('q-secteur'),
          export_ue_declare: p.carte('export_ue_declare'),
          regime_equipes: p.carte('regime_equipes'),
          jours_ouverture: p.jours(),
          heure_debut: p.heureDebut(),
          heure_fin: p.heureFin(),
          fermeture_mois: p.fermetureMois(),
          fermeture_aucune: p.fermetureAucune(),
          equipements_hors_horaires: p.carte('equipements_hors_horaires'),
          groupe_electrogene: p.carte('groupe_electrogene'),
          groupe_kva: p.nombre('q-groupe-kva'),
          groupe_litres_mois: p.nombre('q-groupe-litres'),
          groupe_depense_mad_mois: p.nombre('q-groupe-depense'),
          pv_existant_kwc: p.nombre('q-pv-existant'),
        };
      }
      case 'site': {
        const p = lirePro(init.prefill);
        return {
          type_surface: p.carte('type_surface'),
          type_toiture: p.sansToit() ? undefined : p.carte('type_toiture'),
          surface_toiture_m2: p.nombre('q-site-surface'),
          inclinaison_deg: p.sansToit() ? undefined : p.nombre('q-site-pente'),
          orientation: p.sansToit() ? undefined : p.carte('orientation'),
        };
      }
      case 'societe': {
        const p = lirePro(init.prefill);
        return {
          societe: p.texte('q-societe'),
          ice: p.texte('q-ice'),
          rc: p.texte('q-rc'),
          if_fiscal: p.texte('q-if-fiscal'),
          adresse_siege: p.texte('q-adresse-siege'),
          fonction_contact: p.texte('q-fonction'),
          contact_secondaire_nom: p.texte('q-cs-nom'),
          contact_secondaire_telephone: p.texte('q-cs-tel'),
          contact_secondaire_email: p.texte('q-cs-email'),
          contact_secondaire_fonction: p.texte('q-cs-fonction'),
          tva_recuperable: p.carte('tva_recuperable'),
        };
      }
      case 'toiture':
        // Surface, âge du toit et statut (propriétaire / locataire) ne sont plus demandés (décisions de Reda, 08/12/2026).
        return { type_toiture: choixCarte('type_toiture') || undefined };
      case 'occupation':
        return { occupation_jour: choixCarte('occupation_jour') || undefined };
      case 'equipements': {
        const out: Record<string, unknown> = {};
        for (const key of EQUIPEMENT_KEYS) out[key] = equipement(key);
        // Seule précision gardée (08/12/2026) : la voiture électrique déjà là ou prévue.
        out.equip_ve_statut = choixCarte('equip_ve_statut') || undefined;
        return out;
      }
      default:
        return {};
    }
  }

  // ── POST par section ──────────────────────────────────────────────────
  // `envoye` distingue « c'est parti au serveur » de « il n'y avait rien à
  // envoyer » : sans lui, passer un écran photo sans photo marquait la
  // section RÉPONDUE, et l'écran ne se rouvrait plus dans la même session
  // alors que le client voulait justement y revenir avec sa photo.
  // `champs` : les seules colonnes de l'écran (particulier) ; absent = toute la section.
  async function postSection(
    section: QuestionnaireSectionId,
    champs?: readonly string[],
  ): Promise<{ ok: boolean; envoye: boolean; code?: string; manquantes?: string[] }> {
    if (init.interne) return { ok: true, envoye: false };
    if (repondu[section] === true && !touched.has(section)) {
      // Rien de neuf — on ne renvoie pas une réponse inchangée.
      return { ok: true, envoye: false };
    }
    const raw = restreindre(collectSectionRaw(section), champs);
    // CQSTW4 — une section photo part en UN POST par fichier ; les fichiers déjà
    // partis sont retirés de la file (un échec ne les renvoie pas).
    const photos: Array<string | null> = isPhotoSection(section) ? [...(photoDataUrls[section] ?? [])] : [null];
    let envoye = false;
    for (const photo of photos) {
      const complet = buildQuestionnairePostBody(section, raw, photo, appareilId(), init.prefill);
      const body = limiterVu(complet, champs);
      if (isEmptyPostBody(body)) continue;

      // Recalage orchestrateur 25/08 — POST navigateur via le proxy SAME-ORIGIN (patron
      // /api/proposition-*), jamais de cross-origin. ALEA4/ALEA46 — ce qui vient d'être
      // envoyé ne devient le « vu » du client qu'après une réponse acceptée (lib/questionnaire.ts).
      const envoi = await envoyerSectionQuestionnaire(fetch, init.token, body, init.prefill, isPhotoSection(section) ? DELAI_PHOTO_MS : undefined);
      init.prefill = envoi.prefill;
      if (!envoi.result.ok) return { ok: false, envoye, code: envoi.result.code };
      // R0-2 — « ok » du serveur ne veut pas dire « gardé » : une colonne envoyée absente de
      // `enregistrees` n'est ni « enregistrée » ni « répondue » (la photo reste dans la file).
      if (envoi.result.manquantes?.length) return { ok: true, envoye, manquantes: envoi.result.manquantes };
      if (photo) {
        photoDataUrls[section] = (photoDataUrls[section] ?? []).filter((p) => p !== photo);
        photosGardees[section] = (photosGardees[section] ?? 0) + 1;
      }
      devisPossible = envoi.result.devisPossible === true;
      envoye = true;
    }
    return { ok: true, envoye };
  }

  let minuteurEnregistre: number | undefined;
  function montrerEnregistre() {
    if (!savedEl) return;
    savedEl.classList.remove('invisible');
    window.clearTimeout(minuteurEnregistre);
    minuteurEnregistre = window.setTimeout(() => savedEl.classList.add('invisible'), 2500);
  }

  function aller(k: number) {
    controles.annuler();
    avanceEnAttente = -1;
    currentIndex = k;
    if (ecrans[k]?.genre === 'recap') vusAuRecap = null;
    // T1B-1 — garde d'arrivée : le toucher resté du choix précédent ne fait pas sauter cet écran.
    gardeJusqua = performance.now() + GARDE_ARRIVEE_MS;
    nextBtn?.setAttribute('aria-disabled', 'true');
    window.clearTimeout(minuteurGarde);
    minuteurGarde = window.setTimeout(() => nextBtn?.removeAttribute('aria-disabled'), GARDE_ARRIVEE_MS);
    renderStep(true);
  }

  function terminer() {
    fini = true;
    renderStep();
    doneEl?.classList.remove('hidden');
    $('q-done-devis')?.classList.toggle('hidden', !devisPossible);
    scrollEl?.scrollTo({ top: 0 });
    $('q-done-titre')?.focus({ preventScroll: true });
  }

  /** Écran où mène « Continuer » : le suivant, ou — ouvert depuis le récapitulatif — les écrans
   *  neufs encore vides que la réponse fait apparaître, puis le récapitulatif (T1A-1). */
  function destination(): number {
    const c = coches();
    if (vusAuRecap === null) return indexSuivant(ecrans, currentIndex, c);
    return indexApresModification(ecrans, currentIndex, c, vusAuRecap, (e) => ecranRepondu(e, init.prefill, repondu), init.interne);
  }

  function advance() {
    const k = destination();
    if (k === -1) {
      terminer();
      return;
    }
    aller(k);
  }

  // « Continuer quand même » : la réponse non gardée reste à redemander par le conseiller.
  passerEl?.addEventListener('click', () => {
    if (navEnVol) return;
    passerEl.classList.add('hidden');
    // Une photo qui n'est pas partie est abandonnée : plus dans la file, carte décochée, jamais « ajoutée ».
    for (const s of activeSectionIds().filter(isPhotoSection)) {
      if (repondu[s] === true) continue;
      photoDataUrls[s] = [];
      touched.delete(s);
      document.querySelectorAll(`[data-photo="${s}"]`).forEach((c) => c.removeAttribute('data-ok'));
      document.querySelectorAll(`[data-photo-list="${s}"]`).forEach((l) => l.replaceChildren());
      document.querySelectorAll(`[data-photo-preview="${s}"]`).forEach((p) => p.classList.add('hidden'));
    }
    advance();
  });

  prevBtn?.addEventListener('click', () => {
    if (navEnVol) return;
    const k = indexPrecedent(ecrans, currentIndex, coches());
    if (k >= 0) aller(k);
  });

  /**
   * T1A-5 — e-mail tapé mais incomplet sur l'écran courant : message sous le champ, on reste
   * (sinon il était abandonné sans un mot). Vide = permis (facultatif).
   */
  function emailIncomplet(): boolean {
    const champ = $('q-email') as HTMLInputElement | null;
    const err = $('q-email-err');
    const ici = !!champ && elsDe(currentIndex).some((el) => el.contains(champ));
    const faux = ici && !!champ && champ.value.trim() !== '' && !cleanEmail(champ.value);
    err?.classList.toggle('hidden', !faux);
    if (faux) {
      champ?.setAttribute('aria-invalid', 'true');
      champ?.focus({ preventScroll: true });
      err?.scrollIntoView({ block: 'center' }); // le message, pas seulement le champ, au-dessus du pied
    } else champ?.removeAttribute('aria-invalid');
    return faux;
  }
  $('q-email')?.addEventListener('input', () => {
    $('q-email-err')?.classList.add('hidden');
    $('q-email')?.removeAttribute('aria-invalid');
  });

  // Toucher « Continuer » : ignoré pendant la garde d'arrivée et pendant qu'un écran s'en va.
  nextBtn?.addEventListener('click', () => {
    if (performance.now() < gardeJusqua) return;
    void continuer(currentIndex);
  });

  /**
   * Enregistre l'écran `depuis` puis avance (bouton ou avance automatique d'une carte).
   * T1B-1 — UN seul « aller » en vol : tout appel pendant l'enregistrement, ou pour un écran
   * qui n'est plus l'écran courant, est ignoré.
   */
  async function continuer(depuis: number) {
    if (!nextBtn || navEnVol || fini || depuis !== currentIndex) return;
    controles.annuler();
    sectionErrEl?.classList.add('hidden');
    const sectionsDeLEcran = activeSectionIds();
    if (init.interne) {
      advance();
      return;
    }
    if (emailIncomplet()) return;
    if (questionCacheeAMontrer(depuis)) return;
    navEnVol = true;
    nextBtn.disabled = true;
    nextSpinnerEl?.classList.remove('hidden');
    let enregistre = false;
    try {
      // Un écran = plusieurs sections possibles (facture + photo, position +
      // ville) : chacune part dans SON propre POST — le contrat « une section à
      // la fois » est intact. Le premier échec arrête l'écran : ce qui est déjà
      // parti reste enregistré (progressif).
      for (const section of sectionsDeLEcran) {
        const result = await postSection(section, champsDeLaPart(section));
        if (!result.ok || result.manquantes) {
          const photo = isPhotoSection(section);
          if (result.manquantes && !photo) {
            const id = ecrans[currentIndex]?.id;
            if (id) nonEnregistres.add(id);
          }
          // R0-3 — une photo qui ne part pas (serveur muet, stockage coupé, réseau) : message dédié
          // (le lien expiré et la limite de tentatives gardent le leur).
          const code = photo && (result.manquantes || !result.code || result.code === 'echec' || result.code === 'reseau')
            ? 'photo_non_envoyee'
            : result.manquantes ? 'non_enregistree' : result.code;
          if (sectionErrEl) {
            sectionErrEl.textContent = messageErreurQuestionnaire(code, currentLang);
            sectionErrEl.classList.remove('hidden');
          }
          // On reste sur l'écran, avec une issue (continuer sans) plutôt qu'un cul-de-sac.
          passerEl?.classList.toggle('hidden', !(result.manquantes || photo));
          avanceEnAttente = -1; // on reste : « Continuer » revient avec le message
          return;
        }
        // Marquée répondue UNIQUEMENT si quelque chose est réellement parti
        // (une photo non prise ne « répond » à rien — l'écran doit rester
        // rouvrable).
        if (result.envoye) repondu[section] = true;
        enregistre = enregistre || result.envoye;
        touched.delete(section);
      }
      const idEcran = ecrans[currentIndex]?.id;
      if (idEcran) nonEnregistres.delete(idEcran);
      if (enregistre) montrerEnregistre();
      advance();
    } finally {
      navEnVol = false;
      nextBtn.disabled = false;
      nextSpinnerEl?.classList.add('hidden');
      majChrome();
    }
  }

  // CQSTW3 — langue d'ouverture : gardée par le client, sinon celle du navigateur.
  let langGardee: string | null = null;
  try { langGardee = localStorage.getItem('q-lang'); } catch { /* ignoré */ }
  const langInitiale = detectQuestionnaireLang(langGardee, navigator.language);
  if (langInitiale !== 'fr') applyLang(langInitiale);

  renderStep();
}

if (init) boot(init);
