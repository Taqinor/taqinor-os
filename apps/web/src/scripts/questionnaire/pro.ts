/**
 * L5 questionnaire (08/12/2026, lane W2-PRO) — comportement et lecture du parcours PRO
 * (components/questionnaire/ParcoursPro.astro). La page (page.ts) garde la main sur les
 * écrans, l'en-tête et les POST ; ce module lui donne :
 *   - `conditionsProDom` : les jetons qui ouvrent les écrans conditionnels (`si`) ;
 *   - les lectures des réponses (`lirePro`) que `collectSectionRaw` range par colonne ;
 *   - `brancherPro` : relevé (+ Ajouter un mois), registres MT, liste des activités à
 *     chercher, mois de fermeture, « Passer », et `maj()` appelé à chaque rendu.
 * Rien n'est validé ni corrigé ici : `buildSectionReponses` (lib/questionnaire.ts) nettoie.
 */
import { REPONSES_CATEGORIE_HEURES, REPONSES_CATEGORIE_QUESTIONS, type QuestionnaireLang } from '../../lib/questionnaire';
import { lireMontant } from '../../lib/questionnaireParcours';
import {
  HEURES_PROPRES_CATEGORIE, clesEcranCategorie, conditionsPro, conditionsProPrefill, ecartRegistres, relevePrefill, reponsesCategoriePrefill, lireIdCategorie, siQuestion,
  tensionDuContrat,
} from '../../lib/questionnaireParcoursPro';
import { CHERCHER_ACTIVITE, ECART_REGISTRES, REGISTRES_RESUME, RELEVE_RESUME, SANS_CONSO, UNITES } from '../../lib/questionnaireTextesPro';
import { COQUE, UNITE_DH } from '../../lib/questionnaireTextes';
import { choixCarte, choixMultiples } from './controles';

const $ = (id: string) => document.getElementById(id) as HTMLInputElement | null;
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const texte = (id: string): string | undefined => $(id)?.value.trim() || undefined;
const nombre = (id: string): number | undefined => lireMontant($(id)?.value ?? '') ?? undefined;

/** Carte choisie, sinon (carte absente : écran non servi) la valeur connue du lead. */
function carteOuConnue(champ: string, prefill: Record<string, unknown>, cle = champ): string | undefined {
  const g = document.querySelector(`.q-cartes[data-champ="${champ}"]`);
  if (!g) return str(prefill[cle]) || undefined;
  return choixCarte(champ) || undefined;
}

/** Lignes du relevé mois par mois : mois portant des kWh, registres MT joints. */
function releveDom(prefill: Record<string, unknown>): Array<Record<string, unknown>> | undefined {
  const lignes = Array.from(document.querySelectorAll<HTMLElement>('.q-releve-row'));
  if (lignes.length === 0) return undefined;
  const out: Array<Record<string, unknown>> = [];
  for (const l of lignes) {
    const mois = l.dataset.mois ?? '';
    const kwh = lireMontant(l.querySelector<HTMLInputElement>('[data-r="kwh"]')?.value ?? '');
    if (!mois || kwh == null) continue;
    const ligne: Record<string, unknown> = { mois, kwh };
    document.querySelectorAll<HTMLInputElement>(`[data-mt-mois="${mois}"] [data-mt]`).forEach((inp) => {
      const n = lireMontant(inp.value);
      if (n != null) ligne[inp.dataset.mt as string] = n;
    });
    out.push(ligne);
  }
  // Rien de tapé et rien de connu : on n'envoie pas de liste vide.
  return out.length > 0 || relevePrefill(prefill).length > 0 ? out : undefined;
}

