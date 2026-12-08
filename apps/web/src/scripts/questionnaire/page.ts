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
  ecranVisible,
  factureMensuelle,
  indexPrecedent,
  indexSuivant,
  libelleBouton,
  libelleCompte,
  limiterVu,
  lireMontant,
  montantsFacture,
  restreindre,
} from '../../lib/questionnaireParcours';
import { COQUE, RECAP } from '../../lib/questionnaireTextes';
// LANE T-WEB (25/08/2026) — empreinte d'appareil anonyme, additive (voir
// lib/visite.ts) : jointe aux POST de réponses, jamais à un aperçu interne
// (postSection le refuse déjà avant d'y arriver, cf. init.interne ci-dessous).
import { appareilId } from '../../lib/visite';
import { brancherControles, choixCarte, choixMultiples, choixSegment, choixUniqueManquant } from './controles';

interface QInit {
  sections: QuestionnaireSectionId[];
  /** Le parcours (lib/questionnaireParcours.ts) — l'unité de LECTURE. */
  ecrans: EcranParcours[];
  prefill: Record<string, unknown>;
  repondu: Partial<Record<QuestionnaireSectionId, boolean>>;
  interne: boolean;
  residentiel: boolean;
  entreprise: string;
  prenom: string;
  token: string;
  apiBase: string;
  startIndex: number;
}