/** Réponses propres à la catégorie lues dans le DOM (objet complet : la colonne est réécrite d'un bloc). */
export function reponsesCategorieDom(cat: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!cat) return out;
  for (const q of REPONSES_CATEGORIE_QUESTIONS[cat] ?? []) {
    if (q.type === 'number') {
      const n = nombre(`q-rc-${cat}-${q.key}`);
      if (n !== undefined) out[q.key] = n;
    } else {
      const v = choixCarte(`rc.${cat}.${q.key}`);
      if (v) out[q.key] = v;
    }
  }
  for (const q of REPONSES_CATEGORIE_HEURES[cat] ?? []) {
    if (q.type === 'plages') {
      const de = nombre(`q-rc-${cat}-${q.key}-de`);
      const a = nombre(`q-rc-${cat}-${q.key}-a`);
      if (de !== undefined && a !== undefined) out[q.key] = [[de, a]];
    } else {
      const v = texte(`q-rc-${cat}-${q.key}`);
      if (v) out[q.key] = v;
    }
  }
  return out;
}

/**
 * Tension du site : déduite du contrat choisi (tour 1 : plus d'écran « tension » qui pouvait le
 * contredire), sinon les cartes de tension (lien qui sert la tension sans le contrat), sinon la
 * valeur connue du lead. « Je ne sais pas » au contrat : la tension connue reste.
 */
function tensionDom(prefill: Record<string, unknown>): string | undefined {
  const contrat = document.querySelector('.q-cartes[data-champ="contrat_electricite"]') ? choixCarte('contrat_electricite') : undefined;
  return tensionDuContrat(contrat) ?? carteOuConnue('tension_raccordement', prefill);
}

/** Tension connue à l'ouverture (le pré-remplissage bouge après chaque envoi) : lue une fois. */
let tensionInitiale: string | null = null;

/** Jetons de condition vrais EN CE MOMENT (le DOM d'abord, le lead pour ce que la page ne pose pas). */
export function conditionsProDom(prefill: Record<string, unknown>): Set<string> {
  if (tensionInitiale === null) tensionInitiale = tensionDuContrat(str(prefill.contrat_electricite)) ?? str(prefill.tension_raccordement); // '' = inconnue
  if (!document.querySelector('.q-pro')) return conditionsProPrefill(prefill);
  const categorie = carteOuConnue('categorie_commerciale', prefill);
  const lignes = document.querySelectorAll<HTMLInputElement>('.q-releve-row [data-r="kwh"]');
  return conditionsPro({
    tension: tensionDom(prefill),
    contrat: carteOuConnue('contrat_electricite', prefill),
    categorie,
    reponsesCategorie: document.querySelector('[data-ecran-id^="cat."]') ? reponsesCategorieDom(categorie ?? '') : reponsesCategoriePrefill(prefill),
    groupe: carteOuConnue('groupe_electrogene', prefill),
    typeSurface: carteOuConnue('type_surface', prefill),
    typeToiture: carteOuConnue('type_toiture', prefill),
    tensionInitiale: tensionInitiale ?? '',
    releveRempli: lignes.length > 0
      ? Array.from(lignes).some((i) => lireMontant(i.value) != null)
      : relevePrefill(prefill).some((l) => str(l.kwh) !== ''),
  });
}

/** Valeurs lues dans le DOM, colonne par colonne (page.ts les range dans `collectSectionRaw`). */
export function lirePro(prefill: Record<string, unknown>) {
  const sansToit = () => ['ombriere', 'terrain'].includes(carteOuConnue('type_surface', prefill) ?? '');
  const fermeture = choixCarte('fermeture');
  const conditions = conditionsProDom(prefill);
  const categorie = carteOuConnue('categorie_commerciale', prefill) ?? '';
  const clePlage = HEURES_PROPRES_CATEGORIE[categorie];
  /** La plage de l'activité, complète (« de » ET « à »), quand l'écran des horaires ne pose pas les heures. */
  const plageActivite = (): [number, number] | undefined => {
    if (!clePlage || conditions.has('heures:horaires')) return undefined;
    const de = nombre(`q-rc-${categorie}-${clePlage}-de`);
    const a = nombre(`q-rc-${categorie}-${clePlage}-a`);
    return de !== undefined && a !== undefined ? [de, a] : undefined;
  };
  const heureDeLActivite = (i: 0 | 1): number | undefined => plageActivite()?.[i];
  return {
    carte: (champ: string) => carteOuConnue(champ, prefill),
    texte,
    nombre,
    releve: () => releveDom(prefill),
    tension: () => tensionDom(prefill),
    /** Réponses de la catégorie : seules les clés posées en ce moment (écran visible, question
     *  conditionnelle ouverte — heures de piscine sans piscine : rien). */
    reponsesCategorie: (): Record<string, unknown> | undefined => {
      if (!categorie || !document.querySelector(`[data-ecran-id^="cat.${categorie}."]`)) return undefined;
      const tout = reponsesCategorieDom(categorie);
      const ouvertes = new Set<string>();
      document.querySelectorAll<HTMLElement>(`[data-ecran-id^="cat.${categorie}."]`).forEach((el) => {
        const si = el.dataset.si;
        const c = lireIdCategorie(el.dataset.ecranId ?? '');
        if (!c || (si && !conditions.has(si))) return;
        for (const cle of clesEcranCategorie(c.cat, c.cle)) {
          const mere = cleMere(categorie, cle);
          if (!siQuestion(categorie, mere) || conditions.has(`cat:${categorie}:${mere}`)) ouvertes.add(cle);
        }
      });
      for (const cle of Object.keys(tout)) if (!ouvertes.has(cle)) delete tout[cle];
      return tout;
    },
    /** Heures d'ouverture : celles de l'écran des horaires, ou — quand l'activité a déjà posé SES
     *  heures d'ouverture (restaurant) et que l'écran ne les redemande pas — la plage de l'activité. */
    heureDebut: () => heureDeLActivite(0) ?? nombre('q-heure-debut'),
    heureFin: () => heureDeLActivite(1) ?? nombre('q-heure-fin'),
    jours: () => choixMultiples('jours_ouverture')?.map(Number),
    fermetureMois: () => (fermeture === 'oui' ? choixMultiples('fermeture_mois')?.map(Number) ?? [] : undefined),
    fermetureAucune: () => fermeture === 'non',
    sansToit,
  };
}
/** « fermeture_au » est posée sur l'écran de « fermeture_du ». */
const cleMere = (cat: string, cle: string) => (cat === 'ecole' && cle === 'fermeture_au' ? 'fermeture_du' : cle);

export interface OptionsPro {
  interne: boolean;
  prefill: () => Record<string, unknown>;
  change: (el: HTMLElement) => void;
  avancer: () => void;
}

const RESUME_MOIS: Record<QuestionnaireLang, (n: number) => string> = {
  fr: (n) => `${n} mois`,
  en: (n) => `${n} month${n > 1 ? 's' : ''}`,
  // Accord arabe : 1 شهر واحد · 2 شهران · 3 à 10 أشهر · 11 et plus شهراً.
  ar: (n) => (n === 1 ? 'شهر واحد' : n === 2 ? 'شهران' : n <= 10 ? `${n} أشهر` : `${n} شهراً`),
};
const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Branche les comportements propres au parcours pro ; renvoie `maj()` (appelée à chaque rendu). */
/** Nombre lisible dans la langue (le séparateur de milliers est l'espace aussi en arabe : un seul séparateur, C-21). */
const lisible = (n: number, l: QuestionnaireLang) => new Intl.NumberFormat(l === 'en' ? 'en-GB' : 'fr-FR').format(Math.round(n));

/** C-13 — sous chaque mois des registres MT, une note quand pointe + pleines + creuses ≠ total du mois. */
function majEcartsRegistres(l: QuestionnaireLang) {
  document.querySelectorAll<HTMLElement>('[data-mt-ecart]').forEach((note) => {
    const mois = note.dataset.mtEcart ?? '';
    const kwh = lireMontant(document.querySelector<HTMLInputElement>(`.q-releve-row[data-mois="${mois}"] [data-r="kwh"]`)?.value ?? '');
    const regs = Array.from(document.querySelectorAll<HTMLInputElement>(`[data-mt-mois="${mois}"] [data-mt]`)).map((i) => lireMontant(i.value));
    const ecart = ecartRegistres(kwh, regs);
    note.classList.toggle('hidden', !ecart);
    note.textContent = ecart ? (ECART_REGISTRES[l] ?? ECART_REGISTRES.fr).replace('{somme}', lisible(ecart.somme, l)).replace('{total}', lisible(ecart.total, l)) : '';
  });
}