/** R0-3 — une photo qui n'est pas partie après 15 s est abandonnée : le client n'attend jamais dans le vide. */
const DELAI_PHOTO_MS = 15_000;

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
/** Carte « été » → `ete_differente` : pareil = non ; plus ou moins cher = oui. */
function eteDifferente(): string | undefined {
  const v = choixCarte('ete');
  return v === 'pareil' ? 'non' : v === 'plus' || v === 'moins' ? 'oui' : undefined;
}
/** Équipement coché → 'oui' / 'non' ; rien tant que le groupe n'a jamais été répondu. */
function equipement(cle: string): string | undefined {
  const choisis = choixMultiples('equipements');
  return choisis === undefined ? undefined : choisis.includes(cle) ? 'oui' : 'non';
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
  const editing = new Set<QuestionnaireSectionId>();
  const photoDataUrls: Partial<Record<QuestionnaireSectionId, string[]>> = {}; // CQSTW4 — plusieurs fichiers
  let currentIndex = Math.min(Math.max(0, init.startIndex), ecrans.length - 1);
  let fini = false;
  let devisPossible = false; // CQSTW2 — dernière réponse serveur
  // R0-2 — écrans dont une réponse n'a PAS été gardée par le serveur : jamais « enregistrée », jamais au récapitulatif.
  const nonEnregistres = new Set<string>();

  const ecranEls = Array.from(document.querySelectorAll<HTMLElement>('[data-ecran]'));
  const sectionEls = Array.from(document.querySelectorAll<HTMLFieldSetElement>('fieldset[data-section]'));
  const progressLabelEl = $('q-progress-label');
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

  /** Équipements cochés EN CE MOMENT (les écrans de précision en dépendent). */
  const coches = (): Set<string> => new Set(choixMultiples('equipements')?.filter((k) => k) ?? []);
  const elsDe = (k: number) => ecranEls.filter((el) => Number(el.dataset.ecran) === k);

  /** Sections de l'écran courant — l'écran est l'unité de LECTURE, la section reste
   *  l'unité d'ENREGISTREMENT (un POST par section). */
  function activeSectionIds(): QuestionnaireSectionId[] {
    return (ecrans[currentIndex]?.parts ?? []).map((p) => p.section);
  }
  /** Colonnes qu'une part de l'écran courant envoie (absent = toute la section). */
  function champsDeLaPart(section: QuestionnaireSectionId): readonly string[] | undefined {
    const e = ecrans[currentIndex];
    const part = e?.parts.find((p) => p.section === section);
    return e && part ? champsEnvoyes(e, part) : undefined;
  }

  // ── i18n fr/en/ar (même mécanique que /devis/mon-toit, étendue à 3 langues) ──
  let currentLang: QuestionnaireLang = 'fr';
  const i18nTriples: Array<{ fr: HTMLElement; en: HTMLElement; ar: HTMLElement }> = [];
  function prepareI18n() {
    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
      const enText = el.dataset.en;
      const arText = el.dataset.ar;
      if (typeof enText !== 'string' && typeof arText !== 'string') return;
      const frSpan = document.createElement('span');
      frSpan.innerHTML = el.innerHTML;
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
  function majAdresse() {
    $('q-adresse-wrap')?.classList.toggle('hidden', !!($('q-gps-lat') as HTMLInputElement | null)?.value);
  }
  function applyLang(lang: QuestionnaireLang) {
    currentLang = lang;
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
    if (stepsEl) {
      if (stepsEl.childElementCount !== total) stepsEl.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
      Array.from(stepsEl.children).forEach((seg, k) => seg.classList.toggle('on', k < faits));
      stepsEl.classList.toggle('invisible', init.interne || currentIndex === 0 || fini);
    }
    if (progressLabelEl) progressLabelEl.textContent = init.interne || fini ? '' : libelleCompte(n, total, currentLang);
    if (prevBtn) prevBtn.hidden = init.interne || fini || indexPrecedent(ecrans, currentIndex, c) === -1;
    if (nextLabelEl && e) nextLabelEl.textContent = libelleBouton(e.genre, indexSuivant(ecrans, currentIndex, c) === -1, currentLang);
    if (nextBtn) {
      const courant = elsDe(currentIndex);
      nextBtn.hidden = init.interne || fini || courant.some((el) => choixUniqueManquant(el));
      nextBtn.parentElement?.classList.toggle('hidden', init.interne || fini);
    }
    const ete = choixCarte('ete');
    $('q-facture-ete-wrap')?.classList.toggle('hidden', ete !== 'plus' && ete !== 'moins');
    if (surRecap) renderRecap();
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
      if (!(fs instanceof HTMLFieldSetElement)) return;
      fs.classList.toggle('flex', visible);
      if (!visible) return;
      // Pro / agricole : résumé « déjà répondue » — repliée mais rouvrable.
      const id = fs.dataset.section as QuestionnaireSectionId;
      const summary = fs.querySelector<HTMLElement>('.q-summary');
      const fields = fs.querySelector<HTMLElement>('.q-fields');
      const showSummary = !init.interne && repondu[id] === true && !editing.has(id);
      summary?.classList.toggle('hidden', !showSummary);
      summary?.classList.toggle('flex', showSummary);
      fields?.classList.toggle('hidden', showSummary);
    });
    majChrome();
    majAdresse();
    if (focus) {
      scrollEl?.scrollTo({ top: 0 });
      elsDe(currentIndex)[0]?.querySelector<HTMLElement>('.q-h1, legend')?.focus({ preventScroll: true });
    }
  }

  // ── Récapitulatif : une ligne par question visible, un toucher pour y revenir ──
  function resumeEcran(k: number): string {
    const morceaux: string[] = [];
    for (const el of elsDe(k)) {
      el.querySelectorAll('.q-carte[aria-pressed="true"]:not(#q-ville-ouvrir) .q-t1').forEach((t) => morceaux.push(texteVisible(t)));
      el.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="email"]').forEach((inp) => {
        // Une saisie repliée DANS l'écran (montant d'été sans « plus cher ») ne compte pas.
        const cache = inp.closest('.hidden');
        if (!inp.value || (cache && cache !== el && el.contains(cache))) return;
        const unite = texteVisible(inp.parentElement?.querySelector('.q-unite'));
        morceaux.push(unite ? `${inp.value} ${unite}` : inp.value);
      });
      if (morceaux.length > 0) el.querySelectorAll('.q-seg [aria-pressed="true"]').forEach((t) => morceaux.push(texteVisible(t)));
      // Une photo compte seulement quand le serveur l'a GARDÉE (`repondu`), pas quand elle est choisie.
      for (const p of ecrans[k]?.parts ?? []) if (isPhotoSection(p.section) && repondu[p.section] === true) morceaux.push(COQUE.photoChoisie[currentLang]);
      if (el.querySelector('#q-gps-btn') && fieldVal('q-gps-lat')) morceaux.push(POSITION_PARTAGEE[currentLang]);
    }
    return [...new Set(morceaux.filter(Boolean))].join(' · ');
  }
  function renderRecap() {
    const box = $('q-recap');
    if (!box) return;
    const c = coches();
    const lignes: HTMLButtonElement[] = [];
    ecrans.forEach((e, k) => {
      if (e.genre !== 'question' || !ecranVisible(e, c)) return;
      const b = document.createElement('button');
      b.type = 'button';
      const libelle = Object.assign(document.createElement('span'), { className: 'q-rl', textContent: RECAP[e.id]?.[currentLang] ?? e.id });
      const gardee = !nonEnregistres.has(e.id);
      const valeur = Object.assign(document.createElement('span'), { className: 'q-rv', textContent: (gardee && resumeEcran(k)) || COQUE.recapVide[currentLang] });
      b.setAttribute('aria-label', `${COQUE.recapModifier[currentLang]} — ${libelle.textContent} : ${valeur.textContent}`);
      b.append(libelle, valeur);
      b.addEventListener('click', () => aller(k));
      lignes.push(b);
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
    if (fs instanceof HTMLFieldSetElement) {
      touched.add(fs.dataset.section as QuestionnaireSectionId);
      return;
    }
    for (const p of ecrans[Number(fs.dataset.ecran)]?.parts ?? []) touched.add(p.section);
  };
  ecranEls.forEach((fs) => {
    fs.addEventListener('input', (ev) => ev.target instanceof Element && toucher(ev.target));
    fs.addEventListener('change', (ev) => ev.target instanceof Element && toucher(ev.target));
  });
  // « Modifier » sur une section pro / agricole déjà répondue
  sectionEls.forEach((fs) => {
    const id = fs.dataset.section as QuestionnaireSectionId;
    fs.querySelector('.q-modifier')?.addEventListener('click', () => {
      editing.add(id);
      renderStep();
    });
  });

  brancherControles({
    interne: init.interne,
    avancer: () => nextBtn?.click(),
    change: (el) => {
      toucher(el);
      majChrome();
      if (el.closest('.q-cartes[data-champ="ete"]') && !$('q-facture-ete-wrap')?.classList.contains('hidden')) $('q-facture-ete')?.focus();
    },
  });

  // CQSTW1 — la plaque de la pompe n'apparaît qu'après « je garde ma pompe ».
  const syncPompeActuelle = () => {
    const aucune = fieldVal('q-pompe-alim') === 'aucune';
    $('q-pompe-actuelle-wrap')?.classList.toggle('hidden', aucune);
    $('q-plaque-wrap')?.classList.toggle('hidden', aucune || fieldVal('q-mode-pompe') !== 'existante');
    $('q-electrique-wrap')?.classList.toggle('hidden', fieldVal('q-pompe-alim') !== 'electrique');
  };
  $('q-mode-pompe')?.addEventListener('change', syncPompeActuelle);

  // ── Pompage : 12 mois en boutons + questions carburant selon l'alimentation ──
  document.querySelectorAll<HTMLButtonElement>('.q-mois-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (init.interne) return;
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('border-brass-400', on);
      btn.classList.toggle('bg-brass-50', on);
      btn.classList.toggle('border-azur-900/15', !on);
      touched.add('pompage');
    });
  });
  $('q-pompe-alim')?.addEventListener('change', () => {
    const alim = (($('q-pompe-alim') as HTMLSelectElement | null)?.value) || '';
    const sansCarburant = alim === 'aucune' || alim === 'electrique';
    document.querySelectorAll<HTMLElement>('.q-carburant-wrap').forEach((el) => el.classList.toggle('hidden', sansCarburant));
    $('q-butane-wrap')?.classList.toggle('hidden', sansCarburant || alim === 'diesel');
    syncPompeActuelle();
  });

  // ── CIW406 (sections pro) : MT → registres, boutons jours/mois, groupe, catégorie ──
  function syncTension() {
    const mt = fieldVal('q-tension') === 'mt';
    document.querySelectorAll<HTMLElement>('.q-releve-mt').forEach((el) => el.classList.toggle('hidden', !mt));
  }
  $('q-tension')?.addEventListener('change', syncTension);
  // Une ombrière ou un terrain n'a pas de toit : couverture, pente et orientation se masquent.
  const sansToit = () => ['ombriere', 'terrain'].includes(fieldVal('q-site-type-surface'));
  $('q-site-type-surface')?.addEventListener('change', () => {
    document.querySelectorAll<HTMLElement>('.q-site-toit').forEach((el) => el.classList.toggle('hidden', sansToit()));
  });
  $('q-contrat')?.addEventListener('change', () => {
    $('q-option-bt-wrap')?.classList.toggle('hidden', fieldVal('q-contrat') !== 'bt_force_motrice');
  });
  $('q-releve-add')?.addEventListener('click', () => {
    if (init.interne) return;
    document.querySelector<HTMLElement>('.q-releve-row.hidden')?.classList.remove('hidden');
    if (!document.querySelector('.q-releve-row.hidden')) $('q-releve-add')?.classList.add('hidden');
    touched.add('reseau');
  });
  document.querySelectorAll<HTMLButtonElement>('.q-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (init.interne) return;
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('border-brass-400', on);
      btn.classList.toggle('bg-brass-50', on);
      btn.classList.toggle('border-azur-900/15', !on);
      touched.add((btn.dataset.section || 'activite') as QuestionnaireSectionId);
    });
  });
  // « Nous ne fermons jamais » et les mois de fermeture s'excluent.
  document.querySelectorAll<HTMLButtonElement>('.q-toggle-btn[data-group^="fermeture"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (init.interne || btn.getAttribute('aria-pressed') !== 'true') return;
      const autre = btn.dataset.group === 'fermeture' ? 'fermeture-aucune' : 'fermeture';
      document.querySelectorAll<HTMLButtonElement>(`.q-toggle-btn[data-group="${autre}"][aria-pressed="true"]`)
        .forEach((b) => b.click());
    });
  });
  $('q-categorie')?.addEventListener('change', () => {
    const cat = fieldVal('q-categorie');
    document.querySelectorAll<HTMLElement>('.q-cat-block').forEach((el) => el.classList.toggle('hidden', el.dataset.cat !== cat));
  });
  // CQSTW6 — les heures de l'activité n'apparaissent que si la réponse qui les justifie est donnée.
  const reponseCat = (bloc: Element, cle: string): string => {
    const el = bloc.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-cat-key="${cle}"]:not([type="radio"]), [data-cat-key="${cle}"][type="radio"]:checked`);
    return el ? el.value : '';
  };
  const majHeuresActivite = () => document.querySelectorAll<HTMLElement>('.q-cat-block [data-si]').forEach((el) => {
    const bloc = el.closest('.q-cat-block');
    el.classList.toggle('hidden', !bloc || !(el.dataset.si ?? '').split(';').every((c) => reponseCat(bloc, c.split('=')[0]) === c.split('=')[1]));
  });
  document.querySelectorAll('.q-cat-block').forEach((b) => b.addEventListener('change', majHeuresActivite));
  majHeuresActivite();
  document.querySelectorAll<HTMLInputElement>('input[name="q-groupe-electrogene"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      $('q-groupe-detail')?.classList.toggle('hidden', radio.value !== 'oui');
    });
  });
  const pressedValues = (group: string): number[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>(`.q-toggle-btn[data-group="${group}"][aria-pressed="true"]`))
      .map((b) => Number(b.dataset.val));
  const releveLignes = (): Array<Record<string, unknown>> =>
    Array.from(document.querySelectorAll<HTMLElement>('.q-releve-row:not(.hidden)')).map((row) => {
      const ligne: Record<string, unknown> = {};
      row.querySelectorAll<HTMLInputElement>('[data-r]').forEach((inp) => {
        ligne[inp.dataset.r as string] = inp.value;
      });
      return ligne;
    });
  const reponsesCategorieDom = (categorie: string): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    if (!categorie) return out;
    document
      .querySelectorAll<HTMLInputElement | HTMLSelectElement>(`.q-cat-block[data-cat="${categorie}"] [data-cat-key]`)
      .forEach((el) => {
        if (el instanceof HTMLInputElement && el.type === 'radio' && !el.checked) return;
        if (el.value !== '') out[el.dataset.catKey as string] = el.value;
      });
    document.querySelectorAll<HTMLElement>(`.q-cat-block[data-cat="${categorie}"] [data-cat-plage]`).forEach((row) => {
      const [a, b] = Array.from(row.querySelectorAll<HTMLInputElement>('input'));
      if (a && b && a.value !== '' && b.value !== '') out[row.dataset.catPlage as string] = [[a.value, b.value]];
    });
    return out;
  };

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
          previewEl.textContent = messagePositionEnregistree(lat, lng, currentLang);
          previewEl.classList.remove('hidden');
        }
        $('q-gps-btn')?.setAttribute('aria-pressed', 'true');
        touched.add('gps');
        majAdresse();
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

  (['photo_facture', 'photo_compteur', 'photo_tableau', 'photo_pompe', 'photo_forage', 'photo_factures', 'photo_poste'] as const).forEach((section) => {
    const input = $(`q-${section}-input`) as HTMLInputElement | null;
    const preview = $(`q-${section}-preview`) as HTMLImageElement | null;
    const errEl = $(`q-${section}-err`);
    const list = $(`q-${section}-list`);
    input?.addEventListener('change', async () => {
      errEl?.classList.add('hidden');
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
          if (errEl) {
            errEl.textContent = messageErreurQuestionnaire('photo', currentLang);
            errEl.classList.remove('hidden');
          }
          continue;
        }
        (photoDataUrls[section] ??= []).push(url);
        touched.add(section);
        document.querySelector(`[data-photo="${section}"]`)?.setAttribute('data-ok', 'oui');
        if (list) list.append(Object.assign(document.createElement('li'), { textContent: file.name }));
        if (preview && !estPdf) {
          preview.src = url;
          preview.classList.remove('hidden');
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
          source_eau: fieldVal('q-source-eau') || undefined,
          niveau_statique_m: numOrUndef('q-niveau-statique'),
          besoin_eau_m3j: numOrUndef('q-besoin-eau'),
          surface_irriguee_ha: numOrUndef('q-surface-irriguee'),
          culture: fieldVal('q-culture') || undefined,
          irrigation_methode: fieldVal('q-irrigation-methode') || undefined,
          pompe_alim_actuelle: fieldVal('q-pompe-alim') || undefined,
          butane_bouteilles_jour: numOrUndef('q-butane-bouteilles'),
          carburant_prix_unitaire_mad: numOrUndef('q-carburant-prix'),
          depense_carburant_mad_mois: numOrUndef('q-depense-carburant'),
          mois_irrigation: Array.from(document.querySelectorAll<HTMLButtonElement>('.q-mois-btn[aria-pressed="true"]'))
            .map((b) => Number(b.dataset.mois)),
          jours_irrigation_semaine: numOrUndef('q-jours-irrigation'),
          compteur_eau: radioValue('q-compteur-eau'),
          profondeur_forage_m: numOrUndef('q-profondeur-forage'),
          debit_forage_m3h: numOrUndef('q-debit-forage'),
          pompe_hmt_m: numOrUndef('q-pompe-hmt'),
          pompe_actuelle_debit_m3h: numOrUndef('q-pompe-debit'),
          pompage_heures_jour: numOrUndef('q-pompage-heures'),
          mode_pompe: fieldVal('q-mode-pompe') || undefined,
          pompe_actuelle_kw: numOrUndef('q-pompe-kw'),
          pompe_actuelle_tension_v: numOrUndef('q-pompe-tension'),
          pompe_actuelle_phases: fieldVal('q-pompe-phases') || undefined,
          depense_electricite_pompe_mad_mois: numOrUndef('q-depense-electricite-pompe'),
        };
      case 'reseau':
        return {
          tension_raccordement: fieldVal('q-tension') || undefined,
          contrat_electricite: fieldVal('q-contrat') || undefined,
          option_tarifaire_bt: fieldVal('q-option-bt') || undefined,
          raccordement: fieldVal('q-phase') || undefined,
          compteur_puissance_kva: numOrUndef('q-kva'),
          conso_mensuelle_kwh: numOrUndef('q-conso-kwh-reseau'),
          releve_conso: releveLignes(),
          facture_hiver: numOrUndef('q-facture-reseau'),
          cos_phi: numOrUndef('q-cos-phi'),
        };
      case 'activite':
        return {
          categorie_commerciale: fieldVal('q-categorie') || undefined,
          reponses_categorie: reponsesCategorieDom(fieldVal('q-categorie')),
          secteur_industriel: fieldVal('q-secteur') || undefined,
          export_ue_declare: radioValue('q-export-ue'),
          regime_equipes: fieldVal('q-equipes') || undefined,
          jours_ouverture: pressedValues('jours'),
          heure_debut: numOrUndef('q-heure-debut'),
          heure_fin: numOrUndef('q-heure-fin'),
          fermeture_mois: pressedValues('fermeture'),
          fermeture_aucune: $('q-fermeture-aucune')?.getAttribute('aria-pressed') === 'true',
          equipements_hors_horaires: fieldVal('q-hors-horaires') || undefined,
          groupe_electrogene: radioValue('q-groupe-electrogene'),
          groupe_kva: numOrUndef('q-groupe-kva'),
          groupe_litres_mois: numOrUndef('q-groupe-litres'),
          groupe_depense_mad_mois: numOrUndef('q-groupe-depense'),
          pv_existant_kwc: numOrUndef('q-pv-existant'),
        };
      case 'site':
        return {
          type_surface: fieldVal('q-site-type-surface') || undefined,
          type_toiture: sansToit() ? undefined : fieldVal('q-site-type-toiture') || undefined,
          surface_toiture_m2: numOrUndef('q-site-surface'),
          inclinaison_deg: sansToit() ? undefined : numOrUndef('q-site-pente'),
          orientation: sansToit() ? undefined : fieldVal('q-site-orientation') || undefined,
        };
      case 'societe':
        return {
          societe: fieldVal('q-societe') || undefined,
          ice: fieldVal('q-ice') || undefined,
          rc: fieldVal('q-rc') || undefined,
          if_fiscal: fieldVal('q-if-fiscal') || undefined,
          adresse_siege: fieldVal('q-adresse-siege') || undefined,
          fonction_contact: fieldVal('q-fonction') || undefined,
          contact_secondaire_nom: fieldVal('q-cs-nom') || undefined,
          contact_secondaire_telephone: fieldVal('q-cs-tel') || undefined,
          contact_secondaire_email: fieldVal('q-cs-email') || undefined,
          contact_secondaire_fonction: fieldVal('q-cs-fonction') || undefined,
          tva_recuperable: fieldVal('q-tva') || undefined,
        };
      case 'toiture':
        // Surface et âge du toit ne sont plus demandés (décision de Reda, 08/12/2026).
        return { type_toiture: choixCarte('type_toiture') || undefined, ownership: choixCarte('ownership') || undefined };
      case 'occupation':
        return { occupation_jour: choixCarte('occupation_jour') || undefined };
      case 'equipements': {
        const out: Record<string, unknown> = {};
        for (const key of EQUIPEMENT_KEYS) out[key] = equipement(key);
        out.equip_piscine_pompe_kw = montant('q-equip-piscine-kw');
        out.equip_ve_km_semaine = montant('q-equip-ve-km');
        out.equip_clim_pieces = montant('q-equip-clim-pieces');
        out.equip_chauffe_eau_creneau = choixCarte('equip_chauffe_eau_creneau') || undefined;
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
      if (photo) photoDataUrls[section] = (photoDataUrls[section] ?? []).filter((p) => p !== photo);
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
    currentIndex = k;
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

  function advance() {
    const k = indexSuivant(ecrans, currentIndex, coches());
    if (k === -1) {
      terminer();
      return;
    }
    aller(k);
  }

  // « Continuer quand même » : la réponse non gardée reste à redemander par le conseiller.
  passerEl?.addEventListener('click', () => {
    passerEl.classList.add('hidden');
    // Une photo qui n'est pas partie est abandonnée : plus dans la file, carte décochée, jamais « ajoutée ».
    for (const s of activeSectionIds().filter(isPhotoSection)) {
      if (repondu[s] === true) continue;
      photoDataUrls[s] = [];
      touched.delete(s);
      document.querySelector(`[data-photo="${s}"]`)?.removeAttribute('data-ok');
      $(`q-${s}-list`)?.replaceChildren();
      $(`q-${s}-preview`)?.classList.add('hidden');
    }
    advance();
  });

  prevBtn?.addEventListener('click', () => {
    const k = indexPrecedent(ecrans, currentIndex, coches());
    if (k >= 0) aller(k);
  });

  nextBtn?.addEventListener('click', async () => {
    if (nextBtn.disabled) return;
    sectionErrEl?.classList.add('hidden');
    const sectionsDeLEcran = activeSectionIds();
    if (init.interne) {
      advance();
      return;
    }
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
          return;
        }
        // Marquée répondue UNIQUEMENT si quelque chose est réellement parti
        // (une photo non prise ne « répond » à rien — l'écran doit rester
        // rouvrable).
        if (result.envoye) repondu[section] = true;
        enregistre = enregistre || result.envoye;
        editing.delete(section);
        touched.delete(section);
      }
      const idEcran = ecrans[currentIndex]?.id;
      if (idEcran) nonEnregistres.delete(idEcran);
      if (enregistre) montrerEnregistre();
      advance();
    } finally {
      nextBtn.disabled = false;
      nextSpinnerEl?.classList.add('hidden');
    }
  });

  // CQSTW3 — langue d'ouverture : gardée par le client, sinon celle du navigateur.
  let langGardee: string | null = null;
  try { langGardee = localStorage.getItem('q-lang'); } catch { /* ignoré */ }
  const langInitiale = detectQuestionnaireLang(langGardee, navigator.language);
  if (langInitiale !== 'fr') applyLang(langInitiale);

  renderStep();
}

if (init) boot(init);