export function brancherPro(o: OptionsPro): {
  maj: () => void;
  resume: (id: string, lang: QuestionnaireLang) => string | undefined;
  alerteConso: (lang: QuestionnaireLang, photoGardee: boolean) => string | undefined;
} {
  // ── Relevé : « + Ajouter un mois » montre la ligne suivante ──
  const ajouter = $('q-releve-add');
  ajouter?.addEventListener('click', () => {
    if (o.interne) return;
    const suivante = document.querySelector<HTMLElement>('.q-releve-row.hidden');
    suivante?.classList.remove('hidden');
    suivante?.querySelector<HTMLInputElement>('input')?.focus();
    if (!document.querySelector('.q-releve-row.hidden')) ajouter.classList.add('hidden');
    o.change(ajouter);
  });
  // Un kWh tapé ouvre / ferme ce qui en dépend (les registres MT de l'écran facultatif).
  document.querySelectorAll<HTMLInputElement>('.q-releve-row input').forEach((inp) => {
    inp.addEventListener('input', () => o.change(inp));
  });

  document.querySelectorAll<HTMLInputElement>('[data-mt]').forEach((inp) => {
    inp.addEventListener('input', () => majEcartsRegistres(document.documentElement.lang as QuestionnaireLang));
  });

  // ── Registres MT : « Je ne les ai pas » vide les saisies (et replie le bloc de l'écran facultatif) ──
  document.querySelectorAll<HTMLButtonElement>('[data-nsp-registres]').forEach((b) => {
    b.addEventListener('click', () => {
      if (o.interne) return;
      document.querySelectorAll<HTMLInputElement>('[data-mt]').forEach((inp) => { inp.value = ''; });
      o.change(b);
      // Sur l'écran facultatif (plusieurs questions), le bloc se replie ; on n'en saute pas le reste.
      const repli = b.closest('details');
      if (repli && b.closest('[data-multi]')) repli.open = false;
      else o.avancer();
    });
  });

  // ── Activités : filtre sans accents, dans les trois langues à la fois ──
  const cherche = $('q-cat-cherche');
  cherche?.addEventListener('input', () => {
    const q = sansAccents(cherche.value.trim());
    let vues = 0;
    document.querySelectorAll<HTMLElement>('.q-cartes[data-champ="categorie_commerciale"] .q-carte').forEach((carte) => {
      const ok = !q || sansAccents(carte.textContent ?? '').includes(q) || carte.dataset.valeur === 'autre';
      carte.classList.toggle('hidden', !ok);
      if (ok) vues += 1;
    });
    $('q-cat-aucune')?.classList.toggle('hidden', vues > 1 || !q);
  });

  // ── Fermeture : « Non, jamais » efface les mois ; « Oui » les montre ──
  const majFermeture = () => {
    const v = choixCarte('fermeture');
    $('q-fermeture-mois-wrap')?.classList.toggle('hidden', v !== 'oui');
    if (v === 'non') {
      document.querySelectorAll('.q-cartes[data-champ="fermeture_mois"] .q-carte').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    } else if (v === 'oui') {
      const g = document.querySelector<HTMLElement>('.q-cartes[data-champ="fermeture_mois"]');
      if (g) g.dataset.repondu = 'oui';
    }
  };
  document.querySelector('.q-cartes[data-champ="fermeture"]')?.addEventListener('click', majFermeture);

  let lang = '';
  return {
    /** Récapitulatif du relevé (C-9) : « 12 mois · 167 300 kWh sur l'année », « 3 mois · 152 000 kWh
     *  au total » — jamais un total présenté comme un mois (sans relevé : la page résume). */
    resume(id, l) {
      // Registres MT : « 3 mois détaillés par registre », jamais la liste brute des saisies.
      if (id === 'releve_mt') {
        const n = new Set(Array.from(document.querySelectorAll<HTMLInputElement>('[data-mt-mois]:not(.hidden) [data-mt]'))
          .filter((i) => lireMontant(i.value) != null).map((i) => i.closest<HTMLElement>('[data-mt-mois]')?.dataset.mtMois)).size;
        const reg = REGISTRES_RESUME[l] ?? REGISTRES_RESUME.fr;
        // Accord français : « 1 mois détaillé », « 3 mois détaillés ».
        return n > 0 ? `${RESUME_MOIS[l](n)} ${n === 1 && l === 'fr' ? reg.replace('détaillés', 'détaillé') : reg}` : undefined;
      }
      // Cos φ : la valeur seule (le libellé dit déjà « Cos φ »).
      if (id === 'cos_phi') return $('q-cos-phi')?.value.trim() || undefined;
      // Écran de la consommation (une ligne) : sans relevé, la page résume montant, période, kWh, photo.
      if (id !== 'conso') return undefined;
      const lignes = releveDom(o.prefill()) ?? [];
      if (lignes.length === 0) return undefined;
      const mois = RESUME_MOIS[l](lignes.length);
      const total = lignes.reduce((t, x) => t + Number(x.kwh), 0);
      const sur = lignes.length === 12 ? RELEVE_RESUME.annee : RELEVE_RESUME.total;
      const annee = `${mois} · ${lisible(total, l)} ${UNITES.kwh[l] ?? UNITES.kwh.fr} ${sur[l] ?? sur.fr}`;
      // Le montant tapé reste dit devant le relevé (« 22 000 DH (1 mois) · 12 mois · … ») : la durée de
      // la facture entre parenthèses, pour ne pas se lire à côté du nombre de mois du relevé.
      const dh = lireMontant($('q-facture-reseau')?.value ?? '');
      if (dh == null) return annee;
      const deux = document.querySelector<HTMLElement>('.q-seg[data-seg="periode"] [aria-pressed="true"]')?.dataset.valeur === '2';
      const periode = (deux ? COQUE.deuxMois : COQUE.unMois)[l];
      return `${lisible(dh, l)} ${UNITE_DH[l] ?? UNITE_DH.fr} (${periode}) · ${annee}`;
    },
    /** C-8 — ni montant, ni kWh, ni relevé, ni photo de facture : la phrase à montrer au récapitulatif. */
    alerteConso(l, photoGardee) {
      const p = o.prefill();
      const connu = (v: unknown) => v !== undefined && v !== null && v !== '';
      const tape = ['q-facture-reseau', 'q-conso-kwh-reseau'].some((id) => lireMontant($(id)?.value ?? '') != null);
      const releve = (releveDom(p) ?? []).length > 0;
      if (tape || releve || photoGardee || connu(p.facture_hiver) || connu(p.conso_mensuelle_kwh)) return undefined;
      return SANS_CONSO[l] ?? SANS_CONSO.fr;
    },
    maj() {
      // Registres MT : une ligne par mois qui porte des kWh.
      const remplis = new Set(
        Array.from(document.querySelectorAll<HTMLElement>('.q-releve-row'))
          .filter((l) => lireMontant(l.querySelector<HTMLInputElement>('[data-r="kwh"]')?.value ?? '') != null)
          .map((l) => l.dataset.mois),
      );
      document.querySelectorAll<HTMLElement>('[data-mt-mois]').forEach((l) => l.classList.toggle('hidden', !remplis.has(l.dataset.mtMois)));
      majEcartsRegistres(document.documentElement.lang as QuestionnaireLang);
      majFermeture();
      // Questions conditionnelles DANS un écran (option sous la force motrice, phases en BT, toiture
      // d'un toit, détails du groupe, registres MT, heures de piscine…).
      const c = conditionsProDom(o.prefill());
      document.querySelectorAll<HTMLElement>('[data-pro-si]').forEach((el) => el.classList.toggle('hidden', !c.has(el.dataset.proSi ?? '')));
      const l = document.documentElement.lang as QuestionnaireLang;
      if (cherche && l !== lang) {
        lang = l;
        cherche.placeholder = CHERCHER_ACTIVITE[l] ?? CHERCHER_ACTIVITE.fr;
      }
    },
  };
}
